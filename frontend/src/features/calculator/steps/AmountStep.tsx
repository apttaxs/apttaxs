import { ChevronDown } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { Controller, useFormContext, type FieldPath } from 'react-hook-form';

import { Checkbox } from '../../../components/Checkbox';
import { errorId, Field } from '../../../components/Field';
import { MoneyInput } from '../../../components/MoneyInput';
import { cn } from '../../../lib/format';
import { formatWon, toKoreanUnit } from '../../../lib/money';
import type { CalcFormValues } from '../schema';
import { Notice, Section } from '../Section';

const EXPENSE_FIELDS: { name: FieldPath<CalcFormValues>; label: string; tooltip?: string }[] = [
  { name: 'expenses.acquisition_tax', label: '취득세', tooltip: '지방교육세·농어촌특별세를 포함한 금액입니다. 취득세 영수증 금액을 그대로 입력하세요.' },
  { name: 'expenses.brokerage_fee', label: '중개수수료', tooltip: '취득할 때와 양도할 때 낸 중개수수료를 모두 더합니다.' },
  { name: 'expenses.legal_fee', label: '법무사·세무사 수수료' },
  {
    name: 'expenses.capital_expenditure',
    label: '자본적 지출',
    tooltip: '인정되는 예: 발코니 확장, 샷시 설치, 보일러 교체, 난방시설 교체. 인정되지 않는 예: 도배, 장판, 페인트 등 수익적 지출. 적격 증빙이 있어야 합니다.',
  },
  { name: 'expenses.other', label: '기타 경비', tooltip: '증빙할 수 있는 그 밖의 필요경비입니다.' },
];

/** ② 금액 정보 (front.md §3.1) */
export const AmountStep = forwardRef<HTMLHeadingElement, { index: number }>(function AmountStep({ index }, ref) {
  const {
    control,
    watch,
    register,
    setValue,
    formState: { errors },
  } = useFormContext<CalcFormValues>();
  const [open, setOpen] = useState(true);
  const [assetType, transferPrice, acquisitionPrice, expenses, joint] = watch([
    'asset_type',
    'transfer_price',
    'acquisition_price',
    'expenses',
    'ui.joint_ownership',
  ]);
  const expenseTotal = Object.values(expenses).reduce((a, b) => a + (b || 0), 0);
  const ratioErr = errors.ownership_ratio?.message;

  return (
    <Section ref={ref} index={index} id="section-amount" title="금액 정보" description="실제 거래 금액(전체 금액)을 입력하세요. 한글 단위(15억, 3,000만)로 붙여넣어도 됩니다.">
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={control}
          name="acquisition_price"
          render={({ field, fieldState }) => (
            <Field id="acquisition_price" label="취득가액" error={fieldState.error?.message}>
              <MoneyInput id="acquisition_price" {...field} invalid={!!fieldState.error} describedBy={errorId('acquisition_price', fieldState.error?.message)} quickButtons />
            </Field>
          )}
        />
        <Controller
          control={control}
          name="transfer_price"
          render={({ field, fieldState }) => (
            <Field id="transfer_price" label="양도가액" error={fieldState.error?.message}>
              <MoneyInput id="transfer_price" {...field} invalid={!!fieldState.error} describedBy={errorId('transfer_price', fieldState.error?.message)} quickButtons />
            </Field>
          )}
        />
      </div>

      {assetType === 'HOUSE' && transferPrice > 1_200_000_000 && (
        <Notice tone="info">양도가액이 12억 원을 넘습니다. 1세대1주택이어도 12억 초과분은 과세됩니다.</Notice>
      )}

      <div className="rounded-xl border border-border">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
          aria-expanded={open}
          aria-controls="expenses-panel"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="text-sm font-semibold">필요경비</span>
          <span className="flex items-center gap-2 text-sm">
            <span className="num font-semibold text-deduct">{formatWon(expenseTotal)}</span>
            <ChevronDown className={cn('h-4 w-4 text-subtle transition-transform', open && 'rotate-180')} aria-hidden />
          </span>
        </button>
        {open && (
          <div id="expenses-panel" className="border-t border-border px-4 pb-4 pt-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {EXPENSE_FIELDS.map(({ name, label, tooltip }) => (
                <Controller
                  key={name}
                  control={control}
                  name={name}
                  render={({ field, fieldState }) => (
                    <Field id={name} label={label} tooltip={tooltip} error={fieldState.error?.message}>
                      <MoneyInput
                        id={name}
                        value={field.value as number}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        invalid={!!fieldState.error}
                      />
                    </Field>
                  )}
                />
              ))}
            </div>
            {acquisitionPrice > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-subtle">
                <span>
                  취득세 대략: 취득가액의 1~3% ≈ {toKoreanUnit(Math.floor(acquisitionPrice * 0.01))} ~ {toKoreanUnit(Math.floor(acquisitionPrice * 0.03))}
                </span>
                <button
                  type="button"
                  className="rounded-md border border-border px-2 py-0.5 hover:bg-muted hover:text-fg"
                  onClick={() => setValue('expenses.acquisition_tax', Math.floor(acquisitionPrice * 0.011), { shouldDirty: true })}
                  title="주택 6억 이하 1주택 기준 1.1%(지방교육세 포함)를 넣습니다. 실제 영수증 금액으로 고쳐 주세요."
                >
                  1.1%로 채우기
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <Controller
          control={control}
          name="ui.joint_ownership"
          render={({ field }) => (
            <Checkbox id="joint_ownership" checked={field.value} onChange={field.onChange}>
              공동명의인가요?
            </Checkbox>
          )}
        />
        {joint && (
          <Field id="ownership_ratio" label="본인 지분율" error={ratioErr} hint="공동명의는 명의자마다 따로 계산합니다. 본인 지분으로 계산합니다.">
            <div className="relative w-40">
              <input
                id="ownership_ratio"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                max={100}
                className="input num pr-8 text-right"
                aria-invalid={!!ratioErr || undefined}
                aria-describedby={errorId('ownership_ratio', ratioErr)}
                {...register('ownership_ratio', { valueAsNumber: true })}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-subtle">%</span>
            </div>
          </Field>
        )}
      </div>
    </Section>
  );
});
