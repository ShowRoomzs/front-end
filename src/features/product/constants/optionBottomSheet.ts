import { WINDOW_HEIGHT } from "@gorhom/bottom-sheet";

export const PRODUCT_OPTION_BOTTOM_SHEET_MAX_HEIGHT = WINDOW_HEIGHT * 0.8;

export const PRODUCT_OPTION_BOTTOM_SHEET_PROPS = {
  enableDynamicSizing: true,
  enableContentPanningGesture: false, // 내부 콘텐츠 패닝 금지
  enableHandlePanningGesture: false, // 핸들 패닝 금지
  // 스냅점을 따로 두지 않는다 — 80% 스냅점이 함께 있으면 열리는 도중에 옵션을 펼쳤을 때 시트가 그 높이에 붙어 아래가 비었다
  snapPoints: undefined,
  maxDynamicContentSize: PRODUCT_OPTION_BOTTOM_SHEET_MAX_HEIGHT, // 최대 높이 화면 80%
};
