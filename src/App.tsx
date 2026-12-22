import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { QueryClientProvider } from "@tanstack/react-query";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import LoginRequiredHost from "@/common/components/LoginRequiredHost/LoginRequiredHost";
import { useInit } from "@/common/hooks/useInit";
import { queryClient } from "@/common/lib/queryClient";
import PortalProvider from "@/common/providers/PortalProvider/PortalProvider";
import SplashProvider, { NATIVE_FADE_MS } from "@/common/providers/SplashProvider/SplashProvider";
import { linking } from "@/common/router/linking";
import { navigationRef } from "@/common/router/navigationRef";
import AccountStatusHost from "@/features/account/components/AccountStatusHost";
import IdentityRedirectHost from "@/features/auth/components/IdentityRedirectHost/IdentityRedirectHost";
import PaymentRedirectHost from "@/features/order/components/PaymentRedirectHost/PaymentRedirectHost";
import PushHost from "@/features/push/components/PushHost";
import MainNavigator from "@/navigators/MainNavigator";

// 네이티브 스플래시는 SplashProvider가 워드마크 오버레이를 띄운 뒤에 닫는다
SplashScreen.preventAutoHideAsync();
// 안드로이드 네이티브 스플래시(흰 화면)가 걷히는 길이 — 그 아래 워드마크가 이 시간 동안 페이드인된다(시안 C19, 0.2초)
SplashScreen.setOptions({ duration: NATIVE_FADE_MS, fade: true });

/** 웹 탭 제목 — app.config.ts web.name · public/index.html <title>과 같은 문장(12.22 대표) */
const WEB_DOCUMENT_TITLE = "쇼룸즈 | 좋아하는 인플루언서의 공구";

const THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: "#FFFFFF",
  },
};

export default function App() {
  const isReady = useInit();

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView className="flex-1">
        <SafeAreaProvider className="flex-1">
          {/*
            앱 배경이 흰색으로 통일돼 있어 상태바 아이콘은 항상 어둡게 둔다.
            edgeToEdgeEnabled(app.config.ts)라 시스템이 자동으로 대비를 맞춰 주지 않는다.
          */}
          <StatusBar style="dark" />
          <SplashProvider isReady={isReady}>
            <NavigationContainer
              ref={navigationRef}
              theme={THEME}
              linking={linking}
              // 웹 탭 제목 — 기본값은 화면 이름(home · productDetail)이라 그대로 보인다. 앱에서는 쓰이지 않는다.
              // app.config.ts web.name과 같은 문장(12.22 대표) — 화면을 옮길 때마다 이 값으로 다시 쓴다
              documentTitle={{ formatter: () => WEB_DOCUMENT_TITLE }}
            >
              <PortalProvider>
                <MainNavigator />
                <AccountStatusHost />
                {/* 웹 모바일 결제가 결제사 페이지에서 돌아오면 결과를 확정한다(앱은 아무것도 하지 않는다) */}
                <PaymentRedirectHost />
                {/* 웹 모바일 본인인증이 통신사 페이지에서 돌아오면 가입 · 재인증을 이어 간다(앱은 아무것도 하지 않는다) */}
                <IdentityRedirectHost />
                <PushHost />
                {/* 로그아웃 상태로 로그인 전용 화면 주소에 들어오면 로그인부터 묻는다 */}
                <LoginRequiredHost isReady={isReady} />
              </PortalProvider>
            </NavigationContainer>
          </SplashProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}
