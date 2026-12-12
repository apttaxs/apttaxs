import { Check, ChevronDown, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { ApiError } from '../../../api/client';
import { useSaveCalculation } from '../../../api/hooks';
import type { CalculationRequest } from '../../../api/types';
import { Checkbox } from '../../../components/Checkbox';
import { EokInput } from '../../../components/EokInput';
import { Field } from '../../../components/Field';
import { NumberStepper } from '../../../components/NumberStepper';
import { SegmentedControl } from '../../../components/SegmentedControl';
import { useToast } from '../../../components/Toast';
import { KEYS, readJson, writeJson } from '../../../lib/storage';
import { SaveModal } from '../../result/SaveModal';
import { calcTransferYears, fromRequest, toRequest, TRANSFER_DEFAULTS, type HouseCount, type TransferInput } from './engine';
import { EXPENSE_HELP } from './expenseHelp';
import { TransferFormula } from './TransferFormula';

/** 입력 전 보여 줄 예시: 6억에 사서 15억에 판 1주택(보유·거주 10년, 필요경비 2천만) */
const EXAMPLE: TransferInput = { ...TRANSFER_DEFAULTS, transferPrice: 15e8, acquisitionPrice: 6e8, expenses: 2e7, holdingYears: 10, residenceYears: 10 };

/** 이력의 "다시 계산"으로 들고 온 입력 → 없으면 세션 초안 → 없으면 기본값 */
function initial(prefill?: CalculationRequest): TransferInput {
  if (prefill) return fromRequest(prefill);
  const saved = readJson<Partial<TransferInput>>('session', KEYS.transferQuickDraft);
  if (!saved || typeof saved.transferPrice !== 'number' || ![1, 2, 3].includes(saved.houseCount as number)) return TRANSFER_DEFAULTS;
  return { ...TRANSFER_DEFAULTS, ...saved };
}

/** 양도세 계산기: 금액 3개 + 기간 2개로 올해(현행) · 내년 · 2028 · 2029(2026 세제개편안) 양도세 계산식을 나란히 보여줍니다. */
export function TransferCalculator({ onTotal }: { onTotal: (total: number | null) => void }) {
  const location = useLocation();
  const prefill = (location.state as { prefill?: CalculationRequest } | null)?.prefill;
  const [v, setV] = useState<TransferInput>(() => initial(prefill));
  const set = <K extends keyof TransferInput>(k: K, value: TransferInput[K]) => setV((prev) => ({ ...prev, [k]: value }));
  useEffect(() => writeJson('session', KEYS.transferQuickDraft, v), [v]);
  // 이력에서 다른 계산을 다시 불러온 경우
  useEffect(() => {
    if (prefill) setV(fromRequest(prefill));
  }, [prefill]);

  const results = useMemo(() => (v.transferPrice > 0 ? calcTransferYears(v) : null), [v]);
  const exampleResults = useMemo(() => calcTransferYears(EXAMPLE), []);
  useEffect(() => onTotal(results ? results[0].total : null), [results, onTotal]);

  const one = v.houseCount === 1;
  const two = v.houseCount === 2;
  const canLive = one || (two && v.temporaryTwo);

  return (
    <div className="space-y-5">
      <section aria-label="양도소득세 입력" className="card space-y-5 p-5 sm:p-6">
        <Field id="tr-count" asGroup label="파는 시점의 세대 주택 수" hint="파는 집을 포함해 세대 전체가 가진 주택 수예요.">
          <SegmentedControl
            labelledBy="tr-count-label"
            options={[
              { value: '1', label: '1채' },
              { value: '2', label: '2채' },
              { value: '3', label: '3채 이상' },
            ]}
            value={String(v.houseCount)}
            onChange={(s) => set('houseCount', Number(s) as HouseCount)}
          />
        </Field>

        {two && (
          <div className="rounded-lg bg-muted/50 p-4">
            <Checkbox id="tr-temp" checked={v.temporaryTwo} onChange={(b) => set('temporaryTwo', b)}>
              이사하려고 새 집을 먼저 사서 잠시 2채예요 (일시적 2주택)
            </Checkbox>
            <p className="mt-1 text-xs text-subtle">새 집을 산 지 3년 안에 예전 집을 팔면 1주택처럼 비과세를 받을 수 있어요.</p>
            {v.temporaryTwo && (
              <div className="mt-3">
                <Field id="tr-new" label="새 집을 산 지" hint="예전 집을 산 지 1년 이상 지나서 새 집을 샀어야 해요.">
                  <NumberStepper id="tr-new" value={v.newHouseYears} onChange={(n) => set('newHouseYears', n)} min={0} max={10} suffix="년" />
                </Field>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="tr-price" label="파는 가격 (양도가액)">
            <EokInput id="tr-price" value={v.transferPrice} onChange={(n) => set('transferPrice', n)} quickButtons />
          </Field>
          <Field id="tr-acq" label="산 가격 (취득가액)">
            <EokInput id="tr-acq" value={v.acquisitionPrice} onChange={(n) => set('acquisitionPrice', n)} quickButtons />
          </Field>
          <Field id="tr-exp" label="필요경비" hint="취득세·중개수수료·확장 공사비 등 (선택)" tooltip={EXPENSE_HELP}>
            <EokInput id="tr-exp" unit="man" quickButtons value={v.expenses} onChange={(n) => set('expenses', n)} />
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="tr-hold" label="보유 기간" hint="산 날부터 지금까지(만 년)">
            <NumberStepper id="tr-hold" value={v.holdingYears} onChange={(n) => set('holdingYears', n)} min={0} max={80} suffix="년" />
          </Field>
          {canLive && (
            <Field id="tr-res" label="거주 기간" hint="그 집에 실제로 산 기간(만 년)">
              <NumberStepper id="tr-res" value={v.residenceYears} onChange={(n) => set('residenceYears', Math.min(n, v.holdingYears))} min={0} max={80} suffix="년" />
            </Field>
          )}
          <div className="space-y-3 sm:pt-7">
            {canLive && (
              <>
                <Checkbox id="tr-reg-acq" checked={v.regulatedAtAcquisition} onChange={(b) => set('regulatedAtAcquisition', b)}>
                  살 때 조정대상지역이었어요
                </Checkbox>
                <p className="text-xs text-subtle">2017.8.3 이후 조정대상지역에서 샀다면 비과세에 2년 거주가 필요해요.</p>
              </>
            )}
            {!one && (
              <Checkbox id="tr-reg" checked={v.regulatedAtTransfer} onChange={(b) => set('regulatedAtTransfer', b)}>
                파는 집이 조정대상지역이에요
              </Checkbox>
            )}
          </div>
        </div>

        {canLive && (
          <div className={v.livingNow ? 'rounded-lg border border-border bg-muted/40 p-3' : 'rounded-lg border-2 border-warn bg-warn-soft p-3'}>
            <Checkbox id="tr-living" checked={v.livingNow} onChange={(b) => set('livingNow', b)}>
              지금도 그 집에 살고 있어요
            </Checkbox>
            {v.livingNow ? (
              <p className="mt-1 pl-6 text-xs text-subtle">
                내년 이후에 팔 때는 거주기간도 1년씩 늘려 계산해요(거주 {v.residenceYears}년 → {v.residenceYears + 1}년 → {v.residenceYears + 2}년 …).
              </p>
            ) : (
              <p className="mt-1 pl-6 text-xs font-medium text-warn">
                꼭 확인해 주세요! 지금도 살고 있다면 체크해 주세요. 체크하지 않으면 내년 이후에도 거주기간이 {v.residenceYears}년 그대로라고 보고 계산해서{' '}
                <b>장기보유특별공제</b>가 적게 나와요.
              </p>
            )}
            <div className="mt-2 pl-6 text-xs text-subtle">
              <p>
                <b className="text-fg">왜 중요할까요?</b> 2026 세제개편안은 집을 <b>얼마나 오래 보유했느냐</b>보다 <b>얼마나 오래 실제로 살았느냐</b>를 더 중요하게 보는 방향이에요.
                그래서 해가 갈수록 거주기간이 장기보유특별공제에 주는 영향이 커져요.
              </p>
              <p className="mt-1">1주택 공제율(1년당): 지금~2027년 보유 4% + 거주 4% → 2028년 보유 2% + 거주 6% → 2029년~ 보유 0% + 거주 8%</p>
            </div>
          </div>
        )}

        {!one && v.regulatedAtTransfer && (
          <Field id="tr-sur" asGroup label="다주택 중과 (올해 양도분)" hint={`한시 배제 종료일(2026.5.9) 이후 연장 여부를 확인하세요. 2027년부터는 개편안대로 단계 중과(${two ? '+5 → +10 → +20' : '+10 → +15 → +30'}%p)로 계산해요. 중과하면 장기보유특별공제도 받지 못해요.`}>
            <SegmentedControl
              labelledBy="tr-sur-label"
              options={[
                { value: 'apply', label: `중과 적용 (+${two ? 20 : 30}%p)` },
                { value: 'off', label: '한시 배제 (기본세율)' },
              ]}
              value={v.surchargeSuspended ? 'off' : 'apply'}
              onChange={(s) => set('surchargeSuspended', s === 'off')}
            />
          </Field>
        )}

        <details className="group rounded-lg border border-border" open={v.ownershipRatio !== 100 || undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold">
            <span>
              공동명의인가요? <span className="font-normal text-subtle">(선택 · 부부 공동명의 등)</span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="border-t border-border px-4 py-4">
            <Field id="tr-share" label="내 지분" hint="공동명의는 사람마다 따로 계산해요. 내 몫의 세금이 나오고, 기본공제 250만도 각자 받아요.">
              <NumberStepper id="tr-share" value={v.ownershipRatio} onChange={(n) => set('ownershipRatio', n)} min={1} max={100} suffix="%" />
            </Field>
            <div className="mt-2 flex gap-2">
              {[100, 50].map((n) => (
                <button key={n} type="button" className="btn-secondary px-3 py-1 text-xs" onClick={() => set('ownershipRatio', n)}>
                  {n === 100 ? '단독 명의 100%' : '부부 반반 50%'}
                </button>
              ))}
            </div>
          </div>
        </details>
      </section>

      {results ? (
        <>
          <TransferFormula results={results} />
          <SaveBar input={toRequest(v, 0)} />
        </>
      ) : (
        <TransferFormula
          results={exampleResults}
          example={
            <>
              <span className="badge mr-1 bg-warn-soft text-warn">예시</span>6억에 사서 15억에 판 1주택(보유·거주 10년, 필요경비 2천만)이에요. 위에 파는 가격을 입력하면 내 숫자로 바뀌어요.
            </>
          }
        />
      )}
    </div>
  );
}

/** "지금 팔면" 계산을 계산 이력에 저장 */
function SaveBar({ input }: { input: CalculationRequest }) {
  const save = useSaveCalculation();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);
  const key = JSON.stringify(input);
  useEffect(() => setSavedId(null), [key]); // 입력이 바뀌면 다시 저장 가능

  return (
    <div className="no-print flex flex-wrap items-center justify-end gap-2">
      {savedId ? (
        <button type="button" className="btn-secondary" onClick={() => navigate(`/history/${savedId}`)}>
          <Check className="h-4 w-4 text-success" aria-hidden /> 저장됨 · 이력에서 보기
        </button>
      ) : (
        <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
          <Save className="h-4 w-4" aria-hidden /> 올해 팔 때 계산 저장
        </button>
      )}
      <SaveModal
        open={open}
        pending={save.isPending}
        defaultTitle={`주택 ${input.transfer_date}`}
        onClose={() => setOpen(false)}
        onSave={(title, memo) =>
          save.mutate(
            { title, memo: memo || null, input },
            {
              onSuccess: (res) => {
                setOpen(false);
                if (res.calculation_id) {
                  const id = res.calculation_id;
                  setSavedId(id);
                  toast('success', '계산 결과를 저장했습니다.', { label: '이력에서 보기', onClick: () => navigate(`/history/${id}`) });
                }
              },
              onError: (e) => toast('error', e instanceof ApiError && e.isNetwork ? e.message : '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'),
            },
          )
        }
      />
    </div>
  );
}
