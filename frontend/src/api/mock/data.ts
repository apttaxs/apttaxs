/**
 * 목업 세법 데이터 — backend/app/seed/data.py(db.md §5)와 같은 값입니다.
 * ⚠️ 다주택 중과 한시 배제 종료일과 조정대상지역은 실제 고시로 다시 확인해야 합니다.
 */
import type { Region } from '../types';

export interface MockRuleSet {
  id: number;
  name: string;
  effective_from: string;
  effective_to: string | null;
  source_url: string | null;
  brackets: [lower: number, upper: number | null, rate: string, deduction: number][];
  short_term_rates: [group: 'HOUSING' | 'PRESALE_RIGHT' | 'GENERAL', min: number, max: number | null, rate: string][];
  surcharges: {
    code: 'MULTI_HOUSE_2' | 'MULTI_HOUSE_3' | 'NON_BUSINESS_LAND';
    additional_rate: string;
    requires_regulated_area: boolean;
    exclude_ltcg_deduction: boolean;
    suspended_from: string | null;
    suspended_to: string | null;
  }[];
  ltcg_rates: Record<'GENERAL' | 'ONE_HOUSE_HOLDING' | 'ONE_HOUSE_RESIDENCE', [min: number, max: number | null, rate: string][]>;
  settings: {
    HIGH_PRICE_THRESHOLD: number;
    BASIC_DEDUCTION: number;
    LOCAL_TAX_RATE: string;
    UNREGISTERED_RATE: string;
    ONE_HOUSE_MIN_HOLDING_YEARS: number;
    ONE_HOUSE_MIN_RESIDENCE_YEARS: number;
    RESIDENCE_REQUIREMENT_FROM: string;
    ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS: number;
    TEMP_TWO_HOUSE_DISPOSAL_YEARS: number;
    TEMP_TWO_HOUSE_MIN_GAP_YEARS: number;
    LTCG_MIN_HOLDING_YEARS: number;
  };
}

const r2 = (n: number) => `0.${String(n).padStart(2, '0')}`;
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

export const RULE_SETS: MockRuleSet[] = [
  {
    id: 1,
    name: '2023년 이후 양도분',
    effective_from: '2023-01-01',
    effective_to: null,
    source_url: 'https://www.law.go.kr/법령/소득세법',
    brackets: [
      [0, 14_000_000, '0.06', 0],
      [14_000_000, 50_000_000, '0.15', 1_260_000],
      [50_000_000, 88_000_000, '0.24', 5_760_000],
      [88_000_000, 150_000_000, '0.35', 15_440_000],
      [150_000_000, 300_000_000, '0.38', 19_940_000],
      [300_000_000, 500_000_000, '0.40', 25_940_000],
      [500_000_000, 1_000_000_000, '0.42', 35_940_000],
      [1_000_000_000, null, '0.45', 65_940_000],
    ],
    short_term_rates: [
      ['HOUSING', 0, 12, '0.70'],
      ['HOUSING', 12, 24, '0.60'],
      ['PRESALE_RIGHT', 0, 12, '0.70'],
      ['PRESALE_RIGHT', 12, null, '0.60'],
      ['GENERAL', 0, 12, '0.50'],
      ['GENERAL', 12, 24, '0.40'],
    ],
    surcharges: [
      { code: 'MULTI_HOUSE_2', additional_rate: '0.20', requires_regulated_area: true, exclude_ltcg_deduction: true, suspended_from: '2022-05-10', suspended_to: '2026-05-09' },
      { code: 'MULTI_HOUSE_3', additional_rate: '0.30', requires_regulated_area: true, exclude_ltcg_deduction: true, suspended_from: '2022-05-10', suspended_to: '2026-05-09' },
      { code: 'NON_BUSINESS_LAND', additional_rate: '0.10', requires_regulated_area: false, exclude_ltcg_deduction: false, suspended_from: null, suspended_to: null },
    ],
    ltcg_rates: {
      GENERAL: [...range(3, 15).map((y) => [y, y + 1, r2((y - 3) * 2 + 6)] as [number, number, string]), [15, null, '0.30']],
      ONE_HOUSE_HOLDING: [...range(3, 10).map((y) => [y, y + 1, r2((y - 3) * 4 + 12)] as [number, number, string]), [10, null, '0.40']],
      ONE_HOUSE_RESIDENCE: [
        [2, 3, '0.08'],
        ...range(3, 10).map((y) => [y, y + 1, r2((y - 3) * 4 + 12)] as [number, number, string]),
        [10, null, '0.40'],
      ],
    },
    settings: {
      HIGH_PRICE_THRESHOLD: 1_200_000_000,
      BASIC_DEDUCTION: 2_500_000,
      LOCAL_TAX_RATE: '0.10',
      UNREGISTERED_RATE: '0.70',
      ONE_HOUSE_MIN_HOLDING_YEARS: 2,
      ONE_HOUSE_MIN_RESIDENCE_YEARS: 2,
      RESIDENCE_REQUIREMENT_FROM: '2017-08-03',
      ONE_HOUSE_LTCG_MIN_RESIDENCE_YEARS: 2,
      TEMP_TWO_HOUSE_DISPOSAL_YEARS: 3,
      TEMP_TWO_HOUSE_MIN_GAP_YEARS: 1,
      LTCG_MIN_HOLDING_YEARS: 3,
    },
  },
];

