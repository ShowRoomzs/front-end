import { useState } from "react";
import { TouchableOpacity, View } from "react-native";
import Animated from "react-native-reanimated";

import ExpandChevron from "@/common/components/ExpandChevron/ExpandChevron";
import Typography from "@/common/components/Typography/Typography";
import { EXPAND_ENTERING, EXPAND_EXITING } from "@/common/constants/motion";

/**
 * 배송 조회(C10-2)의 「배송 관련 안내」 한 줄 — 공용 아코디언(고객센터 · 공지)과 달리 질문이 14이고,
 * 행 사이 선이 화면을 가로지르며, 마지막 줄 아래에는 선이 없다(시안 C10-2 1a).
 */
export default function TrackingFaqRow(props: { question: string; answer: string; isFirst: boolean }) {
  const { question, answer, isFirst } = props;
  const [isOpen, setIsOpen] = useState(false);

  return (
    <View>
      <TouchableOpacity
        onPress={() => setIsOpen(prev => !prev)}
        activeOpacity={0.55}
        className="flex-row items-start px-14 py-15"
        style={[{ gap: 10 }, !isFirst && { borderTopWidth: 0.5, borderTopColor: "#F0F0F0" }]}
      >
        <Typography
          style={{ fontSize: 14, fontWeight: isOpen ? "600" : "400", lineHeight: 20.3 }}
          className="min-w-0 flex-1 text-ink"
        >
          {question}
        </Typography>
        <View style={{ marginTop: 4 }}>
          <ExpandChevron expanded={isOpen} size={14} color="#C7C7C7" />
        </View>
      </TouchableOpacity>
      {isOpen && (
        <Animated.View entering={EXPAND_ENTERING} exiting={EXPAND_EXITING} className="bg-band p-14">
          <Typography variant="accordionAnswer" className="text-ink76">
            {answer}
          </Typography>
        </Animated.View>
      )}
    </View>
  );
}
