/** 사진만 든 문단 — 사진 사이의 줄바꿈 태그는 허용하고, 글이나 일부러 넣은 빈 줄(<p><br></p>)은 해당하지 않는다 */
const IMAGE_ONLY_PARAGRAPH = "<p(?:\\s[^>]*)?>\\s*(?:<img\\b[^>]*>\\s*(?:<br\\b[^>]*>\\s*)?)+<\\/p>";
const RUN = new RegExp(`${IMAGE_ONLY_PARAGRAPH}(?:\\s*${IMAGE_ONLY_PARAGRAPH})+`, "gi");

/**
 * 상품 설명에서 사진만 든 문단이 이어지면 표시(`data-photo-join`)를 붙인다(AK-118).
 * 사진 한 장을 여러 장으로 잘라 올린 설명이 많아 문단 여백이 끼면 그림이 끊겨 보인다.
 * CSS `:has`로도 되지만 오래된 안드로이드 웹뷰가 몰라서 넣기 전에 표시한다.
 */
export const joinDescriptionImages = (html: string) =>
  html.replace(RUN, run => run.replace(/<p(?=[\s>])/gi, "<p data-photo-join"));

/** 표시한 문단끼리만 붙인다 — 앞뒤 글과의 간격은 그대로 */
export const JOINED_IMAGE_CSS = `
  img { vertical-align: top; }
  p[data-photo-join] { margin-top: 0 !important; margin-bottom: 0 !important; }
  p[data-photo-join] > br:last-child { display: none; }
  p[data-photo-join] + :not([data-photo-join]) { margin-top: 8px; }
`;
