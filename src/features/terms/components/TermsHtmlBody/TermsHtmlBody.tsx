import { Fragment, ReactNode, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import Typography from "@/common/components/Typography/Typography";
import { parseTermsHtml, TermsBlock, TermsInline, TermsTable } from "@/features/terms/utils/termsHtml";

/**
 * 약관 본문 HTML 그리기 (수정 요청 2026-12-03 D-4 · D-6).
 *
 * 개인정보 처리방침의 표(5열 · 병합 칸)를 살리려고 원문이 HTML로 온다. 웹뷰는 웹 빌드에서
 * 돌지 않으므로, 허용한 태그만 블록으로 바꾼 뒤(termsHtml.ts — 이 단계가 정제다) RN 요소로
 * 그린다. 글자 모양은 평문 경로와 같은 C18 문서 모양을 쓴다 — 조 제목 14.5/600 잉크,
 * 문단 13/1.85.
 */
interface TermsHtmlBodyProps {
  html: string;
}

/**
 * 표 한 열의 최소 너비. 화면 폭을 열 수로 나눈 값이 이보다 좁으면 표 전체를 가로 스크롤로
 * 넘긴다 — 335 폭에서 3열까지는 화면에 맞고, 4 · 5열 표는 스크롤된다.
 */
const MIN_COLUMN_WIDTH = 100;
/** 표 칸 선 1px — 바깥 왼쪽 선 하나만큼 칸 폭에서 뺀다 */
const BORDER = 1;

const HEADING_STYLE = { fontSize: 14.5, fontWeight: "600", lineHeight: 21.75 } as const;
const BODY_STYLE = { fontSize: 13, lineHeight: 24.05 } as const;
const CELL_STYLE = { fontSize: 12.5, lineHeight: 20 } as const;

function renderInlines(inlines: Array<TermsInline>): Array<ReactNode> {
  return inlines.map((inline, ix) => {
    if (inline.type === "br") {
      return <Fragment key={ix}>{"\n"}</Fragment>;
    }
    if (inline.bold) {
      return (
        <Typography key={ix} style={{ fontWeight: "600" }}>
          {inline.text}
        </Typography>
      );
    }
    return <Fragment key={ix}>{inline.text}</Fragment>;
  });
}

function TermsHtmlTable(props: { table: TermsTable }) {
  const { table } = props;
  const [frameWidth, setFrameWidth] = useState(0);

  // 화면에 들어가면 폭을 나눠 채우고, 안 들어가면 최소 폭으로 그려 가로로 넘긴다
  const columnWidth = Math.max(MIN_COLUMN_WIDTH, (frameWidth - BORDER) / table.columnCount);

  return (
    <View
      onLayout={event => setFrameWidth(event.nativeEvent.layout.width)}
      style={{ marginTop: 4, marginBottom: 16 }}
    >
      <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator bounces={false}>
        {/* 바깥 위 · 왼쪽 선은 표가, 칸마다 오른쪽 · 아래 선을 그어 1px 격자를 만든다 */}
        <View
          className="border-neutral200"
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
                    className={
                      cell.isHeader ? "border-neutral200 bg-neutral100" : "border-neutral200 bg-white"
                    }
                    style={{
                      width: columnWidth * slot.colSpan,
                      borderRightWidth: BORDER,
                      // rowspan — 아래 행으로 이어지는 칸은 가로선을 지워 한 칸처럼 보이게 한다
                      borderBottomWidth: slot.continuesBelow ? 0 : BORDER,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  >
                    {/* 이어지는 칸은 비워 둔다 — 글자는 첫 행 칸에만 */}
                    {slot.kind === "cell" && slot.cell.inlines.length > 0 && (
                      <Typography
                        style={cell.isHeader ? { ...CELL_STYLE, fontWeight: "600" } : CELL_STYLE}
                        className={cell.isHeader ? "text-neutral700" : "text-ink76"}
                      >
                        {renderInlines(slot.cell.inlines)}
                      </Typography>
                    )}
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

function TermsHtmlBlock(props: { block: TermsBlock; isFirst: boolean }) {
  const { block, isFirst } = props;

  switch (block.type) {
    case "heading":
      // 조 사이 간격 — 평문 경로의 조 간격(20)에 맞춰 앞 문단 아래 8 + 12
      return (
        <Typography
          style={{ ...HEADING_STYLE, marginTop: isFirst ? 0 : 12, marginBottom: 8 }}
          className="text-ink"
        >
          {renderInlines(block.inlines)}
        </Typography>
      );
    case "paragraph":
      return (
        <Typography style={{ ...BODY_STYLE, marginBottom: 8 }} className="text-ink76">
          {renderInlines(block.inlines)}
        </Typography>
      );
    case "list":
      return (
        <View style={{ marginBottom: 8 }}>
          {block.items.map((item, ix) => (
            <View key={`li-${ix}`} style={{ flexDirection: "row", paddingLeft: item.depth * 14 }}>
              <Typography style={{ ...BODY_STYLE, width: 14 }} className="text-ink76">
                {item.depth === 0 ? "•" : "–"}
              </Typography>
              <Typography style={BODY_STYLE} className="min-w-0 flex-1 text-ink76">
                {renderInlines(item.inlines)}
              </Typography>
            </View>
          ))}
        </View>
      );
    case "table":
      return <TermsHtmlTable table={block.table} />;
  }
}

export default function TermsHtmlBody(props: TermsHtmlBodyProps) {
  const { html } = props;
  const blocks = useMemo(() => parseTermsHtml(html), [html]);

  return (
    <>
      {blocks.map((block, ix) => (
        <TermsHtmlBlock key={`block-${ix}`} block={block} isFirst={ix === 0} />
      ))}
    </>
  );
}
