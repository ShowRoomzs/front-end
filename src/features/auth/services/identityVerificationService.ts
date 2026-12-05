import axios, { isAxiosError } from "axios";

import { apiInstance } from "@/common/lib/apiInstance";

/**
 * 본인인증(PASS · KCP 휴대폰 본인확인) — C0-2 회원가입 · C15-2 재인증이 같이 쓴다(BE 57 설계서 3절).
 *
 * 흐름: 시작 API가 인증 id · 상점 · 채널을 발급한다 → 그 값 그대로 포트원 인증창을 띄운다 → 창이 끝나면
 * 성공 · 실패를 가리지 않고 완료 API를 부른다. **판정은 서버가** 포트원에 직접 물어 한다(만 14세 · 명의 중복).
 * 앱은 포트원 키를 들고 있지 않다 — 테스트 → 운영 채널 전환은 서버 설정만 바뀐다.
 *
 * 채널 계약 전 서버는 가짜 게이트웨이를 붙여 둔다. 그때 내려오는 채널 키는 실제 창을 열 수 없으니
 * 창을 건너뛰고 바로 완료를 부른다 — 서버가 고정 인물로 통과시킨다.
 */
export type IdentityVerificationPurpose = "SIGNUP" | "REVERIFY";

export type IdentityVerificationResult =
  | { status: "SUCCESS" }
  /** 만 14세 미만 — 법령상 가입 불가(C0 1d) */
  | { status: "AGE_RESTRICTED" }
  /**
   * 창 닫힘 · 시간 초과 · 통신사 불일치를 한데 묶는다(C0 1e). 사용자에게는 "다시 하면 된다"가 중요하다.
   * `reason`은 서버 오류 코드(`IDENTITY_*`) 또는 `SESSION_EXPIRED`(토큰 만료 401) — 다시 해도 안 되는
   * 명의 중복 · 가입 시간 만료만 문구를 따로 쓴다(`identityFailureCopy`)
   */
  | { status: "FAILED"; reason?: string };

/** 가입 토큰(registerToken · 5분) · 로그인 토큰이 만료된 401 — 다시 인증해도 같으니 로그인부터 다시 한다 */
export const IDENTITY_SESSION_EXPIRED = "SESSION_EXPIRED";

/**
 * 인증창이 인증사 오류로 열리지 않음 — 앱 SDK는 onError로 메시지만 주고, 웹 SDK는 응답 code가 PG_PROVIDER_ERROR다.
 * 창을 닫은 것과 다르게 안내한다(12-05 실폰: KCP 설정 누락으로 「정보조회가 올바르지 않습니다」).
 */
export const IDENTITY_WINDOW_ERROR = "IDENTITY_WINDOW_ERROR";
const WINDOW_ERROR_SDK_CODES = new Set([IDENTITY_WINDOW_ERROR, "PG_PROVIDER_ERROR"]);

/** 다시 인증해도 결과가 같은 사유 — 1e 화면이 [다시 인증하기] 대신 로그인 화면으로 보낸다 */
export function isRetryableIdentityFailure(reason?: string) {
  return reason !== "IDENTITY_ALREADY_REGISTERED" && reason !== IDENTITY_SESSION_EXPIRED;
}

/**
 * 실패 사유 → 문구. 가입 1e 화면(제목 · 설명)과 회원정보 재인증 토스트(`toast`)가 같이 쓴다.
 * 창을 닫았거나 인증사가 실패를 돌려준 경우(`IDENTITY_VERIFICATION_NOT_COMPLETED` · `_FAILED` · `_EXPIRED`)는
 * 시안 1e 기본 문구 그대로다.
 */
export function identityFailureCopy(reason?: string) {
  switch (reason) {
    case "IDENTITY_ALREADY_REGISTERED":
      return {
        title: "이미 가입된 명의예요",
        description: "같은 명의로 가입한 계정이 있어요.\n처음 가입한 계정으로 로그인해 주세요.",
        toast: "다른 계정에 등록된 명의라 갱신할 수 없어요",
      };
    case IDENTITY_SESSION_EXPIRED:
      return {
        title: "인증 시간이 지났어요",
        description: "가입 유효 시간이 지났어요.\n처음부터 다시 로그인해 주세요.",
        toast: "로그인이 만료됐어요. 다시 로그인한 뒤 시도해 주세요",
      };
    case "IDENTITY_GATEWAY_ERROR":
      return {
        title: "인증이 완료되지 않았어요",
        description: "인증사와 연결이 원활하지 않아요.\n잠시 후 다시 시도해 주세요.",
        toast: "인증사와 연결이 원활하지 않아요. 잠시 후 다시 시도해 주세요",
      };
    case IDENTITY_WINDOW_ERROR:
      return {
        title: "본인인증 창을 열지 못했어요",
        description:
          "본인인증 서비스 연결에 문제가 있어요.\n잠시 후 다시 시도하고, 계속되면 고객센터로 알려 주세요.",
        toast: "본인인증 창을 열지 못했어요. 잠시 후 다시 시도해 주세요",
      };
    case "UNDER_MIN_AGE":
      return {
        title: "만 14세 미만은 가입할 수 없어요",
        description: "",
        toast: "만 14세 미만은 본인인증을 할 수 없어요",
      };
    default:
      return {
        title: "인증이 완료되지 않았어요",
        description: "시간이 초과되었거나 인증 창이 닫혔어요.\n잠시 후 다시 시도해 주세요.",
        toast: "본인인증이 완료되지 않았어요. 잠시 후 다시 시도해 주세요",
      };
  }
}

