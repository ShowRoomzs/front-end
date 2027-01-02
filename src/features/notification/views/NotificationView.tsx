import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Linking, TouchableOpacity, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import Avatar from "@/common/components/Avatar/Avatar";
import ComingSoonView from "@/common/components/ComingSoon/ComingSoonView";
import DevMockSwitch from "@/common/components/DevMockSwitch/DevMockSwitch";
import { ChatDotsIcon, DocumentIcon } from "@/common/components/DsIcon/icons";
import EmptyState from "@/common/components/EmptyState/EmptyState";
import ScreenHeader from "@/common/components/ScreenHeader/ScreenHeader";
import { SkeletonBlock, SkeletonOverlay, SkeletonRepeat } from "@/common/components/Skeleton/Skeleton";
import Typography from "@/common/components/Typography/Typography";
import { queryClient } from "@/common/lib/queryClient";
import { useBottomSheetContext } from "@/common/providers/BottomSheetProvider";
import { useCommonNavigation, useMainNavigation } from "@/common/router";
import { HOME_ROUTES, MYPAGE_ROUTES, ROOT_ROUTES } from "@/common/router/routes";
import { SUSPENSION_SHEET_ID } from "@/features/account/constants/suspension";
import { HOME_SUMMARY_QUERY_KEY } from "@/features/home/hooks/useHomeSummary";
import { HomeSummary } from "@/features/home/types/home";
import { NOTIFICATION_QUERY_KEY } from "@/features/notification/constants/queryKey";
import { notificationService } from "@/features/notification/services/notificationService";
import { NotificationItem, NotificationListResponse } from "@/features/notification/types/notification";
import { openNotificationTarget } from "@/features/notification/utils/openNotificationTarget";
import { Thumb } from "@/features/order/components/OrderParts/OrderParts";
import { formatMonthDay } from "@/features/order/utils/orderFormat";
import { usePushPermission } from "@/features/push/hooks/usePushPermission";
import { useGetNotificationSettings } from "@/features/setting/hooks/useGetNotificationSettings";

/**
 * C11 알림 — C1 홈 상단 종에서만 들어온다. 단일 목록 + 날짜 구분(오늘 · 최근 7일 · 이전), 90일 보관, 필터 없음.
 *
 * - 앞 이미지 3종: 주문 · 배송 · 반품은 상품 썸네일(R4), 쇼룸 소식은 아바타(진행 중 공구면 로즈 링),
 *   문의 · 약관 · 계정 같은 서비스 알림은 회색 아이콘(문의만 말풍선, 나머지는 문서). 문장에서 대상(`emphasis`)만
 *   굵게 둔다 — `emphasis`가 `title` 안에 없으면 굵게 두지 않고 문장만 그린다.
 * - 할 일(회수 송장 · 재발송비)은 주문 내역과 같은 로즈 한 줄 + 기한.
 * - 광고성은 시간 앞에 「광고」. 광고 수신에 동의하지 않았으면 광고성 행을 빼고 동의 안내를 위에 둔다.
 * - 탭하면 읽음 처리하고 대상 화면으로 간다. 목록에 들어오면 종 배지만 초기화한다.
 *
 * ⚠️ 알림 API는 back-end main(2026-10-24)에 있지만 개발 서버에 없다 — 404면 「준비 중」을 그린다.
 * 기기 알림 꺼짐 안내는 실제 알림 권한(usePushPermission)을 읽는다 — OS 설정에서 돌아오면 다시 읽는다.
 */
type DevNotificationMock = "OFF" | "LIST" | "EMPTY" | "OS_OFF" | "AD_OFF";

const DEV_NOTIFICATION_OPTIONS: Array<{ value: DevNotificationMock; label: string }> = [
  { value: "OFF", label: "실제" },
  { value: "LIST", label: "목록" },
  { value: "EMPTY", label: "빈 상태" },
  { value: "OS_OFF", label: "기기 알림 꺼짐" },
  { value: "AD_OFF", label: "광고 미동의" },
];

/** 배송 추적이 멈춰 재발송 · 환불을 골라야 하는 알림(「처리 방법 선택 필요」) */
const TODO_TYPE_WITHOUT_DUE = "ORDER_STALL_CHOICE_OPENED";

const EMPTY_PAGE: NotificationListResponse = {
  content: [],
  pageInfo: { currentPage: 1, totalPages: 0, totalResults: 0, limit: 20, hasNext: false },
};

