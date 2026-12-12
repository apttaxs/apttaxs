import { zodResolver } from '@hookform/resolvers/zod';
import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm, type FieldPath } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';

import { ApiError } from '../../api/client';
import { usePreviewCalculation } from '../../api/hooks';
import type { CalculationRequest } from '../../api/types';
import { Stepper, type StepItem } from '../../components/Stepper';
import { useToast } from '../../components/Toast';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import { KEYS, readJson, removeKey } from '../../lib/storage';
import { useLastCalculation } from '../result/CalculationContext';
import { ResultActions } from '../result/ResultActions';
import { ResultView } from '../result/ResultView';
import { defaultFormValues, formValuesFromRequest } from './defaults';
import { calcSchema, SECTION_FIELDS, sectionOfField, toRequest, type CalcFormValues } from './schema';
import { AmountStep } from './steps/AmountStep';
import { AssetStep } from './steps/AssetStep';
import { PeriodStep } from './steps/PeriodStep';
import { ReviewStep } from './steps/ReviewStep';
import { SummaryPanel } from './SummaryPanel';

const STEPS: StepItem[] = [
  { id: 'section-asset', label: '자산 정보' },
  { id: 'section-amount', label: '금액 정보' },
  { id: 'section-period', label: '보유·거주' },
  { id: 'section-review', label: '확인' },
];

interface NavState {
  prefill?: CalculationRequest;
  focus?: 'review';
}

function initialValues(state: NavState | null): CalcFormValues {
  if (state?.prefill) return formValuesFromRequest(state.prefill);
  const draft = readJson<CalcFormValues>('session', KEYS.draft);
  if (!draft) return defaultFormValues();
  // 저장된 초안이 스키마 변경으로 일부 필드가 빠졌을 수 있으니 기본값과 합칩니다.
  const base = defaultFormValues();
  return { ...base, ...draft, expenses: { ...base.expenses, ...draft.expenses }, ui: { ...base.ui, ...draft.ui } };
}

/**
 * 원페이지 계산기 (/). 명세의 4단계 위저드(①~④)를 한 페이지에 섹션으로 펼치고,
 * Stepper는 진행 표시 + 섹션 이동 내비게이션으로 씁니다. 결과는 같은 페이지 아래에 표시합니다.
 */
