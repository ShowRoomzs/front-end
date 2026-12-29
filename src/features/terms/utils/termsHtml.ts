/**
 * 약관 본문 HTML → 화면이 그릴 블록 (수정 요청 2026-12-03 D-4).
 *
 * 개인정보 처리방침의 표 8개(5열 · 병합 셀 포함)를 살리려고 원문이 HTML로 바뀐다. 웹뷰는
 * 웹 빌드에서 돌지 않으므로 HTML을 RN 컴포넌트로 직접 그리는데, 그 앞단이 이 파일이다 —
 * RN을 import하지 않는 순수 함수라 node에서도 그대로 돌려 볼 수 있다.
 *
 * **허용 목록이 곧 정제다.** 아래 태그만 구조로 남기고 나머지는 버린다.
 * - 태그: h1~h4 · p · ul · li · table · thead · tbody · tr · th · td · br · strong
 * - 속성: colspan · rowspan 만 읽는다. href · style · class · on* 는 읽지 않으므로 그릴 길이 없다
 * - 모르는 태그(a · span · div …)는 껍데기만 벗기고 글자는 남긴다 — 링크는 글자로만 보인다
 * - script · style · head · noscript · template 등은 내용까지 통째로 버린다
 *
 * 라이브러리(htmlparser2 등)를 쓰지 않은 이유: 다룰 태그가 열세 개뿐이고, 새 의존성은
 * Metro의 package exports 해석 · 웹 번들 양쪽을 다시 확인해야 한다. 원문은 운영이 넣는
 * 정해진 형식이라 아래의 암묵적 닫기 규칙(p · li · tr · td) 정도면 충분히 버틴다.
 *
 * **공지 본문**(AJ-37)은 어드민 편집기가 만든 HTML이라 사진 · 링크 · 번호 목록 · 기울임 · 밑줄 · 취소선 ·
 * 구분선까지 쓴다. `parseTermsHtml(html, { rich: true })`일 때만 그 태그를 더 받는다 — 약관은 그대로다.
 * 서버가 공지 HTML을 거르지 않고 내려 주므로 여기서 주소도 거른다: 링크는 http(s) · mailto · tel,
 * 사진은 https만 남긴다.
 */

/** 글자에 걸린 모양 — bold 말고는 공지 본문에서만 온다 */
interface TermsMarks {
  bold: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  href?: string;
}

export type TermsInline = ({ type: "text"; text: string } & TermsMarks) | { type: "br" };

export interface TermsImage {
  src: string;
  alt: string;
}

export interface TermsListItem {
  depth: number;
  inlines: Array<TermsInline>;
  /** 번호 목록(ol)의 번호 — 점 목록이면 없다 */
  ordinal?: number;
  images: Array<TermsImage>;
}

export interface TermsTableCell {
  inlines: Array<TermsInline>;
  images: Array<TermsImage>;
  /** th이거나 thead 안의 칸 — 머리 칸 모양(뉴트럴 100 배경)으로 그린다 */
  isHeader: boolean;
  colSpan: number;
  rowSpan: number;
}

/**
 * 표를 격자로 펼친 한 칸.
 *
 * rowspan은 첫 행의 칸에 글자를 두고, 아래 행들에는 같은 너비의 **이어지는 빈 칸**을 둔다.
 * 그리는 쪽은 이어지는 칸 사이의 가로선을 지워서 한 칸처럼 보이게 한다 — 행마다 높이가
 * 달라도 flex 행만으로 그릴 수 있는 가장 단순한 방법이다.
 */
export type TermsGridSlot =
  | { kind: "cell"; cell: TermsTableCell; column: number; colSpan: number; continuesBelow: boolean }
  | { kind: "spanned"; origin: TermsTableCell; column: number; colSpan: number; continuesBelow: boolean };

export interface TermsTable {
  columnCount: number;
  rows: Array<Array<TermsGridSlot>>;
}

