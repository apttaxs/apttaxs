import { ChevronDown, ExternalLink } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { Checkbox } from '../../../components/Checkbox';
import { Field } from '../../../components/Field';
import { EokInput } from '../../../components/EokInput';
import { NumberStepper } from '../../../components/NumberStepper';
import { SegmentedControl } from '../../../components/SegmentedControl';
import { KEYS, readJson, writeJson } from '../../../lib/storage';
import { calcHoldingYears, REFORM, type HoldingInput, type HouseCount } from './engine';
import { HoldingFormula } from './HoldingFormula';

const EOK = 100_000_000;
/** 국토교통부 부동산 공시가격 알리미 */
const REALTY_PRICE_URL = 'https://www.realtyprice.kr/';
const DEFAULTS: HoldingInput = {
  houseCount: 1,
  totalPrice: 0,
  residing: true,
  residingPrice: 0,
  adjusted: false,
  age: 50,
  holdingYears: 0,
  residenceYears: 0,
  nonResidentDeduction: REFORM.nonResidentOneHouse,
};

/** 세션에 저장된 입력 복원(예전 형식은 버리고 기본값으로) */
function restore(): HoldingInput {
  const saved = readJson<Partial<HoldingInput>>('session', KEYS.holdingDraft);
  if (!saved || typeof saved.totalPrice !== 'number' || ![1, 2, 3].includes(saved.houseCount as number)) return DEFAULTS;
  return { ...DEFAULTS, ...saved };
}

/** 보유세 계산기: 입력 3개로 2026~2029년 보유세 계산식을 나란히 보여줍니다. */
export function HoldingCalculator({ onTotal }: { onTotal: (total: number | null) => void }) {
  const [v, setV] = useState<HoldingInput>(restore);
  const set = <K extends keyof HoldingInput>(k: K, value: HoldingInput[K]) => setV((prev) => ({ ...prev, [k]: value }));
  useEffect(() => writeJson('session', KEYS.holdingDraft, v), [v]);

  const results = useMemo(() => (v.totalPrice > 0 ? calcHoldingYears(v) : null), [v]);
  useEffect(() => onTotal(results ? results[0].total : null), [results, onTotal]);

  const one = v.houseCount === 1;

  return (
    <div className="space-y-5">
      <section aria-label="보유세 입력" className="card space-y-5 p-5 sm:p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="hold-count" asGroup label="보유 주택 수">
            <SegmentedControl
              labelledBy="hold-count-label"
              options={[
                { value: '1', label: '1채' },
                { value: '2', label: '2채' },
                { value: '3', label: '3채 이상' },
              ]}
              value={String(v.houseCount)}
              onChange={(s) => set('houseCount', Number(s) as HouseCount)}
            />
          </Field>
          <Field
            id="hold-price"
            label={one ? '공시가격' : '공시가격 합계'}
            tooltip={
              <>
                공시가격은 시세가 아니라 정부가 매년 1월 1일 기준으로 정해 4월 말 발표하는 가격입니다. 보통 시세보다 낮습니다.
                <br />
                <br />
                조회: 부동산 공시가격 알리미 → 아파트·연립·다세대는 「공동주택 공시가격」, 단독·다가구는 「개별단독주택 공시가격」 → 주소 검색 → 동·호수 선택.
              </>
            }
            hint={
              <>
                내 집 공시가격을 모르면{' '}
                <a
                  href={REALTY_PRICE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 font-semibold text-primary underline underline-offset-2"
                >
                  부동산 공시가격 알리미에서 조회
                  <ExternalLink className="h-3 w-3" aria-hidden />
                  <span className="sr-only">(새 창)</span>
                </a>
                하세요. 아파트·빌라는 「공동주택」, 단독주택은 「개별단독주택」 메뉴에서 주소로 찾을 수 있습니다.
              </>
            }
          >
            <EokInput id="hold-price" value={v.totalPrice} onChange={(n) => set('totalPrice', n)} quickButtons />
          </Field>
        </div>

        {one ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="hold-res" asGroup label="그 집에 살고 있나요?" hint="개편안은 실거주 1주택 14억, 비거주 1주택은 공제가 다릅니다.">
              <SegmentedControl
                labelledBy="hold-res-label"
                options={[
                  { value: 'yes', label: '실거주' },
                  { value: 'no', label: '비거주' },
                ]}
                value={v.residing ? 'yes' : 'no'}
                onChange={(s) => set('residing', s === 'yes')}
              />
            </Field>
            {!v.residing && (
              <Field id="hold-nonres" asGroup label="비거주 1주택 공제 (2027~)" hint="국회 심사 중인 쟁점입니다.">
                <SegmentedControl
                  labelledBy="hold-nonres-label"
                  options={[
                    { value: String(12 * EOK), label: '12억 (정부안)' },
                    { value: String(14 * EOK), label: '14억 (여당 요구)' },
                  ]}
                  value={String(v.nonResidentDeduction)}
                  onChange={(s) => set('nonResidentDeduction', Number(s))}
                />
              </Field>
            )}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="hold-res-price" label="그중 내가 사는 집 공시가격" hint="살지 않으면 비워 두세요. 개편안은 사는 집 비중만큼 공제가 늘어납니다.">
              <EokInput id="hold-res-price" value={v.residingPrice} onChange={(n) => set('residingPrice', n)} />
            </Field>
            {v.houseCount === 2 && (
              <div className="sm:pt-8">
                <Checkbox id="hold-adj" checked={v.adjusted} onChange={(b) => set('adjusted', b)}>
                  조정대상지역 주택이 있어요
                </Checkbox>
                <p className="mt-1 text-xs text-subtle">2028년 공정시장가액비율 80% 대상인지 판단합니다.</p>
              </div>
            )}
          </div>
        )}

        {one && (
          <details className="group rounded-lg border border-border">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold">
              <span>
                세액공제 계산하기 <span className="font-normal text-subtle">(선택 · 만 60세 이상이거나 5년 이상 보유·거주)</span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="grid gap-5 border-t border-border px-4 py-4 sm:grid-cols-3">
              <Field id="hold-age" label="만 나이" hint="60세부터 고령자 공제">
                <NumberStepper id="hold-age" value={v.age} onChange={(n) => set('age', n)} min={19} max={110} suffix="세" />
              </Field>
              <Field id="hold-years" label="보유 기간" hint="현행 공제 기준">
                <NumberStepper id="hold-years" value={v.holdingYears} onChange={(n) => set('holdingYears', n)} min={0} max={80} suffix="년" />
              </Field>
              <Field id="hold-res-years" label="거주 기간" hint="개편안 공제 기준">
                <NumberStepper id="hold-res-years" value={v.residenceYears} onChange={(n) => set('residenceYears', n)} min={0} max={80} suffix="년" />
              </Field>
            </div>
          </details>
        )}
      </section>

      {results ? (
        <HoldingFormula results={results} />
      ) : (
        <p className="card px-5 py-8 text-center text-sm text-subtle">공시가격을 입력하면 2026~2029년 보유세를 계산식과 함께 바로 비교합니다.</p>
      )}
    </div>
  );
}
