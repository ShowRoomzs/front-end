import { ReactNode } from "react";
import { View } from "react-native";

import HeaderActions from "@/common/components/HeaderActions/HeaderActions";
import Typography from "@/common/components/Typography/Typography";
import SuspensionBanner from "@/features/account/components/SuspensionBanner";

/**
 * 탭 화면 헤더 — 제목 + 우측 아이콘. C2 팔로잉 · C3 좋아요 · C 마이가 같은 규격을 쓴다
 * (C1 홈만 제목 대신 검색 필드가 들어가 별도 헤더를 쓴다).
 *
 * 세 탭의 제목 · 아이콘 높이가 어긋나지 않게 여백을 여기 한 곳에서 잡는다(12-05 통일). 위 5 · 아래 9 —
 * 위 여유가 2px뿐이면 장바구니 배지가 헤더 밖으로 나가 잘린다. 아이콘 25 + 14로 총 높이는 39다.
 */
interface ScreenHeaderBarProps {
  title: string;
  /** 비로그인 화면은 장바구니를 숨긴다 — 시안 C2 1c · C3 1b */
  showCart?: boolean;
  /** 우측 아이콘을 바꾼다 — 마이는 설정 · 장바구니. 없으면 검색 · 장바구니(HeaderActions) */
  right?: ReactNode;
}

export default function ScreenHeaderBar(props: ScreenHeaderBarProps) {
  const { title, showCart, right } = props;

  return (
    <>
      <View className="border-b-[0.5px] border-divider bg-white">
        <View className="flex-row items-center pb-9 pt-5" style={{ paddingHorizontal: 16 }}>
          <Typography
            style={{ fontSize: 18, fontWeight: "700", lineHeight: 18, letterSpacing: -0.5 }}
            className="text-ink"
          >
            {title}
          </Typography>
          <View className="flex-1" />
          {right ?? <HeaderActions showCart={showCart} />}
        </View>
      </View>
      {/* C20 1a — 정지 배너는 탭 헤더 바로 아래 */}
      <SuspensionBanner />
    </>
  );
}
