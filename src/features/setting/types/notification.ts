/**
 * C15 알림 설정 — back-end `NotificationSettingResponse`.
 *
 * 끌 수 있는 것은 아래 네 가지 광고성 알림뿐이다. 주문·배송·문의 답변 같은 거래 알림은 서비스 이용에 필요한
 * 고지라 사용자가 끌 수 없고, 그래서 설정 화면에도 항목으로 두지 않는다.
 */
export interface NotificationSettings {
  /** 팔로우 쇼룸 새 공구 */
  followGroupBuyPushAgree: boolean;
  /** 팔로우 쇼룸 새 게시물 알림 */
  followPostPushAgree: boolean;
  /** 광고성 정보 수신 동의 — 가입 시 [선택] 동의와 같은 값 */
  marketingAgree: boolean;
  /** 공구 마감 임박 */
  groupBuyEndingPushAgree: boolean;
  /** 광고성 동의/철회를 마지막으로 바꾼 시각. 한 번도 바꾼 적 없으면 null */
  marketingAgreeChangedAt: string | null;
  /** 화면 순서대로의 4행 — 동의 일시(`agreedAt`)는 여기에만 있다 */
  toggles?: Array<NotificationToggle>;
}

/** back-end `NotificationToggle` */
export type NotificationToggleKey = "FOLLOW_GROUP_BUY" | "FOLLOW_POST" | "GROUP_BUY_ENDING" | "BENEFIT";

export interface NotificationToggle {
  key: NotificationToggleKey;
  label: string;
  description: string;
  enabled: boolean;
  /** 켜져 있을 때의 수신 동의 일시 — 꺼져 있거나 기록이 없으면 null */
  agreedAt: string | null;
}

/** 토글 하나가 PATCH로 보내는 값 이름 */
export type NotificationField =
  | "followGroupBuyPushAgree"
  | "followPostPushAgree"
  | "groupBuyEndingPushAgree"
  | "marketingAgree";

export type NotificationSettingsRequest = Partial<Pick<NotificationSettings, NotificationField>>;

/**
 * C15-2 회원정보 — 조회 전용(마스킹).
 *
 * 값을 직접 수정하는 폼이 아니라 **재인증으로 갱신**하는 구조다. 통신사 원장이 정본이라
 * 사용자 입력을 받으면 오히려 신뢰도가 떨어진다.
 */
export interface AccountInfo {
  /** 마스킹된 이름 — "김수*" */
  name: string;
  /** 마스킹된 생년월일 — "1998.04.**" */
  birthday: string;
  /** 마스킹된 휴대폰번호 — "010-****-1234" */
  phoneNumber: string;
  /** 미인증이면 null */
  identityVerifiedAt: string | null;
}
