import { BottomSheetView } from "@gorhom/bottom-sheet";
import { useCallback, useState } from "react";
import { Clipboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import PressableRow from "@/common/components/PressableRow/PressableRow";
import Typography from "@/common/components/Typography/Typography";
import { toast } from "@/common/providers/ToastProvider";
import { warningHaptic } from "@/common/utils/haptics";
import { SUSPENSION_BLOCKED } from "@/features/account/constants/suspension";
import { useSuspension } from "@/features/account/hooks/useAccountStatus";
import ReportSheetContent from "@/features/post/components/ReportSheetContent/ReportSheetContent";

/**
 * 게시물 ⋯ 메뉴 — 카드와 상세의 점 세 개에서 열린다. 순서는 시안 C5: 신고 · 그만 보기 · 링크 복사.
 *
 * **신고를 바로 띄우지 않고 메뉴를 한 겹 둔다.** ⋯를 누르는 이유가 신고만은 아닌데 사유 목록이
 * 곧장 뜨면, 링크를 얻으려던 사람이 신고 화면을 마주하게 된다. 사유를 고르는 일은 그 다음이다.
 *
 * 시트를 갈아 끼우지 않고 **한 시트 안에서 단계만 바꾸는** 이유는, 닫았다 여는 사이에 배경이
 * 번쩍이고 높이가 튀기 때문이다.
 *
 * [이 쇼룸의 게시물 그만 보기]는 쇼룸 **차단**이다(App Store 심사 1.2) — 그 쇼룸의 게시물이 피드 · 검색에서
 * 빠진다. 되돌리기는 쇼룸 프로필 [차단 해제] · 설정 > 차단한 쇼룸. 로그인 확인 · 요청은 부르는 쪽이 한다
 * (`onPressBlock` — 시트는 화면 밖에 그려져 내비게이션을 직접 쓰지 않는다).
 *
 * 행은 공용 SheetList(14.5 · 화살표)와 달리 시안 C5대로 높이 56 · 15.5 / 400 · 화살표 없음이다 — 다음 화면이 아니라
 * 그 자리에서 끝나는 동작이 섞여 있다.
 */
interface PostMoreSheetContentProps {
  postId: number;
  onClose: () => void;
  onPressBlock: () => void;
}

type MoreStep = "menu" | "report";

type MoreAction = "report" | "block" | "copyLink";

const MENU_ITEMS: Array<{ value: MoreAction; label: string }> = [
  { value: "report", label: "게시물 신고" },
  { value: "block", label: "이 쇼룸의 게시물 그만 보기" },
  { value: "copyLink", label: "링크 복사" },
];
const MIN_BOTTOM_PADDING = 24;

/** 앱 스킴 딥링크 — 게시물을 공유하면 앱이 설치된 기기에서 그 게시물로 바로 열린다 */
function buildPostLink(postId: number) {
  return `showroomz://post/${postId}`;
}

export default function PostMoreSheetContent(props: PostMoreSheetContentProps) {
  const { postId, onClose, onPressBlock } = props;
  const [step, setStep] = useState<MoreStep>("menu");
  const suspension = useSuspension();
  const { bottom } = useSafeAreaInsets();

  const handleSelect = useCallback(
    (action: MoreAction) => {
      if (action === "report") {
        // C20 — 정지 중에는 신고 사유를 고르기 전에 막는다(고른 뒤 409로 막히면 고른 수고가 버려진다)
        if (suspension) {
          onClose();
          warningHaptic();
          toast.show(SUSPENSION_BLOCKED.REPORT);
          return;
        }
        setStep("report");
        return;
      }
      if (action === "block") {
        onClose();
        onPressBlock();
        return;
      }
      Clipboard.setString(buildPostLink(postId));
      onClose();
      toast.success("링크를 복사했어요");
    },
    [onClose, onPressBlock, postId, suspension]
  );

  if (step === "report") {
    return <ReportSheetContent postId={postId} onClose={onClose} />;
  }

  return (
    <BottomSheetView style={{ paddingBottom: Math.max(bottom, MIN_BOTTOM_PADDING) }}>
      {MENU_ITEMS.map((item, index) => (
        <PressableRow
          key={item.value}
          onPress={() => handleSelect(item.value)}
          className="flex-row items-center px-20"
          style={
            index > 0
              ? { minHeight: 56.5, borderTopWidth: 0.5, borderTopColor: "#F0F0F0" }
              : { minHeight: 56 }
          }
        >
          <Typography style={{ fontSize: 15.5, lineHeight: 20.9 }} className="text-ink76">
            {item.label}
          </Typography>
        </PressableRow>
      ))}
    </BottomSheetView>
  );
}
