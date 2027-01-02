import { RouteProp, useFocusEffect, useRoute } from "@react-navigation/native";
import { useCallback, useMemo, useRef, useState } from "react";
import { Image, ScrollView, TouchableOpacity, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import DevMockSwitch from "@/common/components/DevMockSwitch/DevMockSwitch";
import LoadGate from "@/common/components/LoadGate/LoadGate";
import ScreenHeader from "@/common/components/ScreenHeader/ScreenHeader";
import Typography from "@/common/components/Typography/Typography";
import { queryClient } from "@/common/lib/queryClient";
import { useModal } from "@/common/providers/ModalProvider/context";
import { toast } from "@/common/providers/ToastProvider";
import { useCommonNavigation } from "@/common/router";
import { COMMON_ROUTES } from "@/common/router/routes";
import { CommonStackParamList } from "@/common/router/types";
import { successHaptic } from "@/common/utils/haptics";
import ClaimInspectionBlock, {
  DeadlinePausedNote,
  FeeLine,
  FeeTotalLine,
} from "@/features/order/components/ClaimInspectionBlock/ClaimInspectionBlock";
import {
  AmountRow,
  Band,
  BottomCta,
  BottomSafeSpacer,
  BulletNotes,
  CautionBox,
  InfoRow,
  OutlineAction,
  ProductBlock,
  SectionTitle,
  UnderlineLink,
} from "@/features/order/components/OrderParts/OrderParts";
import { ClaimDetailSkeleton } from "@/features/order/components/OrderSkeletons/OrderSkeletons";
import PaymentMethodPicker from "@/features/order/components/PaymentMethodPicker/PaymentMethodPicker";
import PortOnePaymentModal from "@/features/order/components/PortOnePaymentModal/PortOnePaymentModal";
import { ORDER_QUERY_KEY } from "@/features/order/constants/queryKey";
import { ClaimPaymentOutcome, useClaimPayment } from "@/features/order/hooks/useClaimPayment";
import { useGetJudgedDisputes } from "@/features/order/hooks/useGetJudgedDisputes";
import { useOrderNavigation } from "@/features/order/hooks/useOrderNavigation";
import { invalidateOrderQueries, useGetClaimDetail } from "@/features/order/hooks/useOrderQueries";
import {
  applyDevInspectionMock,
  DEV_INSPECTION_EXCHANGE_OPTIONS,
  DEV_INSPECTION_RETURN_OPTIONS,
  DevInspectionMock,
} from "@/features/order/services/claimInspectionDevMock";
import { claimService } from "@/features/order/services/claimService";
import {
  applyDevReshipMock,
  canApplyDevReshipMock,
  DEV_RESHIP_MOCK_OPTIONS,
  DevReshipMock,
} from "@/features/order/services/reshipFeeDevMock";
import {
  ClaimAction,
  ClaimDetailItem,
  ClaimDetailResponse,
  ClaimPaymentCompleteResponse,
  ClaimReshipFee,
  UserClaimPhase,
} from "@/features/order/types/claim";
import { MaskedAddress } from "@/features/order/types/order";
import {
  isPaymentSelectionComplete,
  PaymentMethods,
  PaymentSelection,
  paymentSelectionLabel,
  toSubmittedSelection,
} from "@/features/order/types/payment";
import {
  exchangeFeeLabel,
  hasAcceptedDispute,
  isConsumerPaying,
  joinFees,
  resolveExchangePayment,
  resolveFreightRefund,
} from "@/features/order/utils/claimFee";
import {
  formatDateTimeFull,
  formatDueDate,
  formatMonthDay,
  formatRequestedAt,
  resolveErrorMessage,
  RETURN_TO_MISSING,
  returnToLines,
  withOption,
  won,
} from "@/features/order/utils/orderFormat";

/**
 * C10-5 반품 · 교환 상세 — 진행 중 · 종결 · 검수 반려(재발송비 결제)를 한 화면이 상태별로 그린다.
 *
 * 구성: 신청 일시 + 주문번호 + [주문 상세] → 「반품 상품 N개」 → 유의 박스 → 상품마다(상태 줄 ·
 * 상품 · 버튼 · 반려 사유) → 상품 다시 받기 → 신청 정보 → 환불/결제 정보 → 안내.
 *
 * 한 요청(박스)에 상품이 여럿이면 **상품마다 상태가 갈린다**(일부 반려) — 상태 줄 · 버튼은 항목별이고
 * 서버가 라벨·문구·버튼을 내린다. 로즈는 고객이 해야 할 일이 있을 때만(송장 입력 · 재발송비 결제).
 *
 * 검수 반려는 상품이 브랜드에 도착한 뒤에만 일어난다. 반려 사유 블록은 사유 · 법적 근거 · 브랜드
 * 증빙 사진 · 브랜드 메시지를 보여주고(브랜드가 쓴 문장은 출처를 밝혀 따로 둔다), 다시 받으려면
 * 재발송 배송비를 결제하거나(전체 반려) 환불액에서 차감하거나(일부 반려) 교환 선결제분으로 충당한다.
 */
const PAYMENT_METHODS: PaymentMethods = {
  cardIssuers: ["SHINHAN", "SAMSUNG", "HYUNDAI", "KB", "LOTTE", "HANA", "BC", "NH", "WOORI"],
  easyPayProviders: ["KAKAOPAY", "NAVERPAY", "TOSSPAY"],
};

const REJECTED_PHASES: Array<UserClaimPhase> = [
  "REJECTED_WAITING",
  "REJECTED_PAY",
  "REJECTED_PREPARING",
  "REJECTED_RESHIPPING",
  "REJECTED_DONE",
  "REJECTED_DISPOSED",
];

/** 반려 이의를 걸 수 있는 단계(서버 `REJECT_HOLD`) — 여기서 연 문의만 이의로 접수된다 */
const DISPUTABLE_PHASES: Array<UserClaimPhase> = ["REJECTED_WAITING", "REJECTED_PAY"];

export default function ClaimDetailView() {
  const navigation = useCommonNavigation();
  const { params } = useRoute<RouteProp<CommonStackParamList, typeof COMMON_ROUTES.CLAIM_DETAIL>>();
  const { claimId } = params;
  const claimQuery = useGetClaimDetail(claimId);
  const { data: serverDetail, refetch } = claimQuery;
  // DEV 빌드에서만 — 재발송비 결제 상태를 덧씌워 확인한다(`reshipFeeDevMock`)
  const [devReshipMock, setDevReshipMock] = useState<DevReshipMock>("OFF");
  const [devPaidLabel, setDevPaidLabel] = useState<string | null>(null);
  // DEV 빌드에서만 — 검수 판정(사유 번복 · 귀책 변경 · 교환 번복 결제)을 덧씌워 확인한다(`claimInspectionDevMock`)
  const [devInspectionMock, setDevInspectionMock] = useState<DevInspectionMock>("OFF");
  const detail = useMemo(
    () =>
      serverDetail
        ? applyDevInspectionMock(
            applyDevReshipMock(serverDetail, devReshipMock, devPaidLabel),
            devInspectionMock
          )
        : serverDetail,
    [devInspectionMock, devPaidLabel, devReshipMock, serverDetail]
  );
  const isDevMocking = devReshipMock !== "OFF" || devInspectionMock !== "OFF";
  const detailRef = useRef(detail);

  detailRef.current = detail;
  const { show: showModal } = useModal();
  const { open } = useOrderNavigation();
  const [payment, setPayment] = useState<Partial<PaymentSelection>>({});
  const [isPaying, setIsPaying] = useState(false);

  /** 이의는 한 건에 한 번만(AH-34) — 판정이 끝난 요청의 [1:1 문의하기]는 일반 문의로 연다 */
  const disputableItems = useMemo(
    () => (detail?.items ?? []).filter(item => DISPUTABLE_PHASES.includes(item.phase)),
    [detail]
  );
  const { data: judgedDisputes, refetch: refetchJudgedDisputes } = useGetJudgedDisputes(disputableItems);

  // 송장 등록 · 배송지 변경 뒤 돌아오면 다시 읽는다
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch])
  );

  const handlePaymentOutcome = useCallback(
    (outcome: ClaimPaymentOutcome) => {
      if (outcome.type === "PAID") {
        successHaptic();
        toast.success(
          isOverturnPayableRef(detailRef.current)
            ? "결제가 완료되었어요. 새 상품을 보내드릴게요"
            : "결제가 완료되었어요. 반려 상품을 다시 보내드릴게요"
        );
        invalidateOrderQueries();
        return;
      }
      if (outcome.type === "CANCELLED") {
        showModal({
          title: "결제가 취소되었어요",
          message: "결제가 자동으로 취소되었어요. 결제 금액은 자동으로 환불돼요.",
          buttons: [{ label: "확인" }],
        });
        void refetch();
        return;
      }
      toast.show("결제가 완료되지 않았어요. 다시 시도해 주세요");
    },
    [refetch, showModal]
  );

  const claimPayment = useClaimPayment({ onOutcome: handlePaymentOutcome });

  const handlePressWithdraw = useCallback(
    (target: ClaimDetailItem) => {
      if (!detail) {
        return;
      }
      const isExchange = detail.type === "EXCHANGE";
      const paid = detail.exchangePayment?.paidAmount ?? 0;

      showModal({
        title: `${isExchange ? "교환" : "반품"} 요청을 철회할까요?`,
        message:
          isExchange && paid > 0
            ? `결제한 ${exchangeFeeLabel(detail.guide.courierPayment)} ${won(paid)}은\n결제 취소되고, 상품은 배송완료로 돌아가요.`
            : "철회하면 이 상품은 다시\n배송완료 상태로 돌아가요.",
        buttons: [
          { label: "닫기", variant: "outline" },
          {
            label: "철회하기",
            onPress: async () => {
              try {
                await claimService.withdraw(target.claimId);
                toast.success(isExchange ? "교환 요청을 철회했어요" : "반품 요청을 철회했어요");
                invalidateOrderQueries();
                navigation.replace(COMMON_ROUTES.ORDER_DETAIL, { orderId: detail.orderId });
              } catch (error) {
                toast.show(resolveErrorMessage(error, "요청을 철회하지 못했어요"));
                void refetch();
              }
            },
          },
        ],
      });
    },
    [detail, navigation, refetch, showModal]
  );

  const isOpeningInquiryRef = useRef(false);

  const handlePressInquiry = useCallback(
    async (item: ClaimDetailItem) => {
      if (!detail || isOpeningInquiryRef.current) {
        return;
      }
      const isDisputable = DISPUTABLE_PHASES.includes(item.phase);

      let judged = judgedDisputes;

      // 화면을 연 뒤 판정이 났을 수 있어 이의로 열기 직전에 다시 읽는다. 그래도 모르면 이의로 연다 — 처음 내는
      // 이의를 놓치는 쪽이 더 나쁘다
      if (isDisputable && !judged?.includes(item.claimId)) {
        isOpeningInquiryRef.current = true;
        judged = (await refetchJudgedDisputes()).data;
        isOpeningInquiryRef.current = false;
      }

      open(COMMON_ROUTES.INQUIRY_REGISTER, {
        orderId: detail.orderId,
        orderNumber: detail.orderNumber,
        // 반려 보류 중이면 이의 제기다 — 요청을 실어 보내야 서버가 이의로 묶고 결제 기한을 멈춘다
        disputeClaimId: isDisputable && !judged?.includes(item.claimId) ? item.claimId : undefined,
      });
    },
    [detail, judgedDisputes, open, refetchJudgedDisputes]
  );

  const handleItemAction = useCallback(
    (item: ClaimDetailItem, action: ClaimAction) => {
      if (!detail) {
        return;
      }
      switch (action.type) {
        case "WITHDRAW":
          handlePressWithdraw(item);
          return;
        case "REGISTER_COLLECTION_INVOICE":
          navigation.navigate(COMMON_ROUTES.CLAIM_INVOICE, { claimId: item.claimId });
          return;
        case "TRACK_COLLECTION":
          open(COMMON_ROUTES.COLLECTION_TRACKING, { claimId: item.claimId });
          return;
        case "TRACK_RESHIP":
          open(COMMON_ROUTES.DELIVERY_TRACKING, { reshipClaimId: item.claimId });
          return;
        case "INQUIRY":
          void handlePressInquiry(item);
      }
    },
    [detail, handlePressInquiry, handlePressWithdraw, navigation, open]
  );

  const handleChangeReshipAddress = useCallback(() => {
    if (!detail) {
      return;
    }
    navigation.navigate(COMMON_ROUTES.ADDRESS_SELECT, {
      onSelect: async address => {
        try {
          const updated = await claimService.changeReshipAddress(claimId, address.id);

          queryClient.setQueryData([ORDER_QUERY_KEY.CLAIM_DETAIL, claimId], updated);
          toast.success("교환받을 배송지를 변경했어요");
          return true;
        } catch (error) {
          toast.show(resolveErrorMessage(error, "배송지를 변경하지 못했어요"));
          void refetch();
          return true;
        }
      },
    });
  }, [claimId, detail, navigation, refetch]);

  const reshipFee = detail?.reshipFee;
  const overturnPayment = detail?.inspection?.payment;
  /** 교환 사유 번복 결제 — 결제 API는 반려 재발송비와 같다(서버 charge OVERTURN_RESHIP) */
  const isOverturnPayable = isOverturnPayableRef(detail);
  const isPayable = (!!reshipFee && isReshipPayable(reshipFee)) || isOverturnPayable;
  const payAmount = isOverturnPayable ? (overturnPayment?.total ?? 0) : reshipTotal(reshipFee);
  const canPay = isPayable && isPaymentSelectionComplete(payment);

  const handlePressPay = useCallback(async () => {
    if (!canPay || isPaying) {
      return;
    }
    if (isDevMocking) {
      // 목업 청구는 서버에 없어 결제창을 열 수 없다 — 결제창이 돌려줄 결과를 골라 후속 처리를 본다
      showModal({
        title: "DEV 목업 결제",
        message: `${paymentSelectionLabel(payment)} · ${won(payAmount)}
결제창 결과를 골라 주세요.`,
        buttons: [
          {
            label: "성공",
            onPress: () => {
              if (devInspectionMock === "EXCHANGE_OVERTURNED") {
                setDevInspectionMock("EXCHANGE_OVERTURNED_PAID");
                handlePaymentOutcome({ type: "PAID", result: {} as ClaimPaymentCompleteResponse });
                return;
              }
              setDevPaidLabel(paymentSelectionLabel(payment));
              setDevReshipMock("PAID");
              handlePaymentOutcome({ type: "PAID", result: {} as ClaimPaymentCompleteResponse });
            },
          },
          { label: "실패", variant: "outline", onPress: () => handlePaymentOutcome({ type: "NOT_PAID" }) },
          {
            label: "자동 취소",
            variant: "outline",
            onPress: () => handlePaymentOutcome({ type: "CANCELLED", requestExpired: false }),
          },
        ],
      });
      return;
    }
    setIsPaying(true);
    try {
      const paymentWindow = await claimService.payReshipFee(claimId, {
        ...toSubmittedSelection(payment),
        expectedAmount: payAmount || undefined,
      });

      claimPayment.openPaymentWindow(paymentWindow);
    } catch (error) {
      toast.show(resolveErrorMessage(error, "결제를 시작하지 못했어요. 잠시 후 다시 시도해 주세요"));
      void refetch();
    } finally {
      setIsPaying(false);
    }
  }, [
    canPay,
    claimId,
    claimPayment,
    devInspectionMock,
    handlePaymentOutcome,
    isDevMocking,
    isPaying,
    payAmount,
    payment,
    refetch,
    showModal,
  ]);

  /** 계좌 송금 안내 [1:1 문의] — 환급 건 id를 실어 「취소/교환/반품」 문의로 연다(서버가 계좌 접수와 묶는다) */
  const handlePressBankInquiry = useCallback(
    (refundTaskId: number | null) => {
      if (!detail) {
        return;
      }
      open(COMMON_ROUTES.INQUIRY_REGISTER, {
        orderId: detail.orderId,
        orderNumber: detail.orderNumber,
        refundTaskId: refundTaskId ?? undefined,
      });
    },
    [detail, open]
  );

  if (!detail) {
    return (
      <View className="flex-1 bg-white">
        <ScreenHeader title="반품 · 교환 상세" onPressBack={navigation.goBack} />
        <LoadGate key="gate" query={claimQuery} skeleton={<ClaimDetailSkeleton />} />
      </View>
    );
  }

  const isExchange = detail.type === "EXCHANGE";
  const kw = isExchange ? "교환" : "반품";
  const exchangePayment = resolveExchangePayment(detail);
  // 반려되면 검수가 끝난 것이라 완료 일시가 오지 않는다 — 반려 시각을 그 자리에 적어 끝났음을 알린다
  const focused = detail.items.find(item => item.focused) ?? detail.items[0];
  const rejectedAt =
    focused && REJECTED_PHASES.includes(focused.phase) ? focused.rejection?.rejectedAt : undefined;
  const rejectedLine = rejectedAt ? `반려 · ${formatDateTimeFull(rejectedAt)}` : null;
  // 일부 반려는 상품을 다 적은 뒤 반려 사유를 둔다(시안 C10-5 1b) — 반려가 여럿이면 어느 상품의 사유인지
  // 알 수 없게 되므로 각 상품 아래에 그대로 둔다
  const rejectedItems = detail.items.filter(item => !!item.rejection);
  const singleRejected = rejectedItems.length === 1 ? rejectedItems[0] : null;
  const completedLine = detail.completedAt ? formatDateTimeFull(detail.completedAt) : rejectedLine;

  return (
    <View className="flex-1 bg-white">
      <ScreenHeader title={`${kw} 상세`} onPressBack={navigation.goBack} />

      <LoadGate key="gate" query={claimQuery} skeleton={<ClaimDetailSkeleton />}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <View className="flex-row items-end px-14" style={{ paddingTop: 22, paddingBottom: 18, gap: 12 }}>
            <View className="min-w-0 flex-1">
              <Typography
                style={{ fontSize: 19, fontWeight: "700", lineHeight: 24.7, letterSpacing: -0.4 }}
                className="text-ink"
              >
                {formatRequestedAt(detail.requestedAt)}
              </Typography>
              <Typography style={{ fontSize: 12.5, lineHeight: 17.5, marginTop: 7 }} className="text-gray45">
                주문번호 {detail.orderNumber}
              </Typography>
            </View>
            <UnderlineLink
              label="주문 상세"
              onPress={() => open(COMMON_ROUTES.ORDER_DETAIL, { orderId: detail.orderId })}
            />
          </View>
          <Band />

          <SectionTitle title={`${kw} 상품`} count={`${detail.items.length}개`} />

          {detail.guide.visible && <GuideBox detail={detail} />}

          {detail.items.map((item, ix) => (
            <ClaimItemBlock
              key={item.claimId}
              item={item}
              isExchange={isExchange}
              showDivider={ix > 0}
              isRejectionBelow={!!singleRejected}
              isDisputeJudged={
                DISPUTABLE_PHASES.includes(item.phase) && !!judgedDisputes?.includes(item.claimId)
              }
              onPressAction={action => handleItemAction(item, action)}
            />
          ))}
          {!!singleRejected && <RejectionBlock item={singleRejected} />}

          {canApplyDevReshipMock(serverDetail) && (
            <DevReshipSwitch
              current={devReshipMock}
              onPick={mock => {
                setDevReshipMock(mock);
                setPayment({});
              }}
            />
          )}
          <DevMockSwitch
            label="DEV 검수 판정"
            options={isExchange ? DEV_INSPECTION_EXCHANGE_OPTIONS : DEV_INSPECTION_RETURN_OPTIONS}
            current={
              devInspectionMock === "EXCHANGE_OVERTURNED_PAID" ? "EXCHANGE_OVERTURNED" : devInspectionMock
            }
            onPick={mock => {
              setDevInspectionMock(mock);
              setPayment({});
            }}
          />

          {!!detail.inspection && (
            <ClaimInspectionBlock
              detail={detail}
              inspection={detail.inspection}
              brandName={focused?.brandName ?? ""}
            />
          )}
          {isOverturnPayable && (
            <PaymentMethodPicker
              sheetId="claim-overturn-card-issuer"
              methods={PAYMENT_METHODS}
              value={payment}
              onChange={setPayment}
              issuerSheet="grid"
              easyPayLabelSize={14.5}
            />
          )}

          {/*
          교환 사유 번복 청구(OVERTURN_RESHIP)는 서버가 `reshipFee`로도 함께 내린다 — 결제 블록은 위 검수 판정이
          맡으므로 「상품 다시 받기」를 또 그리지 않는다(결제 수단 선택이 두 번 생긴다)
        */}
          {/* CANCELLED(결제 취소 · 소멸)는 청구가 없어졌다 — 시안에 그릴 문구가 없어 블록을 두지 않는다 */}
          {!!reshipFee &&
            reshipFee.state !== "WAITING" &&
            reshipFee.state !== "CANCELLED" &&
            !detail.inspection?.payment && (
              <ReshipFeeBlock
                reshipFee={reshipFee}
                kw={kw}
                items={detail.items}
                payment={payment}
                onChangePayment={setPayment}
              />
            )}

          <Band marginTop={20} />
          <SectionTitle title={`${kw} 신청 정보`} style={{ paddingBottom: 8 }} />
          <View className="px-14">
            <InfoRow label="신청 일시" value={formatDateTimeFull(detail.requestedAt)} />
            <InfoRow
              label="완료 일시"
              value={completedLine ?? `${isExchange ? "새 상품 도착" : "검수"} 후 표시돼요`}
              valueColor={completedLine ? "#0F0F0F" : "#9E9E9E"}
            />
            {!!purchaseConfirmLine(detail) && (
              <InfoRow
                label="구매확정"
                value={purchaseConfirmLine(detail) as string}
                // 반품이 끝나 구매확정이 해당 없으면 회색(시안 C10-5 1b)
                // 검수 판정이 바뀐 반품 완료는 잉크로 둔다(사유 번복 · 귀책 변경)
                valueColor={
                  purchaseConfirmLine(detail) === RETURN_DONE_CONFIRM_LINE && !detail.inspection
                    ? "#9E9E9E"
                    : undefined
                }
              />
            )}
            <InfoRow label={`${kw} 사유`} value={detail.info.reasonLabel} />
            <InfoRow label={`${kw} 방법`} value={detail.info.methodLabel} />
            <InfoRow
              label="회수 송장"
              value={
                detail.info.collectionInvoice
                  ? `${detail.info.collectionInvoice.carrierLabel} ${detail.info.collectionInvoice.trackingNumber}`
                  : `미등록 · ${formatDueDate(detail.info.invoiceDueDate)}까지 등록해 주세요`
              }
              valueColor={detail.info.collectionInvoice ? "#0F0F0F" : "#CF3D61"}
            />
            {!!detail.info.reshipInvoice && (
              <InfoRow
                label="재발송 송장"
                value={`${detail.info.reshipInvoice.carrierLabel} ${detail.info.reshipInvoice.trackingNumber}`}
              />
            )}
            {!isExchange && !!detail.info.pickupFrom && (
              <InfoRow label="반품 수거지" value={maskedLines(detail.info.pickupFrom)} />
            )}
            <InfoRow
              label={`${kw} 도착지`}
              value={(() => {
                const lines = returnToLines(detail.info.returnTo, " / ");

                return lines.isEmpty
                  ? RETURN_TO_MISSING
                  : [lines.head, lines.address].filter(Boolean).join("\n");
              })()}
            />
            {isExchange && !!detail.info.reshipTo && (
              <InfoRow label="교환받을 배송지" value={maskedLines(detail.info.reshipTo)}>
                {detail.info.reshipAddressChangeable && (
                  <View className="flex-row" style={{ marginTop: 8, marginBottom: 4 }}>
                    <UnderlineLink label="배송지 변경" onPress={handleChangeReshipAddress} />
                  </View>
                )}
              </InfoRow>
            )}
          </View>

          <Band marginTop={14} />
          {!!detail.refund && <RefundSection detail={detail} onPressBankInquiry={handlePressBankInquiry} />}
          {!!detail.refund && !!exchangePayment && <Band />}
          {(!detail.refund || isExchange) && !!exchangePayment && (
            <>
              <SectionTitle title="결제 정보" />
              <View className="px-14 pt-14">
                <AmountRow
                  even
                  label={exchangeFeeLabel(detail.guide.courierPayment)}
                  value={won(exchangePayment.reshipFee)}
                  labelColor="#3C3C3C"
                  fontSize={13.5}
                />
              </View>
              <View
                className="mx-14 flex-row items-baseline justify-between border-t-[0.5px] border-dividerProduct"
                style={{ marginTop: 12, paddingTop: 12, gap: 12 }}
              >
                <Typography style={{ fontSize: 14, fontWeight: "600", lineHeight: 14 }} className="text-ink">
                  결제 금액
                </Typography>
                <Typography
                  style={{ fontSize: 17, fontWeight: "700", lineHeight: 17, letterSpacing: -0.4 }}
                  className="text-ink"
                >
                  {won(exchangePayment.paidAmount)}
                </Typography>
              </View>
              <View className="px-14 pt-9">
                <AmountRow
                  even
                  label="결제 수단"
                  value={exchangePayment.methodLabel}
                  fontSize={12.5}
                  valueColor="#3C3C3C"
                />
              </View>
              <BulletNotes
                style={{ paddingHorizontal: 14, paddingTop: 18, paddingBottom: 26 }}
                notes={exchangeNotes(detail)}
              />
            </>
          )}
          {!detail.refund && !detail.exchangePayment && <View className="h-26" />}
          {!isPayable && <BottomSafeSpacer />}
        </ScrollView>
      </LoadGate>

      {isPayable && (
        <BottomCta
          labelSize={15}
          label={
            canPay
              ? `${won(payAmount)} ${isOverturnPayable ? "결제" : "결제하고 다시 받기"}`
              : "결제 수단을 선택해 주세요"
          }
          enabled={!!canPay}
          loading={isPaying || claimPayment.isConfirming}
          onPress={handlePressPay}
        />
      )}

      <PortOnePaymentModal
        payment={claimPayment.paymentWindow}
        onComplete={paymentId => void claimPayment.confirm(paymentId)}
        onClose={paymentId => void claimPayment.confirm(paymentId)}
        onError={() => {
          claimPayment.openPaymentWindow(null);
          toast.show("결제창을 열지 못했어요. 다시 시도해 주세요");
        }}
      />
    </View>
  );
}

