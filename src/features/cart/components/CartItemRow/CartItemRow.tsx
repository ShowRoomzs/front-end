import { Image, StyleSheet, TouchableOpacity, View } from "react-native";

import Checkbox from "@/common/components/Checkbox/Checkbox";
import { ChevronDownIcon, CloseIcon } from "@/common/components/DsIcon/icons";
import Stepper from "@/common/components/Stepper/Stepper";
import Typography from "@/common/components/Typography/Typography";
import { formatPrice } from "@/common/utils/formatPrice";
import { CartItem } from "@/features/cart/types/cart";

/**
 * 장바구니 한 행.
 *
 * 담은 뒤 마감·품절된 항목은 목록에서 지우지 않는다 — 담아 둔 것은 기억이자 의도라, 말없이
 * 사라지면 "내가 담았던 게 뭐였지"가 되고 합계가 줄어든 이유도 알 수 없다. 대신 선택에서 빼고
 * 삭제는 사용자가 결정한다.
 *
 * 옵션은 눌러서 바꾸는 32px 칸이고, 수량 · 가격 줄은 썸네일 왼쪽 끝에 맞춰 그 아래에 놓인다(시안 C8).
 *
 * 못 사는 상품에는 조작 컨트롤을 남기지 않는다 — 수량 스테퍼와 가격 자리에 사유 문구만 들어가고,
 * 옵션 칸은 회색으로 잠기며 셰브런이 사라진다. 삭제는 행 우측 상단의 X가 이미 담당하므로 버튼을 따로 두지 않는다.
 */
interface CartItemRowProps {
  item: CartItem;
  isSelected: boolean;
  onToggleSelect: (cartId: number) => void;
  onChangeQuantity: (cartId: number, quantity: number) => void;
  onPressChangeOption: (item: CartItem) => void;
  onPressRemove: (cartId: number) => void;
}

const THUMBNAIL_SIZE = 60;

export default function CartItemRow(props: CartItemRowProps) {
  const { item, isSelected, onToggleSelect, onChangeQuantity, onPressChangeOption, onPressRemove } = props;
  const { availability } = item;
  const isUnavailable = !availability.isPurchasable;

  return (
    <View
      className="flex-row px-14 py-12"
      style={{ gap: 11, borderTopWidth: 0.5, borderTopColor: "#F0F0F0" }}
    >
      <View className="pt-2">
        {/* 살 수 없는 항목은 체크를 지우지 않고 회색으로 낮춘다 — 자리가 사라지면 왜 못 고르는지 모른다 */}
        <Checkbox
          isChecked={isSelected && !isUnavailable}
          disabled={isUnavailable}
          onChange={() => onToggleSelect(item.cartId)}
        />
      </View>

      <View className="min-w-0 flex-1">
        <View className="flex-row items-start" style={{ gap: 10 }}>
          <View
            className="relative"
            style={[
              { width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE },
              // §05 판매 종료 상태 — 흑백 + 흰 베일(흑백 필터는 안드로이드만 그린다)
              isUnavailable ? { filter: [{ grayscale: 1 }] } : null,
            ]}
          >
            <Image
              source={{ uri: item.thumbnailUrl }}
              style={{ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, borderRadius: 4 }}
              resizeMode="cover"
            />
            {isUnavailable && (
              <>
                {/*
                  탈색만으로는 여전히 선명해 판매중 상품과 구분되지 않는다 — 흰 베일을 겹친다.
                  `inset-0` 클래스는 이 프로젝트에서 위치를 잡지 못해(왼쪽 위에 붙는다) absoluteFill로 덮는다
                */}
                <View
                  className="rounded-thumbnail bg-white"
                  style={[StyleSheet.absoluteFill, { opacity: 0.55 }]}
                  pointerEvents="none"
                />
                {!!availability.label && (
                  <View
                    style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}
                    pointerEvents="none"
                  >
                    <Typography
                      style={{ fontSize: 11, fontWeight: "600", lineHeight: 11 }}
                      className="text-ink76"
                    >
                      {availability.label}
                    </Typography>
                  </View>
                )}
              </>
            )}
          </View>

          <View className="min-w-0 flex-1 justify-between" style={{ minHeight: THUMBNAIL_SIZE }}>
            <View className="flex-row items-start" style={{ gap: 8 }}>
              <Typography
                style={{ fontSize: 12, lineHeight: 16.8, marginTop: 5 }}
                className={`min-w-0 flex-1 ${isUnavailable ? "text-gray62" : "text-ink80"}`}
                numberOfLines={1}
              >
                {item.productName}
              </Typography>
              {/* 누르는 칸 44 — 행 여백 쪽으로 넘쳐 아이콘만 이름 줄 오른쪽 끝에 놓인다(시안 C8) */}
              <TouchableOpacity
                onPress={() => onPressRemove(item.cartId)}
                activeOpacity={0.55}
                className="items-center justify-center"
                style={{ width: 44, height: 44, marginTop: -16, marginRight: -14, marginBottom: -10 }}
              >
                <CloseIcon size={13} color="#8E8E8E" />
              </TouchableOpacity>
            </View>

            {/* 옵션이 없는 상품은 이 칸을 통째로 생략한다 — 정작 고를 것이 없는 시트가 열린다 */}
            {!!item.optionName && (
              <TouchableOpacity
                onPress={() => onPressChangeOption(item)}
                disabled={isUnavailable}
                activeOpacity={0.55}
                className="flex-row items-center justify-between rounded-base"
                style={{
                  height: 32,
                  gap: 6,
                  paddingHorizontal: 10,
                  borderWidth: 1,
                  borderColor: isUnavailable ? "#EDEDEF" : "#E3E3E5",
                  backgroundColor: isUnavailable ? "#FAFAFA" : "#FFFFFF",
                }}
              >
                <Typography
                  style={{ fontSize: 11.5, lineHeight: 15 }}
                  className={`min-w-0 flex-1 ${isUnavailable ? "text-gray62" : "text-ink76"}`}
                  numberOfLines={1}
                >
                  {item.optionName}
                </Typography>
                {!isUnavailable && <ChevronDownIcon size={11} color="#C7C7C7" />}
              </TouchableOpacity>
            )}
          </View>
        </View>

        {isUnavailable ? (
          <Typography
            style={{ fontSize: 12, fontWeight: "500", lineHeight: 12, marginTop: 6 }}
            className="text-gray62"
          >
            {availability.message}
          </Typography>
        ) : (
          <View className="mt-11 flex-row items-end justify-between" style={{ gap: 10 }}>
            <Stepper
              value={item.quantity}
              min={1}
              max={item.stock.stock || undefined}
              onChange={quantity => onChangeQuantity(item.cartId, quantity)}
            />
            {/* 시안 C8: 정가는 가격 왼쪽에 나란히, 「원」 없이 — 위로 쌓으면 행 높이만 늘고 비교가 한눈에 안 된다 */}
            <View className="min-w-0 flex-row items-end" style={{ gap: 7 }}>
              {item.price.regularPrice > item.price.salePrice && (
                <Typography
                  style={{ fontSize: 11.5, lineHeight: 11.5, textDecorationLine: "line-through" }}
                  className="text-gray71"
                >
                  {formatPrice(item.price.regularPrice * item.quantity)}
                </Typography>
              )}
              <Typography
                style={{ fontSize: 14, fontWeight: "700", lineHeight: 14, letterSpacing: -0.2 }}
                className="text-ink"
              >
                {formatPrice(item.price.salePrice * item.quantity)}원
              </Typography>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}
