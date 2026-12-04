/**
 * 정책 영업일 · 일수 — back-end `GET /v1/common/policy-values`(인증 불필요 · 백엔드 58 6-1).
 * 화면에 숫자를 박지 않고 서버 설정을 그대로 쓴다. 설정이 없는 값은 null이다.
 */
export interface PolicyValues {
  /** 반품을 돌려받은 날(회수 배송완료) + N영업일 안에 검수 — 넘기면 반품은 자동 승인(2026-11-10 · 자동 입고 폐지) */
  claimInspectDueBusinessDays: number;
  /** 검수 승인 후 N영업일 안에 PG 환불 */
  claimRefundDueBusinessDays: number;
  /** 마지막 추적 이벤트 + N일이면 추적 정지 */
  trackingStallAlertDays: number;
  /** 추적 정지 + N일이면 소비자가 재발송 · 환불을 고를 수 있다 */
  stallConsumerChoiceDays: number;
  settlementReviewBusinessDays: number;
  settlementPayoutBusinessDays: number;
  adjustmentDeadlineBusinessDays: number;
  fixedFeePaymentBusinessDays: number | null;
  /** 정지 통지 + N영업일 이의 신청 기한 — 브랜드 · 인플루언서용. 소비자는 `userSanctionAppealDays` */
  sanctionAppealBusinessDays: number;
  sanctionAppealReviewBusinessDays: number | null;
  /** 취소 요청 + N영업일 안에 브랜드가 응답한다 — 자동 승인 없음, 넘기면 운영팀이 브랜드 확인 후 취소 */
  cancelRequestRespondBusinessDays: number;
  creatorAccountReviewBusinessDays: number | null;
  groupBuySuspensionAppealBusinessDays: number;
  /** 소비자 정지 이의 신청 기한 — 통지받은 날부터 N일(달력일 · 소비자 약관 제32조① · BE 5d6789ec) */
  userSanctionAppealDays?: number;
}