/** 마스킹된 주소 두 줄 — 「김수* / 010-****-5678」 + 주소 */
function maskedLines(address: MaskedAddress) {
  return `${address.recipientName} / ${address.phoneNumber}\n${address.address}${
    address.detailAddress ? ` ${address.detailAddress}` : ""
  }`;
}

/**
 * 구매확정 줄 — 반품·교환을 요청하면 그 항목의 구매확정 타이머가 멈춘다(결정 7).
 * 교환 완료면 7일이 새로 시작하고, 반품 완료면 해당 없다. 거절된 요청은 보류를 풀므로(서버 2026-10-05)
 * 반려 단계에서는 줄을 그리지 않는다 — 「일시 정지」라고 쓰면 거짓이 된다.
 */
const RETURN_DONE_CONFIRM_LINE = "반품 완료 · 해당 없음";

function purchaseConfirmLine(detail: ClaimDetailResponse): string | null {
  const focused = detail.items.find(item => item.focused) ?? detail.items[0];

  if (!focused || focused.phase === "CANCELLED" || REJECTED_PHASES.includes(focused.phase)) {
    return null;
  }
  const kw = detail.type === "EXCHANGE" ? "교환" : "반품";

  if (focused.phase === "DONE") {
    return detail.type === "EXCHANGE" ? "교환 완료일부터 7일 새로 시작" : RETURN_DONE_CONFIRM_LINE;
  }
  return `${kw} 처리 중 · 구매확정 일시 정지`;
}

