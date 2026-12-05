// 정수 환경 변수를 읽는다. 없으면 기본값, 앞자리 0 없는 부호 없는 십진 정수 모양(/^(0|[1-9]\d*)$/)이 아니거나 범위 밖이면 변수 이름이 든 오류를 던진다. 부호를 받지 않으므로 min은 0 이상이어야 한다.
export function intEnv(name: string, fallback: number, min: number, max: number, env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[name];
  if (raw === undefined) return fallback;
  const value = /^(0|[1-9]\d*)$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name}는 ${min}~${max} 정수여야 합니다.`);
  return value;
}
