import type { JobFamily, SourceId } from '@nextstep/contracts';

export type Career = { type: 'NEWBIE' | 'EXPERIENCED' | 'ANY'; fromYears: number | null; toYears: number | null };
// 출처별 해석 결과를 같은 구조로 맞춘다. body는 판정용으로만 잠시 쓰고 저장하지 않는다.
export type CollectedPosting = {
  source: SourceId;
  sourceId: string;
  url: string;
  title: string;
  company: string;
  deadline: string | null;
  alwaysHire: boolean;
  location: string | null;
  remote: boolean | null;
  careers: Career[];
  companyType: string | null;
  employeeCount: number | null;
  externalApplyUrl: string | null;
  body: string | null;
  bodyFailure: string | null;
  // 본문이 이미지뿐일 때 그 이미지 주소(저장할 공고만 글자 인식, 판정용으로만 쓰고 저장하지 않음).
  bodyImages?: string[];
  // 본문 밖 채용 절차 칸(점핏 recruitProcess). 없으면 본문에서 읽는다.
  processText?: string | null;
};
export type CollectFailure = { source: SourceId; id?: string; code: string };
// 점핏처럼 개발 직무만 다루는 출처가 받는 직무(기획서 3절).
export const DEV_FAMILIES: JobFamily[] = ['프론트엔드', '앱 개발', '백엔드', 'QA'];