function GuideBox(props: { detail: ClaimDetailResponse }) {
  const { detail } = props;
  const isCollect = detail.guide.courierPayment === "COLLECT";
  // 고정 금액 주문은 고객 귀책도 착불이다 — 배송비를 이미 냈거나 환불액에서 빼므로 「브랜드 부담」이라고 적지 않는다
  const collectNote = isConsumerPaying(detail)
    ? " 택배사에 따로 내는 돈은 없어요."
    : " 택배비는 브랜드가 부담해요.";
  const line = (before: string, strong: string, after: string) => (
    <Typography style={{ fontSize: 12.5, lineHeight: 20.6 }} className="text-ink76">
      {before}
      <Typography style={{ fontSize: 12.5, fontWeight: "600", lineHeight: 20.6 }} className="text-ink76">
        {strong}
      </Typography>
      {after}
    </Typography>
  );

  const lines =
    detail.type === "EXCHANGE"
      ? [
          line(
            isCollect ? "받았던 택배사에 " : "가까운 택배사에 ",
            isCollect ? "착불로 접수" : "선불로 접수",
            `한 뒤 회수 송장을 등록해 주세요.${
              isCollect ? collectNote : " 반송 택배비는 택배사에 직접 결제해요."
            }`
          ),
          "상품이 도착해 검수를 마치면 새 상품이 출발해요.",
          "이 상품만 한 박스에 포장해 주세요. 다른 반품·교환 상품은 함께 넣지 마세요.",
        ]
      : [
          isCollect
            ? line("받았던 택배사에 ", "착불로 접수", `한 뒤 회수 송장을 등록해 주세요.${collectNote}`)
            : line(
                "가까운 택배사에 접수한 뒤 ",
                "회수 송장을 등록",
                "해 주세요. 등록해야 회수 상황이 추적돼요."
              ),
          "이 상품만 한 박스에 포장해 주세요. 다른 반품·교환 상품은 함께 넣지 마세요.",
          "브랜드가 받아 검수를 마치면 환불되고, 알림으로 알려드려요.",
        ];

  return <CautionBox style={{ marginTop: 14 }} lines={lines} />;
}

