import { Platform, TouchableOpacity, View } from "react-native";

import { BellIcon, CartIcon, SearchIcon } from "@/common/components/DsIcon/icons";
import { CountBadge } from "@/common/components/IconBadge/IconBadge";
import Typography from "@/common/components/Typography/Typography";
import SuspensionBanner from "@/features/account/components/SuspensionBanner";

/**
 * C1 홈 헤더 — 로고를 빼고 한 줄(38px 검색 필드 + 아이콘 2개)로 만들어 피드가 42px 더 보인다.
 * 브랜드 노출은 스플래시·마이 탭·앱 아이콘이 담당한다.
 *
 * 포인트 컬러는 여기서 장바구니 · 알림 배지에만 쓴다. 두 배지는 같은 규격(18 원 · 숫자)이다 —
 * 알림은 안 읽은 수 1~99, 100 이상 「99+」, 0이면 없음(디자인 시스템 배지).
 */
interface FeedHeaderProps {
  cartCount?: number;
  notificationCount?: number;
  onPressSearch: () => void;
  onPressNotification: () => void;
  onPressCart: () => void;
}

const ICON_HIT_SLOP_PADDING = 9;
/** 폰은 상태바가 위 여백이 된다. 웹은 상태바가 없어 검색창이 화면 끝에 붙으므로 아래 여백(12)과 같게 둔다 */
const HEADER_PADDING_TOP = Platform.OS === "web" ? 12 : 2;

export default function FeedHeader(props: FeedHeaderProps) {
  const { cartCount = 0, notificationCount = 0, onPressSearch, onPressNotification, onPressCart } = props;

  return (
    <>
      <View
        className="flex-row items-center border-b-[0.5px] border-divider bg-white pb-12"
        style={{ gap: 12, paddingHorizontal: 16, paddingTop: HEADER_PADDING_TOP }}
      >
        <TouchableOpacity
          onPress={onPressSearch}
          activeOpacity={0.55}
          className="h-38 flex-1 flex-row items-center rounded-base bg-fill px-12"
          style={{ gap: 8 }}
        >
          <SearchIcon size={16} />
          <Typography style={{ fontSize: 14, lineHeight: 14 }} className="text-gray55">
            쇼룸 이름 또는 아이디로 검색
          </Typography>
        </TouchableOpacity>

        <View className="flex-row" style={{ gap: 18 }}>
          <TouchableOpacity
            onPress={onPressNotification}
            activeOpacity={0.55}
            style={{ padding: ICON_HIT_SLOP_PADDING, margin: -ICON_HIT_SLOP_PADDING }}
          >
            <BellIcon size={25} />
            <CountBadge count={notificationCount} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onPressCart}
            activeOpacity={0.55}
            style={{ padding: ICON_HIT_SLOP_PADDING, margin: -ICON_HIT_SLOP_PADDING }}
          >
            <CartIcon size={25} />
            <CountBadge count={cartCount} />
          </TouchableOpacity>
        </View>
      </View>
      <SuspensionBanner />
    </>
  );
}
