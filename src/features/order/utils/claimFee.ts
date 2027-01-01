import {
  ClaimDetailResponse,
  ClaimExchangePayment,
  ClaimFormResponse,
  ClaimType,
  CourierPayment,
} from "@/features/order/types/claim";

/**
 * 반품 · 교환 배송비 — 금액과 규칙은 **전부 서버 값**이다(back-end `ClaimFeePolicy`).
 *
 * 고정 금액 도입(2026-12-23) 뒤 결제한 주문은 반품 배송비(편도) · 교환 배송비(왕복)를 받고 회수는 사유와 상관없이
 * 착불이다. 그 전에 결제한 주문은 종전 규칙(고객 귀책 선불 · 교환은 재발송 편도)이 그대로 내려온다. 어느 쪽인지는
 * 주문 날짜가 아니라 서버의 `courierPayment`로 가른다 — 고객 귀책인데 착불(`COLLECT`)이면 고정 금액 주문이다.
 */

/** 신청 폼의 고객 귀책 배송비 — 합계가 요청의 `expectedFee`다(서버 계산과 다르면 409 `CLAIM_AMOUNT_CHANGED`) */
export interface ConsumerFee {
  /** [반품] 반품 배송비 — 고정 금액 도입 전 주문은 0 */
  returnFee: number;
  /** [반품] 최초 배송비 차감 — 무료배송으로 받은 주문만 */
  initialFee: number;
  total: number;
}

const NO_FEE: ConsumerFee = { returnFee: 0, initialFee: 0, total: 0 };

/**
 * 고객 귀책 배송비.
 *
 * 반품은 반품 배송비(수량과 무관) + 최초 배송비다. 최초 배송비는 일부 반품 규칙(1021 기-18)을 따른다 — 반품 뒤
 * **남는 상품액이 무료배송 기준 아래로 떨어질 때만** 빼고, 같은 주문에서 이미 뺐으면 다시 빼지 않는다. 판정
 * 재료(`deductionRule`)가 없으면(유료배송 주문) 서버 합계를 그대로 쓴다. 교환은 요청할 때 결제하는 금액 하나다.
 */
export function resolveConsumerFee(form: ClaimFormResponse | undefined, selectedAmount: number): ConsumerFee {
  if (!form) {
    return NO_FEE;
  }
  const { consumerFault, deductionRule: rule } = form.fees;

  if (form.type !== "RETURN") {
    return { ...NO_FEE, total: consumerFault };
  }
  const returnFee = form.fees.returnFee ?? 0;
  const initialFee = (() => {
    if (!rule) {
      return consumerFault - returnFee;
    }
    if (rule.alreadyDeducted) {
      return 0;
    }
    if (rule.freeShippingThreshold === null) {
      return rule.deductibleFee;
    }
    return rule.keptAmount - selectedAmount < rule.freeShippingThreshold ? rule.deductibleFee : 0;
  })();

  return { returnFee, initialFee, total: returnFee + initialFee };
}

/** 「받았던 택배사(CJ대한통운)」 — 송장 없이 배송완료된 주문은 이름이 없다 */
export function receivedCarrierLabel(label?: string | null) {
  return label ? `받았던 택배사(${label})` : "받았던 택배사";
}

/** 신청 정보의 「택배비」 줄 */
export function courierGuideLine(params: {
  type: ClaimType;
  payment: CourierPayment;
  /** 고객이 배송비를 내는가 — 브랜드 귀책이면 false */
  consumerPays: boolean;
}) {
  const { type, payment, consumerPays } = params;

  if (payment === "PREPAID") {
    return "선불로 보내주세요 · 반송 택배비는 택배사에 직접 결제해요";
  }
  if (!consumerPays) {
    return "착불로 보내주세요 · 택배비는 브랜드가 부담해요";
  }
  return type === "RETURN"
    ? "착불로 보내주세요 · 반품 배송비는 환불액에서 빼요"
    : "착불로 보내주세요 · 교환 배송비에 들어 있어요";
}

/** 교환 때 결제하는 배송비의 이름 — 고정 금액 주문은 왕복이라 「교환 배송비」, 그 전 주문은 재발송 편도다 */
export function exchangeFeeLabel(payment: CourierPayment) {
  return payment === "PREPAID" ? "재발송 배송비" : "교환 배송비";
}

/** 이 요청에서 고객이 배송비를 내는가 — 상세는 귀책을 따로 내리지 않아 서버가 내린 금액으로 본다 */
export function isConsumerPaying(detail: ClaimDetailResponse) {
  if (detail.type === "EXCHANGE") {
    return (detail.exchangePayment?.paidAmount ?? 0) > 0;
  }
  return (detail.refund?.returnFeeDeduction ?? 0) + (detail.refund?.returnDeduction ?? 0) > 0;
}

/**
 * 귀책 변경으로 **상품 환불과 따로** 돌려주는 돈. 서버 `refund.amount`에는 들어 있지 않다.
 *
 * 환급이 세워졌으면 그 금액(`refundSplit`)이 정답이다. 아직이면 선불 운임만 센다 — 검수 중 귀책 변경의 배송비 차감은
 * 환불액의 차감이 0이 되는 것으로 끝나, 환원액(`initialFeeRestored` · `returnFeeRestored`)을 또 더하면 두 번 세게 된다.
 */
export function resolveFreightRefund(detail: ClaimDetailResponse) {
  const { inspection } = detail;

  if (inspection?.state !== "FAULT_CHANGED") {
    return 0;
  }
  // 이의 인용 환불액에는 함께 돌려주는 배송비가 이미 들어 있다 — 또 더하면 두 번 센다
  if (typeof detail.refund?.disputeRefundAmount === "number") {
    return 0;
  }
  return inspection.refundSplit
    ? inspection.refundSplit.pgCancel + inspection.refundSplit.bankTransfer
    : inspection.freight.prepaidFreightRefund;
}

/** 반려 이의가 받아들여진 상품이 있는가 — 환불액이 따로 오면 그 값으로, 아니면 반려 기록이 남은 채 환불로 끝난 항목으로 안다 */
export function hasAcceptedDispute(detail: ClaimDetailResponse) {
  if (typeof detail.refund?.disputeRefundAmount === "number") {
    return true;
  }
  return detail.items.some(item => !!item.rejection && item.phase === "DONE");
}

/**
 * 교환 결제 정보 — 사유 번복 청구가 있으면 그 결제를, 없으면 요청 때 낸 배송비를 그린다. 번복 건은 불량으로 신청해
 * 요청 때 낸 돈이 0원이라, 그 값을 그리면 6,000원을 낸 뒤에도 「결제 금액 0원」이 된다.
 */
export function resolveExchangePayment(detail: ClaimDetailResponse): ClaimExchangePayment | null {
  const overturn = detail.inspection?.payment;

  if (!detail.exchangePayment || !overturn) {
    return detail.exchangePayment;
  }
  const isPaid = overturn.status === "PAID";

  return {
    reshipFee: overturn.total,
    paidAmount: isPaid ? overturn.total : 0,
    methodLabel: isPaid ? (detail.reshipFee?.methodLabel ?? "결제 완료") : "결제 전",
  };
}

/** 「반품 배송비 3,000원과 최초 배송비 3,000원」 — 0원인 항목은 뺀다 */
export function joinFees(
  parts: Array<{ label: string; amount: number }>,
  format: (amount: number) => string
) {
  return parts
    .filter(part => part.amount > 0)
    .map(part => `${part.label} ${format(part.amount)}`)
    .join("과 ");
}