function ClaimItemBlock(props: {
  item: ClaimDetailItem;
  isExchange: boolean;
  showDivider: boolean;
  isDisputeJudged: boolean;
  /** 반려 사유를 상품 목록 아래에 따로 그린다 */
  isRejectionBelow: boolean;
  onPressAction: (action: ClaimAction) => void;
}) {
  const { item, isExchange, showDivider, isDisputeJudged, isRejectionBelow, onPressAction } = props;

  return (
    <View>
      {showDivider && (
        <View className="mx-14 border-t-[0.5px] border-dividerProduct" style={{ marginTop: 18 }} />
      )}
      <View className="flex-row items-center px-14 pt-16" style={{ gap: 6 }}>
        <Typography style={{ fontSize: 12.5, fontWeight: "600", lineHeight: 16.25 }} className="text-ink">
          {item.statusLabel}
        </Typography>
        {!!item.statusSub && (
          <Typography
            style={{ fontSize: 12.5, fontWeight: "600", lineHeight: 16.25 }}
            className={`min-w-0 flex-1 ${item.statusSubTone === "ACTIVE" ? "text-roseText" : "text-gray45"}`}
          >
            {item.statusSub}
          </Typography>
        )}
      </View>
      <View className="px-14 pt-12">
        <ProductBlock
          thumbnailUrl={item.thumbnailUrl}
          brand={item.brandName}
          name={item.productName}
          meta={withOption(item.optionName, `${item.quantity}개`, " / ")}
          newMeta={
            isExchange && item.exchangeOptionName ? `${item.exchangeOptionName} / ${item.quantity}개` : null
          }
          price={won(item.amount)}
        />
      </View>
      {item.actions.length > 0 && (
        <View className="flex-row px-14 pt-14" style={{ gap: 7 }}>
          {item.actions.map(action => (
            <OutlineAction
              key={action.type}
              label={action.label}
              height={44}
              fontSize={13}
              onPress={() => onPressAction(action)}
            />
          ))}
        </View>
      )}
      {isDisputeJudged && (
        <Typography style={{ fontSize: 12.5, lineHeight: 20, marginTop: 10 }} className="px-14 text-gray45">
          이의는 한 건에 한 번만 낼 수 있어요. 더 궁금한 점은 1:1 문의로 보내 주세요.
        </Typography>
      )}
      {!!item.rejection && !isRejectionBelow && <RejectionBlock item={item} />}
    </View>
  );
}

