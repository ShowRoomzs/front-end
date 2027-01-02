import { StyleProp, View, ViewStyle } from "react-native";

import Typography from "@/common/components/Typography/Typography";

/** 섹션 라벨 — 12 / 600 · #8E8E8E. 화면마다 같은 규격을 쓴다 */
interface SectionLabelProps {
  label: string;
  /** 쓰는 쪽 여백 — NativeWind가 `style`로 바꿔 넘기므로 아래에서는 `style`을 받는다 */
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export default function SectionLabel(props: SectionLabelProps) {
  const { label, style } = props;

  return (
    <View className="px-14 pb-10 pt-10" style={style}>
      <Typography variant="sectionLabel" className="text-gray55">
        {label}
      </Typography>
    </View>
  );
}
