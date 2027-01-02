import Svg, { Circle, Path } from "react-native-svg";

/** 검색 빈 화면의 돋보기 — 큰 그림은 선을 1.2로 가늘게 쓴다(시안 C14 1c · 1d) */
export default function EmptySearchIcon() {
  return (
    <Svg
      width={50}
      height={50}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#D8D8DA"
      strokeWidth={1.2}
      strokeLinecap="round"
    >
      <Circle cx={10.5} cy={10.5} r={6.5} />
      <Path d="M20 20l-4.6-4.6" />
    </Svg>
  );
}