/** 반려 사유 — 사유 · 법적 근거 · 브랜드 증빙 사진 · 브랜드 메시지(출처를 밝혀 본문과 분리) */
function RejectionBlock(props: { item: ClaimDetailItem }) {
  const { item } = props;
  const rejection = item.rejection!;

  return (
    <View className="mx-14 rounded-base bg-band p-14" style={{ marginTop: 16 }}>
      <Typography style={{ fontSize: 13, fontWeight: "600", lineHeight: 13 }} className="text-ink">
        반려 사유
      </Typography>
      <Typography
        style={{ fontSize: 13.5, fontWeight: "600", lineHeight: 20.9, marginTop: 9 }}
        className="text-ink"
      >
        {rejection.reasonLabel}
      </Typography>
      {!!rejection.legalNote && (
        <Typography style={{ fontSize: 12.5, lineHeight: 20, marginTop: 4 }} className="text-gray45">
          {rejection.legalNote}
        </Typography>
      )}
      {rejection.evidenceImageUrls.length > 0 && (
        <>
          <View className="flex-row flex-wrap" style={{ marginTop: 12, gap: 8 }}>
            {rejection.evidenceImageUrls.map(url => (
              <Image key={url} source={{ uri: url }} style={{ width: 64, height: 64, borderRadius: 4 }} />
            ))}
          </View>
          <Typography style={{ fontSize: 11.5, lineHeight: 17.25, marginTop: 7 }} className="text-gray45">
            브랜드가 입고 검수 때 촬영한 사진이에요
          </Typography>
        </>
      )}
      {!!rejection.sellerMessage && (
        <View
          className="rounded-base bg-white"
          style={{ marginTop: 12, paddingVertical: 11, paddingHorizontal: 12 }}
        >
          <Typography style={{ fontSize: 12, fontWeight: "600", lineHeight: 12 }} className="text-ink76">
            {item.brandName}의 메시지
          </Typography>
          <Typography style={{ fontSize: 12.5, lineHeight: 20.6, marginTop: 7 }} className="text-ink76">
            {rejection.sellerMessage}
          </Typography>
        </View>
      )}
    </View>
  );
}

/**
 * 재발송비를 결제받을 수 있는가 — 브랜드 부담(0원)은 서버가 `WAIVED`로 내리지만(백엔드 58 3-1), 기본 배송비가
 * 0원인 `PAYABLE`도 결제할 것이 없으므로 막는다.
 */
function isReshipPayable(reshipFee: ClaimReshipFee) {
  return reshipFee.state === "PAYABLE" && reshipTotal(reshipFee) > 0;
}

/**
 * 다시 받는 데 낼 금액 — 서버 `amount`가 재발송 배송비 + (착불로 보냈다가 반려되면) 착불 운임의 합계다.
 * 결제 요청의 `expectedAmount`도 이 값이어야 한다(다르면 409).
 */
function reshipTotal(reshipFee: ClaimReshipFee | null | undefined) {
  return reshipFee?.amount ?? 0;
}

/** 합계에서 착불 운임을 뺀 재발송 배송비 — 옛 응답(`reshipFee` 없음)이면 합계에서 착불 운임을 뺀다 */
function reshipOnly(reshipFee: ClaimReshipFee) {
  return reshipFee.reshipFee ?? Math.max(0, reshipTotal(reshipFee) - (reshipFee.collectFreight ?? 0));
}

/** 교환 사유 번복으로 결제가 남았는가 */
function isOverturnPayableRef(detail: ClaimDetailResponse | undefined) {
  const payment = detail?.inspection?.payment;

  return (
    detail?.inspection?.state === "OVERTURN_PAYMENT_PENDING" &&
    payment?.status === "PENDING" &&
    payment.total > 0
  );
}

/**
 * 결제 기한이 지난 재발송비(서버 `overdue`) — 기한이 지나도 결제는 된다. 문구는 백엔드 46 수정계획 7-3의
 * 제안(기획 기본값)이다: 고지 전 · 보관 중은 기한 경과 안내, 보관 기한까지 지나면 고객센터 안내.
 */
