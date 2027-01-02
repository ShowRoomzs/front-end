import { NativeStackHeaderProps } from "@react-navigation/native-stack";
import { TouchableOpacity } from "react-native";

import Header from "@/common/components/Header/Header";
import Icon from "@/common/components/Icon/Icon";
import { AUTH_ROUTES } from "@/common/router/routes";
import { AuthStackParamList } from "@/common/router/types";
import { COMMON_ASSETS } from "@/common/utils/assets";

/** 가입 동의 줄과 서버 문서 이름 그대로 적는다 */
const TERMS_TITLE: Record<AuthStackParamList[typeof AUTH_ROUTES.TERMS]["termsType"], string> = {
  service: "서비스 이용약관",
  privacy: "개인정보 처리방침",
  marketing: "광고성 정보 수신 동의",
  marketingPrivacy: "마케팅 목적의 개인정보 수집 및 이용 동의",
};

/**
 * 네비게이터가 `header`로 이 함수를 컴포넌트가 아니라 **함수로 부른다** — 훅을 쓰면 부르는 쪽의
 * 훅 개수가 달라져 화면 전체가 멈춘다(React #310). 훅을 넣지 말 것.
 */
export default function TermsHeader(props: NativeStackHeaderProps) {
  const { navigation, route } = props;
  const termsType = (route.params as AuthStackParamList[typeof AUTH_ROUTES.TERMS]).termsType;

  return (
    <Header
      className="px-20 py-20"
      renderRight={
        <TouchableOpacity activeOpacity={0.55} onPress={() => navigation.goBack()}>
          <Icon icon={COMMON_ASSETS.closeBlack} />
        </TouchableOpacity>
      }
      title={TERMS_TITLE[termsType]}
    />
  );
}
