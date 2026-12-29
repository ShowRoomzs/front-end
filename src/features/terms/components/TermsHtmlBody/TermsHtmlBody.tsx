import { Fragment, ReactNode, useEffect, useMemo, useState } from "react";
import { Image, Linking, ScrollView, TextStyle, View } from "react-native";

import Skeleton, { SkeletonBlock } from "@/common/components/Skeleton/Skeleton";
import Typography from "@/common/components/Typography/Typography";
import { cn } from "@/common/utils/cn";
import {
  parseTermsHtml,
  TermsBlock,
  TermsImage,
  TermsInline,
  TermsTable,
} from "@/features/terms/utils/termsHtml";

/**
 * 약관 본문 HTML 그리기 (수정 요청 2026-12-03 D-4 · D-6).
 *
 * 개인정보 처리방침의 표(5열 · 병합 칸)를 살리려고 원문이 HTML로 온다. 웹뷰는 웹 빌드에서
 * 돌지 않으므로, 허용한 태그만 블록으로 바꾼 뒤(termsHtml.ts — 이 단계가 정제다) RN 요소로
 * 그린다. 글자 모양은 평문 경로와 같은 C18 문서 모양을 쓴다 — 조 제목 14.5/600 잉크,
 * 문단 13/1.85.
 *
 * `variant="notice"`는 공지 본문(C17 · AJ-37) — 어드민 편집기가 넣은 사진 · 링크 · 번호 목록까지 그린다.
 * 글자는 공지 본문 모양(13.5/23.6), 제목 · 표 · 사진 간격은 어드민 09 E1 시안 값이다.
 */
type HtmlBodyVariant = "terms" | "notice";

interface TermsHtmlBodyProps {
  html: string;
  variant?: HtmlBodyVariant;
}

/**
 * 표 한 열의 최소 너비. 화면 폭을 열 수로 나눈 값이 이보다 좁으면 표 전체를 가로 스크롤로
 * 넘긴다 — 335 폭에서 3열까지는 화면에 맞고, 4 · 5열 표는 스크롤된다.
 */
const MIN_COLUMN_WIDTH = 100;
/** 표 칸 선 1px — 바깥 왼쪽 선 하나만큼 칸 폭에서 뺀다 */
const BORDER = 1;

type FontStyle = Pick<TextStyle, "fontSize" | "fontWeight" | "lineHeight">;

interface HtmlBodyTheme {
  heading: Record<1 | 2 | 3 | 4, FontStyle>;
  headingClassName: string;
  /** 제목 위 여백 — 맨 앞 제목에는 주지 않는다 */
  headingTop: number;
  body: FontStyle;
  /** 문단 · 제목 · 목록 · 사진 아래 여백 */
  blockBottom: number;
  listMarkerWidth: number;
  /** 굵은 글자 색 — 없으면 둘레 글자색 그대로 */
  boldClassName?: string;
  cell: FontStyle;
  headerCellClassName: string;
  bodyCellClassName: string;
  headerTextClassName: string;
  borderClassName: string;
  cellPadding: { paddingHorizontal: number; paddingVertical: number };
  tableMargin: { marginTop: number; marginBottom: number };
}

const TERMS_HEADING: FontStyle = { fontSize: 14.5, fontWeight: "600", lineHeight: 21.75 };

const THEMES: Record<HtmlBodyVariant, HtmlBodyTheme> = {
  terms: {
    heading: { 1: TERMS_HEADING, 2: TERMS_HEADING, 3: TERMS_HEADING, 4: TERMS_HEADING },
    headingClassName: "text-ink",
    // 조 사이 간격 — 평문 경로의 조 간격(20)에 맞춰 앞 문단 아래 8 + 12
    headingTop: 12,
    body: { fontSize: 13, lineHeight: 24.05 },
    blockBottom: 8,
    listMarkerWidth: 14,
    cell: { fontSize: 12.5, lineHeight: 20 },
    headerCellClassName: "bg-neutral100",
    bodyCellClassName: "bg-white",
    headerTextClassName: "text-neutral700",
    borderClassName: "border-neutral200",
    cellPadding: { paddingHorizontal: 10, paddingVertical: 8 },
    tableMargin: { marginTop: 4, marginBottom: 16 },
  },
  notice: {
    heading: {
      1: { fontSize: 20, fontWeight: "600", lineHeight: 28 },
      2: { fontSize: 17, fontWeight: "600", lineHeight: 25 },
      3: { fontSize: 15, fontWeight: "600", lineHeight: 23 },
      4: { fontSize: 13.5, fontWeight: "600", lineHeight: 23.6 },
    },
    headingClassName: "text-ink76",
    headingTop: 0,
    body: { fontSize: 13.5, lineHeight: 23.6 },
    blockBottom: 10,
    listMarkerWidth: 20,
    boldClassName: "text-ink",
    cell: { fontSize: 13.5, lineHeight: 23.6 },
    headerCellClassName: "bg-divider",
    bodyCellClassName: "",
    headerTextClassName: "text-ink76",
    borderClassName: "border-tableLine",
    cellPadding: { paddingHorizontal: 8, paddingVertical: 5 },
    tableMargin: { marginTop: 0, marginBottom: 10 },
  },
};

