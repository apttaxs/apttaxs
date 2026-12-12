import { Calculator } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import { useLastCalculation } from './CalculationContext';
import { ResultActions } from './ResultActions';
import { ResultView } from './ResultView';

/**
 * /result — 방금 계산한 결과(저장 전). 원페이지 계산기는 같은 화면 아래에 결과를 보여주지만,
 * 새로고침·공유 링크에 대비해 sessionStorage에 남은 마지막 결과를 이 경로로도 볼 수 있습니다.
 */
export function ResultPage() {
  const { last } = useLastCalculation();
  const navigate = useNavigate();

  if (!last) {
    return (
      <div className="card mx-auto max-w-page p-10 text-center">
        <p className="text-subtle">아직 계산한 결과가 없습니다.</p>
        <Link to="/?tab=transfer" className="btn-primary mt-4">
          <Calculator className="h-4 w-4" aria-hidden /> 계산하러 가기
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-page">
      <h1 className="mb-4 text-2xl font-bold">계산 결과</h1>
      <ResultView
        result={last.result}
        actions={<ResultActions input={last.input} onEdit={() => navigate('/?tab=transfer', { state: { focus: 'review' } })} />}
        meta={`세법 기준: ${last.result.rule_set.name} · 엔진 v${last.result.engine_version}`}
      />
    </div>
  );
}
