import { PaymentWindow } from "@/features/order/types/payment";

/**
 * 서버의 평평한 결제창 재료 → 포트원 SDK의 결제수단별 중첩 옵션(`card` · `easyPay`).
 *
 * 앱(RN SDK `toPortOneRequest`)과 웹(브라우저 SDK `toBrowserRequest`)이 같은 값을 넣도록 한 곳에 둔다.
 *
 * - 카드사: `card.cardCompany`
 * - 할부: 서버 `cardInstallmentFixedMonth`가 오면 `card.installment.monthOption.fixedMonth`로 고정한다 —
 *   1이면 일시불만(할부 개월을 고를 수 없음 · KG이니시스 카드사 심사 중 · BE 5d6789ec 통합 요청 A2).
 *   null이면 넣지 않는다(구매자 선택). 할부를 열고 닫는 건 서버 설정(`PORTONE_CARD_INSTALLMENT_ENABLED`)이다
 * - 간편결제: `easyPay.easyPayProvider`
 */
export function toPortOneMethodOption(payment: PaymentWindow) {
  if (payment.payMethod === "CARD") {
    const fixedMonth = payment.cardInstallmentFixedMonth;
    const card = {
      ...(payment.cardCompany ? { cardCompany: payment.cardCompany } : {}),
      ...(fixedMonth != null ? { installment: { monthOption: { fixedMonth } } } : {}),
    };

    return Object.keys(card).length > 0 ? { card } : {};
  }
  if (payment.payMethod === "EASY_PAY" && payment.easyPayProvider) {
    return { easyPay: { easyPayProvider: payment.easyPayProvider } };
  }
  return {};
}