/** 사진 크기를 받기 전 자리의 가로세로 비율 */
const IMAGE_PLACEHOLDER_RATIO = 2;

/** 링크는 앱 안이 아니라 브라우저로 연다. 주소는 termsHtml.ts가 이미 걸렀다 */
function openLink(href: string) {
  Linking.openURL(href).catch(() => undefined);
}

function decorationLine(inline: { underline?: boolean; strike?: boolean; href?: string }) {
  const isUnderlined = inline.underline || !!inline.href;

  if (isUnderlined && inline.strike) {
    return "underline line-through";
  }
  if (isUnderlined) {
    return "underline";
  }
  return inline.strike ? "line-through" : undefined;
}

/** `base`는 둘레 글의 모양 — 겹친 글자가 굵기(글꼴 파일)를 잃지 않게 함께 넘긴다 */
function renderInlines(
  inlines: Array<TermsInline>,
  theme: HtmlBodyTheme,
  baseWeight?: TextStyle["fontWeight"]
): Array<ReactNode> {
  return inlines.map((inline, ix) => {
    if (inline.type === "br") {
      return <Fragment key={ix}>{"\n"}</Fragment>;
    }
    const { bold, italic, href, text } = inline;
    const textDecorationLine = decorationLine(inline);

    if (!bold && !italic && !textDecorationLine) {
      return <Fragment key={ix}>{text}</Fragment>;
    }
    return (
      <Typography
        key={ix}
        style={{
          fontWeight: bold ? "600" : baseWeight,
          ...(italic ? { fontStyle: "italic" } : {}),
          ...(textDecorationLine ? { textDecorationLine } : {}),
        }}
        className={cn(bold && theme.boldClassName, href && "text-ink")}
        {...(href ? { accessibilityRole: "link", onPress: () => openLink(href) } : {})}
      >
        {text}
      </Typography>
    );
  });
}

/**
 * 본문 사진 — 너비에 맞추고 높이는 원본 비율로 잡는다. 크기를 알기 전에는 스켈레톤을 두고,
 * 못 받으면 대체 글만 남긴다(빈 칸이 뜨지 않게).
 */
function HtmlImage(props: { image: TermsImage; theme: HtmlBodyTheme }) {
  const { image, theme } = props;
  const [ratio, setRatio] = useState<number | null>(null);
  const [isFailed, setIsFailed] = useState(false);

  useEffect(() => {
    let isActive = true;

    Image.getSize(
      image.src,
      (width, height) => isActive && setRatio(width > 0 && height > 0 ? width / height : null),
      () => isActive && setIsFailed(true)
    );
    return () => {
      isActive = false;
    };
  }, [image.src]);

  if (isFailed) {
    return image.alt ? (
      <Typography style={{ ...theme.body, marginBottom: theme.blockBottom }} className="text-gray45">
        {image.alt}
      </Typography>
    ) : null;
  }
  if (!ratio) {
    return (
      <View style={{ aspectRatio: IMAGE_PLACEHOLDER_RATIO, marginBottom: theme.blockBottom }}>
        <Skeleton>
          <SkeletonBlock radius={6} style={{ aspectRatio: IMAGE_PLACEHOLDER_RATIO }} />
        </Skeleton>
      </View>
    );
  }
  return (
    <Image
      source={{ uri: image.src }}
      accessibilityLabel={image.alt || undefined}
      onError={() => setIsFailed(true)}
      style={{ width: "100%", aspectRatio: ratio, borderRadius: 6, marginBottom: theme.blockBottom }}
    />
  );
}

