import Svg, { Path } from "react-native-svg";

/** 좋아요 빈 화면 · 로그인 안내의 하트 — 큰 그림은 선을 1.2로 가늘게 쓴다(시안 C3) */
export default function EmptyHeartIcon() {
  return (
    <Svg
      width={52}
      height={52}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#D8D8DA"
      strokeWidth={1.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M12 20.6c-.35 0-.7-.12-.96-.37C7.4 16.9 3.6 13.5 3.6 9.9c0-2.7 2.1-4.8 4.7-4.8 1.4 0 2.7.6 3.7 1.7 1-1.1 2.3-1.7 3.7-1.7 2.6 0 4.7 2.1 4.7 4.8 0 3.6-3.8 7-7.44 10.33-.26.25-.61.37-.96.37z" />
    </Svg>
  );
}
