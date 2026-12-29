import { useQuery } from "@tanstack/react-query";

import { INQUIRY_QUERY_KEY } from "@/features/inquiry/constants/queryKey";
import { inquiryService } from "@/features/inquiry/services/inquiryService";
import { ClaimDetailItem } from "@/features/order/types/claim";

const PAGE_SIZE = 50;

/**
 * 판정이 끝난 반려 이의가 있는 요청 id들 (AH-34 — 이의는 한 건에 한 번만).
 *
 * 반품 · 교환 상세 응답에는 이의를 낼 수 있는지가 없어, 내 문의에서 **답변이 달린 이의**(서버에서는 답변이 곧
 * 판정이다)를 찾는다. 답변 전에 지운 이의는 문의도 사라지므로 세지 않는다. 문의는 최신순이라 반려 시각보다 오래된
 * 문의가 나오면 그만 읽는다.
 */
export function useGetJudgedDisputes(items: Array<ClaimDetailItem>) {
  const claimIds = items.map(item => item.claimId);

  return useQuery({
    // 문의를 쓰거나 지우면 함께 다시 읽도록 문의 내역 키 아래에 둔다
    queryKey: [INQUIRY_QUERY_KEY.INQUIRY_HISTORY, "judgedDisputes", claimIds],
    queryFn: async () => {
      const since = Math.min(...items.map(item => Date.parse(item.rejection?.rejectedAt ?? "") || 0));
      const judged: Array<number> = [];

      for (let page = 1; ; page += 1) {
        const { content, pageInfo } = await inquiryService.getHistory({
          status: "ANSWERED",
          page,
          size: PAGE_SIZE,
        });

        content.forEach(({ claimId }) => {
          if (claimId && claimIds.includes(claimId)) {
            judged.push(claimId);
          }
        });
        const oldest = content.at(-1);

        if (!pageInfo.hasNext || !oldest || Date.parse(oldest.createdAt) < since) {
          return judged;
        }
      }
    },
    enabled: items.length > 0,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}