function OverdueNotice(props: { dueDate: string | null; expired: boolean }) {
  if (props.expired) {
    return (
      <Typography style={{ fontSize: 12.5, lineHeight: 20.6 }} className="px-14 pt-8 text-ink76">
        보관 기한이 지났어요. 고객센터로 문의해 주세요.
      </Typography>
    );
  }
  return (
    <Typography style={{ fontSize: 12.5, lineHeight: 20.6 }} className="px-14 pt-8 text-ink76">
      <Typography style={{ fontSize: 12.5, fontWeight: "600", lineHeight: 20.6 }} className="text-roseText">
        결제 기한{props.dueDate ? `(${formatMonthDay(props.dueDate)})` : ""}이 지났어요.
      </Typography>{" "}
      결제하면 반려 상품을 다시 보내드려요.
    </Typography>
  );
}

/** 「상품 다시 받기」 — 결제 필요 · 차감 · 충당 · 결제 완료 · 0원(브랜드 부담 포함) */
function ReshipFeeBlock(props: {
  reshipFee: ClaimReshipFee;
  kw: string;
  items: Array<ClaimDetailItem>;
  payment: Partial<PaymentSelection>;
  onChangePayment: (next: Partial<PaymentSelection>) => void;
}) {
  const { reshipFee, kw, items, payment, onChangePayment } = props;
  const amount = won(reshipOnly(reshipFee));
  const collect = reshipFee.collectFreight ?? 0;
  const storagePhase = reshipFee.storage?.phase;
  // 보관 기한 줄 — 기한 전에는 결제 기한이 곧 보관 기한이고, 기한이 지나면 서버가 정한 보관 기한(보관 중일 때만)
  const overdueStorageDue = storagePhase === "STORING" ? reshipFee.storage?.storageDueAt : null;
  const activeStorageDue = reshipFee.overdue
    ? overdueStorageDue
    : (reshipFee.storage?.storageDueAt ?? reshipFee.dueDate);
  // 이의를 확인하는 동안에는 보관 기한도 함께 멈춘다 — 지난 날짜를 적지 않는다
  const storageDue = reshipFee.deadlinePaused ? null : activeStorageDue;
  const showDueDate = !!reshipFee.dueDate && !reshipFee.deadlinePaused;
  // 승인된 상품이 하나뿐이면 어느 환불액에서 빼는지 상품명으로 짚어준다 — 여럿이면 일반 문장
  const approvedItems = items.filter(
    item => item.phase !== "CANCELLED" && !REJECTED_PHASES.includes(item.phase)
  );
  const deductedSub =
    approvedItems.length === 1
      ? `반품이 승인된 ${approvedItems[0].productName} 환불액에서 차감돼요. 추가 결제는 없어요.`
      : "반품이 승인된 상품의 환불액에서 차감돼요. 추가 결제는 없어요.";

  const confirmBox = (title: string, sub: string) => (
    <View
      className="mx-14 flex-row items-start rounded-base border-[1px] border-borderButton px-14 py-13"
      style={{ marginTop: 10, gap: 10 }}
    >
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" style={{ marginTop: 1 }}>
        <Path
          d="M4.5 12.5l5 5 10-11"
          stroke="#3C3C3C"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <View className="min-w-0 flex-1">
        <Typography style={{ fontSize: 13.5, fontWeight: "600", lineHeight: 20.25 }} className="text-ink">
          {title}
        </Typography>
        <Typography style={{ fontSize: 12.5, lineHeight: 20, marginTop: 4 }} className="text-gray45">
          {sub}
        </Typography>
      </View>
    </View>
  );

  return (
    <View>
      <SectionTitle title="상품 다시 받기" />
      {isReshipPayable(reshipFee) && (
        <>
          {reshipFee.overdue ? (
            <OverdueNotice dueDate={reshipFee.dueDate} expired={storagePhase === "EXPIRED"} />
          ) : (
            <Typography style={{ fontSize: 12.5, lineHeight: 20.6 }} className="px-14 pt-8 text-ink76">
              {collect > 0 && kw === "교환"
                ? "불량 · 오배송으로 신청해 착불로 보내셨기 때문에, "
                : `${kw}이 반려된 상품을 다시 보내드려요. `}
              {showDueDate && (
                <Typography
                  style={{ fontSize: 12.5, fontWeight: "600", lineHeight: 20.6 }}
                  className="text-ink76"
                >
                  {formatDueDate(reshipFee.dueDate)}까지
                </Typography>
              )}
              {showDueDate ? " " : ""}
              {collect > 0 && kw === "교환"
                ? "재발송 배송비와 브랜드가 낸 착불 운임을 결제해 주세요. 결제하면 받으신 상품을 다시 보내드려요."
                : `${collect > 0 ? "재발송 배송비와 착불 운임을" : "재발송 배송비를"} 결제해 주세요.`}
            </Typography>
          )}
          {reshipFee.deadlinePaused && <DeadlinePausedNote />}
          {collect > 0 ? (
            // 착불로 보냈다가 반려 — 브랜드가 낸 회수 운임을 함께 낸다(1021 기-93 · 검수 반려 왕복 = 소비자 부담)
            <>
              <FeeLine label="재발송 배송비" value={amount} />
              <FeeLine label="착불 운임 (브랜드가 낸 회수 운임)" value={won(collect)} />
              <FeeTotalLine value={won(reshipTotal(reshipFee))} />
            </>
          ) : (
            <View className="flex-row items-baseline justify-between px-14 pt-12" style={{ gap: 12 }}>
              <Typography style={{ fontSize: 13.5, lineHeight: 18.9 }} className="text-ink76">
                재발송 배송비
              </Typography>
              <Typography style={{ fontSize: 15, fontWeight: "700", lineHeight: 21 }} className="text-ink">
                {amount}
              </Typography>
            </View>
          )}
          <PaymentMethodPicker
            sheetId="claim-reship-card-issuer"
            methods={PAYMENT_METHODS}
            value={payment}
            onChange={onChangePayment}
            issuerSheet="grid"
            easyPayLabelSize={14.5}
          />
          {!!storageDue && (
            <Typography style={{ fontSize: 11.5, lineHeight: 18.4 }} className="px-14 pt-10 text-gray45">
              보관 기한{" "}
              <Typography
                style={{ fontSize: 11.5, fontWeight: "600", lineHeight: 18.4 }}
                className="text-ink76"
              >
                {formatMonthDay(storageDue)}
              </Typography>{" "}
              · 이후 처리는 고객센터로 안내드려요.
            </Typography>
          )}
        </>
      )}
      {(reshipFee.state === "WAIVED" || (reshipFee.state === "PAYABLE" && !isReshipPayable(reshipFee))) &&
        confirmBox(
          `${kw}이 반려된 상품을 다시 보내드려요`,
          "재발송 배송비는 없어요. 추가 결제 없이 보내드려요."
        )}
      {reshipFee.state === "DEDUCTED" && (
        <>
          {confirmBox(`함께 반품한 상품의 환불액에서 재발송 배송비 ${amount}을 빼고 보내드려요`, deductedSub)}
          {/* 착불 운임 안내는 박스 밖 한 줄(시안 C10-5 1b · 변경표 「박스 밖으로 이동」) */}
          {collect > 0 && (
            <Typography
              style={{ fontSize: 12.5, lineHeight: 20, paddingHorizontal: 14, paddingTop: 8 }}
              className="text-ink76"
            >
              {`불량 · 오배송으로 신청해 착불로 보내셨기 때문에, 브랜드가 낸 착불 운임 ${won(collect)}도 환불액에서 함께 빼요.`}
            </Typography>
          )}
        </>
      )}
      {reshipFee.state === "COVERED" &&
        confirmBox(
          "요청 때 결제한 배송비로 다시 보내드려요",
          "새 상품 대신 받으신 상품을 그대로 돌려보내요. 추가 결제는 없어요."
        )}
      {reshipFee.state === "PAID" &&
        confirmBox(
          paidReshipTitle(items.map(item => item.phase)),
          `${collect > 0 ? "재발송 배송비 · 착불 운임" : "재발송 배송비"} ${won(reshipTotal(reshipFee))} · ${reshipFee.methodLabel ?? ""} 결제 완료${
            reshipFee.settledAt ? ` (${formatMonthDay(reshipFee.settledAt)})` : ""
          }`
        )}
    </View>
  );
}