export type TermsBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; inlines: Array<TermsInline> }
  | { type: "paragraph"; inlines: Array<TermsInline> }
  | { type: "list"; items: Array<TermsListItem> }
  | { type: "table"; table: TermsTable }
  | ({ type: "image" } & TermsImage)
  | { type: "divider" };

/**
 * 원문이 HTML인지 — 내용으로 추정한다.
 *
 * 서버는 `contentFormat`(TEXT/HTML · BE bbdaec6a)을 내려 준다. 그 값이 우선이고(`TermsDocumentBody`),
 * 이 추정은 필드가 없는 옛 응답에서만 쓴다.
 * 「<」로 시작하고 허용 블록 태그가 하나라도 있어야 HTML로 본다 — 「<개정 2026. 1. 1.>」처럼
 * 꺾쇠로 시작하는 평문 약관이 잘못 HTML로 넘어가지 않게.
 */
export function isTermsHtml(content: string): boolean {
  const trimmed = content.trim();

  return trimmed.startsWith("<") && /<(p|h[1-4]|ul|table|br|strong)[\s>/]/i.test(trimmed);
}

/** 공지 본문에 편집기 태그가 있는지 — 없으면 옛 평문 공지라 줄바꿈을 살려 글자로 그린다 */
export function hasNoticeHtml(content: string): boolean {
  return /<(p|h[1-6]|ul|ol|table|img|br|hr|strong|b|em|i|u|s|a|div|span|blockquote)(\s[^>]*)?\/?>/i.test(
    content
  );
}

// ─── 1. 토큰 → 허용 태그만 남긴 트리 ─────────────────────────────────────

type AllowedTag =
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "p"
  | "ul"
  | "li"
  | "table"
  | "thead"
  | "tbody"
  | "tr"
  | "th"
  | "td"
  | "strong"
  | "ol"
  | "em"
  | "u"
  | "s"
  | "a";

const ALLOWED_TAGS = new Set<string>([
  "h1",
  "h2",
  "h3",
  "h4",
  "p",
  "ul",
  "li",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "strong",
]);

/** 공지 본문에서만 더 받는 태그 — img · hr은 내용이 없어 따로 다룬다 */
const RICH_TAGS = new Set<string>(["ol", "em", "u", "s", "a"]);

/** 공지 본문에서 같은 뜻의 태그를 하나로 — 붙여넣은 글에 섞여 온다 */
const RICH_ALIASES: Record<string, string> = {
  b: "strong",
  i: "em",
  del: "s",
  strike: "s",
  h5: "h4",
  h6: "h4",
};

/** 글줄 안에서 모양만 바꾸는 태그 — 줄을 나누지 않는다 */
const INLINE_TAGS = new Set<string>(["strong", "em", "u", "s", "a"]);

/** 내용까지 버리는 태그 — 글자로도 남기면 안 되는 것들 */
const DROP_WITH_CONTENT = new Set<string>([
  "script",
  "style",
  "head",
  "title",
  "noscript",
  "template",
  "iframe",
  "object",
  "svg",
  "math",
  "textarea",
  "select",
]);

/** 내용이 없는 태그 — 닫는 태그를 기다리지 않는다 */
const VOID_TAGS = new Set<string>(["br", "hr", "img", "input", "meta", "link", "col", "wbr", "source"]);

/** 닫는 태그가 넘어가지 않는 경계 — 표 · 목록 안의 짝 없는 닫는 태그가 바깥을 닫지 않게(기본은 table) */
const CLOSE_BOUNDARY: Record<string, Array<string>> = { table: [], li: ["ul", "ol", "table"] };

/** p를 암묵적으로 닫는 블록 시작 태그 */
const CLOSES_P = new Set<string>(["h1", "h2", "h3", "h4", "p", "ul", "ol", "table"]);

