import { ReactNode } from "react";
import { TouchableOpacity, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import Typography from "@/common/components/Typography/Typography";
import SuspensionBanner from "@/features/account/components/SuspensionBanner";

/**
 * 스택 화면 헤더 — 높이 46 · 뒤로 24(stroke 1.8) · 제목 16/600 · -0.3.
 * 제목은 한 줄로 자른다(쇼룸명처럼 긴 값이 들어와도 헤더가 두 줄이 되지 않게).
 *
 * 계정 이용이 정지됐으면 헤더 바로 아래에 정지 배너가 붙는다(C20 1a — 모든 화면 · 닫기 없음).
 */
interface ScreenHeaderProps {
  title?: string;
  /** 제목 옆 회색 건수 — 「상품 문의 12」(시안 C7-2). 받기 전에는 비운다 */
  count?: number;
  onPressBack: () => void;
  renderRight?: ReactNode;
  /** 제목 가운데 정렬 — 공지사항만 쓴다(어드민 시안 09 E1). 오른쪽 버튼과 함께 쓰지 않는다 */
  centerTitle?: boolean;
}

export default function ScreenHeader(props: ScreenHeaderProps) {
  const { title, count, onPressBack, renderRight, centerTitle = false } = props;

  return (
    <>
      <View className="border-b-[0.5px] border-divider bg-white">
        <View className="h-46 flex-row items-center" style={{ paddingLeft: 2, paddingRight: 12 }}>
          <TouchableOpacity onPress={onPressBack} activeOpacity={0.55} className="p-11">
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Path
                d="M15 5l-7 7 7 7"
                stroke="#0F0F0F"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>

          <Typography
            style={{
              fontSize: 16,
              fontWeight: "600",
              lineHeight: 16,
              letterSpacing: -0.3,
              textAlign: centerTitle ? "center" : "left",
              // 오른쪽 아이콘이 있는 화면(C4 · C5 · C7)은 시안이 뒤로 버튼과 제목 사이를 6 띄운다
              marginLeft: renderRight ? 6 : 0,
            }}
            className="min-w-0 flex-1 text-ink"
            numberOfLines={1}
          >
            {title ?? ""}
            {count !== undefined && (
              <Typography
                style={{ fontSize: 16, fontWeight: "600", lineHeight: 16, letterSpacing: -0.3 }}
                className="text-gray45"
              >{` ${count}`}</Typography>
            )}
          </Typography>

          {renderRight}
          {/* 뒤로 버튼(2 + 46)과 같은 폭을 오른쪽에도 둔다(36 + 12) */}
          {centerTitle && <View style={{ width: 36 }} />}
        </View>
      </View>
      <SuspensionBanner />
    </>
  );
}