function TermsHtmlTable(props: { table: TermsTable; theme: HtmlBodyTheme }) {
  const { table, theme } = props;
  const [frameWidth, setFrameWidth] = useState(0);

  // 화면에 들어가면 폭을 나눠 채우고, 안 들어가면 최소 폭으로 그려 가로로 넘긴다
  const columnWidth = Math.max(MIN_COLUMN_WIDTH, (frameWidth - BORDER) / table.columnCount);

  return (
    <View onLayout={event => setFrameWidth(event.nativeEvent.layout.width)} style={theme.tableMargin}>
      <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator bounces={false}>
        {/* 바깥 위 · 왼쪽 선은 표가, 칸마다 오른쪽 · 아래 선을 그어 1px 격자를 만든다 */}
        <View
          className={theme.borderClassName}
          style={{
            width: columnWidth * table.columnCount + BORDER,
            borderTopWidth: BORDER,
            borderLeftWidth: BORDER,
          }}
        >
          {table.rows.map((row, r) => (
            <View key={`row-${r}`} style={{ flexDirection: "row" }}>
              {row.map(slot => {
                const cell = slot.kind === "cell" ? slot.cell : slot.origin;

                return (
                  <View
                    key={`cell-${r}-${slot.column}`}
                    className={`${theme.borderClassName} ${
                      cell.isHeader ? theme.headerCellClassName : theme.bodyCellClassName
                    }`}
                    style={{
                      width: columnWidth * slot.colSpan,
                      borderRightWidth: BORDER,
                      // rowspan — 아래 행으로 이어지는 칸은 가로선을 지워 한 칸처럼 보이게 한다
                      borderBottomWidth: slot.continuesBelow ? 0 : BORDER,
                      ...theme.cellPadding,
                    }}
                  >
                    {/* 이어지는 칸은 비워 둔다 — 글자는 첫 행 칸에만 */}
                    {slot.kind === "cell" && slot.cell.inlines.length > 0 && (
                      <Typography
                        style={cell.isHeader ? { ...theme.cell, fontWeight: "600" } : theme.cell}
                        className={cell.isHeader ? theme.headerTextClassName : "text-ink76"}
                      >
                        {renderInlines(slot.cell.inlines, theme, cell.isHeader ? "600" : undefined)}
                      </Typography>
                    )}
                    {slot.kind === "cell" &&
                      slot.cell.images.map((image, ix) => (
                        <HtmlImage key={`image-${ix}`} image={image} theme={theme} />
                      ))}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function TermsHtmlBlock(props: { block: TermsBlock; isFirst: boolean; theme: HtmlBodyTheme }) {
  const { block, isFirst, theme } = props;

  switch (block.type) {
    case "heading":
      return (
        <Typography
          style={{
            ...theme.heading[block.level],
            marginTop: isFirst ? 0 : theme.headingTop,
            marginBottom: theme.blockBottom,
          }}
          className={theme.headingClassName}
        >
          {renderInlines(block.inlines, theme, "600")}
        </Typography>
      );
    case "paragraph":
      return (
        <Typography style={{ ...theme.body, marginBottom: theme.blockBottom }} className="text-ink76">
          {renderInlines(block.inlines, theme)}
        </Typography>
      );
    case "list":
      return (
        <View style={{ marginBottom: theme.blockBottom }}>
          {block.items.map((item, ix) => (
            <View
              key={`li-${ix}`}
              style={{ flexDirection: "row", paddingLeft: item.depth * theme.listMarkerWidth }}
            >
              <Typography style={{ ...theme.body, minWidth: theme.listMarkerWidth }} className="text-ink76">
                {listMarker(item.depth, item.ordinal)}
              </Typography>
              <View className="min-w-0 flex-1">
                {item.inlines.length > 0 && (
                  <Typography style={theme.body} className="text-ink76">
                    {renderInlines(item.inlines, theme)}
                  </Typography>
                )}
                {item.images.map((image, imageIx) => (
                  <HtmlImage key={`image-${imageIx}`} image={image} theme={theme} />
                ))}
              </View>
            </View>
          ))}
        </View>
      );
    case "table":
      return <TermsHtmlTable table={block.table} theme={theme} />;
    case "image":
      return <HtmlImage image={block} theme={theme} />;
    case "divider":
      return <View className="border-t border-neutral200" style={{ marginTop: 4, marginBottom: 14 }} />;
  }
}

function listMarker(depth: number, ordinal: number | undefined) {
  if (ordinal !== undefined) {
    return `${ordinal}. `;
  }
  return depth === 0 ? "•" : "–";
}

export default function TermsHtmlBody(props: TermsHtmlBodyProps) {
  const { html, variant = "terms" } = props;
  const theme = THEMES[variant];
  const blocks = useMemo(() => parseTermsHtml(html, { rich: variant === "notice" }), [html, variant]);

  return (
    <>
      {blocks.map((block, ix) => (
        <TermsHtmlBlock key={`block-${ix}`} block={block} isFirst={ix === 0} theme={theme} />
      ))}
    </>
  );
}