interface ElementNode {
  kind: "element";
  /** root는 문서 전체를 담는 가짜 요소 — 암묵적 닫기가 건드리지 않는다 */
  tag: AllowedTag | "root";
  colSpan: number;
  rowSpan: number;
  /** a — 거른 주소. 못 쓰는 주소면 없다(글자만 남는다) */
  href?: string;
  /** ol 바로 아래 li의 번호 */
  ordinal?: number;
  children: Array<TreeNode>;
}
type TreeNode =
  | ElementNode
  | { kind: "text"; text: string }
  | { kind: "br" }
  | ({ kind: "image" } & TermsImage)
  | { kind: "hr" };

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  middot: "·",
  bull: "•",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  times: "×",
  copy: "©",
  reg: "®",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);

      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

/** colspan · rowspan — 숫자가 아니거나 터무니없이 크면 1~MAX로 접는다 */
function readSpan(attrs: string, name: "colspan" | "rowspan"): number {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"(\\d+)"|'(\\d+)'|(\\d+))`, "i").exec(attrs);
  const value = match ? parseInt(match[1] ?? match[2] ?? match[3], 10) : 1;

  return Number.isFinite(value) ? Math.min(Math.max(value, 1), 50) : 1;
}

/** 속성값 하나 — 엔티티를 풀고 앞뒤 공백을 뗀다 */
function readAttr(attrs: string, name: "href" | "src" | "alt" | "start"): string {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(attrs);

  return decodeEntities(match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
}

/** 주소 속 제어 문자 · 공백을 지운다 — 「java\nscript:」처럼 쪼개 넣은 스킴이 검사를 지나가지 않게 */
function stripUrl(url: string): string {
  // eslint-disable-next-line no-control-regex
  return url.replace(/[\u0000-\u0020\u007f]/g, "");
}

/** 열어도 되는 링크만 남긴다. 스킴 없이 적은 「www.example.com」은 https로 본다 */
function toSafeLink(raw: string): string | undefined {
  const url = stripUrl(raw);

  if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
    return url;
  }
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]|$)/i.test(url) ? `https://${url}` : undefined;
}

/** 시작 태그를 넣기 전에 암묵적으로 닫히는 요소들(HTML 파서 규칙의 필요한 만큼만) */
function closeImplied(stack: Array<ElementNode>, tag: string) {
  const top = () => stack[stack.length - 1];
  const popUntil = (targets: Array<string>, boundary: Array<string>) => {
    for (let i = stack.length - 1; i > 0; i -= 1) {
      if (boundary.includes(stack[i].tag)) {
        return;
      }
      if (targets.includes(stack[i].tag)) {
        stack.length = i;
        return;
      }
    }
  };

  if (CLOSES_P.has(tag) || tag === "li" || tag === "tr" || tag === "td" || tag === "th") {
    // 표 칸 안의 p는 칸이 바뀔 때 함께 닫힌다 — 그래서 경계 없이 가장 가까운 p만 본다
    if (top()?.tag === "p") {
      stack.pop();
    }
  }
  if (tag === "li") {
    popUntil(["li"], ["ul", "ol", "table"]);
  }
  if (tag === "tr" || tag === "thead" || tag === "tbody") {
    popUntil(tag === "tr" ? ["tr"] : ["thead", "tbody"], ["table"]);
  }
  if (tag === "td" || tag === "th") {
    popUntil(["td", "th"], ["tr", "table"]);
  }
}

