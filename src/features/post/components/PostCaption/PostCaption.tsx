import { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutChangeEvent,
  NativeSyntheticEvent,
  Platform,
  StyleProp,
  TextLayoutEventData,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";

import Typography from "@/common/components/Typography/Typography";

/**
 * 게시물 본문 — 400 · 13.5 · 2줄 클램프, 넘치면 끝에 "더 보기"(#8E8E8E).
 *
 * **쇼룸명은 일반 게시물에서만** 본문 앞에 굵게(600) 붙는다. 캡션이 미디어 아래에 오는 형태라
 * 누가 한 말인지가 헤더에서 한참 떨어져 있기 때문이다. 공구 게시물은 바로 위에 제목이 있어
 * 이름을 한 번 더 쓸 이유가 없다.
 *
 * 「더 보기」는 2번째 줄 글 **바로 뒤**에 글자로 이어 붙는다(시안 — 「...」은 쓰지 않는다). 겹쳐 놓으면 앞 글자를
 * 반쯤 가리므로, 보이지 않는 사본으로 두 줄을 먼저 재서 「더 보기」가 들어갈 만큼 2번째 줄을 덜어 낸 글을 그린다.
 * 펼친 글은 본문을 다시 누르면 2줄로 접힌다.
 */
interface PostCaptionProps {
  /** 넘기면 본문 앞에 굵게 붙는다 — 일반 게시물 전용 */
  showroomName?: string;
  content: string;
  /** 일반 캡션은 잉크, 공구 본문은 잉크76 */
  color?: string;
  /** 일반 20.9(1.55) · 공구 21.6(1.6) */
  lineHeight?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const CLAMP_LINES = 2;
const MORE_LABEL = "더\u00A0보기";
/** 2번째 줄 글과 「더 보기」 사이 한 칸 + 줄 끝 여유 */
const MORE_GAP = 6;

const WEB_FONTS = ['13.5px "Pretendard-Regular"', '13.5px "Pretendard-SemiBold"'];

/** 접었을 때 보이는 두 줄 — 줄바꿈이 다시 계산되지 않게 줄마다 나눠 갖는다 */
interface ClampedLines {
  /** 첫 줄 · 둘째 줄의 글(쇼룸명 포함). 둘째 줄은 「더 보기」 자리만큼 덜어 낸 것 */
  first: string;
  second: string;
}

/** 덜어 낸 자리가 낱말 가운데면 그 낱말째 뺀다 — 한 낱말뿐이면 글자에서 자른다 */
function trimToWord(line: string, end: number) {
  const cut = line.slice(0, end);

  if (end >= line.length || /\s/.test(line[end])) {
    return cut.trimEnd();
  }
  const wordStart = cut.search(/\s\S*$/);

  return (wordStart > 0 ? cut.slice(0, wordStart) : cut).trimEnd();
}

export default function PostCaption(props: PostCaptionProps) {
  const { showroomName, content, color = "text-ink", lineHeight = 20.9, className, style } = props;
  const [moreWidth, setMoreWidth] = useState(0);
  /** undefined 재기 전 · null 두 줄 안에 다 들어감 */
  const [clamped, setClamped] = useState<ClampedLines | null | undefined>(undefined);
  const [isExpanded, setIsExpanded] = useState(false);
  const containerWidthRef = useRef(0);

  const prefix = showroomName ? `${showroomName} ` : "";
  const fullText = `${prefix}${content}`;

  /** 웹은 글꼴을 글자 묶음마다 늦게 받는다 — 대체 글꼴로 잰 줄은 글꼴이 바뀌면 어긋나므로 받은 뒤 다시 잰다 */
  useEffect(() => {
    if (Platform.OS !== "web" || WEB_FONTS.every(font => document.fonts.check(font, fullText + MORE_LABEL))) {
      return;
    }
    let isAlive = true;

    void Promise.all(WEB_FONTS.map(font => document.fonts.load(font, fullText + MORE_LABEL)))
      .catch(() => undefined)
      .then(() => {
        if (isAlive) {
          setMoreWidth(0);
          setClamped(undefined);
        }
      });

    return () => {
      isAlive = false;
    };
  }, [fullText]);

  const handleMeasure = useCallback(
    (e: NativeSyntheticEvent<TextLayoutEventData>) => {
      const { lines } = e.nativeEvent;

      if (lines.length <= CLAMP_LINES) {
        setClamped(null);
        return;
      }
      const [firstLine, secondLine] = lines;
      const second = secondLine.text.trimEnd();
      const limit = containerWidthRef.current - moreWidth - MORE_GAP;
      // 글자마다의 자리는 알 수 없어 줄 폭 비율로 자르고, 한글 · 영문 폭 차이만큼 한 글자 더 뺀다
      const end =
        secondLine.width <= limit
          ? second.length
          : Math.max(0, Math.floor((second.length * limit) / secondLine.width) - 1);

      setClamped({ first: firstLine.text.trimEnd(), second: trimToWord(second, end) });
    },
    [moreWidth]
  );

  /**
   * 웹은 `onTextLayout`이 오지 않아(react-native-web 미지원) 사본의 글자 상자(Range.getClientRects)로 잰다 —
   * 글자마다 어느 줄의 어디까지인지 알 수 있어 「더 보기」 앞까지 정확히 자른다.
   */
  const handleMeasureLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const node = (e.nativeEvent as unknown as { target?: Node }).target;

      if (Math.round(e.nativeEvent.layout.height / lineHeight) <= CLAMP_LINES) {
        setClamped(null);
        return;
      }
      if (!(node instanceof HTMLElement)) {
        return;
      }
      const box = node.getBoundingClientRect();
      const limit = box.width - moreWidth - MORE_GAP;
      const range = document.createRange();
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const lines = ["", ""];

      let end = 0;
      let isDone = false;

      while (!isDone && walker.nextNode()) {
        const text = walker.currentNode as Text;

        for (let index = 0; index < text.data.length; index += 1) {
          const char = text.data[index];

          range.setStart(text, index);
          range.setEnd(text, index + 1);
          const rect = range.getBoundingClientRect();
          const lineIndex =
            rect.width > 0 ? Math.floor((rect.top + rect.height / 2 - box.top) / lineHeight) : null;

          if (lineIndex !== null && lineIndex >= CLAMP_LINES) {
            isDone = true;
            break;
          }
          // 줄바꿈 글자는 폭이 없다 — 둘째 줄에 아직 글이 없으면 첫 줄 몫이고, 둘째 줄의 끝이면 거기서 끝난다
          if (char === "\n") {
            if (lines[1] || lines[0].endsWith("\n")) {
              isDone = true;
              break;
            }
            lines[0] += char;
            continue;
          }
          if ((lineIndex ?? (lines[1] ? 1 : 0)) === 0) {
            lines[0] += char;
          } else {
            lines[1] += char;
            end = rect.right - box.left <= limit ? lines[1].length : end;
          }
        }
      }
      range.detach();
      setClamped({ first: lines[0].trimEnd(), second: trimToWord(lines[1], end) });
    },
    [lineHeight, moreWidth]
  );

  /** 2줄을 넘는 글 — 이때만 눌러서 펼치고, 펼친 뒤 다시 누르면 접는다 */
  const isOverflowing = !!clamped;
  const isTruncated = isOverflowing && !isExpanded;

  const body = (
    <>
      {!!prefix && <Typography style={{ fontWeight: "600" }}>{prefix}</Typography>}
      <Typography>{content}</Typography>
    </>
  );

  const renderClamped = ({ first, second }: ClampedLines) => {
    // 쇼룸명이 길어 둘째 줄까지 이어져도 굵게 둘 만큼만 굵게 둔다
    const boldFirst = prefix.slice(0, first.length);
    const rest = fullText.slice(0, prefix.length).slice(first.length).trimStart();
    const boldSecond = rest && second.startsWith(rest.trimEnd()) ? rest.trimEnd() : "";

    return (
      <>
        {!!boldFirst && <Typography style={{ fontWeight: "600" }}>{boldFirst}</Typography>}
        <Typography>{`${first.slice(boldFirst.length)}\n`}</Typography>
        {!!boldSecond && <Typography style={{ fontWeight: "600" }}>{boldSecond}</Typography>}
        <Typography>{second.slice(boldSecond.length)}</Typography>
        <Typography className="text-gray55">{second ? `\u00A0${MORE_LABEL}` : MORE_LABEL}</Typography>
      </>
    );
  };

  return (
    <View className={className} style={style}>
      {clamped === undefined && (
        <View className="absolute left-0 right-0 top-0" style={{ opacity: 0 }} pointerEvents="none">
          <View className="flex-row">
            <Typography
              variant="body"
              style={{ lineHeight }}
              onLayout={e => setMoreWidth(e.nativeEvent.layout.width)}
            >
              {MORE_LABEL}
            </Typography>
          </View>
        </View>
      )}

      <TouchableOpacity
        activeOpacity={isOverflowing ? 0.55 : 1}
        onPress={() => isOverflowing && setIsExpanded(prev => !prev)}
      >
        <View
          onLayout={e => {
            const { width } = e.nativeEvent.layout;

            // 폭이 바뀌면(웹 창 크기 · 화면 돌리기) 줄이 달라지므로 다시 잰다
            if (containerWidthRef.current > 0 && Math.abs(containerWidthRef.current - width) >= 1) {
              setClamped(undefined);
            }
            containerWidthRef.current = width;
          }}
        >
          {/* 줄을 재는 사본 — 클램프 없이 그려야 실제 줄을 알 수 있다. 「더 보기」 폭을 안 다음에 잰다 */}
          {clamped === undefined && moreWidth > 0 && (
            <Typography
              variant="body"
              style={{ lineHeight, position: "absolute", left: 0, right: 0, opacity: 0 }}
              onTextLayout={Platform.OS === "web" ? undefined : handleMeasure}
              onLayout={Platform.OS === "web" ? handleMeasureLayout : undefined}
              pointerEvents="none"
            >
              {body}
            </Typography>
          )}

          <Typography
            variant="body"
            // 웹의 줄 수 제한(line-clamp)은 둘째 줄이 빈 줄이면 그 줄에 「…」를 찍는다 — 높이만 두 줄로 자른다
            style={[
              { lineHeight },
              Platform.OS === "web" &&
                !isExpanded && { maxHeight: lineHeight * CLAMP_LINES, overflow: "hidden" },
            ]}
            className={color}
            numberOfLines={isExpanded || Platform.OS === "web" ? undefined : CLAMP_LINES}
          >
            {isTruncated && clamped ? renderClamped(clamped) : body}
          </Typography>
        </View>
      </TouchableOpacity>
    </View>
  );
}
