import { Platform } from "react-native";

/**
 * 하단 탭 높이(안전 영역 제외). 아이콘 · 라벨이 50을 꽉 채운다 — 폰은 그 아래 홈 바 영역이 여백이 되지만,
 * 웹은 안전 영역이 0이라 라벨이 화면 끝에 붙는다. 그래서 웹만 아래 여백 8을 높이에 더한다
 */
export const BOTTOM_TABS_HEIGHT = Platform.OS === "web" ? 58 : 50;