function buildTree(html: string, rich: boolean): ElementNode {
  const root: ElementNode = { kind: "element", tag: "root", colSpan: 1, rowSpan: 1, children: [] };
  const stack: Array<ElementNode> = [root];
  const append = (node: TreeNode) => stack[stack.length - 1].children.push(node);

  // 주석 · 선언 · CDATA는 먼저 걷어 낸다
  const source = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<![^>]*>/g, "");
  const TAG =
    /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g;

  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = TAG.exec(source)) !== null) {
    if (match.index > cursor) {
      append({ kind: "text", text: decodeEntities(source.slice(cursor, match.index)) });
    }
    cursor = TAG.lastIndex;

    const isClosing = match[1] === "/";
    const rawTag = match[2].toLowerCase();
    const tag = rich ? (RICH_ALIASES[rawTag] ?? rawTag) : rawTag;
    const attrs = match[3] ?? "";
    const isSelfClosing = match[4] === "/";

    if (!isClosing && DROP_WITH_CONTENT.has(tag)) {
      if (isSelfClosing) {
        continue;
      }
      // 닫는 태그까지 건너뛴다 — 닫는 태그가 없으면 끝까지 버린다(내용을 글자로 흘리지 않는다)
      const end = new RegExp(`</${tag}\\s*>`, "i");
      const rest = source.slice(cursor);
      const endMatch = end.exec(rest);

      cursor = endMatch ? cursor + endMatch.index + endMatch[0].length : source.length;
      TAG.lastIndex = cursor;
      continue;
    }

    if (tag === "br") {
      if (!isClosing) {
        append({ kind: "br" });
      }
      continue;
    }

    if (rich && tag === "img") {
      const src = stripUrl(readAttr(attrs, "src"));

      if (/^https:\/\//i.test(src)) {
        append({ kind: "image", src, alt: readAttr(attrs, "alt") });
      }
      continue;
    }
    if (rich && tag === "hr") {
      if (stack[stack.length - 1].tag === "p") {
        stack.pop();
      }
      append({ kind: "hr" });
      continue;
    }

    const isAllowed = ALLOWED_TAGS.has(tag) || (rich && RICH_TAGS.has(tag));

    if (!isAllowed || VOID_TAGS.has(tag)) {
      // 허용 밖 태그는 껍데기만 버린다 — a · span · div의 글자는 그대로 이어진다.
      // 다만 div는 블록이라 앞뒤 글이 붙지 않도록 문단 경계를 준다
      if (tag === "div" && !isClosing && stack[stack.length - 1].tag === "p") {
        stack.pop();
      }
      continue;
    }

    if (isClosing) {
      // 열린 같은 태그까지 닫는다. 표·목록 밖으로 넘어가 닫지는 않는다 — 짝 없는 닫는 태그는 무시
      const boundary = CLOSE_BOUNDARY[tag] ?? ["table"];

      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
        if (boundary.includes(stack[i].tag)) {
          break;
        }
      }
      continue;
    }

    closeImplied(stack, tag);
    const element: ElementNode = {
      kind: "element",
      tag: tag as AllowedTag,
      colSpan: tag === "td" || tag === "th" ? readSpan(attrs, "colspan") : 1,
      rowSpan: tag === "td" || tag === "th" ? readSpan(attrs, "rowspan") : 1,
      children: [],
    };

    if (tag === "a") {
      element.href = toSafeLink(readAttr(attrs, "href"));
    }
    if (tag === "ol") {
      // 다음 li가 받을 번호 — li를 넣을 때마다 하나씩 올린다
      element.ordinal = parseInt(readAttr(attrs, "start"), 10) || 1;
    }
    const parent = stack[stack.length - 1];

    if (tag === "li" && parent.tag === "ol") {
      element.ordinal = parent.ordinal ?? 1;
      parent.ordinal = element.ordinal + 1;
    }

    append(element);
    if (!isSelfClosing) {
      stack.push(element);
    }
  }
  if (cursor < source.length) {
    append({ kind: "text", text: decodeEntities(source.slice(cursor)) });
  }
  return root;
}

// ─── 2. 트리 → 블록 ───────────────────────────────────────────────────────

/**
 * 글자 줄기 — 공백은 HTML처럼 하나로 접는다(줄 앞뒤 공백은 normalizeInlines가 지운다).
 *
 * 표 칸 · 문단 안의 ul은 「· 」를 붙인 줄로 풀어 쓴다(`listsAsLines`). 목록 항목(li) 안의
 * ul은 목록 블록이 한 단 들여 따로 그리므로 건너뛴다. 글줄 안의 표는 블록으로 꺼낸다(호출부).
 */