/** 10분 전 · 1시간 전 · 2일 전 · 그보다 오래면 10.01 */
function formatNotificationTime(value: string) {
  const target = dayjs(value);
  const now = dayjs();
  const minutes = now.diff(target, "minute");

  if (minutes < 1) {
    return "방금";
  }
  if (minutes < 60) {
    return `${minutes}분 전`;
  }
  const hours = now.diff(target, "hour");

  if (hours < 24) {
    return `${hours}시간 전`;
  }
  const days = now.startOf("day").diff(target.startOf("day"), "day");

  return days < 7 ? `${days}일 전` : target.format("MM.DD");
}

function groupLabel(value: string) {
  const days = dayjs().startOf("day").diff(dayjs(value).startOf("day"), "day");

  if (days <= 0) {
    return "오늘";
  }
  return days < 7 ? "최근 7일" : "이전";
}

type Row =
  | { kind: "header"; key: string; label: string }
  | { kind: "item"; key: string; item: NotificationItem };

export default function NotificationView() {
  const navigation = useCommonNavigation();
  const mainNavigation = useMainNavigation();
  const { open: openSheet } = useBottomSheetContext();
  const [devMock, setDevMock] = useState<DevNotificationMock>("OFF");
  const [readIds, setReadIds] = useState<Array<number>>([]);
  const { data: settings } = useGetNotificationSettings();

  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: [NOTIFICATION_QUERY_KEY, devMock],
    queryFn: async ({ pageParam }) => {
      if (__DEV__ && devMock !== "OFF") {
        if (devMock === "EMPTY") {
          return EMPTY_PAGE;
        }
        const { buildNotificationMock } = await import("@/features/notification/mocks/notificationMock");

        return buildNotificationMock();
      }
      return notificationService.getList(pageParam);
    },
    initialPageParam: 1,
    getNextPageParam: lastPage =>
      lastPage?.pageInfo.hasNext ? lastPage.pageInfo.currentPage + 1 : undefined,
  });

  const { mutate: markRead } = useMutation({ mutationFn: notificationService.markRead });

  // 목록에 들어오면 종 배지만 초기화한다 — 각 알림의 읽음(로즈 점)은 탭할 때 따로 처리한다
  useEffect(() => {
    void notificationService
      .seeBadge()
      .then(() =>
        queryClient.setQueryData<HomeSummary>([HOME_SUMMARY_QUERY_KEY], summary =>
          summary ? { ...summary, notificationBadgeCount: 0 } : summary
        )
      )
      .catch(() => undefined);
  }, []);

  const isUnavailable = !!data && data.pages[0] === null;
  const isAdAgreed = devMock === "AD_OFF" ? false : (settings?.marketingAgree ?? true);
  const isPushGranted = usePushPermission();
  const isOsOff = devMock === "OS_OFF" || (devMock === "OFF" && !isPushGranted);

  const rows = useMemo(() => {
    const items = (data?.pages ?? [])
      .flatMap(page => page?.content ?? [])
      .filter(item => isAdAgreed || !item.advertising);
    const result: Array<Row> = [];

    let lastLabel = "";

    items.forEach(item => {
      const label = groupLabel(item.createdAt);

      if (label !== lastLabel) {
        result.push({ kind: "header", key: `h-${label}`, label });
        lastLabel = label;
      }
      result.push({ kind: "item", key: `n-${item.notificationId}`, item });
    });
    return result;
  }, [data, isAdAgreed]);

  const goMypage = (screen: string, params?: object) =>
    mainNavigation.navigate(ROOT_ROUTES.HOME, {
      screen: HOME_ROUTES.MYPAGE,
      params: { screen, params } as never,
    });

  /** 대상 화면으로 — 갈 곳이 없거나 앱이 아직 모르는 대상이면 읽음만 처리한다 */
  const handlePress = (item: NotificationItem) => {
    if (!item.read && !readIds.includes(item.notificationId)) {
      setReadIds(previous => [...previous, item.notificationId]);
      if (devMock === "OFF") {
        markRead(item.notificationId);
      }
    }
    // 계정 상태는 화면이 아니라 시트다 — 나머지는 푸시를 눌렀을 때와 같은 규칙(openNotificationTarget)
    if (item.target.type === "ACCOUNT_STATUS") {
      openSheet(SUSPENSION_SHEET_ID);
      return;
    }
    openNotificationTarget(item.target);
  };

  if (isUnavailable && devMock === "OFF") {
    return (
      <View className="flex-1 bg-white">
        <ComingSoonView
          title="알림"
          description="공구 소식과 주문 알림을 여기로 모으고 있어요."
          onPressBack={navigation.goBack}
        />
        <DevMockSwitch
          label="DEV 알림"
          options={DEV_NOTIFICATION_OPTIONS}
          current={devMock}
          onPick={setDevMock}
        />
      </View>
    );
  }

  const renderRow = ({ item: row }: { item: Row }) => {
    if (row.kind === "header") {
      return (
        <Typography
          style={{ fontSize: 12, fontWeight: "600", lineHeight: 12 }}
          className="px-14 pb-4 pt-18 text-gray55"
        >
          {row.label}
        </Typography>
      );
    }
    return (
      <NotificationRow
        item={row.item}
        isUnread={!row.item.read && !readIds.includes(row.item.notificationId)}
        onPress={() => handlePress(row.item)}
      />
    );
  };

  return (
    <View className="flex-1 bg-white">
      <ScreenHeader title="알림" onPressBack={navigation.goBack} />

      <View className="flex-1">
        {!isLoading && (
          <FlatList
            data={rows}
            keyExtractor={row => row.key}
            renderItem={renderRow}
            onEndReached={() => hasNextPage && !isFetchingNextPage && void fetchNextPage()}
            contentContainerStyle={{ flexGrow: 1 }}
            ListHeaderComponent={
              <>
                <DevMockSwitch
                  label="DEV 알림"
                  options={DEV_NOTIFICATION_OPTIONS}
                  current={devMock}
                  onPick={setDevMock}
                />
                {isOsOff && (
                  <NoticeBar
                    text="기기 알림이 꺼져 있어 주문 · 배송 소식을 놓칠 수 있어요"
                    action="설정 열기"
                    onPress={() => void Linking.openSettings()}
                  />
                )}
                {!isAdAgreed && (
                  <NoticeBar
                    text="팔로우한 쇼룸의 새 공구 알림은 광고성 정보 수신에 동의해야 받을 수 있어요"
                    action="동의하기"
                    icon="store"
                    onPress={() => goMypage(MYPAGE_ROUTES.SETTINGS)}
                  />
                )}
              </>
            }
            ListEmptyComponent={
              <EmptyState
                fill
                icon={<EmptyBellIcon />}
                title="아직 받은 알림이 없어요"
                description={"주문 · 배송 소식과 팔로우한 쇼룸의\n새 공구를 여기서 알려드려요"}
              />
            }
            ListFooterComponent={
              rows.length > 0 ? (
                <Typography
                  style={{ fontSize: 12, lineHeight: 20.4 }}
                  className="px-14 pb-30 pt-22 text-center text-gray45"
                >
                  최근 90일 알림까지 보여드려요
                </Typography>
              ) : null
            }
          />
        )}

        <SkeletonOverlay visible={isLoading}>
          <SkeletonRepeat count={9}>
            <NotificationRowSkeleton />
          </SkeletonRepeat>
        </SkeletonOverlay>
      </View>
    </View>
  );
}

