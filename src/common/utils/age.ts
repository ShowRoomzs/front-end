const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 민법상 성년 — 만 19세 */
export const ADULT_AGE = 19;

/**
 * 생년월일(「YYYY-MM-DD」 · 본인인증 결과) → 오늘 한국 날짜 기준 만 나이. 값이 없거나 읽을 수 없으면 null.
 *
 * 생일 당일에 한 살 늘어난다. 2월 29일생은 평년엔 3월 1일에 늘어난다(날짜 문자열 비교라 자연히 그렇게 된다).
 */
export function getKoreanManAge(birthday: string | null | undefined, now = Date.now()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthday ?? "");

  if (!match) {
    return null;
  }
  const today = new Date(now + KST_OFFSET_MS).toISOString().slice(0, 10);
  const [year, month, day] = today.split("-");
  const age = Number(year) - Number(match[1]);
  const hadBirthday = `${month}-${day}` >= `${match[2]}-${match[3]}`;

  return hadBirthday ? age : age - 1;
}

/**
 * 미성년자로 다뤄야 하는가 — 만 19세 미만이거나, 생년월일이 없어 **성년임을 확인할 수 없으면** true.
 *
 * 생년월일은 본인인증(PASS)에서만 온다. 운영 서버가 본인인증을 필수로 두지 않으면 인증 없이 가입한 회원이
 * 생기는데, 그런 회원에게 미성년자 고지를 빼면 약관상 고지 의무를 놓칠 수 있어 보이는 쪽으로 둔다.
 */
export function isMinorOrUnknown(birthday: string | null | undefined) {
  const age = getKoreanManAge(birthday);

  return age === null || age < ADULT_AGE;
}