function collectInlines(
  nodes: Array<TreeNode>,
  listsAsLines: boolean,
  marks: TermsMarks = { bold: false },
  out: Array<TermsInline> = []
): Array<TermsInline> {
  for (const node of nodes) {
    if (node.kind === "text") {
      const text = node.text.replace(/[ \t\r\n\f]+/g, " ");

      if (text) {
        out.push({ type: "text", text, ...marks });
      }
    } else if (node.kind === "br") {
      out.push({ type: "br" });
    } else if (node.kind !== "element") {
      // 사진 · 구분선은 글줄이 아니다 — 블록으로 꺼낸다(호출부)
      continue;
    } else if (node.tag === "table" || (isList(node) && !listsAsLines)) {
      continue;
    } else if (node.tag === "li") {
      if (out.length > 0) {
        out.push({ type: "br" });
      }
      out.push({ type: "text", text: node.ordinal ? `${node.ordinal}. ` : "· ", bold: false });
      collectInlines(node.children, listsAsLines, marks, out);
    } else if (INLINE_TAGS.has(node.tag)) {
      collectInlines(node.children, listsAsLines, withMark(marks, node), out);
    } else {
      // 편집기는 목록 항목을 <li><p>…</p></li>로 만든다 — 방금 붙인 「· 」 뒤에서는 줄을 바꾸지 않는다
      if (out.length > 0 && !isListMarker(out[out.length - 1])) {
        out.push({ type: "br" });
      }
      collectInlines(node.children, listsAsLines, marks, out);
    }
  }
  return out;
}

function isList(node: TreeNode): node is ElementNode {
  return node.kind === "element" && (node.tag === "ul" || node.tag === "ol");
}

function isListMarker(inline: TermsInline): boolean {
  return inline.type === "text" && /^(· |\d+\. )$/.test(inline.text);
}

function withMark(marks: TermsMarks, node: ElementNode): TermsMarks {
  switch (node.tag) {
    case "strong":
      return { ...marks, bold: true };
    case "em":
      return { ...marks, italic: true };
    case "u":
      return { ...marks, underline: true };
    case "s":
      return { ...marks, strike: true };
    case "a":
      return node.href ? { ...marks, href: node.href } : marks;
    default:
      return marks;
  }
}

function hasSameMarks(a: TermsMarks, b: TermsMarks): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.strike === b.strike &&
    a.href === b.href
  );
}

/** 안쪽에 든 사진 — 표는 칸마다 따로 모으므로 들어가지 않는다. `intoLists`가 아니면 아래 단 목록도 건너뛴다 */
function collectImages(nodes: Array<TreeNode>, intoLists: boolean): Array<TermsImage> {
  return nodes.flatMap(node => {
    if (node.kind === "image") {
      return [{ src: node.src, alt: node.alt }];
    }
    if (node.kind !== "element" || node.tag === "table" || (isList(node) && !intoLists)) {
      return [];
    }
    return collectImages(node.children, intoLists);
  });
}

/** 줄 앞뒤 공백 정리 · 같은 굵기의 이웃 글자 합치기 · 빈 줄기 제거 */
function normalizeInlines(inlines: Array<TermsInline>): Array<TermsInline> {
  const merged: Array<TermsInline> = [];

  for (const inline of inlines) {
    const last = merged[merged.length - 1];

    if (inline.type === "text" && last?.type === "text") {
      // 지운 태그 자리에 공백이 겹친다(「끝 <img> 문단」) — 이웃 글자 경계의 공백은 하나로
      const text = last.text.endsWith(" ") ? inline.text.replace(/^ +/, "") : inline.text;

      if (hasSameMarks(last, inline)) {
        merged[merged.length - 1] = { ...last, text: last.text + text };
      } else {
        merged.push({ ...inline, text });
      }
    } else {
      merged.push(inline);
    }
  }

  // 줄(br 사이) 단위로 앞 공백 · 뒤 공백을 지운다
  for (let i = 0; i < merged.length; i += 1) {
    const node = merged[i];

    if (node.type !== "text") {
      continue;
    }
    const prev = merged[i - 1];
    const next = merged[i + 1];

    let text = node.text;

    if (!prev || prev.type === "br") {
      text = text.replace(/^ +/, "");
    }
    if (!next || next.type === "br") {
      text = text.replace(/ +$/, "");
    }
    merged[i] = { ...node, text };
  }

  const cleaned = merged.filter(node => node.type === "br" || node.text.length > 0);

  // 앞뒤로 남은 줄바꿈은 빈 줄만 만든다
  while (cleaned[0]?.type === "br") {
    cleaned.shift();
  }
  while (cleaned[cleaned.length - 1]?.type === "br") {
    cleaned.pop();
  }
  return cleaned;
}

