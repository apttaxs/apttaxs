import { CalendarClock, Calculator } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';

import { useRegions } from '../../../api/hooks';
import { Checkbox } from '../../../components/Checkbox';
import { DateInput } from '../../../components/DateInput';
import { errorId, Field } from '../../../components/Field';
import { MoneyInput } from '../../../components/MoneyInput';
import { NumberStepper } from '../../../components/NumberStepper';
import { Spinner } from '../../../components/Spinner';
import { Toggle } from '../../../components/Toggle';
import { Tooltip } from '../../../components/Tooltip';
import { addYearsIso, formatPeriod } from '../../../lib/period';
import { ResidenceHelperModal } from '../ResidenceHelperModal';
import { isHousing, type CalcFormValues } from '../schema';
import { Notice, Section } from '../Section';
import { useRegulatedAutoFill, type AutoStatus } from '../useRegulatedAutoFill';

function AutoBadge({ status }: { status: AutoStatus }) {
  if (status.state === 'loading') return <Spinner className="h-3.5 w-3.5 text-subtle" label="조정대상지역 조회 중" />;
  if (status.state === 'manual') return <span className="text-xs text-subtle">직접 수정함</span>;
  if (status.state === 'error') return <span className="text-xs text-warn">자동 조회에 실패했습니다. 직접 선택해 주세요.</span>;
  if (status.state === 'auto' && status.data)
    return (
      <span className="text-xs text-subtle">
        자동 조회됨{status.data.designated_date ? ` · 지정일 ${status.data.designated_date}` : ' · 지정 이력 없음'}
      </span>
    );
  return null;
}

