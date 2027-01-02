import { RouteProp, useRoute } from "@react-navigation/native";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SpeechBubbleIcon } from "@/common/components/DsIcon/icons";
import EmptyState from "@/common/components/EmptyState/EmptyState";
import FilterChips, { FilterChipItem } from "@/common/components/FilterChips/FilterChips";
import ScreenHeader from "@/common/components/ScreenHeader/ScreenHeader";
import { SkeletonBlock, SkeletonOverlay, SkeletonRepeat } from "@/common/components/Skeleton/Skeleton";
import Typography from "@/common/components/Typography/Typography";
import { usePermissionPress } from "@/common/hooks/usePermissionPress";
import { useToastAnchor } from "@/common/providers/ToastProvider";
import { useCommonNavigation } from "@/common/router";
import { COMMON_ROUTES } from "@/common/router/routes";
import { CommonStackParamList } from "@/common/router/types";
import SuspensionBlockedLine, { SuspendedButton } from "@/features/account/components/SuspensionBlockedLine";
import { SUSPENSION_BLOCKED } from "@/features/account/constants/suspension";
import { useSuspension } from "@/features/account/hooks/useAccountStatus";
import ProductInquiryItem from "@/features/product/components/ProductInquiryItem/ProductInquiryItem";
import ProductInquiryItemSkeleton from "@/features/product/components/ProductInquiryItemSkeleton/ProductInquiryItemSkeleton";
import { useGetProductInquiryCategory } from "@/features/product/hooks/useGetProductInquiryCategory";
import { useGetPublicProductInquiries } from "@/features/product/hooks/useGetPublicProductInquiries";

/**
 * C7-2 문의 전체 — 상품 상세의 문의 탭이 미리보기 3건에서 넘겨주는 화면.
 *
 * 상세 안에서 목록을 계속 늘리면 스크롤이 끝없이 길어지고 필터를 붙일 자리도 없다. 그래서
 * 전체 목록과 **유형 필터**는 이쪽이 맡는다.
 *
 * 항목은 상세와 **같은 컴포넌트**를 쓴다 — 같은 글이 두 화면에서 다르게 읽히면 어느 쪽이
 * 맞는 표기인지 알 수 없다. 질의도 같은 키를 공유해 넘어오는 순간 다시 부르지 않는다.
 *
 * 필터는 **서버가 아니라 화면이** 건다. 유형은 5종뿐이라 받아 둔 목록에서 거르면 된다.
 * 문의가 많아지면 서버 `type` 필터로 올린다.
 */
const ALL = "ALL";

/** 하단 고정 CTA — 위 여백 12 + 버튼 52 + 아래 여백 26 */
const BOTTOM_CTA_HEIGHT = 90;
/** 목록 끝과 하단 줄 사이(시안 C7-2) */
const LIST_END_GAP = 20;

