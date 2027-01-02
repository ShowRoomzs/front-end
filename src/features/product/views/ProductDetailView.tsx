import { RouteProp, useRoute } from "@react-navigation/native";
import { AxiosError } from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, ScrollView, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import BusinessFooter from "@/common/components/BusinessFooter/BusinessFooter";
import CollapsibleSection from "@/common/components/CollapsibleSection/CollapsibleSection";
import HeaderActions from "@/common/components/HeaderActions/HeaderActions";
import ScreenHeader from "@/common/components/ScreenHeader/ScreenHeader";
import { SkeletonOverlay } from "@/common/components/Skeleton/Skeleton";
import Typography from "@/common/components/Typography/Typography";
import { useBottomSheet } from "@/common/hooks/useBottomSheet";
import { usePermissionPress } from "@/common/hooks/usePermissionPress";
import { toast, useToastAnchor } from "@/common/providers/ToastProvider";
import { useCommonNavigation, useMainNavigation } from "@/common/router";
import { COMMON_ROUTES, ROOT_ROUTES } from "@/common/router/routes";
import { CommonStackParamList } from "@/common/router/types";
import { CustomErrorResponse } from "@/common/types/error";
import { warningHaptic } from "@/common/utils/haptics";
import SuspensionBlockedLine, { SuspendedButton } from "@/features/account/components/SuspensionBlockedLine";
import { SUSPENSION_BLOCKED } from "@/features/account/constants/suspension";
import { useSuspension } from "@/features/account/hooks/useAccountStatus";
import { useCart } from "@/features/cart/hooks/useCart";
import { cartService } from "@/features/cart/services/cartService";
import { findCachedGroupBuy } from "@/features/post/utils/findCachedGroupBuy";
import ProductBundleSection from "@/features/product/components/ProductBundleSection/ProductBundleSection";
import ProductDeliveryBlock from "@/features/product/components/ProductDeliveryBlock/ProductDeliveryBlock";
import ProductDeliveryPolicy from "@/features/product/components/ProductDeliveryPolicy/ProductDeliveryPolicy";
import ProductDetailBrandSection from "@/features/product/components/ProductDetailBrandSection/ProductDetailBrandSection";
import ProductDetailInfo from "@/features/product/components/ProductDetailInfo/ProductDetailInfo";
import ProductDetailInquiry from "@/features/product/components/ProductDetailInquiry/ProductDetailInquiry";
import ProductDetailSkeleton from "@/features/product/components/ProductDetailSkeleton/ProductDetailSkeleton";
import ProductDetailTabBar from "@/features/product/components/ProductDetailTabBar/ProductDetailTabBar";
import ProductGallery from "@/features/product/components/ProductGallery/ProductGallery";
import ProductGroupBuyRow from "@/features/product/components/ProductGroupBuyRow/ProductGroupBuyRow";
import ProductNoticeTable, {
  NoticeRow,
} from "@/features/product/components/ProductNoticeTable/ProductNoticeTable";
import ProductOptionBottomSheet from "@/features/product/components/ProductOptionBottomSheet/ProductOptionBottomSheet";
import ProductPriceBlock from "@/features/product/components/ProductPriceBlock/ProductPriceBlock";
import ProductSellerInfo from "@/features/product/components/ProductSellerInfo/ProductSellerInfo";
import PurchaseBlockedModal from "@/features/product/components/PurchaseBlockedModal/PurchaseBlockedModal";
import { PRODUCT_OPTION_BOTTOM_SHEET_PROPS } from "@/features/product/constants/optionBottomSheet";
import { useGetProductDetail } from "@/features/product/hooks/useGetProductDetail";
import { productService } from "@/features/product/services/productService";
import { useProductVariantSelection } from "@/features/product/stores/useProductVariantSelection";
import { BundleProduct, ProductDetail } from "@/features/product/types/product";
import { ProductSaleState, resolveSaleState, saleStateMessage } from "@/features/product/utils/saleState";