/** ③ 보유·거주 (front.md §3.1) */
export const PeriodStep = forwardRef<HTMLHeadingElement, { index: number }>(function PeriodStep({ index }, ref) {
  const { control, watch, setValue } = useFormContext<CalcFormValues>();
  const [helperOpen, setHelperOpen] = useState(false);
  const v = watch();
  const housing = isHousing(v.asset_type);
  const house = v.asset_type === 'HOUSE';
  const period = formatPeriod(v.acquisition_date, v.transfer_date);
  const regions = useRegions();
  const sigunguList = regions.data?.find((r) => r.sido === v.ui.sido)?.sigungu ?? [];
  const acqStatus = useRegulatedAutoFill('acq', housing);
  const trStatus = useRegulatedAutoFill('tr', housing);
  const deadline = v.new_house_acquisition_date ? addYearsIso(v.new_house_acquisition_date, 3) : null;
  const resYears = Math.floor(v.residence_months / 12);
  const resMonths = v.residence_months % 12;

  return (
    <Section ref={ref} index={index} id="section-period" title="보유·거주" description="날짜는 잔금일과 등기접수일 중 빠른 날을 기준으로 합니다.">
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={control}
          name="acquisition_date"
          render={({ field, fieldState }) => (
            <Field id="acquisition_date" label={v.acquisition_cause === 'INHERITANCE' ? '취득일(상속개시일)' : '취득일'} tooltip="잔금일과 등기접수일 중 빠른 날" error={fieldState.error?.message}>
              <DateInput id="acquisition_date" {...field} invalid={!!fieldState.error} describedBy={errorId('acquisition_date', fieldState.error?.message)} />
            </Field>
          )}
        />
        <Controller
          control={control}
          name="transfer_date"
          render={({ field, fieldState }) => (
            <Field id="transfer_date" label="양도일" tooltip="잔금일과 등기접수일 중 빠른 날. 앞으로 팔 예정이라면 예상 날짜를 넣어도 됩니다." error={fieldState.error?.message}>
              <DateInput id="transfer_date" {...field} invalid={!!fieldState.error} describedBy={errorId('transfer_date', fieldState.error?.message)} />
            </Field>
          )}
        />
      </div>

      {period && (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary">
          <CalendarClock className="h-4 w-4" aria-hidden />
          보유기간 <span className="num">{period}</span>
        </p>
      )}

      {v.acquisition_cause === 'INHERITANCE' && (
        <Controller
          control={control}
          name="decedent_acquisition_date"
          render={({ field, fieldState }) => (
            <Field
              id="decedent_acquisition_date"
              label="피상속인 취득일"
              hint="피상속인(돌아가신 분)이 취득한 날. 단기세율 판정에 쓰입니다."
              error={fieldState.error?.message}
              className="sm:w-1/2 sm:pr-2.5"
            >
              <DateInput id="decedent_acquisition_date" {...field} invalid={!!fieldState.error} describedBy={errorId('decedent_acquisition_date', fieldState.error?.message)} />
            </Field>
          )}
        />
      )}

      {housing && (
        <>
          <Controller
            control={control}
            name="house_count"
            render={({ field, fieldState }) => (
              <Field id="house_count" label="세대 보유 주택 수" hint="양도하는 주택을 포함한 세대 전체 주택 수(입주권·분양권 포함)" error={fieldState.error?.message}>
                <NumberStepper id="house_count" value={field.value} onChange={field.onChange} min={1} max={10} suffix="채" describedBy={errorId('house_count', fieldState.error?.message)} />
              </Field>
            )}
          />

          <fieldset className="space-y-4 rounded-xl border border-border p-4">
            <legend className="px-1 text-sm font-semibold">소재지 · 조정대상지역</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sido" className="mb-1 block text-xs font-medium text-subtle">
                  시·도
                </label>
                <select
                  id="sido"
                  className="input"
                  value={v.ui.sido}
                  onChange={(e) => {
                    setValue('ui.sido', e.target.value);
                    setValue('ui.sigungu', '');
                  }}
                >
                  <option value="">선택</option>
                  {regions.data?.map((r) => (
                    <option key={r.sido}>{r.sido}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sigungu" className="mb-1 block text-xs font-medium text-subtle">
                  시·군·구
                </label>
                <select id="sigungu" className="input" value={v.ui.sigungu} disabled={!v.ui.sido} onChange={(e) => setValue('ui.sigungu', e.target.value)}>
                  <option value="">선택</option>
                  {sigunguList.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>
            {regions.isError && <p className="text-xs text-warn">지역 목록을 불러오지 못했습니다. 아래 토글을 직접 선택해 주세요.</p>}

            <Controller
              control={control}
              name="is_regulated_at_acquisition"
              render={({ field }) => (
                <Toggle
                  id="is_regulated_at_acquisition"
                  checked={field.value}
                  onChange={(c) => {
                    field.onChange(c);
                    setValue('ui.regulated_acq_manual', true);
                  }}
                  label="취득 당시 조정대상지역"
                  description={<AutoBadge status={acqStatus} />}
                />
              )}
            />
            <Controller
              control={control}
              name="is_regulated_at_transfer"
              render={({ field }) => (
                <Toggle
                  id="is_regulated_at_transfer"
                  checked={field.value}
                  onChange={(c) => {
                    field.onChange(c);
                    setValue('ui.regulated_tr_manual', true);
                  }}
                  label="양도 당시 조정대상지역"
                  description={<AutoBadge status={trStatus} />}
                />
              )}
            />
          </fieldset>
        </>
      )}

      {house && (
        <Controller
          control={control}
          name="residence_months"
          render={({ field, fieldState }) => (
            <Field id="residence_years" label="거주기간" hint="양도하는 주택에서 실제로 거주한 기간의 합계" error={fieldState.error?.message}>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-24">
                  <input
                    id="residence_years"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    className="input num pr-8 text-right"
                    value={resYears}
                    aria-invalid={!!fieldState.error || undefined}
                    aria-describedby={errorId('residence_years', fieldState.error?.message)}
                    onChange={(e) => field.onChange(Math.max(0, Number(e.target.value) || 0) * 12 + resMonths)}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-subtle">년</span>
                </div>
                <div className="relative w-24">
                  <label htmlFor="residence_months_part" className="sr-only">
                    거주기간 개월
                  </label>
                  <input
                    id="residence_months_part"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={11}
                    className="input num pr-12 text-right"
                    value={resMonths}
                    onChange={(e) => field.onChange(resYears * 12 + Math.min(11, Math.max(0, Number(e.target.value) || 0)))}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-subtle">개월</span>
                </div>
                <button type="button" className="btn-secondary px-3 py-2" onClick={() => setHelperOpen(true)}>
                  <Calculator className="h-4 w-4" aria-hidden /> 계산 도우미
                </button>
              </div>
              <ResidenceHelperModal open={helperOpen} onClose={() => setHelperOpen(false)} onApply={field.onChange} defaultTo={v.transfer_date} />
            </Field>
          )}
        />
      )}

      {house && v.house_count === 2 && (
        <div className="space-y-3">
          <Controller
            control={control}
            name="is_temporary_two_house"
            render={({ field }) => (
              <Toggle id="is_temporary_two_house" checked={field.value} onChange={field.onChange} label="일시적 2주택" description="새 집을 산 뒤 기존 집을 파는 경우" />
            )}
          />
          {v.is_temporary_two_house && (
            <Controller
              control={control}
              name="new_house_acquisition_date"
              render={({ field, fieldState }) => (
                <Field id="new_house_acquisition_date" label="신규 주택 취득일" error={fieldState.error?.message} className="sm:w-1/2 sm:pr-2.5">
                  <DateInput
                    id="new_house_acquisition_date"
                    {...field}
                    invalid={!!fieldState.error}
                    describedBy={errorId('new_house_acquisition_date', fieldState.error?.message)}
                  />
                  {deadline && (
                    <p className="mt-1 text-xs text-subtle">
                      종전 주택 처분기한: <strong className="num text-fg">{deadline}</strong>까지 (신규 취득일 + 3년)
                    </p>
                  )}
                </Field>
              )}
            />
          )}
        </div>
      )}

      {house && v.house_count >= 2 && v.is_regulated_at_transfer && (
        <Controller
          control={control}
          name="surcharge_excluded"
          render={({ field }) => (
            <Checkbox
              id="surcharge_excluded"
              checked={field.value}
              onChange={field.onChange}
              trailing={
                <Tooltip label="중과 배제 주택 도움말">
                  수도권·광역시·세종 외 지역의 공시가격 3억 원 이하 주택, 장기임대주택, 상속주택(5년 이내) 등은 다주택 중과에서 제외됩니다.
                </Tooltip>
              }
            >
              중과 배제 주택에 해당(예: 지방 저가주택)
            </Checkbox>
          )}
        />
      )}

      <div className="space-y-3">
        <Controller
          control={control}
          name="ui.other_transfer_this_year"
          render={({ field }) => (
            <Checkbox id="other_transfer_this_year" checked={field.value} onChange={field.onChange}>
              올해 다른 부동산을 판 적이 있나요?
            </Checkbox>
          )}
        />
        {v.ui.other_transfer_this_year && (
          <Controller
            control={control}
            name="remaining_basic_deduction"
            render={({ field, fieldState }) => (
              <Field id="remaining_basic_deduction" label="올해 남은 기본공제" hint="연 250만 원 중 이미 쓴 금액을 빼고 입력하세요." error={fieldState.error?.message} className="sm:w-1/2 sm:pr-2.5">
                <MoneyInput id="remaining_basic_deduction" {...field} max={2_500_000} invalid={!!fieldState.error} />
              </Field>
            )}
          />
        )}
      </div>

      {v.is_unregistered && <Notice>미등기 양도라서 비과세·장기보유특별공제·기본공제가 적용되지 않습니다.</Notice>}
    </Section>
  );
});
