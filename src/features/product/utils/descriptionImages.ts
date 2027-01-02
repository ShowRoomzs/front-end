/** 상품 설명 본문의 여백 — 글에만 남고, 사진은 이만큼 바깥으로 나가 화면 끝까지 찬다 */
export const DESCRIPTION_PADDING = 16;

/**
 * 사진이 든 문단에 표시(`data-photo`)를 붙인다(AK-118).
 * 사진 한 장을 여러 장으로 잘라 올린 설명이 많아 문단 여백이 끼면 그림이 끊겨 보인다.
 * CSS `:has`로도 되지만 오래된 안드로이드 웹뷰가 몰라서 넣기 전에 표시한다.
 * 일부러 넣은 빈 줄(<p><br></p>)은 그대로 두고, 높이 없는 빈 문단(<p></p>)만 뺀다.
 */
export const markPhotoParagraphs = (html: string) =>
  html
    .replace(/<p(?:\s[^>]*)?>\s*<\/p>/gi, "")
    .replace(/<p(\s[^>]*)?>([\s\S]*?)<\/p>/gi, (paragraph, attributes = "", content) =>
      /<img\b/i.test(content) ? `<p data-photo${attributes}>${content}</p>` : paragraph
    );

/**
 * 사진은 여백 · 둥근 모서리 없이 화면 너비 끝까지, 이어진 사진은 붙인다. 글과의 간격은 그대로 둔다.
 * 사진으로 시작하는 설명은 탭 줄 바로 아래에 붙인다(시안 C7) — 본문 위쪽 여백만큼 끌어올린다.
 * 판매자 HTML에 크기 · 여백이 적혀 있어도 이 모양이 이긴다. 표 · 목록 · 인용 안의 사진은 그 칸에 맞춘다.
 */
export const DESCRIPTION_IMAGE_CSS = `
  img {
    display: block;
    width: calc(100% + ${DESCRIPTION_PADDING * 2}px) !important;
    max-width: none !important;
    height: auto !important;
    margin: 0 -${DESCRIPTION_PADDING}px !important;
    border-radius: 0 !important;
  }
  li img, td img, th img, blockquote img { width: 100% !important; margin: 0 !important; }
  img + br { display: none; }
  p[data-photo] { margin-top: 0 !important; margin-bottom: 0 !important; }
  p[data-photo] + :not([data-photo]) { margin-top: 8px; }
  body > img:first-child, body > p[data-photo]:first-child { margin-top: -${DESCRIPTION_PADDING}px !important; }
`;
