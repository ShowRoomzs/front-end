import { useCallback } from "react";
import { View } from "react-native";

import { DocumentIcon } from "@/common/components/DsIcon/icons";
import EmptyState from "@/common/components/EmptyState/EmptyState";
import PagingList from "@/common/components/PagingList/PagingList";
import ScreenHeader from "@/common/components/ScreenHeader/ScreenHeader";
import { useMypageNavigation } from "@/common/router";
import NoticeAccordion from "@/features/notice/components/NoticeAccordion/NoticeAccordion";
import NoticeRowSkeleton from "@/features/notice/components/NoticeRowSkeleton/NoticeRowSkeleton";
import useGetNoticeList from "@/features/notice/hooks/useGetNoticeList";
import { NoticeListItem } from "@/features/notice/types/notice";

/**
 * C17 공지사항 — 운영자 게시 정적 콘텐츠.
 *
 * 최신순에 [중요]가 상단 고정이고(정렬은 서버가 한다), 항목을 탭하면 본문이 그 자리에서 펼쳐진다.
 * 목록에서 상세로 넘어가지 않는 이유는 공지가 대개 몇 문단이라, 화면을 옮길 만큼의 내용이 아니어서다.
 */
export default function NoticeListView() {
  const navigation = useMypageNavigation();
  const { notices, pageInfo, isFetching, fetchNextPage } = useGetNoticeList();

  const renderItem = useCallback(({ item }: { item: NoticeListItem }) => <NoticeAccordion item={item} />, []);

  return (
    <View className="flex-1 bg-white">
      <ScreenHeader title="공지사항" centerTitle onPressBack={navigation.goBack} />
      <PagingList<NoticeListItem>
        data={notices}
        pageInfo={pageInfo}
        isLoading={isFetching}
        onLoadMore={fetchNextPage}
        renderItem={renderItem}
        skeleton={<NoticeRowSkeleton />}
        skeletonCount={10}
        showsVerticalScrollIndicator={false}
        // 빈 안내가 남는 세로 공간을 차지해야 가운데 정렬이 의미를 갖는다
        contentContainerStyle={{ flexGrow: 1 }}
        ListEmptyComponent={
          isFetching ? undefined : (
            <EmptyState
              fill
              icon={<DocumentIcon size={50} color="#D8D8DA" />}
              title="등록된 공지사항이 없어요"
            />
          )
        }
      />
    </View>
  );
}
