import { RouteProp, useRoute } from "@react-navigation/native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isDeepEqual } from "remeda";

import { ChevronDownIcon } from "@/common/components/DsIcon/icons";
import FieldLabel from "@/common/components/FieldLabel/FieldLabel";
import GroupBand from "@/common/components/GroupBand/GroupBand";
import ImageUploader from "@/common/components/ImageUploader/ImageUploader";
import ScreenHeader from "@/common/components/ScreenHeader/ScreenHeader";
import SheetList, { SheetListItem } from "@/common/components/SheetList/SheetList";
import Typography from "@/common/components/Typography/Typography";
import { useBottomSheet } from "@/common/hooks/useBottomSheet";
import { useImagePicker } from "@/common/hooks/useImagePicker";
import { useBottomSheetContext } from "@/common/providers/BottomSheetProvider";
import { toast, useToastAnchor } from "@/common/providers/ToastProvider";
import { useUploadImagesMutation } from "@/common/queries/useUploadImagesMutation";
import { useMypageNavigation } from "@/common/router";
import { MYPAGE_ROUTES } from "@/common/router/routes";
import { MypageStackParamList } from "@/common/router/types";
import { SANCTION_APPEAL_TYPE, SANCTION_APPEAL_TYPE_LABEL } from "@/features/account/constants/suspension";
import { invalidateAccountStatus, useSuspension } from "@/features/account/hooks/useAccountStatus";
import InquiryOrderField, {
  InquiryOrderSelection,
  formatInquiryOrderDate,
} from "@/features/inquiry/components/InquiryOrderField/InquiryOrderField";
import { useGetCategories } from "@/features/inquiry/hooks/useGetCategories";
import { useGetInquiryDetail } from "@/features/inquiry/hooks/useGetInquiryDetail";
import { useCreateInquiryMutation } from "@/features/inquiry/hooks/useInquiryMutation/useCreateInquiryMutation";
import { useUpdateInquiryMutation } from "@/features/inquiry/hooks/useInquiryMutation/useUpdateInquiryMutation";
import { InquiryRequest } from "@/features/inquiry/types/inquiry";
import { resolveErrorCode, resolveErrorMessage } from "@/features/order/utils/orderFormat";

/**
 * C12 1:1 문의 작성 — 유형 → 내용 → 사진 첨부.
 *
 * **유형을 먼저 받는 이유**는 담당 배정과 응답 시간이 유형에 따라 달라지고, 유형별로 필요한
 * 정보를 안내할 수 있기 때문이다. 유형은 고객센터 FAQ와 **같은 5종**(CsCategory)이라
 * 사용자가 같은 분류를 두 번 배우지 않는다.
 *
 * 관련 주문은 최근 6개월 주문에서 고른다(`InquiryOrderField`). 주문 상세에서 열면 그 주문이
 * 연결된 채로 시작하고 바꿀 수 없다.
 *
 * 등록 조건은 **유형 + 내용**이다. 사진은 선택이라 조건에서 제외한다.
 */
const CONTENT_MAX_LENGTH = 1000;
const PHOTO_MAX_COUNT = 5;
const TYPE_SHEET_ID = "inquiry-type";

const CONTENT_PLACEHOLDER =
  "문의하실 내용을 자세히 적어주세요. 주문번호나 상품명을 함께 알려주시면 더 빠르게 확인할 수 있어요.";

const INITIAL_FORM: InquiryRequest = { type: "", content: "" };

/** 유형 시트에서 「계정 이용 정지」를 가리키는 값 — 서버 유형은 ACCOUNT이고 소명 여부는 따로 보낸다 */
const SANCTION_APPEAL_VALUE = "SANCTION_APPEAL";
const SANCTION_APPEAL_PLACEHOLDER = "정지에 대해 확인이 필요한 내용을 적어주세요.";
/** 계좌 송금 안내 · 반려 이의에서 왔을 때의 유형 — 서버가 환급 건 · 요청과 묶으려면 이 유형이어야 한다 */
const CLAIM_TYPE = "CANCEL_EXCHANGE_RETURN";