/** 알림 행 자리 표시 — NotificationRow와 같은 틀(px-14 · py-12 · 간격 12 · 이미지 44 · 문장 두 줄 + 시각) */
function NotificationRowSkeleton() {
  return (
    <View className="flex-row items-start px-14" style={{ gap: 12, paddingVertical: 12 }}>
      <SkeletonBlock width={44} height={44} radius={22} />
      <View className="min-w-0 flex-1" style={{ gap: 7, paddingTop: 4 }}>
        <SkeletonBlock width="86%" height={11} />
        <SkeletonBlock width="54%" height={11} />
        <SkeletonBlock width="18%" height={9} sub />
      </View>
    </View>
  );
}

/** 빈 화면의 종 — 큰 그림은 선을 1.2로 가늘게 쓴다(시안 C11 1b) */
function EmptyBellIcon() {
  return (
    <Svg width={50} height={50} viewBox="0 0 24 24" fill="none" stroke="#D8D8DA" strokeWidth={1.2}>
      <Path d="M6 9.6a6 6 0 0 1 12 0v4.9l1.6 3H4.4l1.6-3z" />
      <Path d="M9.8 20.4h4.4" />
    </Svg>
  );
}

function NoticeBar(props: { text: string; action: string; onPress: () => void; icon?: "bell" | "store" }) {
  return (
    <View
      className="mx-14 flex-row items-center rounded-base bg-band"
      style={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 13, gap: 10 }}
    >
      {/* 광고성 미동의 안내는 상점 — 막힌 것이 「쇼룸의 새 공구」 소식이라서(시안 C11) */}
      {props.icon === "store" ? (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 4.5h16l1.4 4.2a3 3 0 0 1-5.8 1 3 3 0 0 1-5.6 0 3 3 0 0 1-5.8-1z"
            stroke="#737373"
            strokeWidth={1.5}
            strokeLinejoin="miter"
          />
          <Path d="M5 10.8V20h14v-9.2" stroke="#737373" strokeWidth={1.5} strokeLinejoin="miter" />
        </Svg>
      ) : (
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15zM10 20.5h4"
            stroke="#737373"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </Svg>
      )}
      <Typography style={{ fontSize: 12.5, lineHeight: 19.4 }} className="min-w-0 flex-1 text-ink76">
        {props.text}
      </Typography>
      <TouchableOpacity
        onPress={props.onPress}
        activeOpacity={0.55}
        style={{ paddingVertical: 12, marginVertical: -12 }}
      >
        <Typography
          style={{ fontSize: 12.5, fontWeight: "600", lineHeight: 12.5, textDecorationLine: "underline" }}
          className="text-ink76"
        >
          {props.action}
        </Typography>
      </TouchableOpacity>
    </View>
  );
}