function toTable(table: ElementNode): TermsTable {
  // 행 모으기 — thead · tbody 안이든 table 바로 아래든
  const rawRows: Array<{ cells: Array<TermsTableCell> }> = [];
  const visit = (node: ElementNode, inHead: boolean) => {
    for (const child of node.children) {
      if (child.kind !== "element") {
        continue;
      }
      if (child.tag === "thead" || child.tag === "tbody") {
        visit(child, child.tag === "thead");
      } else if (child.tag === "tr") {
        const cells = child.children
          .filter(
            (cell): cell is ElementNode => cell.kind === "element" && (cell.tag === "td" || cell.tag === "th")
          )
          .map(cell => ({
            inlines: normalizeInlines(collectInlines(cell.children, true)),
            images: collectImages(cell.children, true),
            isHeader: inHead || cell.tag === "th",
            colSpan: cell.colSpan,
            rowSpan: cell.rowSpan,
          }));

        if (cells.length > 0) {
          rawRows.push({ cells });
        }
      }
    }
  };

  visit(table, false);

  // 1차 — 칸을 격자에 앉힌다. 위 행의 rowspan이 차지한 칸은 건너뛴다
  type Hold = { origin: TermsTableCell; colSpan: number; continuesBelow: boolean };
  const placed: Array<Map<number, TermsTableCell>> = rawRows.map(() => new Map());
  const occupied: Array<Map<number, Hold>> = rawRows.map(() => new Map());

  let columnCount = 0;

  rawRows.forEach((row, r) => {
    let column = 0;
    const skipOccupied = () => {
      for (let hold = occupied[r].get(column); hold; hold = occupied[r].get(column)) {
        column += hold.colSpan;
      }
    };

    for (const cell of row.cells) {
      skipOccupied();
      const rowSpan = Math.min(cell.rowSpan, rawRows.length - r);

      placed[r].set(column, { ...cell, rowSpan });
      for (let below = 1; below < rowSpan; below += 1) {
        occupied[r + below].set(column, {
          origin: cell,
          colSpan: cell.colSpan,
          continuesBelow: below < rowSpan - 1,
        });
      }
      column += cell.colSpan;
      columnCount = Math.max(columnCount, column);
    }
  });

  // 2차 — 행을 왼쪽부터 다시 훑으며 이어지는 칸을 끼우고, 모자란 칸은 빈 칸으로 채운다
  // (칸 수가 모자란 행도 세로선이 어긋나지 않게)
  const rows = rawRows.map((_, r) => {
    const slots: Array<TermsGridSlot> = [];

    let column = 0;

    while (column < columnCount) {
      const hold = occupied[r].get(column);
      const cell = placed[r].get(column);

      if (hold) {
        slots.push({ kind: "spanned", column, ...hold });
        column += hold.colSpan;
      } else if (cell) {
        slots.push({ kind: "cell", cell, column, colSpan: cell.colSpan, continuesBelow: cell.rowSpan > 1 });
        column += cell.colSpan;
      } else {
        const filler: TermsTableCell = { inlines: [], images: [], isHeader: false, colSpan: 1, rowSpan: 1 };

        slots.push({ kind: "cell", cell: filler, column, colSpan: 1, continuesBelow: false });
        column += 1;
      }
    }
    return slots;
  });

  return { columnCount, rows };
}

