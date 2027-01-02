export interface SocialLoginRequest {
  providerType: string;
  token: string;
  name?: string;
  fcmToken?: string;
  /** ANDROID · IOS · WEB — 지금은 웹만 보낸다(서버는 없으면 UNKNOWN으로 저장) */
  platform?: "WEB";
  /**
   * 카카오 웹 인가 코드 · 그 코드를 받은 redirect URI.
   * ⚠️ 서버 미구현(백엔드 요청) — 필드 이름은 요청서 제안값이라 서버가 정하면 맞춘다
   */
  authorizationCode?: string;
  redirectUri?: string;
}
export interface SocialLoginResponse extends RegisterResponse {
  isNewMember: boolean;
  registerToken?: string;
}

/**
 * C0-1 회원가입 요청 — 닉네임과 약관 동의만 보낸다.
 *
 * 실명·생년월일·성별은 본인인증(PASS) 결과로 서버가 채우므로 요청에 넣지 않는다.
 * 사용자 입력값보다 통신사 원장이 정확하고, 가입 단계도 그만큼 줄어든다.
 */
export interface RegisterRequest {
  nickname: string;
  /** [필수] 만 14세 이상입니다 */
  ageAgree: boolean;
  /** [필수] 서비스 이용약관 동의 */
  serviceAgree: boolean;
  /** [필수] 개인정보 수집·이용 동의 */
  privacyAgree: boolean;
  /** [선택] 광고성 정보 수신 동의 */
  marketingAgree?: boolean;
  /** [선택] 마케팅 목적의 개인정보 수집 및 이용 동의 — 광고성 수신 동의와 별개다(1226 AF-53) */
  marketingPrivacyAgree?: boolean;
}

export interface RegisterResponse {
  tokenType: string;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
  refreshTokenExpiresIn: number;
}