/**
 * C7 상품 상세 — 갤러리 · 탭 구조.
 *
 * 1:1 갤러리 → 브랜드 → 상품명·가격 → 배송 → 탭(상세정보 / 문의 / 판매자 정보), 하단 [구매하기] 고정.
 *
 * 찜(♥)이 없다. 찜은 게시물 단위이고 서버도 상품 상세에 그 필드를 내려주지 않는다 —
 * 저장할 가치가 있는 것은 공구 게시물이지 그 안의 낱개 상품이 아니라는 판단이다.
 *
 * 가격 아래의 [공동구매 D-3 + 쇼룸] 줄과 상세정보 탭 맨 아래 「이 공구에서 함께 판매 중」은 상품 상세 응답에
 * 없다(서버는 groupBuyStatus 진행 단계만 준다). 공구 게시물에서 들어오면 그 게시물의 서버 데이터가 캐시에 있어
 * 그것으로 채우고(`findCachedGroupBuy`), 없으면 둘 다 그리지 않는다 — 목업으로 채우지 않는다.
 */
/** 서버가 이 상품의 판매 중 공구를 하나로 정하지 못했다 — 가격이 계약 가격이 아니라 살 수 없다 */
const NO_GROUP_BUY_MESSAGE =
  "지금 구매할 수 있는 공동구매를 찾지 못했어요. 공구 게시물에서 다시 들어와 주세요";

/** 상단 여백 12 + 버튼 52 + 하단 여백 26 — 본문이 이 아래로 숨지 않게 같은 값을 비운다 */
const BOTTOM_CTA_HEIGHT = 90;
/** 정지 중 [구매하기] 위 안내 한 줄(18 + 아래 10) */
const SUSPENDED_LINE_HEIGHT = 28;
/** 마감 · 품절이면 버튼 위에 사유 한 줄(38)과 간격(9)이 더 붙는다 */
const UNAVAILABLE_LINE_HEIGHT = 47;

/** 상세정보 탭 요약 표에 보여줄 고시 항목 수 */
const SPEC_ROW_COUNT = 5;
/** 고시가 없는 상품 — 렌더마다 새 배열을 만들지 않게 고정한다 */
const NO_NOTICE_ROWS: Array<NoticeRow> = [];

type ProductTabId = "info" | "inquiry" | "seller";

const TABS: Array<{ id: ProductTabId; label: string }> = [
  { id: "info", label: "상세정보" },
  { id: "inquiry", label: "문의" },
  { id: "seller", label: "판매자 정보" },
];

