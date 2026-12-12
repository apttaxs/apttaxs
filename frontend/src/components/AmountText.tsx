import { cn } from '../lib/format';
import { formatWon, toApproxKorean } from '../lib/money';

/** "4,009,500원" + 선택적으로 "(약 401만 원)" (front.md §7) */
export function AmountText({
  value,
  approx = false,
  sign,
  className,
}: {
  value: number;
  approx?: boolean;
  /** 'minus'면 앞에 − 를 붙입니다(차감 금액). */
  sign?: 'minus';
  className?: string;
}) {
  return (
    <span className={cn('num', className)}>
      {sign === 'minus' && value !== 0 ? '−' : ''}
      {formatWon(value)}
      {approx && Math.abs(value) >= 10_000 && <span className="ml-2 text-[0.55em] font-medium text-subtle">({toApproxKorean(value)})</span>}
    </span>
  );
}
