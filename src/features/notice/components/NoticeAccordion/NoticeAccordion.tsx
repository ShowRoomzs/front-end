import dayjs from "dayjs";
import { useState } from "react";
import { TouchableOpacity, View } from "react-native";
import Animated from "react-native-reanimated";

import ExpandChevron from "@/common/components/ExpandChevron/ExpandChevron";
import Skeleton, { SkeletonBlock } from "@/common/components/Skeleton/Skeleton";
import Typography from "@/common/components/Typography/Typography";
import { EXPAND_ENTERING, EXPAND_EXITING } from "@/common/constants/motion";
import { htmlToText } from "@/common/utils/htmlToText";
import useGetNoticeDetail from "@/features/notice/hooks/useGetNoticeDetail";
import { NoticeListItem } from "@/features/notice/types/notice";
import TermsHtmlBody from "@/features/terms/components/TermsHtmlBody/TermsHtmlBody";
import { hasNoticeHtml } from "@/features/terms/utils/termsHtml";

/**
 * 공지 한 줄 — 탭하면 본문이 그 자리에서 펼쳐진다 (C17).
 *
 * 본문은 펼칠 때 받아온다. 목록만으로 읽을지 말지 정하는 화면이라, 열지 않을 공지의 본문까지
 * 미리 받아 둘 이유가 없다. 어드민 편집기가 만든 사진 · 표 · 링크는 넣은 대로 그리고(AJ-37),
 * 태그가 없는 옛 공지는 줄바꿈을 살려 글자로 그린다.
 *
 * [중요]는 로즈 채움 배지다 — 공지 목록에서 지금 꼭 읽어야 하는 것을 가리키는 신호라
 * 이 화면만의 작은 딱지(R4 · 좌우 6 · 줄 높이 18, 어드민 시안 09 E1)를 쓴다. 날짜는 그 옆에 한 단계 흐리게 둔다.
 */
interface NoticeAccordionProps {
  item: NoticeListItem;
}

export default function NoticeAccordion(props: NoticeAccordionProps) {
  const { item } = props;
  const [isOpen, setIsOpen] = useState(false);
  const { data: detail, isLoading } = useGetNoticeDetail(isOpen ? item.id : undefined);
  const isHtml = hasNoticeHtml(detail?.content ?? "");

  return (
    <View className="border-t-[0.5px] border-dividerProduct bg-white">
      <TouchableOpacity
        onPress={() => setIsOpen(prev => !prev)}
        activeOpacity={0.55}
        className="flex-row items-start px-14 py-16"
        style={{ gap: 10 }}
      >
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center" style={{ gap: 6 }}>
            {item.pinned && (
              <View className="bg-rose" style={{ borderRadius: 4, paddingHorizontal: 6 }}>
                <Typography
                  style={{ fontSize: 11, fontWeight: "600", lineHeight: 18 }}
                  className="text-white"
                >
                  중요
                </Typography>
              </View>
            )}
            <Typography style={{ fontSize: 11.5, lineHeight: 18 }} className="text-gray45">
              {dayjs(item.createdDate).format("YYYY.MM.DD")}
            </Typography>
          </View>

          <Typography
            style={{ fontSize: 14.5, fontWeight: isOpen ? "600" : "500", lineHeight: 21, marginTop: 5 }}
            className="text-ink"
          >
            {item.title}
          </Typography>
        </View>

        {/* 제목 줄에 시선이 맞도록 아래로 내린다 — 배지·날짜 줄이 위에 한 줄 더 있다 */}
        <View style={{ marginTop: 26 }}>
          <ExpandChevron expanded={isOpen} size={14} color="#C7C7C7" />
        </View>
      </TouchableOpacity>

      {isOpen && (
        <Animated.View
          entering={EXPAND_ENTERING}
          exiting={EXPAND_EXITING}
          className="bg-band"
          // HTML 본문은 마지막 블록이 아래 여백 10을 갖고 있다(시안 E1 — 8 + 10)
          style={{ paddingHorizontal: 14, paddingTop: 16, paddingBottom: isHtml ? 8 : 18 }}
        >
          {!!detail && isHtml && <TermsHtmlBody html={detail.content} variant="notice" />}
          {!!detail && !isHtml && (
            <Typography style={{ fontSize: 13.5, lineHeight: 23.6 }} className="text-ink76">
              {htmlToText(detail.content)}
            </Typography>
          )}
          {(isLoading || !detail) && (
            <Skeleton>
              <View style={{ gap: 12, paddingVertical: 5 }}>
                <SkeletonBlock width="94%" height={11} />
                <SkeletonBlock width="86%" height={11} />
                <SkeletonBlock width="52%" height={11} sub />
              </View>
            </Skeleton>
          )}
        </Animated.View>
      )}
    </View>
  );
}