export default function InquiryView() {
  const navigation = useMypageNavigation();
  const { top, bottom } = useSafeAreaInsets();
  const toastAnchor = useToastAnchor();
  // 시트 등록보다 먼저 닫기가 필요하므로 컨텍스트에서 직접 받는다
  const { close: closeTypeSheet } = useBottomSheetContext();
  const { params } = useRoute<RouteProp<MypageStackParamList, typeof MYPAGE_ROUTES.INQUIRY_REGISTER>>();
  const inquiryId = params?.inquiryId;
  const isEdit = !!inquiryId;
  /** 주문 상세 · 반품·교환 상세에서 열면 그 주문이 연결된 채로 시작한다 */
  const linkedOrderId = params?.orderId;
  const linkedOrderNumber = params?.orderNumber;
  /** C10-5 검수 반려의 [1:1 문의하기]에서 왔다 */
  const disputeClaimId = params?.disputeClaimId;
  /** C20 1d — 정지 안내 시트에서 왔다 */
  const suspension = useSuspension();
  const [sanctionAppeal, setSanctionAppeal] = useState(!!params?.sanctionAppeal);

  const { data: inquiryDetail } = useGetInquiryDetail(inquiryId);
  const { data: categories } = useGetCategories();

  const [form, setForm] = useState<InquiryRequest>(() => {
    if (params?.sanctionAppeal) {
      return { ...INITIAL_FORM, type: SANCTION_APPEAL_TYPE };
    }
    if (params?.refundTaskId) {
      return {
        ...INITIAL_FORM,
        type: CLAIM_TYPE,
        orderId: linkedOrderId,
        refundTaskId: params.refundTaskId,
      };
    }
    if (params?.disputeClaimId) {
      return { ...INITIAL_FORM, type: CLAIM_TYPE, orderId: linkedOrderId, claimId: params.disputeClaimId };
    }
    return linkedOrderId ? { ...INITIAL_FORM, orderId: linkedOrderId } : INITIAL_FORM;
  });
  /** 요약 카드에 그릴 주문 — 주문 상세에서 넘어오면 번호만 안다 */
  const [selectedOrder, setSelectedOrder] = useState<InquiryOrderSelection | null>(() =>
    linkedOrderId && linkedOrderNumber
      ? {
          orderId: linkedOrderId,
          orderNumber: linkedOrderNumber,
          dateLabel: null,
          productName: null,
          subLabel: null,
          thumbnailUrl: null,
        }
      : null
  );

  const handleChangeOrder = useCallback((selection: InquiryOrderSelection | null) => {
    setSelectedOrder(selection);
    setForm(prev => ({ ...prev, orderId: selection?.orderId }));
  }, []);
  const { imageUrls, handleAddImage, handleRemoveImage, setImageUrls } = useImagePicker({
    maxCount: PHOTO_MAX_COUNT,
    allowsMultipleSelection: true,
  });

  const { mutateAsync: createInquiry, isPending: isCreating } = useCreateInquiryMutation();
  const { mutateAsync: updateInquiry, isPending: isUpdating } = useUpdateInquiryMutation(inquiryId!);
  const { mutateAsync: uploadImages, isPending: isUploading } = useUploadImagesMutation();

  useEffect(() => {
    if (inquiryDetail) {
      setForm({
        type: inquiryDetail.type,
        content: inquiryDetail.content,
        orderId: inquiryDetail.orderId ?? undefined,
      });
      const { order } = inquiryDetail;

      setSelectedOrder(
        order
          ? {
              orderId: order.orderId,
              orderNumber: order.orderNumber,
              dateLabel: formatInquiryOrderDate(order.orderDate),
              productName: order.productName
                ? `${order.productName}${order.productCount > 1 ? ` 외 ${order.productCount - 1}건` : ""}`
                : null,
              subLabel: null,
              thumbnailUrl: order.productImageUrl,
            }
          : null
      );
      setImageUrls(inquiryDetail.imageUrls ?? []);
      setSanctionAppeal(!!inquiryDetail.sanctionAppeal);
    }
  }, [inquiryDetail, setImageUrls]);

  /** 「계정 이용 정지」는 정지 상태일 때만 목록에 나타난다(C20 1d · C12 유형 시트 규칙) */
  const typeItems = useMemo<Array<SheetListItem<string>>>(
    () => [
      ...(categories ?? []).map(category => ({ value: category.key, label: category.description })),
      ...(suspension || sanctionAppeal
        ? [{ value: SANCTION_APPEAL_VALUE, label: SANCTION_APPEAL_TYPE_LABEL }]
        : []),
    ],
    [categories, sanctionAppeal, suspension]
  );

  const selectedTypeLabel = useMemo(
    () =>
      sanctionAppeal
        ? SANCTION_APPEAL_TYPE_LABEL
        : categories?.find(category => category.key === form.type)?.description,
    [categories, form.type, sanctionAppeal]
  );

  /** 고르는 즉시 닫는다 — 단일 선택이라 확인 단계를 둘 이유가 없다 */
  const handleSelectType = useCallback(
    (type: string) => {
      const isAppeal = type === SANCTION_APPEAL_VALUE;

      setSanctionAppeal(isAppeal);
      // 정지 소명은 주문과 무관하다 — 고른 주문을 풀고 칸을 숨긴다
      setForm(prev =>
        isAppeal
          ? { ...prev, type: SANCTION_APPEAL_TYPE, orderId: undefined, claimId: undefined }
          : // 다른 유형으로 바꾸면 이의가 아니라 일반 문의다 — 요청 연결을 풀고, 되돌리면 다시 잇는다
            { ...prev, type, claimId: type === CLAIM_TYPE ? disputeClaimId : undefined }
      );
      if (isAppeal) {
        setSelectedOrder(null);
      }
      closeTypeSheet();
    },
    [closeTypeSheet, disputeClaimId]
  );

  const { open: openTypeSheet } = useBottomSheet({
    id: TYPE_SHEET_ID,
    render: (
      <SheetList
        title="문의 유형"
        items={typeItems}
        mode="select"
        selectedValue={sanctionAppeal ? SANCTION_APPEAL_VALUE : form.type}
        onSelect={handleSelectType}
      />
    ),
    sheetProps: { enableDynamicSizing: true, snapPoints: undefined },
  });

  const isSubmittable = useMemo(() => {
    const hasRequired = !!form.type && form.content.trim().length > 0;

    if (!isEdit || !inquiryDetail) {
      return hasRequired && !isCreating;
    }

    // 수정은 바뀐 게 있을 때만 — 그대로 다시 보내면 답변 대기 순서만 흔든다
    const current = { type: form.type, content: form.content, imageUrls };
    const original = {
      type: inquiryDetail.type,
      content: inquiryDetail.content,
      imageUrls: inquiryDetail.imageUrls,
    };

    return hasRequired && !isDeepEqual(current, original) && !isUpdating;
  }, [form, imageUrls, inquiryDetail, isCreating, isEdit, isUpdating]);

  const canSubmit = isSubmittable && !isUploading;

  const handlePressSubmit = useCallback(async () => {
    try {
      // 새로 고른 사진만 올린다 — 수정에서 기존 사진까지 다시 올리면 URL이 바뀐다
      const localUris = imageUrls.filter(url => !url.startsWith("http"));
      const remoteUrls = imageUrls.filter(url => url.startsWith("http"));
      const uploadedUrls = localUris.length ? await uploadImages({ localUris, type: "INQUIRY" }) : [];

      const requestData: InquiryRequest = {
        ...form,
        imageUrls: [...remoteUrls, ...uploadedUrls],
        ...(sanctionAppeal ? { sanctionAppeal: true, orderId: undefined } : {}),
      };

      if (isEdit) {
        await updateInquiry(requestData);
        toast.success("문의가 수정되었어요");
      } else {
        await createInquiry(requestData);
        toast.success("문의가 등록되었어요");
      }
      if (sanctionAppeal) {
        // 답변 전 소명 id가 생겼다 — 다음 [이의 신청]은 새 작성 대신 이 문의로 간다
        invalidateAccountStatus();
      }
      navigation.goBack();
    } catch (error) {
      console.error("[inquiry] 등록 실패", error);
      // 소명 · 이의 규칙(정지 아님 · 반려 보류 아님 · 이미 있음)은 서버 문구가 이유를 말한다
      const code = resolveErrorCode(error);

      if (code?.startsWith("SANCTION_APPEAL") || (form.claimId && code?.startsWith("CLAIM_"))) {
        toast.show(resolveErrorMessage(error, "문의를 등록하지 못했어요"));
        return;
      }
      toast.show(isEdit ? "수정하지 못했어요. 잠시 후 다시 시도해 주세요" : "문의를 등록하지 못했어요");
    }
  }, [createInquiry, form, imageUrls, isEdit, navigation, sanctionAppeal, updateInquiry, uploadImages]);

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={top}
    >
      <View className="flex-1 bg-white">
        <ScreenHeader title="1:1 문의" onPressBack={navigation.goBack} />

        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View className="px-14 pb-4 pt-20">
            <FieldLabel label="문의 유형" />
            <TouchableOpacity
              onPress={openTypeSheet}
              activeOpacity={0.55}
              className="h-48 flex-row items-center justify-between rounded-base border-[1px] border-borderButton px-13"
              style={{ marginTop: 9 }}
            >
              <Typography
                style={{ fontSize: 15, lineHeight: 15 }}
                className={selectedTypeLabel ? "text-ink" : "text-gray71"}
              >
                {selectedTypeLabel ?? "문의 유형을 선택해 주세요"}
              </Typography>
              <ChevronDownIcon size={14} color="#C7C7C7" />
            </TouchableOpacity>
            {!!form.claimId && (
              <Typography style={{ fontSize: 12, lineHeight: 19.2, marginTop: 8 }} className="text-gray45">
                검수 반려에 대한 이의로 접수돼요. 확인하는 동안 재발송 배송비 결제 기한이 멈춰요. 이의는 한
                건에 한 번만 낼 수 있어요.
              </Typography>
            )}
          </View>

          {/* 정지 소명은 주문과 무관해 관련 주문 칸을 여백까지 두지 않는다(C20 1d) */}
          {!sanctionAppeal && (
            <View className="px-14 pb-4 pt-16">
              <InquiryOrderField
                selected={selectedOrder}
                locked={!!linkedOrderId}
                onChange={handleChangeOrder}
              />
            </View>
          )}

          <View className="px-14 pb-4 pt-16">
            <FieldLabel label="문의 내용" right={`${form.content.length}/${CONTENT_MAX_LENGTH}`} />
            <View
              className="rounded-base border-[1px] border-borderButton p-13"
              style={{ marginTop: 9, minHeight: 178 }}
            >
              <TextInput
                value={form.content}
                onChangeText={content => setForm(prev => ({ ...prev, content }))}
                placeholder={sanctionAppeal ? SANCTION_APPEAL_PLACEHOLDER : CONTENT_PLACEHOLDER}
                placeholderTextColor="#B5B5B5"
                maxLength={CONTENT_MAX_LENGTH}
                multiline
                className="m-0 flex-1 p-0 text-ink"
                style={{
                  fontSize: 14,
                  lineHeight: 23.8,
                  fontFamily: "Pretendard-Regular",
                  textAlignVertical: "top",
                }}
              />
            </View>
            {/* 시안의 메시지 줄 자리(위 8 · 높이 18) */}
            <View style={{ height: 26 }} />
          </View>

          <View className="px-14 pb-4 pt-8">
            <FieldLabel label="사진 첨부" optional />
            <View style={{ marginTop: 10 }}>
              <ImageUploader
                imageUrls={imageUrls}
                maxCount={PHOTO_MAX_COUNT}
                onAddImage={handleAddImage}
                onRemoveImage={handleRemoveImage}
              />
            </View>
          </View>

          <View style={{ marginTop: 22 }}>
            <GroupBand height={5} />
          </View>

          <Typography
            style={{ fontSize: 11.5, lineHeight: 19.55, paddingTop: 18, paddingBottom: 26 }}
            className="px-14 text-gray45"
          >
            {
              "답변은 평일 10:00–18:00에 순차로 등록되고, 등록되면 알림으로 알려드려요. 문의 내역은 마이 탭 > 문의 내역에서 확인할 수 있어요."
            }
          </Typography>
        </ScrollView>

        <View
          className="border-t-[0.5px] border-divider bg-white px-14 pt-12"
          style={{ paddingBottom: bottom + 26 }}
          onLayout={toastAnchor}
        >
          <TouchableOpacity
            onPress={handlePressSubmit}
            disabled={!canSubmit}
            activeOpacity={0.75}
            className={`h-52 flex-row items-center justify-center rounded-base ${
              canSubmit ? "bg-rose" : "bg-fill"
            }`}
          >
            <Typography variant="buttonPrimary" className={canSubmit ? "text-white" : "text-gray71"}>
              {isEdit ? "문의 수정" : "문의 등록"}
            </Typography>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
