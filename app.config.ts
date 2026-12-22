import "dotenv/config";
import { ExpoConfig, ConfigContext } from "expo/config";

/**
 * src/features/auth/constants/naver.ts 의 NAVER_URL_SCHEME 과 반드시 같은 값이어야 한다.
 * app.config.ts는 src의 .ts 파일을 require할 수 없어(expo config 로더가 자기 파일만
 * 트랜스파일한다) import로 묶지 못하고 값을 옮겨 적는다. 고칠 땐 두 곳을 함께 고칠 것.
 */
const NAVER_URL_SCHEME = "showroomznaver";

export default ({ config }: ConfigContext): ExpoConfig => {
  const { EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY, GOOGLE_SERVICES_JSON, GOOGLE_SERVICE_INFO_PLIST } = process.env;

  /*
    키가 없으면 카카오 플러그인이 예외를 던지는데, EAS 빌드에서는 그게 "Read app config 단계에서
    Unknown error"로만 보여 원인을 찾기까지 로그를 파야 한다. 여기서 먼저 걸러 무엇이 왜 없는지 남긴다.

    로컬에서는 `.env`가 채워 주므로 이 분기를 만날 일이 거의 없다. 대부분 EAS 빌드에서 나는데,
    EAS는 **프로필 이름으로 환경을 고른다** — `extends`로는 따라오지 않는다.
    프로필에 `"environment": "production"`을 적어야 그 환경의 변수가 실린다.
  */
  if (!EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY) {
    throw new Error(
      "EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY 가 없습니다. " +
        'EAS 빌드라면 eas.json 의 해당 프로필에 "environment" 를 지정했는지 확인하세요.'
    );
  }

  return {
    ...config,
    // 홈 화면 · 앱 목록에 보이는 이름(iOS CFBundleDisplayName · 안드로이드 app_name) — 11-25 대표 확정
    name: "쇼룸즈",
    // slug · owner는 EAS 프로젝트 식별자라 바꾸지 않는다(바꾸면 다른 프로젝트로 잡힌다)
    slug: "showroomz",
    /*
      두 번째 스킴은 구글 로그인 전용이다.
      expo-auth-session의 Google provider는 리다이렉트를 `${Application.applicationId}:/oauthredirect`로
      만든다(providers/Google.js) — applicationId는 안드로이드 패키지명이자 iOS 번들 ID라
      양쪽 다 `com.showroomz.app`이다. 이 스킴이 등록돼 있지 않으면 구글이 인증을 마치고
      되돌려 보낸 주소를 받을 앱이 없어, 계정을 고른 뒤 브라우저가 구글 화면에 그대로 멈춘다.
    */
    scheme: ["showroomz", "com.showroomz.app"],
    version: "1.0.0",
    orientation: "portrait",
    // 아이콘 원본은 assets/appicon-*.svg. PNG는 거기서 1024×1024로 구운 결과물이다
    icon: "./assets/appicon-ios.png",
    userInterfaceStyle: "light",
    newArchEnabled: true,
    /*
      안드로이드 상태바 알림 아이콘 — 안드로이드는 알파만 써서 흰 실루엣으로 칠한다. 앱 아이콘(로즈 사각형)을
      쓰면 흰 네모만 보여 투명 바탕 심볼을 따로 둔다(scripts/build-notification-icon.py).
      프리빌드가 drawable `notification_icon`으로 굽고, FCM 메시징 플러그인이 기본 알림 아이콘 · 색으로 건다.
    */
    notification: {
      icon: "./assets/notification-icon.png",
      color: "#F2456E",
    },
    ios: {
      icon: "./assets/appicon-ios.png",
      supportsTablet: true,
      /*
        아이패드도 세로 전체 화면으로 고정한다(11-26). 이 값이 false면 Expo가 아이패드 멀티태스킹용으로
        네 방향을 모두 열어(UISupportedInterfaceOrientations~ipad) 위 `orientation: "portrait"`가 아이패드에는
        걸리지 않는다 — 가로로 돌리면 상품 사진이 화면 폭(1376)만큼 커져 첫 화면이 사진으로 덮이고,
        Split View 좁은 창은 점검하지 않았다. 앱은 폰 세로 화면 하나로 설계됐다.
        대가는 Split View · Slide Over를 쓸 수 없다는 것(심사 지침상 허용).
      */
      requireFullScreen: true,
      bundleIdentifier: "com.showroomz.app",
      // 푸시(FCM) — 서버 Firebase 프로젝트에 등록한 iOS 앱 설정. 공개 저장소라 커밋하지 않는다(.gitignore) —
      // EAS 빌드는 파일 환경 변수 GOOGLE_SERVICE_INFO_PLIST가 준 경로를, 로컬은 프로젝트 루트 파일을 쓴다
      googleServicesFile: GOOGLE_SERVICE_INFO_PLIST ?? "./GoogleService-Info.plist",
      // 푸시 권한(APNs). 이 권한이 있어야 EAS가 App ID에 Push Notifications를 켠다.
      // Firebase 콘솔에는 APNs 인증키(.p8)가 올라가 있다(11-16)
      entitlements: {
        "aps-environment": "production",
      },
      // Sign in with Apple 권한(com.apple.developer.applesignin) — 카카오 · 네이버를 두는 iOS 앱은
      // 애플 로그인도 함께 둬야 한다(심사 지침 4.8). 애플 개발자 계정의 App ID에도 같은 기능이 켜져 있어야 한다
      usesAppleSignIn: true,
      infoPlist: {
        /*
          업로드할 때마다 App Store Connect가 "암호화를 쓰나요"를 묻고, 답하기 전까지 빌드가
          '규정 준수 정보 누락'으로 멈춰 테스터에게 나가지 않는다. 여기서 미리 답해 두면 그 단계가 없어진다.

          이 앱은 HTTPS(TLS)만 쓴다 — 애플이 면제로 보는 표준 암호화라 false가 맞다.
          자체 암호화 알고리즘을 넣거나 통신을 직접 암호화하게 되면 이 값을 다시 판단해야 한다.
        */
        ITSAppUsesNonExemptEncryption: false,
        // 앱이 백그라운드일 때도 푸시 데이터를 받는다(FCM)
        UIBackgroundModes: ["remote-notification"],
        NSPhotoLibraryUsageDescription: "이미지 업로드를 위해 사진 보관함 접근 권한이 필요합니다.",
        NSCameraUsageDescription: "사진 촬영을 위해 카메라 접근이 필요합니다.",
        LSApplicationQueriesSchemes: [
          "naversearchapp",
          "naversearchthirdlogin",
          "kakaokompassauth",
          "kakaolink",
          "instagram",
          "youtube",
          "tiktok",
          "twitter",
        ],
        // naver scheme은 naver-login 플러그인이 넣으므로 여기 적지 않는다(중복 방지).
        // kakao scheme은 남겨 둔다 — kakao 플러그인도 넣지만 이미 있으면 건너뛰므로 중복되지 않고,
        // 플러그인 설정이 흔들려도 scheme만은 살아 있게 하는 보험이다.
        CFBundleURLTypes: [
          {
            CFBundleURLSchemes: [`kakao${EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY}`],
          },
          // 구글 로그인 리다이렉트(`com.showroomz.app:/oauthredirect`)를 받는 스킴.
          // 위 scheme 배열에도 넣었지만 introspect 결과 iOS Info.plist에는 반영되지 않아 여기 직접 적는다 —
          // 없으면 계정을 고른 뒤 브라우저가 구글 화면에 멈추고 앱으로 돌아오지 못한다.
          {
            CFBundleURLSchemes: ["com.showroomz.app"],
          },
        ],
      },
    },
    android: {
      // 안드로이드용은 마스킹에 잘리지 않도록 심볼을 한 단계 작게 그린 별도 원본이다.
      // 전경에 로즈 배경이 이미 들어 있어 어떤 마스크(원·스퀘어클)로 잘려도 여백이 생기지 않는다 —
      // backgroundColor는 그래도 같은 값으로 둔다(전경이 못 덮는 가장자리 대비).
      icon: "./assets/appicon-android.png",
      adaptiveIcon: {
        foregroundImage: "./assets/appicon-android.png",
        backgroundColor: "#F2456E",
      },
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
      package: "com.showroomz.app",
      // 푸시(FCM) — 서버 Firebase 프로젝트에 등록한 안드로이드 앱 설정. EAS는 파일 환경 변수 GOOGLE_SERVICES_JSON
      googleServicesFile: GOOGLE_SERVICES_JSON ?? "./google-services.json",
      // 안드로이드 13+ 알림 권한 — FCM 라이브러리 매니페스트에 없어 직접 넣는다(없으면 권한 창이 뜨지 않는다)
      permissions: ["android.permission.POST_NOTIFICATIONS"],
    },
    web: {
      // 브라우저 탭 이름 · 아이콘(12.22 대표) — 휴대폰 앱 이름은 위 `name`(쇼룸즈) 그대로. 웹은 public/index.html이 실제 탭 아이콘 · 제목을 정한다
      name: "쇼룸즈 | 좋아하는 인플루언서의 공구",
      favicon: "./assets/favicon.png",
    },
    extra: {
      eas: {
        projectId: "e809e38e-16f5-44c4-9609-17d230a58e6e",
      },
    },
    owner: "showroomz",
    plugins: [
      "expo-apple-authentication",
      // 구글 로그인 · 외부 링크 브라우저 — SDK 54의 `expo install`이 설정 플러그인 등록을 요구한다
      "expo-web-browser",
      // 푸시(FCM) — app은 설정 파일을 네이티브에 넣고 AppDelegate에 FirebaseApp.configure()를 심는다.
      // messaging은 위 `notification` 아이콘 · 색을 FCM 기본 알림 아이콘으로 건다
      "@react-native-firebase/app",
      "@react-native-firebase/messaging",
      /*
        런치 스크린 (시안 C19) — 흰 배경 + 로즈 워드마크, iOS·Android 동일한 인상.

        예전에는 잉크 배경(#0D0C11)에 흰 워드마크였다. 다음 프레임이 흰 홈이라 앱을 열 때마다
        섬광이 생겼고, 하루에 여러 번 여는 커머스에서는 그 깜빡임이 첫인상보다 오래 남는다.
        흰 배경이면 스플래시에서 홈으로 이어 붙어 앱이 빠르게 느껴진다.

        스피너·진행바·버전 표기는 넣지 않는다 — 느리게 느껴지고, 실제로 기다리게 만들면
        애플 심사에서 지적된다. iOS 런치 스크린은 스토리보드라 애니메이션도 넣을 수 없다.
      */
      [
        "expo-splash-screen",
        {
          backgroundColor: "#FFFFFF",
          // 아래쪽 투명 여백이 들어간 워드마크다. 플러그인은 이미지를 정중앙에만 놓을 수 있어,
          // 시안의 "시각 중심에서 살짝 위"를 이미지 자체로 만든다 (scripts/build-splash-wordmark.py)
          image: "./assets/splash-wordmark.png",
          imageWidth: 262, // 390 화면의 67% — 시안 값. 좌우 여백을 잘라내서 이 값이 곧 글자 폭이다
          resizeMode: "contain",
          android: {
            /*
              안드로이드 네이티브 스플래시는 **흰 화면만** 띄운다(투명 이미지) — 워드마크는 JS 오버레이
              (SplashProvider)가 시안 크기로 그리고, 네이티브 스플래시가 0.2초에 걸쳐 걷히면서 글자가 페이드인된다.

              Android 12+ 는 시스템이 스플래시를 그리고 가운데 이미지를 지름 192dp **원으로 잘라낸다**.
              폭 262 워드마크는 양끝이 잘리고, 원 안에 맞추면 시안의 70% 크기가 된다. 앱 아이콘 + 하단
              워드마크로 두었더니 오버레이의 가운데 워드마크로 넘어갈 때 로고가 바뀌고 글자가 튀어 보였다.
              「가운데 글자만 · 시안 크기」로 정했다(11-09 사용자 결정) — 대가는 앱 로딩 동안의 흰 화면이다.
            */
            image: "./assets/splash-blank-android.png",
            imageWidth: 288,
            backgroundColor: "#FFFFFF",
            resizeMode: "contain",
          },
        },
      ],

      "expo-font",
      /*
        포트원 결제창(C9 결제 · 반품·교환 배송비)에서 카드사·간편결제 앱을 부르는 앱 링크 목록을
        AndroidManifest `<queries>`와 Info.plist `LSApplicationQueriesSchemes`에 넣는다.

        ⚠️ iOS 15+는 LSApplicationQueriesSchemes를 **50개까지만** 읽는다. 위 목록(로그인·SNS 8개)과
        합쳐 넘치면 뒤쪽 카드사 앱이 열리지 않는다 — "iOS에서만 카드사 앱이 안 열림" 문의가 오면
        먼저 이 목록을 줄일 것(서버 문서 「결제 연동 앱 전달사항」 1절).
      */
      "@portone/react-native-sdk/plugin",
      [
        "@react-native-seoul/naver-login",
        {
          urlScheme: NAVER_URL_SCHEME,
        },
      ],
      [
        "expo-build-properties",
        {
          android: {
            extraMavenRepos: ["https://devrepo.kakao.com/nexus/content/groups/public/"],
          },
          ios: {
            // RN 0.81의 프리빌트 ReactNativeDependencies.xcframework를 쓰지 않는다.
            // 그 안의 glog/boost/folly 번들 Info.plist에 CFBundleSupportedPlatforms=[XRSimulator]가
            // 박혀 있어 App Store Connect 업로드가 ITMS-90542로 거부된다(업스트림 버그).
            // 소스 빌드로 돌리면 해당 프레임워크가 앱에 포함되지 않아 문제가 사라진다.
            // 대가는 iOS 빌드 시간 증가다.
            buildReactNativeFromSource: true,
            // Firebase iOS SDK는 프레임워크로만 붙는다 — @react-native-firebase 23.x의 Expo 설정 그대로.
            // RN을 소스로 빌드하므로(위) 프리빌트 RN용 forceStaticLinking은 필요 없다
            useFrameworks: "static",
          },
        },
      ],
      [
        "@react-native-kakao/core",
        {
          nativeAppKey: EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY,
          android: {
            authCodeHandlerActivity: true,
          },
          // ios 키가 없으면 플러그인이 `if (ios)`에서 걸러 **withIos를 아예 실행하지 않는다**.
          // 그러면 AppDelegate의 application(_:open:options:)에 KakaoSDK 핸들러가 주입되지 않아,
          // 카카오톡에서 인증을 마치고 kakao{key}://oauth 로 돌아와도 SDK가 그 URL을 받지 못한다 —
          // 로그인 Promise가 영영 풀리지 않고 화면은 "갔다 왔는데 아무 일도 없음"이 된다.
          ios: {
            handleKakaoOpenUrl: true,
          },
        },
      ],
    ],
  };
};
