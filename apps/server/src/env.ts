// 정수 환경 변수를 읽는다. 없으면 기본값, 빈 문자열·소수·범위 밖이면 변수 이름이 든 오류를 던진다.
export function intEnv(name: string, fallback: number, min: number, max: number, env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[name];
  if (raw === undefined) return fallback;
  const value = raw.trim() === '' ? Number.NaN : Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name}는 ${min}~${max} 정수여야 합니다.`);
  return value;
}