export function CalculatorPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state as NavState | null;
  const [defaults] = useState(() => initialValues(navState));
  const form = useForm<CalcFormValues>({ resolver: zodResolver(calcSchema), defaultValues: defaults, mode: 'onTouched' });
  const { handleSubmit, setError, watch, reset, formState, trigger } = form;
  useSessionDraft(KEYS.draft, watch);

  const preview = usePreviewCalculation();
  const { last, setLast, clear } = useLastCalculation();
  const toast = useToast();
  const [current, setCurrent] = useState(0);
  const [showResult, setShowResult] = useState(() => Boolean(last && !navState?.prefill));
  const headings = useRef<Array<HTMLHeadingElement | null>>([]);
  const resultRef = useRef<HTMLDivElement>(null);

  const goTo = useCallback((i: number) => {
    const el = document.getElementById(STEPS[i].id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    headings.current[i]?.focus({ preventScroll: true });
  }, []);

  // 이력 상세의 "다시 계산" 또는 결과 화면의 "조건 수정"으로 들어온 경우
  useEffect(() => {
    if (!navState) return;
    if (navState.prefill) {
      void trigger();
      setTimeout(() => goTo(3), 50);
    } else if (navState.focus === 'review') setTimeout(() => goTo(3), 50);
    navigate({ search: location.search }, { replace: true, state: null }); // ?tab=transfer 유지
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 화면에 보이는 섹션을 Stepper의 현재 단계로 표시
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setCurrent(STEPS.findIndex((s) => s.id === visible.target.id));
      },
      { rootMargin: '-140px 0px -55% 0px' },
    );
    STEPS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const values = watch();
  const errors = formState.errors;
  const sectionHasError = SECTION_FIELDS.map((fields) => fields.some((f) => f in errors));
  const completed = [
    true,
    values.transfer_price > 0,
    Boolean(values.acquisition_date && values.transfer_date),
    Boolean(last && showResult),
  ].map((ok, i) => ok && !sectionHasError[i]);

  const currentRequest = useMemo(() => JSON.stringify(toRequest(values)), [values]);
  const stale = Boolean(last && showResult && JSON.stringify(last.input) !== currentRequest);

  const onValid = (v: CalcFormValues) => {
    const req = toRequest(v);
    preview.mutate(req, {
      onSuccess: (result) => {
        setLast(req, result);
        setShowResult(true);
        setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          resultRef.current?.focus({ preventScroll: true });
        }, 50);
      },
      onError: (e) => {
        if (!(e instanceof ApiError)) return toast('error', '일시적인 오류가 발생했습니다.');
        if (e.status === 422 && e.details.length) {
          e.details.forEach((d) => setError(d.field as FieldPath<CalcFormValues>, { type: 'server', message: d.message }));
          goTo(sectionOfField(e.details[0].field));
        } else if (e.code === 'RULE_SET_NOT_FOUND') {
          setError('transfer_date', { type: 'server', message: '해당 양도일에 적용할 세법 데이터가 없습니다.' });
          goTo(2);
        } else if (e.isNetwork) {
          toast('error', e.message, { label: '다시 시도', onClick: () => onValid(v) });
        } else toast('error', '일시적인 오류가 발생했습니다.');
      },
    });
  };

  const onInvalid = (errs: typeof errors) => {
    const first = Object.keys(errs)[0];
    if (first) goTo(sectionOfField(first));
  };

  const onReset = () => {
    reset(defaultFormValues());
    removeKey('session', KEYS.draft);
    clear();
    setShowResult(false);
    goTo(0);
  };

  return (
    <FormProvider {...form}>

      <div className="no-print sticky top-14 z-30 -mx-4 mb-5 border-b border-border bg-bg/95 px-4 py-2 backdrop-blur">
        <Stepper steps={STEPS} current={current} completed={completed} invalid={sectionHasError} onSelect={goTo} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form noValidate onSubmit={handleSubmit(onValid, onInvalid)} className="no-print min-w-0 space-y-5" aria-label="양도소득세 계산 입력">
          <AssetStep ref={(el) => (headings.current[0] = el)} index={0} />
          <AmountStep ref={(el) => (headings.current[1] = el)} index={1} />
          <PeriodStep ref={(el) => (headings.current[2] = el)} index={2} />
          <ReviewStep ref={(el) => (headings.current[3] = el)} index={3} pending={preview.isPending} onEdit={goTo} onReset={onReset} />
        </form>
        <div className="no-print">
          <SummaryPanel onEdit={goTo} />
        </div>
      </div>

      {last && showResult && (
        <div ref={resultRef} tabIndex={-1} id="result" className="mt-10 scroll-mt-32 focus:outline-none" aria-label="계산 결과">
          <h2 className="mb-4 text-xl font-bold">계산 결과</h2>
          {stale && (
            <div role="status" className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
              <span>입력값이 바뀌었습니다. 아래 결과는 이전 입력 기준입니다.</span>
              <button type="button" className="btn-secondary py-1.5" onClick={handleSubmit(onValid, onInvalid)} disabled={preview.isPending}>
                <RefreshCw className="h-4 w-4" aria-hidden /> 다시 계산
              </button>
            </div>
          )}
          <div className="max-w-[calc(100%-0px)] lg:max-w-[calc(100%-344px)]">
            <ResultView
              result={last.result}
              actions={<ResultActions input={last.input} onEdit={() => goTo(0)} />}
              meta={`세법 기준: ${last.result.rule_set.name} · 엔진 v${last.result.engine_version}`}
            />
          </div>
        </div>
      )}
    </FormProvider>
  );
}
