// 정수 환경 변수를 읽는다. 없으면 기본값, 앞자리 0 없는 부호 없는 십진 정수 모양(/^(0|[1-9]\d*)$/)이 아니면 모양 오류, 범위 밖이면 범위 오류를 변수 이름과 함께 던진다. 부호를 받지 않으므로 min은 0 이상이어야 한다.
export function intEnv(name: string, fallback: number, min: number, max: number, env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[name];
  if (raw === undefined) return fallback;
  if (!/^(0|[1-9]\d*)$/.test(raw)) throw new Error(`${name}는 앞자리 0 없는 부호 없는 십진 정수여야 합니다.`);
  const value = Number(raw);
  if (value < min || value > max) throw new Error(`${name}는 ${min}~${max} 정수여야 합니다.`);
  return value;
}
