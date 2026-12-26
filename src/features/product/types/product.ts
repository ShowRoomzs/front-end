import { Gender } from "@/common/types/gender";
import { PageResponse } from "@/common/types/page";

export interface ProductPrice {
  regularPrice: number;
  discountRate: number;
  salePrice: number;
  maxBenefitPrice: number;
}

export interface ProductStockStatus {
  isOutOfStock: boolean;
  isOutOfStockForced: boolean;
}

/** 상품정보제공고시 원본 — 카테고리마다 항목이 달라 서버가 JSON 객체로 내려준다. 화면은 `ProductNoticeItem`을 그린다 */
export type ProductNotice = Record<string, string>;

/** 고시 표 한 줄 — 칸 이름 · 순서는 품목 양식(22종)마다 달라 서버가 정한다. 적은 칸만 온다 */
export interface ProductNoticeItem {
  key: string;
  label: string;
  value: string;
}

export type DeliveryType = string;

/** 목록 항목 (`GET /v1/common/products`) */
export interface Product {
  id: number;
  productNumber: string;
  name: string;
  sellerProductCode: string;
  representativeImageUrl: string;
  thumbnailUrl: string;
  categoryId: number;
  categoryName: string;
  marketId: number;
  marketName: string;
  price: ProductPrice;
  discountRate: number;
  gender: Gender;
  isDisplay: boolean;
  isRecommended: boolean;
  productNotice: string | ProductNotice;
  description: string;
  createdAt: string;
  status: ProductStockStatus;
  likeCount: number;
  wishCount: number;
  reviewCount: number;
  isWished: boolean;
}

/**
 * 배송 · 교환 · 반품 정보.
 *
 * 서버가 한 덩어리로 내려준다 — 배송비와 반품비는 같은 표에서 함께 읽히는 값이라
 * 화면마다 따로 조립하면 어느 하나가 빠진 채로 표시되기 쉽다.
 */
export interface DeliveryInfo {
  /** 발송까지 걸리는 영업일 수 — "N일 이내 출발 예정" */
  shippingLeadDays: number;
  deliveryFee: number;
  /** null이면 무료배송 기준이 없다 */
  freeShippingThreshold: number | null;
  /** 제주 추가 배송비 — 도서산간과 따로 받는다 */
  jejuSurcharge?: number | null;
  /** 도서산간 추가 배송비(제주 제외) */
  remoteAreaSurcharge: number;
  /** 단순 변심 반품 배송비(편도) — 모든 브랜드 같은 고정 금액. 환불액에서 뺀다 */
  returnFee: number;
  /** 단순 변심 교환 배송비(왕복) — 모든 브랜드 같은 고정 금액. 교환을 요청할 때 결제한다 */
  exchangeFee: number;
  /** 개봉 · 사용 시 청약철회 제한 상품인가(전자상거래법 제17조②) */
  openedWithdrawalRestricted: boolean;
  /** 청약철회 제한 안내 — 제한 상품이면 서버 고정 문구(화장품이 아니면 「화장품은」이 빠진다) · 아니면 null */
  withdrawalRestrictionNotice: string | null;
}

/** 판매자 정보 (전자상거래법 표시 항목) */
export interface SellerInfo {
  companyName: string;
  representativeName: string;
  businessRegistrationNumber: string;
  mailOrderRegNumber: string;
  businessAddress: string;
  csNumber: string;
  email: string;
}

export interface OptionInfo {
  optionId: number;
  name: string;
  /** 추가 가격 */
  price: number;
}

export interface OptionGroup {
  optionGroupId: number;
  name: string;
  options: Array<OptionInfo>;
}

export interface Variant {
  variantId: number;
  name: string;
  regularPrice: number;
  salePrice: number;
  stock: number;
  /** 재고 0이거나 강제 품절. 옵션 시트에서 취소선·회색으로 남기고 지우지 않는다 */
  isOutOfStock: boolean;
  isRepresentative: boolean;
  optionIds: Array<number>;
}

export interface LocalVariant extends Variant {
  count: number;
}

/** 공구 상태 — 공구에 연결된 상품만 조회되므로 NOT_CONNECTED는 내려오지 않는다 */
export type GroupBuyStatus = "PREPARING" | "READY" | "IN_PROGRESS";

