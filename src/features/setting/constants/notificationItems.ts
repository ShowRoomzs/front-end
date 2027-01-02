import { NotificationField, NotificationToggleKey } from "@/features/setting/types/notification";

/**
 * C15 알림 설정 4행 — 순서 · 글은 시안이자 서버 `NotificationToggle`과 같다.
 *
 * 모두 광고성 정보라 켜면 수신에 동의한 것으로 처리된다. 「혜택 · 이벤트」는 가입 시 [선택] 광고성 정보
 * 수신 동의와 같은 값이다.
 */
export const NOTIFICATION_ITEMS: Array<{
  key: NotificationToggleKey;
  field: NotificationField;
  label: string;
  description: string;
}> = [
  {
    key: "FOLLOW_GROUP_BUY",
    field: "followGroupBuyPushAgree",
    label: "팔로우 쇼룸 새 공구",
    description: "팔로우한 쇼룸에 새 공구가 열리면 알려드려요",
  },
  {
    key: "FOLLOW_POST",
    field: "followPostPushAgree",
    label: "팔로우 쇼룸 새 게시물",
    description: "같은 쇼룸 소식은 하루에 한 번 묶어서 보내드려요",
  },
  {
    key: "GROUP_BUY_ENDING",
    field: "groupBuyEndingPushAgree",
    label: "공구 마감 임박",
    description: "장바구니에 담거나 좋아요한 상품의 공구가 마감되기 하루 전에 알려드려요",
  },
  {
    key: "BENEFIT",
    field: "marketingAgree",
    label: "혜택 · 이벤트",
    description: "쇼룸즈의 혜택과 이벤트 소식을 받아요",
  },
];