/** 교환 결제 정보 아래 안내 — 고정 금액 주문은 왕복 배송비를 냈으므로 택배사에 따로 내는 돈이 없다 */
function exchangeNotes(detail: ClaimDetailResponse): Array<string> {
  const { courierPayment } = detail.guide;
  const cancelNote = `요청을 철회하거나 검수에서 브랜드 책임으로 확인되면 ${exchangeFeeLabel(courierPayment)}는 결제 취소돼요.`;

  if (courierPayment === "PREPAID") {
    if (detail.inspection?.payment) {
      return ["착불로 보내셨기 때문에 브랜드가 낸 회수 운임을 재발송 배송비와 함께 결제해요."];
    }
    return [
      "반송 택배비는 보내실 때 택배사에 직접 결제해요. 앱에서는 새 상품을 보내는 재발송 배송비만 결제돼요.",
      cancelNote,
    ];
  }
  if (detail.inspection?.payment) {
    return ["교환 배송비는 왕복 배송비예요."];
  }
  if (isConsumerPaying(detail)) {
    return ["교환 배송비는 왕복 배송비예요. 착불로 보내시면 택배사에 따로 내는 돈은 없어요.", cancelNote];
  }
  return (detail.exchangePayment?.reshipFee ?? 0) > 0
    ? ["결제하신 배송비는 결제 취소로 돌려드려요."]
    : ["브랜드 책임 교환은 배송비가 들지 않아요."];
}

function refundNotes(params: {
  returnFee: number;
  initialFee: number;
  paidFeeRefund: number;
  isDisputeAccepted: boolean;
  /** 이의 인용 환불액이 합계에 들어 있는가 — 서버가 금액을 내리지 않으면 거짓 */
  hasDisputeRefund: boolean;
}): Array<string> {
  const { returnFee, initialFee, paidFeeRefund, isDisputeAccepted, hasDisputeRefund } = params;
  const deducted = joinFees(
    [
      { label: "반품 배송비", amount: returnFee },
      { label: "최초 배송비", amount: initialFee },
    ],
    won
  );
  const notes: Array<string> = [];

  if (isDisputeAccepted) {
    notes.push(
      hasDisputeRefund
        ? "반려 이의가 받아들여진 상품은 다른 상품과 따로 환불돼요."
        : "반려 이의가 받아들여진 상품은 따로 환불돼요. 위 금액에는 들어 있지 않아요."
    );
  }
  if (deducted) {
    notes.push(
      initialFee > 0 && returnFee === 0
        ? `무료배송으로 받은 주문을 단순 변심으로 반품하면 ${deducted}이 차감돼요.`
        : `단순 변심으로 반품하면 ${deducted}이 차감돼요.`
    );
  }
  if (paidFeeRefund > 0) {
    notes.push(
      `주문한 상품이 모두 취소 · 반품되면 처음 결제한 배송비 ${won(paidFeeRefund)}도 함께 돌려드려요.`
    );
  }
  // 시안 C10-5는 차감 안내 한 줄만 둔다 — 적을 것이 없을 때만 환불 시점을 알린다
  if (notes.length === 0) {
    notes.push("환불은 검수 완료 후 영업일 3–5일 안에 결제 수단으로 돌아가요.");
  }
  return notes;
}