/** 이 상품이 붙어 있는 공구 — "누가 연 공구인지"와 "언제까지인지"가 한 줄로 읽혀야 한다 */
export interface ProductGroupBuy {
  dday: number;
  isClosed: boolean;
  showroomId: number;
  showroomName: string;
  showroomImageUrl: string | null;
}

/**
 * C7 상품 상세 (`GET /v1/common/products/{productId}`).
 *
 * 목록 항목과 필드가 겹치지만 같은 타입이 아니다 — 상세는 화면에 그려지는 값만 담는다.
 * 찜(♥)이 없는 것도 그래서다: 찜은 게시물 단위라 상품 상세에 두지 않는다.
 * 문의는 별도 API(`/v1/common/products/{productId}/inquiries`)가 담당한다.
 */
export interface ProductDetail {
  id: number;
  name: string;
  /** 갤러리 대표 이미지(첫 장) */
  representativeImageUrl: string;
  /** 갤러리 나머지 이미지 (2번째 장부터) */
  coverImageUrls: Array<string>;
  /** 브랜드(마켓) ID — 소비자 화면에서 마켓은 조회되지 않으므로 이동 대상이 아니다 */
  marketId: number;
  marketName: string;
  /** 브랜드 사이트 링크 — 없으면 [브랜드 사이트] 버튼을 숨긴다 */
  brandSiteUrl: string | null;
  /** 취소선으로 표시 */
  regularPrice: number;
  /** 서버가 계산해 내려준다. 할인이 없으면 0 */
  discountRate: number;
  salePrice: number;
  /**
   * 가격을 정한 공구 — 담기·바로 구매에 그대로 싣는다.
   *
   * null이면 가격이 계약 가격이 아니고 **담기·바로 구매를 부를 수 없다**(요청한 공구가 판매 중이
   * 아니거나, 요청 없이 이 상품을 담은 판매 중 공구가 하나로 정해지지 않을 때).
   */
  groupBuyId: number | null;
  groupBuyNumber: string | null;
  groupBuyStatus: GroupBuyStatus;
  /**
   * ⚠️ 서버 미제공 — 상세 응답에 없다. 공구 게시물에서 들어오면 그 게시물 데이터로 화면이 채운다
   * (`findCachedGroupBuy`). `groupBuyStatus`는 진행 단계 문자열 하나뿐이라 **어느 쇼룸인지도, 언제 끝나는지도**
   * 알 수 없다. 서버가 내려주기 시작하면 화면의 캐시 조회만 지우면 된다.
   */
  groupBuy?: ProductGroupBuy | null;
  /** 하단 CTA를 [구매하기]와 판매 종료 상태로 가르는 값 */
  status: ProductStockStatus;
  delivery: DeliveryInfo;
  /** 상세정보 탭 본문 HTML */
  description: string;
  productNotice: ProductNotice | null;
  /** 고시 표에 그릴 줄 — 이 목록을 그대로 그린다(고시가 없으면 빈 목록) */
  productNoticeItems: Array<ProductNoticeItem>;
  optionGroups: Array<OptionGroup>;
  variants: Array<Variant>;
  sellerInfo: SellerInfo;
}

/**
 * 같은 공구에 묶여 있는 다른 상품 — C7 상세정보 탭 맨 아래 가로 목록.
 *
 * 일반 추천이 아니라 **같은 주문에 묶이는 상품**이라 정가가 아닌 할인율·공구가만 적는다.
 *
 * ⚠️ 서버 미제공 — 상품 상세 응답에 없어, 진입한 공구 게시물 블록의 `products[]`로 채운다(`findCachedGroupBuy`).
 */
export interface BundleProduct {
  id: number;
  name: string;
  thumbnailUrl: string | null;
  /** 할인율(%) — 공구가와 같은 크기(700/13.5)로 로즈다 */
  discountRate: number;
  salePrice: number;
}

export interface Stock {
  productId: number;
  variantId: number;
  stock: number;
  isOutOfStock: boolean;
  isOutOfStockForced: boolean;
  price: ProductPrice;
}

export type StockResponse = { variants: Array<Stock> };
export type ProductDetailResponse = ProductDetail;
export type ProductListResponse = PageResponse<Product>;
