/**
 * 약관·정책 문서 (C18 문서 뷰어) — back-end `showroomz.api.app.terms.dto`.
 *
 * 소비자에게는 시행 중인 버전의 원문만 내려온다. 시행 예정 버전은 시행일 00:00 전까지 노출되지
 * 않고, 과거 버전도 내려오지 않는다 — 화면이 버전을 고르는 UI를 가질 이유가 없다.
 */
/** OPERATION_POLICY 운영정책은 열람 전용 — 가입 동의 대상이 아니다(백엔드 58 5-2) */
export type TermsType =
  | "TERMS_OF_SERVICE"
  | "PRIVACY_POLICY"
  /** 마케팅 목적의 개인정보 수집 및 이용 동의 */
  | "MARKETING_CONSENT"
  /** 광고성 정보 수신 동의 */
  | "ADVERTISING_CONSENT"
  | "OPERATION_POLICY";
/** back-end `TermsTarget` — `target=USER`로 물으면 서버가 소비자 문서와 전체(ALL) 문서를 함께 준다 */
export type TermsTarget = "ALL" | "USER" | "BRAND" | "INFLUENCER";

export interface TermsDocument {
  documentId: number;
  name: string;
  type: TermsType;
  typeName: string;
  target: TermsTarget;
  targetName: string;
  /** 화면 표기용 버전 — "v3.1" */
  version: string;
  /** 시행일 — 뷰어 상단에 고정 표기한다 */
  effectiveDate: string;
}

/** 본문 형식(BE bbdaec6a · 12-03 수정요청 D-2) — HTML: 허용 태그만 든 HTML · TEXT: HTML 저장 이전 버전의 평문 */
export type TermsContentFormat = "TEXT" | "HTML";

export interface TermsDocumentDetail extends TermsDocument {
  content: string;
  /** 옛 서버 응답에는 없다 — 없으면 내용으로 추정한다(`isTermsHtml`) */
  contentFormat?: TermsContentFormat | null;
}