function RefundSection(props: {
  detail: ClaimDetailResponse;
  onPressBankInquiry: (refundTaskId: number | null) => void;
}) {
  const { detail } = props;
  const refund = detail.refund!;
  const { inspection } = detail;
  // 사유 번복의 회수 운임 — 고정 금액 주문에서는 반품 배송비 그 자체다(고객 귀책으로 바뀐 뒤에도 착불이면 고정 금액)
  const overturnFreight =
    detail.type === "RETURN" && inspection?.state === "REASON_OVERTURNED"
      ? inspection.freight.collectFreight
      : 0;
  const isFixedFee = detail.guide.courierPayment === "COLLECT";
  const returnFeeDeduction = refund.returnFeeDeduction + (isFixedFee ? overturnFreight : 0);
  // 착불 신청 반려는 서버가 나눠 준 차감액(`reshipDeduction`과 따로)
  const collectFreight = (isFixedFee ? 0 : overturnFreight) || (refund.collectFreightDeduction ?? 0);
  // 귀책 변경 운임 환급은 서버 `refund.amount`에 없다 — 따로 세워진 환불이라 합계에 더해 적는다
  const freightRefund = resolveFreightRefund(detail);
  // 반려 이의가 받아들여진 상품의 환불 — `refund.amount`와 따로 나가므로 합계에 더한다. 안 내리는 서버면 안내 문장만 적는다
  const hasDisputeRefund = typeof refund.disputeRefundAmount === "number";
  const disputeRefund = refund.disputeRefundAmount ?? 0;
  const totalRefund = refund.amount + freightRefund + disputeRefund;
  // 이의 인용 환불만 남았으면(승인 상품 없음) 그 집행 여부가 곧 전체다
  const isConfirmed = hasDisputeRefund
    ? !!refund.disputeRefundConfirmed && (refund.approvedAmount === 0 || refund.confirmed)
    : refund.confirmed;
  const isDisputeAccepted = hasAcceptedDispute(detail);
  // 인용되면 서버가 차감 줄을 0으로 되돌리지만 먼저 나간 환불액은 그대로다 — 그 차이를 한 줄로 적어 합계를 맞춘다
  const deductedBeforeDispute = isDisputeAccepted
    ? Math.max(
        0,
        refund.approvedAmount -
          refund.returnDeduction -
          returnFeeDeduction -
          refund.reshipDeduction -
          collectFreight -
          refund.amount
      )
    : 0;
  const split = inspection?.refundSplit;
  const bankTransfer = split?.bankTransfer ?? 0;
  // 원래 결제 금액을 넘는 몫은 카드 취소로 돌려줄 수 없어 운영자가 계좌로 보낸다 — 수단 줄에 둘을 나눠 적는다
  const methodLabel =
    refund.refundMethodLabel && bankTransfer > 0
      ? `${refund.refundMethodLabel} ${won(totalRefund - bankTransfer)} · 계좌 송금 ${won(bankTransfer)}`
      : refund.refundMethodLabel;
  const hasRejected =
    refund.rejectedAmount !== null && refund.rejectedAmount !== undefined && refund.rejectedAmount > 0;
  const initialFeeRow = refund.returnDeduction > 0 && (
    <AmountRow
      even
      label="최초 배송비 차감"
      value={`-${won(refund.returnDeduction)}`}
      labelColor="#3C3C3C"
      valueColor="#CF3D61"
      fontSize={13.5}
    />
  );

  return (
    <>
      <SectionTitle title="환불 정보" />
      <View className="px-14 pt-14" style={{ gap: 9 }}>
        {hasRejected && (
          <AmountRow
            even
            label="반려 상품 금액 (환불 제외)"
            value={won(refund.rejectedAmount as number)}
            labelColor="#3C3C3C"
            valueColor="#9E9E9E"
            fontSize={13.5}
            strike
          />
        )}
        {/* 일부 반려는 반려 금액 바로 아래에 온다(시안 C10-5 1b) */}
        {hasRejected && initialFeeRow}
        {(!hasDisputeRefund || refund.approvedAmount > 0) && (
          <AmountRow
            even
            label={hasRejected || hasDisputeRefund ? "승인 상품 금액" : "결제 금액"}
            value={won(refund.approvedAmount)}
            labelColor="#3C3C3C"
            fontSize={13.5}
          />
        )}
        {refund.paidFeeRefund > 0 && (
          <AmountRow
            even
            label="처음 결제한 배송비 환불"
            value={`+${won(refund.paidFeeRefund)}`}
            labelColor="#3C3C3C"
            fontSize={13.5}
          />
        )}
        {returnFeeDeduction > 0 && (
          <AmountRow
            even
            label="반품 배송비 차감"
            value={`-${won(returnFeeDeduction)}`}
            labelColor="#3C3C3C"
            valueColor="#CF3D61"
            fontSize={13.5}
          />
        )}
        {!hasRejected && initialFeeRow}
        {refund.reshipDeduction > 0 && (
          <AmountRow
            even
            label="재발송 배송비 (차감)"
            value={`-${won(refund.reshipDeduction)}`}
            labelColor="#3C3C3C"
            valueColor="#CF3D61"
            fontSize={13.5}
          />
        )}
        {collectFreight > 0 && (
          <AmountRow
            even
            label="착불 운임 (소비자 부담)"
            value={`-${won(collectFreight)}`}
            labelColor="#3C3C3C"
            valueColor="#CF3D61"
            fontSize={13.5}
          />
        )}
        {deductedBeforeDispute > 0 && (
          <AmountRow
            even
            label="먼저 환불할 때 뺀 배송비"
            value={`-${won(deductedBeforeDispute)}`}
            labelColor="#3C3C3C"
            valueColor="#CF3D61"
            fontSize={13.5}
          />
        )}
        {disputeRefund > 0 && (
          <AmountRow
            even
            label="이의가 받아들여진 상품 환불"
            value={`+${won(disputeRefund)}`}
            labelColor="#3C3C3C"
            fontSize={13.5}
          />
        )}
        {freightRefund > 0 && (
          <AmountRow
            even
            label="책임 변경 · 배송비 환급"
            value={`+${won(freightRefund)}`}
            labelColor="#3C3C3C"
            fontSize={13.5}
          />
        )}
      </View>
      <View
        className="mx-14 flex-row items-baseline justify-between border-t-[0.5px] border-dividerProduct"
        style={{ marginTop: 12, paddingTop: 12, gap: 12 }}
      >
        <Typography style={{ fontSize: 14, fontWeight: "600", lineHeight: 14 }} className="text-ink">
          {isConfirmed ? "환불 금액" : "환불 예정 금액"}
        </Typography>
        <Typography
          style={{ fontSize: 17, fontWeight: "700", lineHeight: 17, letterSpacing: -0.4 }}
          className={totalRefund === 0 ? "text-gray62" : "text-ink"}
        >
          {won(totalRefund)}
        </Typography>
      </View>
      {!!methodLabel && (
        <View className="px-14 pt-9">
          <AmountRow even label="환불 수단" value={methodLabel} fontSize={12.5} valueColor="#3C3C3C" />
        </View>
      )}
      {bankTransfer > 0 && (
        <View
          className="mx-14 rounded-base bg-band"
          style={{ marginTop: 12, paddingVertical: 13, paddingHorizontal: 14 }}
        >
          <Typography style={{ fontSize: 13, fontWeight: "600", lineHeight: 18.85 }} className="text-ink">
            운영자가 계좌로 별도 송금
          </Typography>
          <Typography style={{ fontSize: 12.5, lineHeight: 20, marginTop: 5 }} className="text-ink76">
            {split?.bankTransferStatus === "송금 완료" ? (
              `원래 결제 금액을 넘는 ${won(bankTransfer)}을 계좌로 송금했어요.`
            ) : (
              <>
                원래 결제 금액을 넘는{" "}
                <Typography
                  style={{ fontSize: 12.5, fontWeight: "600", lineHeight: 20 }}
                  className="text-ink76"
                >
                  {won(bankTransfer)}
                </Typography>
                은 1:1 문의로 계좌를 알려 주시면 송금해 드려요.
              </>
            )}
          </Typography>
          {split?.bankTransferStatus !== "송금 완료" && (
            <View className="flex-row" style={{ marginTop: 11 }}>
              <OutlineAction
                label="1:1 문의"
                height={44}
                fontSize={13}
                onPress={() => props.onPressBankInquiry(split?.bankTransferRefundTaskId ?? null)}
              />
            </View>
          )}
        </View>
      )}
      <BulletNotes
        style={{ paddingHorizontal: 14, paddingTop: 18, paddingBottom: 26 }}
        notes={refundNotes({
          returnFee: returnFeeDeduction,
          initialFee: refund.returnDeduction,
          paidFeeRefund: refund.paidFeeRefund,
          isDisputeAccepted,
          hasDisputeRefund,
        })}
      />
    </>
  );
}

/** 반려 재발송비를 낸 뒤 — 받았으면 종결, 출발했으면 이동 중, 아니면 준비 중 */
/** DEV 빌드에서만 — 재발송비 결제 목업 상태 스위치(배포본에는 그리지 않는다 · CancelDetailView와 같은 모양) */
function DevReshipSwitch(props: { current: DevReshipMock; onPick: (mock: DevReshipMock) => void }) {
  if (!__DEV__) {
    return null;
  }
  return (
    <View className="flex-row flex-wrap items-center px-14 pt-20" style={{ gap: 6 }}>
      <Typography style={{ fontSize: 11, lineHeight: 11 }} className="text-gray55">
        DEV 재발송비 목업
      </Typography>
      {DEV_RESHIP_MOCK_OPTIONS.map(option => (
        <TouchableOpacity
          key={option.mock}
          onPress={() => props.onPick(option.mock)}
          activeOpacity={0.55}
          className="rounded-full border-[1px] px-10 py-6"
          style={{
            borderColor: option.mock === props.current ? "#1A1A1A" : "#E3E3E5",
            backgroundColor: option.mock === props.current ? "#1A1A1A" : "#FFFFFF",
          }}
        >
          <Typography
            style={{ fontSize: 11, lineHeight: 11 }}
            className={option.mock === props.current ? "text-white" : "text-ink76"}
          >
            {option.label}
          </Typography>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function paidReshipTitle(phases: Array<UserClaimPhase>) {
  if (phases.includes("REJECTED_DONE")) {
    return "반려 상품을 받으셨어요";
  }
  if (phases.includes("REJECTED_RESHIPPING")) {
    return "반려 상품을 다시 보내드렸어요";
  }
  return "반려 상품을 다시 보내드릴게요";
}