/** 포트원 인증창 요청 — 시작 API가 준 값 그대로다 */
export interface IdentityVerificationWindow {
  storeId: string;
  channelKey: string;
  identityVerificationId: string;
}

/** 인증창이 돌려준 값 — 서버는 기록만 하고 판정에 쓰지 않는다. 창을 닫았으면 null */
export interface IdentityVerificationSdkResult {
  identityVerificationTxId?: string;
  code?: string;
  pgCode?: string;
}

/**
 * 서버 `FakeIdentityGateway.STORE_ID` · `CHANNEL_KEY` — 실제 인증창을 열 수 없는 상점 · 채널.
 * 운영은 `PORTONE_IDENTITY_ENABLED=true`라 KCP 채널 키가 내려와 실제 창이 열린다(BE 테스트 페이지 38a47850은 storeId로 가린다)
 */
const FAKE_STORE_ID = "store-fake";
const FAKE_CHANNEL_KEY = "channel-key-fake-identity";

/**
 * 가입 단계는 accessToken이 아니라 registerToken을 쓴다. apiInstance는 저장된 accessToken을 덮어쓰고
 * 401이면 리프레시를 시도하므로, 가입용 요청은 따로 보낸다.
 */
const signupInstance = axios.create({
  baseURL: `${process.env.EXPO_PUBLIC_PROTOCOL}://${process.env.EXPO_PUBLIC_API_HOST}/v1`,
});

const PATH = "/user/identity-verifications";

/** 인증사 통신 실패(502) 뒤 완료를 한 번 더 부르기까지 */
const GATEWAY_RETRY_DELAY_MS = 1500;

function post<T>(url: string, body: unknown, registerToken?: string) {
  return registerToken
    ? signupInstance.post<T>(url, body, { headers: { Authorization: `Bearer ${registerToken}` } })
    : apiInstance.post<T>(url, body);
}

/** 실제 인증창을 띄워야 하는가 — 가짜 게이트웨이면 창 없이 완료로 넘어간다 */
export function needsPassWindow(window: IdentityVerificationWindow) {
  return window.storeId !== FAKE_STORE_ID && window.channelKey !== FAKE_CHANNEL_KEY;
}

/**
 * 서버 오류 → 화면 분기. 403 `UNDER_MIN_AGE`는 14세 차단(1d), 나머지는 1e 「다시 인증하기」.
 * 401은 코드가 여럿(`UNAUTHORIZED` 등)이라 상태로 본다 — 가입 토큰(5분)이 지나면 다시 인증해도 같다.
 */
export function toVerificationResult(error: unknown): IdentityVerificationResult {
  const code = isAxiosError(error)
    ? (error.response?.data as { code?: string } | undefined)?.code
    : undefined;

  if (code === "UNDER_MIN_AGE") {
    return { status: "AGE_RESTRICTED" };
  }
  if (isAxiosError(error) && error.response?.status === 401) {
    return { status: "FAILED", reason: IDENTITY_SESSION_EXPIRED };
  }
  return { status: "FAILED", reason: code };
}

/** 시작 — 1분 안에 같은 용도로 다시 부르면 서버가 같은 id를 돌려준다(연타 멱등) */
export async function startIdentityVerification(
  purpose: IdentityVerificationPurpose,
  registerToken?: string
): Promise<IdentityVerificationWindow> {
  const { data } = await post<IdentityVerificationWindow>(PATH, { purpose }, registerToken);

  return {
    storeId: data.storeId,
    channelKey: data.channelKey,
    identityVerificationId: data.identityVerificationId,
  };
}

/** 완료 — 서버가 포트원을 조회해 판정한다. 성공하면 10분 안에 가입 · 재인증 API를 불러야 한다 */
export async function completeIdentityVerification(
  identityVerificationId: string,
  sdkResult: IdentityVerificationSdkResult | null,
  registerToken?: string
): Promise<IdentityVerificationResult> {
  // 기록용 값이다 — 서버 `@Size(max = 64)`를 넘겨 400이 나면 인증은 됐는데 실패로 보이므로 잘라 보낸다(BE 테스트 페이지와 같다)
  const cut = (value?: string) => (value == null ? undefined : String(value).slice(0, 64));
  const body = sdkResult
    ? {
        identityVerificationTxId: cut(sdkResult.identityVerificationTxId),
        code: cut(sdkResult.code),
        pgCode: cut(sdkResult.pgCode),
      }
    : {};

  const url = `${PATH}/${encodeURIComponent(identityVerificationId)}/complete`;

  try {
    await post(url, body, registerToken);

    return { status: "SUCCESS" };
  } catch (error) {
    const result = toVerificationResult(error);

    // 창 자체가 인증사 오류로 열리지 않았으면 서버는 「미완료」로만 답한다 — 창 오류로 바꿔 안내한다
    if (
      result.status === "FAILED" &&
      isRetryableIdentityFailure(result.reason) &&
      sdkResult?.code != null &&
      WINDOW_ERROR_SDK_CODES.has(sdkResult.code)
    ) {
      return { status: "FAILED", reason: IDENTITY_WINDOW_ERROR };
    }

    // 502 `IDENTITY_GATEWAY_ERROR`는 「결과 모름」이고 행이 남아 같은 id로 다시 부를 수 있다 — 한 번만 더 묻는다
    if (result.status === "FAILED" && result.reason === "IDENTITY_GATEWAY_ERROR") {
      await new Promise(resolve => setTimeout(resolve, GATEWAY_RETRY_DELAY_MS));
      try {
        await post(url, body, registerToken);

        return { status: "SUCCESS" };
      } catch (retryError) {
        return toVerificationResult(retryError);
      }
    }
    return result;
  }
}