/** [sido, sigungu, designated_date, released_date] — db.md §5.7 예시 */
export const REGULATED_AREAS: [string, string, string, string | null][] = [
  ['서울특별시', '강남구', '2017-08-03', null],
  ['서울특별시', '서초구', '2017-08-03', null],
  ['서울특별시', '송파구', '2017-08-03', null],
  ['서울특별시', '용산구', '2017-08-03', null],
  ['서울특별시', '마포구', '2017-08-03', '2023-01-05'],
  ['서울특별시', '마포구', '2025-10-16', null],
  ['경기도', '과천시', '2017-08-03', '2023-01-05'],
  ['경기도', '과천시', '2025-10-16', null],
  ['경기도', '성남시 분당구', '2025-10-16', null],
];

/** 드롭다운용 시·도 / 시·군·구 (조정대상지역이 아닌 곳도 선택 가능해야 함, backend.md §3.6) */
export const REGIONS: Region[] = [
  {
    sido: '서울특별시',
    sigungu: [
      '강남구', '강동구', '강북구', '강서구', '관악구', '광진구', '구로구', '금천구', '노원구', '도봉구',
      '동대문구', '동작구', '마포구', '서대문구', '서초구', '성동구', '성북구', '송파구', '양천구', '영등포구',
      '용산구', '은평구', '종로구', '중구', '중랑구',
    ],
  },
  {
    sido: '경기도',
    sigungu: [
      '과천시', '광명시', '구리시', '군포시', '김포시', '남양주시', '부천시', '성남시 분당구', '성남시 수정구',
      '성남시 중원구', '수원시 영통구', '수원시 장안구', '수원시 권선구', '수원시 팔달구', '안양시 동안구',
      '안양시 만안구', '용인시 수지구', '용인시 기흥구', '용인시 처인구', '의왕시', '하남시', '화성시', '고양시 일산동구',
      '고양시 일산서구', '고양시 덕양구', '파주시', '평택시',
    ],
  },
  { sido: '인천광역시', sigungu: ['계양구', '남동구', '동구', '미추홀구', '부평구', '서구', '연수구', '중구'] },
  { sido: '부산광역시', sigungu: ['강서구', '금정구', '남구', '동래구', '부산진구', '사하구', '수영구', '해운대구'] },
  { sido: '대구광역시', sigungu: ['남구', '달서구', '동구', '북구', '서구', '수성구', '중구'] },
  { sido: '대전광역시', sigungu: ['대덕구', '동구', '서구', '유성구', '중구'] },
  { sido: '광주광역시', sigungu: ['광산구', '남구', '동구', '북구', '서구'] },
  { sido: '울산광역시', sigungu: ['남구', '동구', '북구', '울주군', '중구'] },
  { sido: '세종특별자치시', sigungu: ['세종시'] },
];
