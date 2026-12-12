/** 세금 단계(막대바 탭) 공통 타입 */
export type TaxStage = 'acquisition' | 'holding' | 'transfer';

export const STAGES: TaxStage[] = ['acquisition', 'holding', 'transfer'];

/**
 * 보유세·양도세 표에 나란히 보여 줄 연도. 2026년(세제개편 원년)부터 2029년까지 고정입니다.
 * 연도를 더 보여 주려면 이 배열에 추가하세요(2029년 이후 세법은 2029년 규칙이 이어진다고 계산).
 */
export const TABLE_YEARS: number[] = [2026, 2027, 2028, 2029];

export function isStage(v: string | null): v is TaxStage {
  return v === 'acquisition' || v === 'holding' || v === 'transfer';
}

/** 결과 내역 한 줄 */
export interface TaxLine {
  label: string;
  amount: number;
  /** 적용 세율 등 보조 표시 ("1.0%") */
  rate?: string;
  /** 계산식·근거 */
  note?: string;
  /** 감면·공제처럼 빼는 금액 */
  minus?: boolean;
  /** 합계에 바로 더하지 않는 참고 줄(과세표준 등) */
  info?: boolean;
}

/** 지방세 등: 10원 미만 절사 */
export const floor10 = (n: number) => Math.max(0, Math.floor((n + 1e-6) / 10) * 10); // 1e-6: 부동소수 오차(5999999.9999…) 보정

/** 0.01 → "1%", 0.016667 → "1.6667%" (소수 넷째 자리까지) */
export const pct = (rate: number) => `${Number((rate * 100).toFixed(4)).toLocaleString('ko-KR', { maximumFractionDigits: 4 })}%`;
