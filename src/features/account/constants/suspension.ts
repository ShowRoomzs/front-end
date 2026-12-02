/**
 * C20 계정 이용 정지 — 앱이 드는 고정 문구.
 *
 * 차단 안내 줄은 서버 409 메시지(`UserBlockedAction` 「이용 정지 중에는 {무엇을} 수 없어요.」)와 같은 말투다.
 */
export const SUSPENSION_SHEET_ID = "suspension-notice";
export const ACCOUNT_STATUS_QUERY_KEY = "accountStatus";

export const SUSPENSION_CANNOT = "상품 구매 · 상품 문의 · 팔로우 · 좋아요 · 게시물 신고";
export const SUSPENSION_CAN =
  "진행 중인 주문의 배송 조회 · 취소 · 구매확정 · 반품 · 교환, 1:1 문의, 회원 탈퇴";

export const SUSPENSION_BLOCKED = {
  LIKE: "이용 정지 중에는 좋아요를 누를 수 없어요",
  FOLLOW: "이용 정지 중에는 팔로우할 수 없어요",
  REPORT: "이용 정지 중에는 게시물을 신고할 수 없어요",
  PURCHASE: "이용 정지 중에는 구매할 수 없어요",
  INQUIRY: "이용 정지 중에는 문의할 수 없어요 · 목록은 볼 수 있어요",
  PROFILE: "이용 정지 중에는 닉네임 · 프로필 사진을 바꿀 수 없어요",
} as const;

export const SUSPENSION_ORDER_NOTE =
  "이미 결제한 주문은 이용 정지와 관계없이 배송 조회 · 취소 · 구매확정 · 반품 · 교환을 그대로 할 수 있어요.";

/** 1:1 문의 유형 「계정 이용 정지」 — 서버는 유형 ACCOUNT + `sanctionAppeal: true`로 받는다 */
export const SANCTION_APPEAL_TYPE = "ACCOUNT";
export const SANCTION_APPEAL_TYPE_LABEL = "계정 이용 정지";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 이벤트 시각(UTC · `…Z`) → 「2026-10-10 14:20」(KST). 시간대가 없으면 벽시계 그대로 */
export function formatSuspendedAt(value: string | null) {
  if (!value) {
    return null;
  }
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const epoch = Date.parse(value);

  if (!hasZone || Number.isNaN(epoch)) {
    return value.slice(0, 16).replace("T", " ");
  }
  return new Date(epoch + KST_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");
}

/**
 * 서버 시각 → 한국 날짜 「2026-10-17」. 기한 · 자동 해제도 UTC 순간(`…Z`)이라 한국 시각으로 옮긴 뒤 날짜를 뗀다
 * (한국 10-17 00:00 = `2026-10-16T15:00:00Z`). 시간대가 없으면 앞 10자리를 그대로 쓴다
 */
export function toKstDateKey(value: string) {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const epoch = Date.parse(value);

  if (!hasZone || Number.isNaN(epoch)) {
    return value.slice(0, 10);
  }
  return new Date(epoch + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * 이의 신청 기한 — 소비자 약관 제32조① 「통지받은 날부터 7일」(2026-11-29 변호사 검토본).
 *
 * 서버 `term.appealDeadlineAt`은 아직 옛 규칙(통지 + 3영업일, e316f423)으로 계산돼 그대로 쓰면 약관보다 이른 날짜가
 * 나간다. 그래서 정지 시각(= 앱 · 푸시 통지 시각)에서 앱이 직접 센다. 첫날은 세지 않는다(민법 제157조) —
 * 10-10 통지면 10-17까지. 서버가 7일 규칙으로 바뀌면 서버 값으로 되돌린다(백엔드 요청 2026-11-29 #1).
 */
export const SUSPENSION_APPEAL_DAYS = 7;

/** 정지(통지) 시각 → 이의 신청 기한 「10.17(토)」. 정지 시각이 없으면 null */
export function formatAppealDeadline(suspendedAt: string | null) {
  if (!suspendedAt) {
    return null;
  }
  const [year, month, day] = toKstDateKey(suspendedAt).split("-").map(Number);
  const deadline = new Date(Date.UTC(year, month - 1, day + SUSPENSION_APPEAL_DAYS));

  return formatShortDate(deadline.toISOString().slice(0, 10));
}

/** 서버 시각 → 「10.14(수)」(한국 날짜) */
export function formatShortDate(value: string | null) {
  if (!value) {
    return null;
  }
  const [year, month, day] = toKstDateKey(value).split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];

  return `${String(month).padStart(2, "0")}.${String(day).padStart(2, "0")}(${weekday})`;
}
