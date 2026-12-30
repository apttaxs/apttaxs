import { useCallback, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { metaFor } from '../../seo/pages';
import { AcquisitionCalculator } from './acquisition/AcquisitionCalculator';
import { HoldingCalculator } from './holding/HoldingCalculator';
import { PageGuide } from './PageGuide';
import { panelId, STAGE_INFO, tabId, TaxStageBar } from './TaxStageBar';
import { TransferCalculator } from './transfer/TransferCalculator';
import { isStage, STAGES, type TaxStage } from './types';

const DESCRIPTIONS: Record<TaxStage, string> = {
  acquisition: '주택을 살 때 한 번 내는 취득세·지방교육세·농어촌특별세를 계산합니다.',
  holding: '주택을 갖고 있는 동안 매년 내는 재산세(7·9월)와 종합부동산세(12월)를 계산합니다.',
  transfer: '주택을 팔 때 내는 양도소득세와 지방소득세를 계산합니다. 올해(현행)와 2026 세제개편안이 적용되는 2027~2029년에 팔 때를 계산식으로 비교해요.',
};

/**
 * 첫 화면(/)은 양도세 계산기가 열립니다. 취득 → 보유 → 양도 막대바에서 단계를 고르면 해당 계산기가 아래에 나옵니다.
 * 선택한 단계는 주소(/acquisition/·/holding/·/transfer/)로 남아 새로고침·링크 공유·검색 노출에 쓰입니다.
 * 예전 주소 /?tab=transfer 는 /transfer/ 로 바꿔 보냅니다.
 * 세 계산기는 탭을 오가도 입력이 지워지지 않도록 모두 마운트해 두고 선택된 것만 보여줍니다.
 */
export function TaxHubPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const fromPath = location.pathname.replace(/^\/+|\/+$/g, '');
  const legacyTab = new URLSearchParams(location.search).get('tab');
  const stage: TaxStage = isStage(fromPath) ? fromPath : 'transfer'; // 사이트의 핵심인 양도세가 기본

  const [acqTotal, setAcqTotal] = useState<number | null>(null);
  const [holdTotal, setHoldTotal] = useState<number | null>(null);
  const onAcq = useCallback((n: number | null) => setAcqTotal(n), []);
  const onHold = useCallback((n: number | null) => setHoldTotal(n), []);
  const [transferTotal, setTransferTotal] = useState<number | null>(null);
  const onTransfer = useCallback((n: number | null) => setTransferTotal(n), []);

  const select = (s: TaxStage) => navigate(`/${s}/`, { replace: true });

  if (isStage(legacyTab)) return <Navigate to={`/${legacyTab}/`} replace />;

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-bold sm:text-3xl">{metaFor(location.pathname).heading}</h1>
        <p className="mt-1 text-sm text-subtle">살 때, 갖고 있을 때, 팔 때 — 단계를 눌러 각각 내는 세금을 확인하세요.</p>
      </div>

      <div className="no-print mb-6">
        <TaxStageBar
          value={stage}
          onChange={select}
          amounts={{ acquisition: acqTotal, holding: holdTotal, transfer: transferTotal }}
        />
      </div>

      {STAGES.map((s) => (
        <div key={s} role="tabpanel" id={panelId(s)} aria-labelledby={tabId(s)} hidden={s !== stage}>
          <div className="mb-4">
            <h2 className="text-xl font-bold">{STAGE_INFO[s].label} 계산</h2>
            <p className="mt-0.5 text-sm text-subtle">{DESCRIPTIONS[s]}</p>
          </div>
          {s === 'acquisition' && <AcquisitionCalculator onTotal={onAcq} />}
          {s === 'holding' && <HoldingCalculator onTotal={onHold} />}
          {s === 'transfer' && <TransferCalculator onTotal={onTransfer} />}
          {/* 홈(/)은 양도세 계산기를 보여 주지만 설명은 홈 전용 글 */}
          {s === stage && <PageGuide path={isStage(fromPath) ? `/${s}` : '/'} />}
        </div>
      ))}
    </div>
  );
}