function NotificationRow(props: { item: NotificationItem; isUnread: boolean; onPress: () => void }) {
  const { item, isUnread, onPress } = props;
  const emphasisAt = item.emphasis ? item.title.indexOf(item.emphasis) : -1;
  const before = emphasisAt >= 0 ? item.title.slice(0, emphasisAt) : item.title;
  const after = emphasisAt >= 0 ? item.title.slice(emphasisAt + (item.emphasis?.length ?? 0)) : "";
  // 처리 방법 선택은 서버가 기한을 모르면 `todoDueAt` 없이 보낸다 — 그래도 할 일이라 로즈로 둔다(시안 C11)
  const isTodo = !!item.todoDueAt || item.type === TODO_TYPE_WITHOUT_DUE;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.55}
      className="flex-row items-start px-14"
      style={{ gap: 12, paddingVertical: 12 }}
    >
      {item.imageKind === "AVATAR" && (
        <Avatar imageUrl={item.imageUrl} size={44} hasOngoingGroupBuy={item.liveGroupBuy} />
      )}
      {item.imageKind === "THUMB" && <Thumb uri={item.imageUrl} size={44} />}
      {(item.imageKind === "ICON" || !item.imageKind) && (
        <View className="items-center justify-center rounded-full bg-fill" style={{ width: 44, height: 44 }}>
          {/*
            시안 C11(11-26): 문의(답변 · 처리 중)만 말풍선, 그 밖(약관 · 설정 · 계정 정지/해제)은 문서.
            계정 알림의 문서 아이콘은 시안도 임시라고 적어 둔 값이다
          */}
          {item.category === "문의" || item.target.type === "INQUIRY" ? <ChatDotsIcon /> : <DocumentIcon />}
        </View>
      )}

      <View className="min-w-0 flex-1" style={{ paddingTop: 1 }}>
        <Typography style={{ fontSize: 14, lineHeight: 21 }} className="text-ink">
          {before}
          {emphasisAt >= 0 && (
            <Typography style={{ fontSize: 14, fontWeight: "600", lineHeight: 21 }} className="text-ink">
              {item.emphasis}
            </Typography>
          )}
          {after}
        </Typography>
        {!!item.body && (
          <Typography
            style={{
              fontSize: 12.5,
              fontWeight: isTodo ? "600" : "400",
              lineHeight: 17.5,
              marginTop: 4,
            }}
            className={isTodo ? "text-roseText" : "text-gray45"}
          >
            {/* 할 일 기한은 UTC 순간(`…Z`, 한국 23:59:59 = 14:59:59Z) — 한국 날짜로 옮겨 읽는다 */}
            {item.todoDueAt ? `${item.body} · ${formatMonthDay(item.todoDueAt)}까지` : item.body}
          </Typography>
        )}
        <Typography style={{ fontSize: 12, lineHeight: 12, marginTop: 5 }} className="text-gray45">
          {item.advertising
            ? `광고 · ${formatNotificationTime(item.createdAt)}`
            : formatNotificationTime(item.createdAt)}
        </Typography>
      </View>

      <View
        className="rounded-full"
        style={{ width: 7, height: 7, marginTop: 8, backgroundColor: isUnread ? "#F2456E" : "transparent" }}
      />
    </TouchableOpacity>
  );
}