export default function ProductInquiryListView() {
  const { params } = useRoute<RouteProp<CommonStackParamList, typeof COMMON_ROUTES.PRODUCT_INQUIRY_LIST>>();
  const { productId, sellerName } = params;
  const { bottom } = useSafeAreaInsets();
  const toastAnchor = useToastAnchor();
  const navigation = useCommonNavigation();

  const { data, isLoading } = useGetPublicProductInquiries(productId);
  const { data: categories } = useGetProductInquiryCategory();
  const suspension = useSuspension();
  const [selectedType, setSelectedType] = useState<string>(ALL);
  const [expandedIds, setExpandedIds] = useState<Array<number>>([]);

  const items = useMemo(() => data?.items ?? [], [data]);

  /**
   * 칩은 **문의 유형 전부**(전체 + 5종)를 늘 세운다(시안 C7-2).
   *
   * 칩 줄이 받은 목록에 따라 달라지면 상품마다 자리가 바뀌어 손이 기억하지 못한다. 문의가 없는 유형을
   * 고르면 빈 상태가 「첫 번째로 궁금한 점을 물어보세요」로 첫 문의를 이끈다.
   * 유형 목록을 못 받았으면 받은 문의에 있는 유형으로 대신 세운다.
   */
  const chips = useMemo((): Array<FilterChipItem<string>> => {
    const typeNames = categories?.length
      ? categories.map(category => category.description)
      : [...new Set(items.map(item => item.typeName))];

    return [{ value: ALL, label: "전체" }, ...typeNames.map(name => ({ value: name, label: name }))];
  }, [categories, items]);

  const visibleItems = useMemo(
    () => (selectedType === ALL ? items : items.filter(item => item.typeName === selectedType)),
    [items, selectedType]
  );

  const handleToggle = useCallback((inquiryId: number) => {
    setExpandedIds(previous =>
      previous.includes(inquiryId) ? previous.filter(id => id !== inquiryId) : [...previous, inquiryId]
    );
  }, []);

  const handlePressWrite = usePermissionPress(() => {
    navigation.navigate(COMMON_ROUTES.PRODUCT_INQUIRY, { productId });
  });

  return (
    <View className="flex-1 bg-white">
      <ScreenHeader
        title="상품 문의"
        count={isLoading ? undefined : (data?.totalCount ?? items.length)}
        onPressBack={navigation.goBack}
      />

      <View className="flex-1">
        {/* 시안 C7-2: 칩 줄은 목록과 함께 흘러가지 않고 머리말 아래에 고정 */}
        {!isLoading && (
          <View className="border-b-[0.5px] border-divider pb-7 pt-9">
            <FilterChips items={chips} selectedValue={selectedType} onSelect={setSelectedType} />
          </View>
        )}
        {!isLoading && (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: bottom + BOTTOM_CTA_HEIGHT + LIST_END_GAP }}
          >
            {visibleItems.length === 0 && (
              <EmptyState
                fill
                icon={<SpeechBubbleIcon size={50} color="#D8D8DA" />}
                title={selectedType === ALL ? "아직 등록된 문의가 없어요" : "이 유형의 문의가 아직 없어요"}
                description={
                  selectedType === ALL
                    ? "궁금한 점을 남기시면\n판매자가 확인하고 답변해 드려요"
                    : "첫 번째로 궁금한 점을 물어보세요"
                }
              />
            )}
            {visibleItems.map((inquiry, ix) => (
              <ProductInquiryItem
                key={inquiry.id}
                inquiry={inquiry}
                sellerName={sellerName}
                isExpanded={expandedIds.includes(inquiry.id)}
                onToggle={handleToggle}
                showSellerTag={false}
                showDivider={ix > 0}
              />
            ))}
          </ScrollView>
        )}

        {/* 받는 동안은 칩 줄 자리까지 함께 가린다 */}
        <SkeletonOverlay visible={isLoading}>
          <View className="flex-row px-14" style={{ gap: 6, paddingTop: 14, paddingBottom: 12 }}>
            <SkeletonBlock width={52} height={34} radius={8} />
            <SkeletonBlock width={64} height={34} radius={8} />
            <SkeletonBlock width={64} height={34} radius={8} />
          </View>
          <SkeletonRepeat count={6}>
            <ProductInquiryItemSkeleton />
          </SkeletonRepeat>
        </SkeletonOverlay>
      </View>

      <View
        className="absolute bottom-0 left-0 right-0 border-t-[0.5px] border-divider bg-white px-14 pt-12"
        style={{ paddingBottom: bottom + 26 }}
        onLayout={toastAnchor}
      >
        {suspension ? (
          // C20 1b — 목록은 그대로 보이고 작성만 막는다
          <>
            <SuspensionBlockedLine text={SUSPENSION_BLOCKED.INQUIRY} />
            <SuspendedButton label="문의하기" />
          </>
        ) : (
          <TouchableOpacity
            onPress={handlePressWrite}
            activeOpacity={0.75}
            className="h-52 flex-row items-center justify-center rounded-base bg-rose"
          >
            <Typography variant="buttonPrimary" className="text-white">
              문의하기
            </Typography>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
