/**
 * ENEX 날짜("20231231T235959Z")를 ISO 8601 문자열로 바꾼다.
 * 형식이 맞지 않으면 null.
 */
export function parseEnexDate(value: string | undefined | null): string | null {
  if (!value) return null;
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number) as number[];
  const date = new Date(Date.UTC(y!, mo! - 1, d!, h!, mi!, s!));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}