function toBlocks(nodes: Array<TreeNode>, out: Array<TermsBlock> = []): Array<TermsBlock> {
  /** 블록 사이에 떠 있는 글자 · strong · br — 모아서 문단 하나로 만든다 */
  let loose: Array<TreeNode> = [];
  const flushLoose = () => {
    pushFlow(loose);
    loose = [];
  };
  /** 글줄 하나 — 사이에 낀 사진 · 구분선에서 문단을 끊고 그 자리에 블록으로 놓는다 */
  const pushFlow = (flow: Array<TreeNode>) => {
    let segment: Array<TreeNode> = [];
    const flushSegment = () => {
      const inlines = normalizeInlines(collectInlines(segment, true));

      if (inlines.length > 0) {
        out.push({ type: "paragraph", inlines });
      }
      collectImages(segment, true).forEach(image => out.push({ type: "image", ...image }));
      segment = [];
    };

    for (const node of flow) {
      if (node.kind === "image") {
        flushSegment();
        out.push({ type: "image", src: node.src, alt: node.alt });
      } else if (node.kind === "hr") {
        flushSegment();
        out.push({ type: "divider" });
      } else {
        segment.push(node);
      }
    }
    flushSegment();
  };

  const pushList = (list: ElementNode) => {
    const items: Array<TermsListItem> = [];
    const walk = (node: ElementNode, depth: number) => {
      for (const child of node.children) {
        if (child.kind === "element" && child.tag === "li") {
          const inlines = normalizeInlines(collectInlines(child.children, false));

          const images = collectImages(child.children, false);

          if (inlines.length > 0 || images.length > 0) {
            items.push({ depth, inlines, images, ordinal: child.ordinal });
          }
          // li 안의 목록은 한 단 들여서 이어 붙인다
          for (const nested of child.children) {
            if (isList(nested)) {
              walk(nested, depth + 1);
            }
          }
        } else if (isList(child)) {
          walk(child, depth + 1);
        }
      }
    };

    walk(list, 0);
    if (items.length > 0) {
      out.push({ type: "list", items });
    }
  };

  for (const node of nodes) {
    if (node.kind !== "element" || INLINE_TAGS.has(node.tag)) {
      loose.push(node);
      continue;
    }
    flushLoose();

    switch (node.tag) {
      case "h1":
      case "h2":
      case "h3":
      case "h4": {
        const inlines = normalizeInlines(collectInlines(node.children, true));

        if (inlines.length > 0) {
          out.push({ type: "heading", level: Number(node.tag[1]) as 1 | 2 | 3 | 4, inlines });
        }
        collectImages(node.children, true).forEach(image => out.push({ type: "image", ...image }));
        break;
      }
      case "p": {
        pushFlow(node.children);
        // 문단 안에 끼어든 표(strong 안 등)도 버리지 않고 뒤에 블록으로 꺼낸다 — 목록은 글줄로 풀었다
        toBlocks(
          node.children.filter(child => child.kind === "element" && child.tag === "table"),
          out
        );
        break;
      }
      case "ul":
      case "ol":
        pushList(node);
        break;
      case "table": {
        const table = toTable(node);

        if (table.rows.length > 0) {
          out.push({ type: "table", table });
        }
        break;
      }
      default:
        // 표 밖에 떨어진 li · tr · td 등 — 글자만 살린다
        toBlocks(node.children, out);
    }
  }
  flushLoose();
  return out;
}

/**
 * 약관 HTML을 그릴 블록으로 바꾼다. 허용 밖의 태그·속성은 이 단계에서 모두 사라진다.
 * `rich`는 공지 본문 — 사진 · 링크 · 번호 목록 등을 더 받는다.
 */
export function parseTermsHtml(html: string, options?: { rich?: boolean }): Array<TermsBlock> {
  return toBlocks(buildTree(html, !!options?.rich).children);
}
