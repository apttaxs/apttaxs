import { useEffect, useMemo, useState } from 'react';

import { Checkbox } from '../../../components/Checkbox';
import { EokInput } from '../../../components/EokInput';
import { Field } from '../../../components/Field';
import { SegmentedControl } from '../../../components/SegmentedControl';
import { KEYS, readJson, writeJson } from '../../../lib/storage';
import { AcquisitionFormula } from './AcquisitionFormula';
import { calcAcquisitionNow, type AcquisitionInput, type HouseCount, type PropertyKind } from './engine';

const DEFAULTS: AcquisitionInput = { kind: 'house', price: 0, houseCount: 1, regulated: false, temporaryTwo: false, over85: false, firstHome: false };

/** 입력 전 보여 줄 예시: 서울(조정대상지역) 10억 아파트, 85㎡ 이하 */
const EXAMPLE: AcquisitionInput = { ...DEFAULTS, price: 10e8, regulated: true };

const COUNT_HELP = (
  <>
    이번에 사는 집을 포함해 세대(본인·배우자·같이 사는 가족) 전체가 갖게 되는 주택 수예요.
    <span className="mt-1 block">포함: 주거용 오피스텔, 분양권, 입주권 (2020.8.12 이후 취득분)</span>
    <span className="mt-1 block">제외: 공시가격 1억 이하 주택(재개발 구역 등 예외), 상속받은 지 5년 안 된 주택 등</span>
  </>
);

const KIND_HELP = (
  <>
    주상복합 아파트도 내가 사는 건 주거용 호실이라 아파트와 똑같이 주택으로 계산해요.
    <span className="mt-1 block">오피스텔은 주거용으로 써도 살 때는 업무시설로 보고 4%를 내요.</span>
  </>
);

/** 세션에 저장된 입력 복원 */
function restore(): AcquisitionInput {
  const saved = readJson<Partial<AcquisitionInput>>('session', KEYS.acquisitionDraft);
  if (!saved || typeof saved.price !== 'number') return DEFAULTS;
  return { ...DEFAULTS, ...saved };
}

/** 취득세 계산기: 지금 사면 내는 취득세를 계산식과 함께 보여줍니다(연도·주택 수 비교 없이 한 열). */
export function AcquisitionCalculator({ onTotal }: { onTotal: (total: number | null) => void }) {
  const [v, setV] = useState<AcquisitionInput>(restore);
  const set = <K extends keyof AcquisitionInput>(k: K, value: AcquisitionInput[K]) => setV((prev) => ({ ...prev, [k]: value }));
  useEffect(() => writeJson('session', KEYS.acquisitionDraft, v), [v]);

  const result = useMemo(() => (v.price > 0 ? calcAcquisitionNow(v) : null), [v]);
  const example = useMemo(() => calcAcquisitionNow(EXAMPLE), []);
  useEffect(() => onTotal(result ? result.total : null), [result, onTotal]);

  const house = v.kind !== 'officetel';

  return (
    <div className="space-y-5">
      <section aria-label="취득세 입력" className="card space-y-5 p-5 sm:p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="acq-kind" asGroup label="무엇을 사나요?" tooltip={KIND_HELP}>
            <SegmentedControl
              labelledBy="acq-kind-label"
              options={[
                { value: 'house', label: '아파트·주상복합·빌라' },
                { value: 'officetel', label: '오피스텔' },
              ]}
              value={v.kind ?? 'house'}
              onChange={(s) => set('kind', s as PropertyKind)}
            />
          </Field>
          <Field id="acq-price" label="매수 가격" hint="계약서상 매매가(취득가액)">
            <EokInput id="acq-price" value={v.price} onChange={(n) => set('price', n)} quickButtons />
          </Field>
        </div>

        {house && (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="acq-count" asGroup label="사고 나면 몇 채가 되나요?" tooltip={COUNT_HELP} hint="이번에 사는 집 포함, 세대 전체 기준">
                <SegmentedControl
                  labelledBy="acq-count-label"
                  options={[
                    { value: '1', label: '1채' },
                    { value: '2', label: '2채' },
                    { value: '3', label: '3채' },
                    { value: '4', label: '4채 이상' },
                  ]}
                  value={String(v.houseCount)}
                  onChange={(s) => set('houseCount', Number(s) as HouseCount)}
                />
              </Field>
              <div className="space-y-3 sm:pt-8">
                <div>
                  <Checkbox id="acq-regulated" checked={v.regulated} onChange={(b) => set('regulated', b)}>
                    이번에 사는 집이 조정대상지역이에요
                  </Checkbox>
                  <p className="mt-1 pl-6 text-xs text-subtle">서울은 2025.10.16부터 전 지역이 조정대상지역이에요. 이미 갖고 있는 집의 위치는 상관없어요.</p>
                </div>
                {v.houseCount === 2 && v.regulated && (
                  <div>
                    <Checkbox id="acq-temporary" checked={v.temporaryTwo} onChange={(b) => set('temporaryTwo', b)}>
                      이사 때문에 잠시 2채예요 (일시적 2주택)
                    </Checkbox>
                    <p className="mt-1 pl-6 text-xs text-subtle">기존 집을 3년 안에 팔면 8%가 아니라 1~3%로 계산해요.</p>
                  </div>
                )}
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Checkbox id="acq-over85" checked={v.over85} onChange={(b) => set('over85', b)}>
                  전용면적 85㎡ 초과
                </Checkbox>
                <p className="mt-1 pl-6 text-xs text-subtle">넘으면 농어촌특별세가 붙어요(보통 30평대 이하는 85㎡ 이하).</p>
              </div>
              {v.houseCount === 1 && (
                <div>
                  <Checkbox id="acq-first" checked={v.firstHome} onChange={(b) => set('firstHome', b)}>
                    생애최초 주택 구입
                  </Checkbox>
                  <p className="mt-1 pl-6 text-xs text-subtle">본인·배우자 모두 집을 산 적이 없고 12억 이하면 최대 200만 원 감면.</p>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {result ? (
        <AcquisitionFormula result={result} />
      ) : (
        <AcquisitionFormula
          result={example}
          example={
            <>
              <span className="badge mr-1 bg-warn-soft text-warn">예시</span>서울(조정대상지역) 10억 아파트(85㎡ 이하)를 첫 집으로 살 때예요. 위에 매수 가격을 입력하면 내 숫자로 바뀌어요.
            </>
          }
        />
      )}
    </div>
  );
}
