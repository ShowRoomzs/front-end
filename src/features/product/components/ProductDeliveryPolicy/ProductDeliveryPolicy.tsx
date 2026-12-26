import { View } from "react-native";

import Typography from "@/common/components/Typography/Typography";
import { formatPrice } from "@/common/utils/formatPrice";
import { DeliveryInfo } from "@/features/product/types/product";

/**
 * 배송 / 교환 / 반품 안내 — 판매자 정보 탭의 두 번째 섹션.
 *
 * 표가 아니라 **제목 + 문장** 묶음이다. 배송비처럼 조건이 붙는 값은 한 칸에 넣으면 줄이 접혀
 * 읽기 어렵고, "3,000원(30,000원 이상 무료) · 제주 +3,000원"처럼 한 문장으로 읽히는 편이 낫다.
 *
 * 청약철회 제한 문구는 흰 블록으로 따로 뗐다 — 위의 네 줄은 이 상품의 조건이고, 이건 법으로
 * 정해진 고지라 출처가 다르다. 문구는 서버가 내린다(화장품과 그 밖의 품목이 다르다). 제한하지 않는
 * 상품이면 서버가 null을 내려 블록을 그리지 않는다 — 제한 없는 상품에 제한 고지를 달면 소비자가 반품을 포기한다.
 */
interface ProductDeliveryPolicyProps {
  delivery: DeliveryInfo | undefined;
}

export default function ProductDeliveryPolicy(props: ProductDeliveryPolicyProps) {
  const { delivery } = props;

  if (!delivery) {
    return null;
  }

  const shippingLine = [
    `택배 · 배송비 ${formatPrice(delivery.deliveryFee)}원`,
    delivery.freeShippingThreshold ? `${formatPrice(delivery.freeShippingThreshold)}원 이상 무료` : null,
    delivery.jejuSurcharge ? `제주 +${formatPrice(delivery.jejuSurcharge)}원` : null,
    delivery.remoteAreaSurcharge ? `도서산간 +${formatPrice(delivery.remoteAreaSurcharge)}원` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  /*
    발송기한 = 공구 마감 + N영업일(주말·공휴일 제외) — 결정 3·15. 결제 화면(C9)의 발송 예정일
    고지와 같은 표현을 쓴다.

    교환·반품은 **직접 발송**이다 — 배송 API가 추적 전용이라 수거 예약을 할 수 없다(서버 클레임
    설계서 0-3). 시안의 「문 앞 회수」는 이 결정 전 문구라 따르지 않는다.

    반품 · 교환 배송비는 모든 브랜드 같은 고정 금액이고 서버가 내린다(기준서 8-5). 회수는 사유와 상관없이
    받았던 택배사로 착불이다. 반품은 환불액에서 빼고(무료배송 주문은 최초 배송비도), 교환은 왕복분을 요청할 때
    결제한다. 제주 · 도서산간은 가는 길마다 추가 배송비가 붙는다.
  */
  const initialFeeLine =
    delivery.freeShippingThreshold && delivery.deliveryFee > 0
      ? `무료배송 주문은 최초 배송비 ${formatPrice(delivery.deliveryFee)}원도 차감(일부 반품은 남은 금액이 ` +
        `${formatPrice(delivery.freeShippingThreshold)}원 미만이 될 때)`
      : null;
  const surchargeLine =
    delivery.jejuSurcharge || delivery.remoteAreaSurcharge
      ? "제주 · 도서산간은 추가 배송비가 반품 1회 · 교환 2회 더해져요"
      : null;
  const returnFeeLine = [
    `단순 변심 · 주문 실수: 반품 ${formatPrice(delivery.returnFee)}원(환불액에서 차감)`,
    `교환 ${formatPrice(delivery.exchangeFee)}원(왕복 · 요청할 때 결제)`,
    initialFeeLine,
    surchargeLine,
  ]
    .filter(Boolean)
    .join(" · ");

  const policies = [
    { key: "배송", value: shippingLine },
    {
      key: "발송 예정",
      value: `공구 마감 후 ${delivery.shippingLeadDays}영업일 이내 발송 (주말·공휴일 제외)`,
    },
    { key: "교환 · 반품", value: "배송완료 후 7일 이내 주문 내역에서 신청 · 받았던 택배사로 착불 발송" },
    {
      key: "반품 · 교환 배송비",
      value: `${returnFeeLine} / 불량 · 오배송: 비용 없음`,
    },
    { key: "적용 기준", value: "결제 시점의 배송·반품 조건이 적용됩니다" },
  ];
  const withdrawalNotice = delivery.withdrawalRestrictionNotice;

  return (
    <View style={{ gap: 14 }}>
      {policies.map(policy => (
        <View key={policy.key}>
          <Typography style={{ fontSize: 12.5, fontWeight: "600", lineHeight: 17.5 }} className="text-ink">
            {policy.key}
          </Typography>
          <Typography style={{ fontSize: 12.5, lineHeight: 21.25, marginTop: 5 }} className="text-ink76">
            {policy.value}
          </Typography>
        </View>
      ))}

      {!!withdrawalNotice && (
        <View className="rounded-base bg-white p-12">
          <Typography style={{ fontSize: 11.5, lineHeight: 19.55 }} className="text-gray45">
            {withdrawalNotice}
          </Typography>
        </View>
      )}
    </View>
  );
}
