import { RouteProp, StackActions, useRoute } from "@react-navigation/native";
import { TouchableOpacity, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import ScreenHeader from "@/common/components/ScreenHeader/ScreenHeader";
import Typography from "@/common/components/Typography/Typography";
import { toast } from "@/common/providers/ToastProvider";
import { useAuthNavigation } from "@/common/router";
import { AUTH_ROUTES } from "@/common/router/routes";
import { AuthStackParamList } from "@/common/router/types";
import AuthNoticeLayout from "@/features/auth/components/AuthNoticeLayout/AuthNoticeLayout";
import {
  identityFailureCopy,
  isRetryableIdentityFailure,
} from "@/features/auth/services/identityVerificationService";

/**
 * C0 PASS 인증 실패 · 타임아웃.
 *
 * 시간 초과 · 창 닫힘 · 통신사 불일치를 한 화면으로 묶는다 — 사용자에게는 원인 구분보다
 * "다시 하면 된다"가 중요하다.
 *
 * 14세 차단과 **결정적으로 다른 점**은 재시도가 정상 경로라는 것이다. 그래서 [다시 인증하기]가
 * 로즈 채움 주액션이고, 앱 문제로 계속 막힐 때를 위한 [문자로 인증하기]를 보조로 둔다.
 * 시계 아이콘은 회색(중립)이다 — 실패는 오류가 아니라 일시적 중단이라 로즈/경고색을 쓰지 않는다.
 *
 * 다시 해도 결과가 같은 두 경우만 문구 · 주액션이 다르다 — 명의 중복(`IDENTITY_ALREADY_REGISTERED`)과
 * 가입 토큰 만료(5분 · 401). 이때 [다시 인증하기]는 같은 실패를 되풀이하므로 로그인 화면으로 돌려보낸다.
 */
export default function VerifyFailedView() {
  const route = useRoute<RouteProp<AuthStackParamList, typeof AUTH_ROUTES.VERIFY_FAILED>>();
  const navigation = useAuthNavigation();
  const { registerToken, onSuccessLogin, reason } = route.params;
  const copy = identityFailureCopy(reason);
  const canRetry = isRetryableIdentityFailure(reason);

  const handleRetry = () => {
    if (!canRetry) {
      // 14세 차단(AgeRestrictedView)과 같은 길 — 로그인 첫 화면으로. 로그인 뒤 할 일은 그대로 넘긴다
      navigation.dispatch(StackActions.popTo(AUTH_ROUTES.AUTH_HOME, { onSuccessLogin }));
      return;
    }
    // 내비게이션 7의 navigate는 뒤로 가지 않고 새로 쌓는다 — 실패할 때마다 「인증 → 실패」가 한 벌씩 쌓여
    // 뒤로 가기를 여러 번 눌러야 했다(12-05 실폰). 원래 인증 화면으로 돌아간다
    navigation.dispatch(StackActions.popTo(AUTH_ROUTES.IDENTITY_VERIFY, { registerToken, onSuccessLogin }));
  };

  return (
    <View className="flex-1 bg-white">
      <ScreenHeader title="본인인증" onPressBack={navigation.goBack} />

      <AuthNoticeLayout
        iconBackgroundColor="#F4F4F5"
        icon={
          <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
            <Path
              d="M12 6v6l4 2"
              stroke="#8E8E8E"
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle cx={12} cy={12} r={8.5} stroke="#8E8E8E" strokeWidth={1.7} />
          </Svg>
        }
        title={copy.title}
        description={copy.description}
        notice={
          canRetry ? "계속 실패하면 PASS 앱이 최신 버전인지\n확인하거나 문자 인증을 이용해 주세요" : undefined
        }
        footer={
          <>
            <TouchableOpacity
              onPress={handleRetry}
              activeOpacity={0.75}
              className="h-52 flex-row items-center justify-center rounded-base bg-rose"
            >
              <Typography variant="buttonPrimary" className="text-white">
                {canRetry ? "다시 인증하기" : "로그인 화면으로"}
              </Typography>
            </TouchableOpacity>

            {canRetry && (
              <TouchableOpacity
                onPress={() => toast.show("문자 인증은 PASS 인증창에서 선택할 수 있어요")}
                activeOpacity={0.55}
                className="h-44 flex-row items-center justify-center"
              >
                <Typography
                  style={{ fontSize: 13.5, fontWeight: "500", lineHeight: 13.5 }}
                  className="text-gray45"
                >
                  문자로 인증하기
                </Typography>
              </TouchableOpacity>
            )}
          </>
        }
      />
    </View>
  );
}