export default function ProductDetailView() {
  const { params } = useRoute<RouteProp<CommonStackParamList, typeof COMMON_ROUTES.PRODUCT_DETAIL>>();
  const { productId, groupBuyId: requestedGroupBuyId, from } = params;
  const { bottom } = useSafeAreaInsets();
  const toastAnchor = useToastAnchor();
  const suspension = useSuspension();

  const {
    data: serverProductDetail,
    isLoading,
    error: productDetailError,
    refetch: refetchProductDetail,
  } = useGetProductDetail(productId, requestedGroupBuyId);

  // 상세 조회 기록 — 성과 관리의 「상세 조회」 원천. 상세가 실제로 열렸을 때만 남긴다(없는 상품은 세지 않는다)
  const hasProductDetail = !!serverProductDetail;

  useEffect(() => {
    if (!hasProductDetail) {
      return;
    }
    void productService
      .recordView(productId, { source: from, groupBuyId: requestedGroupBuyId })
      .catch(() => undefined);
  }, [from, hasProductDetail, productId, requestedGroupBuyId]);

  /** 진입한 공구의 게시물 데이터 — 상세 응답에 없는 D-day · 쇼룸 · 같은 공구 상품을 여기서 읽는다 */
  const resolvedGroupBuyId = serverProductDetail?.groupBuyId ?? requestedGroupBuyId;
  const cachedGroupBuy = useMemo(
    () => (resolvedGroupBuyId ? findCachedGroupBuy(resolvedGroupBuyId) : undefined),
    [resolvedGroupBuyId]
  );
  const productDetail = useMemo((): ProductDetail | undefined => {
    if (!serverProductDetail || serverProductDetail.groupBuy || !cachedGroupBuy) {
      return serverProductDetail;
    }
    return {
      ...serverProductDetail,
      groupBuy: {
        dday: cachedGroupBuy.groupBuy.dday,
        isClosed: cachedGroupBuy.groupBuy.status === "CLOSED",
        showroomId: cachedGroupBuy.showroomId,
        showroomName: cachedGroupBuy.showroomName,
        showroomImageUrl: cachedGroupBuy.showroomImageUrl,
      },
    };
  }, [cachedGroupBuy, serverProductDetail]);
  const { create: createCart } = useCart();
  const { clearSelectedVariants, selectedVariantsByProductId } = useProductVariantSelection();

  const mainNavigation = useMainNavigation();
  const commonNavigation = useCommonNavigation();

  const [selectedTab, setSelectedTab] = useState<ProductTabId>("info");
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);

  /** 판매중 / 공구 마감 / 품절 — 갤러리 딤·배지·하단 CTA·차단 모달이 모두 이 값에서 갈린다 */
  const saleState = productDetail ? resolveSaleState(productDetail) : "ON_SALE";
  const isUnavailable = saleState !== "ON_SALE";

  /** 결제 직전 차단 — 판정은 서버가 하고, 화면은 결과만 띄운다 */
  const [blockedBy, setBlockedBy] = useState<Exclude<ProductSaleState, "ON_SALE"> | null>(null);
  const [blockedOptionLabel, setBlockedOptionLabel] = useState<string>("");

  const handlePressToast = useCallback(() => {
    mainNavigation.navigate(ROOT_ROUTES.COMMON, { screen: COMMON_ROUTES.CART });
  }, [mainNavigation]);

  const handlePressBottomSheetCart = usePermissionPress(async () => {
    const variants = selectedVariantsByProductId[productId];
    const groupBuyId = productDetail?.groupBuyId;

    // 서버가 공구를 정하지 못한 상품은 가격이 계약 가격이 아니라 담을 수 없다(담기 API가 400을 낸다)
    if (!groupBuyId) {
      toast.show(NO_GROUP_BUY_MESSAGE);
      return;
    }

    try {
      await createCart(
        variants.map(variant => ({
          productId,
          variantId: variant.variantId,
          groupBuyId,
          quantity: variant.count,
        }))
      );

      // 하단 구매 바 위에 뜬다(useToastAnchor)
      toast.success("장바구니에 담았어요", { action: { label: "보기", onPress: handlePressToast } });
      clearSelectedVariants(productId);
    } catch (error) {
      const axiosError = error as AxiosError<CustomErrorResponse<string, { message?: string }>>;

      toast.show(axiosError.response?.data?.message || "장바구니에 담지 못했어요");
    }
  });

  /**
   * [바로 구매] — 누른 시점에 **상품을 다시 읽어** 아직 살 수 있는지 확인한다.
   *
   * 상세는 5분 동안 캐시되므로 화면을 열어 둔 사이에 공구가 마감되거나 마지막 수량이 팔릴 수
   * 있다. 그 상태로 결제로 넘기면 "결제는 됐는데 주문은 없는" 구간이 생긴다. 판정은 서버가
   * 내려준 값으로만 하고(클라이언트 재고 캐시로 미리 막지 않는다), 막힌 이유를 모달로 알린다.
   *
   * 통과하면 C9 결제로 넘긴다. 서버의 바로 구매(`direct`)는 **한 줄**만 받으므로, 시트에서 조합을
   * 여러 개 쌓았으면 장바구니에 담은 뒤 그 항목들로 주문서를 연다 — 결제가 끝나면 서버가 결제된
   * 장바구니 항목을 지우므로 장바구니에 흔적이 남지 않는다.
   */
  const handlePressBottomSheetBuy = usePermissionPress(async () => {
    const variants = selectedVariantsByProductId[productId] ?? [];
    const { data: latest } = await refetchProductDetail();
    const latestState = latest ? resolveSaleState(latest) : saleState;

    if (latestState !== "ON_SALE") {
      // 무엇이 사라졌는지 되짚어 주려면 방금 고른 조합의 이름이 필요하다
      setBlockedOptionLabel(variants.at(-1)?.name ?? "");
      warningHaptic();
      setBlockedBy(latestState);
      return;
    }

    // 상품은 판매 중이어도 고른 조합만 방금 다 팔렸을 수 있다(시안 C7 — 옵션 단위 품절)
    const soldOutPick = variants.find(
      variant => latest?.variants.find(item => item.variantId === variant.variantId)?.isOutOfStock
    );

    if (soldOutPick) {
      setBlockedOptionLabel(soldOutPick.name);
      warningHaptic();
      setBlockedBy("SOLD_OUT");
      return;
    }

    const groupBuyId = latest?.groupBuyId ?? productDetail?.groupBuyId;

    if (!groupBuyId) {
      toast.show(NO_GROUP_BUY_MESSAGE);
      return;
    }
    if (variants.length === 0) {
      return;
    }

    if (variants.length === 1) {
      const [only] = variants;

      clearSelectedVariants(productId);
      commonNavigation.navigate(COMMON_ROUTES.CHECKOUT, {
        direct: { variantId: only.variantId, quantity: only.count, groupBuyId },
      });
      return;
    }

    try {
      await createCart(
        variants.map(variant => ({
          productId,
          variantId: variant.variantId,
          groupBuyId,
          quantity: variant.count,
        }))
      );
      const cart = await cartService.get();
      const wanted = new Set(variants.map(variant => variant.variantId));
      const cartItemIds = cart.groups
        .filter(group => group.groupBuyId === groupBuyId)
        .flatMap(group => group.items)
        .filter(item => wanted.has(item.variantId) && item.availability.isPurchasable)
        .map(item => item.cartId);

      clearSelectedVariants(productId);
      commonNavigation.navigate(COMMON_ROUTES.CHECKOUT, { cartItemIds });
    } catch (error) {
      const axiosError = error as AxiosError<CustomErrorResponse<string, { message?: string }>>;

      toast.show(axiosError.response?.data?.message || "주문서를 열지 못했어요. 잠시 후 다시 시도해 주세요");
    }
  });

  const { open: openProductOptionBottomSheet } = useBottomSheet({
    id: "product-option",
    render: (
      <ProductOptionBottomSheet
        productId={productId}
        groupBuyId={productDetail?.groupBuyId}
        productName={productDetail?.name ?? ""}
        optionGroups={productDetail?.optionGroups || []}
        variants={productDetail?.variants || []}
        onPressCart={handlePressBottomSheetCart}
        onPressBuy={handlePressBottomSheetBuy}
      />
    ),
    sheetProps: PRODUCT_OPTION_BOTTOM_SHEET_PROPS,
  });

  /**
   * 시트를 닫으면 고른 것은 사라진다(시안 C7 `closeOptions`) — 열 때 비워 같은 결과를 만든다.
   *
   * 닫힐 때 지우지 않는 이유는 [장바구니]가 시트를 먼저 닫고 그 목록으로 담기 때문이다 —
   * 닫는 순간 비우면 담기서 읽을 것이 사라진다.
   */
  const handleOpenOptionSheet = useCallback(() => {
    clearSelectedVariants(productId);
    openProductOptionBottomSheet();
  }, [clearSelectedVariants, openProductOptionBottomSheet, productId]);

  const handlePressShowroom = useCallback(
    (showroomId: number) => {
      mainNavigation.navigate(ROOT_ROUTES.COMMON, {
        screen: COMMON_ROUTES.SHOWROOM_DETAIL,
        params: { showroomId, from: "product" },
      });
    },
    [mainNavigation]
  );

  /**
   * 판매가 끝난 화면의 유일한 다음 행동.
   *
   * 여기서 바로 팔로우 API를 부르지 않고 쇼룸으로 보내는 이유는, 팔로우가 "이 쇼룸을 계속
   * 보겠다"는 결정이라 무엇을 파는 곳인지 확인할 자리가 함께 있어야 하기 때문이다.
   */
  const handlePressFollowShowroom = useCallback(() => {
    const showroomId = productDetail?.groupBuy?.showroomId;

    if (showroomId === undefined) {
      return;
    }
    handlePressShowroom(showroomId);
  }, [handlePressShowroom, productDetail]);

  const handlePressBrandSite = useCallback(() => {
    if (!productDetail?.brandSiteUrl) {
      return;
    }
    void Linking.openURL(productDetail.brandSiteUrl);
  }, [productDetail?.brandSiteUrl]);

  /**
   * 같은 공구의 다른 상품 — 공구 게시물 블록의 `products[]`(서버 값)에서 지금 상품과 상세로 갈 수 없는 상품을 뺀다.
   * 게시물 데이터가 없으면 빈 목록이고, 섹션은 빈 목록이면 그리지 않는다.
   */
  const bundleProducts = useMemo(
    (): Array<BundleProduct> =>
      (cachedGroupBuy?.groupBuy.products ?? [])
        .filter(product => product.productId !== productId && product.detailAvailable !== false)
        .map(product => ({
          id: product.productId,
          name: product.name,
          thumbnailUrl: product.imageUrl,
          discountRate: product.discountRate,
          salePrice: product.price,
        })),
    [cachedGroupBuy, productId]
  );

  const handlePressBundleProduct = useCallback(
    (targetProductId: number) => {
      commonNavigation.push(COMMON_ROUTES.PRODUCT_DETAIL, {
        productId: targetProductId,
        groupBuyId: resolvedGroupBuyId ?? undefined,
      });
    },
    [commonNavigation, resolvedGroupBuyId]
  );

  // 칸 이름 · 순서는 품목 양식마다 다르다 — 앱이 이름을 정하지 않고 서버가 준 줄을 그대로 그린다
  const noticeRows: Array<NoticeRow> = productDetail?.productNoticeItems ?? NO_NOTICE_ROWS;

  /**
   * 상세정보 탭의 요약 표 — 고시 전체에서 **구매 판단에 바로 쓰이는 항목만** 앞에서 다섯 줄.
   *
   * 열두 항목을 여기에 다 펼치면 상세 이미지 아래에서 읽는 흐름이 끊긴다. 전체는 판매자 정보
   * 탭의 [상품 정보 제공 고시]가 맡는다.
   */
  const specRows = useMemo((): Array<NoticeRow> => noticeRows.slice(0, SPEC_ROW_COUNT), [noticeRows]);

  useEffect(() => {
    return () => {
      clearSelectedVariants(productId);
    };
  }, [clearSelectedVariants, productId]);

  const renderTabBody = () => {
    switch (selectedTab) {
      case "info":
        return (
          <View>
            <ProductDetailInfo
              description={productDetail?.description || ""}
              isExpand={isDescriptionExpanded}
              onPressExpand={() => setIsDescriptionExpanded(prev => !prev)}
              beforeExpandButton={
                <View className="px-14 pt-16">
                  <ProductNoticeTable rows={specRows} variant="spec" />
                </View>
              }
            />

            <View className="h-5 bg-band" />

            <ProductBundleSection
              products={bundleProducts}
              showroomImageUrl={productDetail?.groupBuy?.showroomImageUrl}
              onPressProduct={handlePressBundleProduct}
            />

            <View className="h-30" />

            <BusinessFooter defaultExpanded />
          </View>
        );
      case "inquiry":
        return <ProductDetailInquiry productId={productId} sellerName={productDetail?.marketName ?? ""} />;
      case "seller":
        /*
          세 섹션을 모두 접어 두면 탭에 들어왔을 때 빈 목록처럼 보이므로 첫 항목만 펼쳐 둔다.
          순서는 **구매 판단에 쓰이는 순**이다 — 고시가 가장 자주 확인되고, 판매자 신원 확인은
          빈도가 낮아 맨 아래다.
        */
        return (
          <View>
            <CollapsibleSection title="상품 정보 제공 고시" defaultExpanded>
              <ProductNoticeTable rows={noticeRows} variant="notice" />
            </CollapsibleSection>

            <CollapsibleSection
              title="배송 / 교환 / 반품 안내"
              bodyStyle={{ paddingTop: 16, paddingBottom: 16 }}
            >
              <ProductDeliveryPolicy delivery={productDetail?.delivery} />
            </CollapsibleSection>

            <CollapsibleSection title="판매자 정보" bodyStyle={{ paddingTop: 6 }}>
              <ProductSellerInfo sellerInfo={productDetail?.sellerInfo} />
            </CollapsibleSection>

            {/*
              사업자 푸터는 이 탭에 두지 않는다(시안 C7) — 바로 위의 [판매자 정보]와
              항목이 거의 같아서, 둘을 거듭 놓으면 어느 쪽이 이 상품을 파는 사람인지 헷갈린다.
              고지는 상세정보 탭 맨 아래에서 한 번 닿는다.
            */}
            <View className="h-26" />
          </View>
        );
    }
  };

  /** C20 1b — 정지 중에는 자리를 지킨 회색 버튼 + 안내 한 줄 */
  const renderBuyButton = () =>
    suspension ? (
      <View>
        <SuspensionBlockedLine text={SUSPENSION_BLOCKED.PURCHASE} />
        <SuspendedButton label="구매하기" />
      </View>
    ) : (
      <TouchableOpacity
        onPress={handleOpenOptionSheet}
        activeOpacity={0.75}
        className="h-52 flex-row items-center justify-center rounded-base bg-rose"
      >
        <Typography variant="buttonPrimary" className="text-white">
          구매하기
        </Typography>
      </TouchableOpacity>
    );

  const suspendedLineHeight = suspension ? SUSPENDED_LINE_HEIGHT : 0;
  const extraCtaHeight = isUnavailable ? UNAVAILABLE_LINE_HEIGHT : suspendedLineHeight;

  return (
    <View className="flex-1 bg-white">
      <ScreenHeader onPressBack={commonNavigation.goBack} renderRight={<HeaderActions />} />

      {/*
        로딩 중에는 스켈레톤을 본문 자리에 겹쳐 두고, 다 오면 200ms로 흐려지며 본문에 넘긴다(§07).
        본문과 스켈레톤이 같은 부모 안에 있어야 퇴장 애니메이션이 돈다.
      */}
      <View className="flex-1">
        {!isLoading && !productDetail && (
          <View className="flex-1 items-center justify-center px-40">
            <Typography style={{ fontSize: 13, lineHeight: 22.1 }} className="text-center text-gray45">
              {(productDetailError as AxiosError<CustomErrorResponse<string, { message?: string }>> | null)
                ?.response?.data?.message || "상품 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요."}
            </Typography>
          </View>
        )}

        {!!productDetail && (
          <ScrollView
            stickyHeaderIndices={[6]}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: bottom + BOTTOM_CTA_HEIGHT + extraCtaHeight,
            }}
          >
            <ProductGallery
              representativeImageUrl={productDetail.representativeImageUrl}
              coverImageUrls={productDetail.coverImageUrls}
            />
            <ProductDetailBrandSection
              marketName={productDetail.marketName}
              brandSiteUrl={productDetail.brandSiteUrl}
              onPressBrandSite={handlePressBrandSite}
            />
            <ProductPriceBlock
              name={productDetail.name}
              regularPrice={productDetail.regularPrice}
              discountRate={productDetail.discountRate}
              salePrice={productDetail.salePrice}
              isUnavailable={isUnavailable}
              belowPrice={
                productDetail.groupBuy ? (
                  <ProductGroupBuyRow
                    groupBuy={productDetail.groupBuy}
                    saleState={saleState}
                    onPressShowroom={handlePressShowroom}
                  />
                ) : null
              }
            />
            <View className="mt-18 h-5 bg-band" />
            <ProductDeliveryBlock delivery={productDetail.delivery} />
            {/* 배송 블록과 탭 사이에도 밴드가 들어간다 — 상품 정보와 탭은 읽는 단위가 다르다(시안 C7) */}
            <View className="h-5 bg-band" />

            <ProductDetailTabBar tabs={TABS} selectedId={selectedTab} onSelect={setSelectedTab} />

            {renderTabBody()}
          </ScrollView>
        )}

        <SkeletonOverlay visible={isLoading}>
          <ProductDetailSkeleton />
        </SkeletonOverlay>
      </View>

      {/* 상품을 아직 못 받았거나 못 받으면 하단 버튼 줄을 그리지 않는다 — 열 옵션도, 팔로우할 쇼룸도 없다 */}
      {!!productDetail && (
        <View
          className="absolute bottom-0 left-0 right-0 border-t-[0.5px] border-divider bg-white px-14 pt-12"
          style={{ paddingBottom: bottom + 26 }}
          onLayout={toastAnchor}
        >
          {isUnavailable ? (
            /*
            살 수 없다고 화면을 막고 끝내지 않는다 — 이 공구는 끝났어도 같은 쇼룸의 다음 공구가
            남아 있고, 그때 알림을 받을 유일한 방법이 팔로우다(시안 C7 판매 종료).
          */
            <View style={{ gap: 9 }}>
              <View className="h-38 flex-row items-center justify-center">
                <Typography
                  style={{ fontSize: 12.5, fontWeight: "500", lineHeight: 12.5 }}
                  className="text-gray45"
                >
                  {saleStateMessage(saleState)}
                </Typography>
              </View>
              <TouchableOpacity
                onPress={handlePressFollowShowroom}
                activeOpacity={0.75}
                className="h-52 flex-row items-center justify-center rounded-base bg-rose"
                style={{ gap: 7 }}
              >
                <Typography variant="buttonPrimary" className="text-white">
                  쇼룸 팔로우하고 다음 공구 받기
                </Typography>
              </TouchableOpacity>
            </View>
          ) : (
            renderBuyButton()
          )}
        </View>
      )}

      <PurchaseBlockedModal
        blockedBy={blockedBy}
        optionLabel={blockedOptionLabel}
        onClose={() => setBlockedBy(null)}
        onPickAnotherOption={() => {
          setBlockedBy(null);
          clearSelectedVariants(productId);
          openProductOptionBottomSheet();
        }}
      />
    </View>
  );
}
