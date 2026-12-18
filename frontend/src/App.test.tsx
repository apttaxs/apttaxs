/** 앱 통합 테스트: 목업 API로 원페이지 계산 → 결과 → 저장 → 이력 흐름을 확인합니다(front.md §12.2 E1·E4·E5 대응). */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { App } from './App';
import { setTransport } from './api/client';
import { mockTransport } from './api/mock/server';
import { ToastProvider } from './components/Toast';
import { CalculationProvider } from './features/result/CalculationContext';

setTransport(mockTransport);

function renderApp(path = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <CalculationProvider>
            <App />
          </CalculationProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

it('E1·E4: 양도세 계산(TC-02 조건) → 계산식 표 → 저장 → 이력', async () => {
  renderApp('/?tab=transfer');
  type('파는 가격 (양도가액)', '15');
  type('산 가격 (취득가액)', '6');
  expect(screen.getByLabelText('중개수수료 등')).toHaveValue('0'); // 기본 0만 원
  type('중개수수료 등', '2000');
  fireEvent.change(document.getElementById('tr-hold')!, { target: { value: '10' } }); // 보유세 탭에도 '보유 기간'이 있어 id로
  fireEvent.change(document.getElementById('tr-res')!, { target: { value: '10' } });

  const t = screen.getByRole('region', { name: '연도별 양도소득세 계산식' });
  // 과세 비율 = (15억 − 12억) ÷ 15억 — 4개 연도 모두
  expect(within(t).getAllByText('(15억 − 12억) ÷ 15억')).toHaveLength(4);
  // 장특공제: 보유·거주 기간별 공제율
  expect(within(t).getByText('보유 10년 × 4% = 40%')).toBeInTheDocument(); // 2026
  expect(within(t).getByText('보유 11년 × 4% = 40% (최대 40%)')).toBeInTheDocument(); // 2027
  expect(within(t).getAllByText('+ 거주 10년 × 4% = 40%')).toHaveLength(2); // 2026·2027 현행
  expect(within(t).getByText('+ 거주 10년 × 6% = 60%')).toBeInTheDocument(); // 2028 개편안
  expect(within(t).getByText('보유 공제 없음(2029~)')).toBeInTheDocument(); // 2029 개편안
  expect(within(t).getByText('+ 거주 10년 × 8% = 80%')).toBeInTheDocument();
  // 실제 숫자로 쓴 식
  expect(within(t).getByText('3,270만 × 15% − 126만')).toBeInTheDocument();
  expect(within(t).getByText('400만 9,500원')).toBeInTheDocument(); // 총 4,009,500원

  // 거주기간을 바꾸면 공제율도 바로 바뀜
  fireEvent.change(document.getElementById('tr-res')!, { target: { value: '5' } });
  expect(within(t).getAllByText('+ 거주 5년 × 4% = 20%')).toHaveLength(2); // 2026·2027
  expect(within(t).getByText('+ 거주 5년 × 8% = 40%')).toBeInTheDocument(); // 2029
  fireEvent.change(document.getElementById('tr-res')!, { target: { value: '10' } });

  // 저장
  fireEvent.click(screen.getByRole('button', { name: /올해 팔 때 계산 저장/ }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: '저장' }));
  expect(await screen.findByRole('button', { name: /저장됨/ }, { timeout: 3000 })).toBeInTheDocument();

  // 이력 목록
  fireEvent.click(screen.getAllByRole('link', { name: /계산 이력/ })[0]);
  expect((await screen.findAllByText(/^주택 \d{4}-\d{2}-\d{2}$/, {}, { timeout: 3000 })).length).toBeGreaterThan(0);
});

it('막대바: 취득 → 보유 → 양도 탭 전환, 계산 금액 표시', () => {
  // 표의 연도는 접속한 해부터 4년 — 기대값이 해마다 바뀌지 않게 날짜를 고정
  vi.setSystemTime(new Date('2026-12-04T09:00:00+09:00'));
  onTestFinished(() => {
    vi.useRealTimers();
  });
  renderApp();
  const tabs = screen.getAllByRole('tab');
  expect(tabs.map((t) => t.textContent)).toEqual([
    expect.stringContaining('취득세'),
    expect.stringContaining('보유세'),
    expect.stringContaining('양도소득세'),
  ]);
  expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel', { name: /취득세/ })).toBeVisible();

  // 취득세: 6억 1주택 → 취득세 600만 + 지방교육세 60만
  type('매수 가격', '6'); // 억 단위 입력
  const acq = screen.getByRole('region', { name: '취득세 계산식' });
  expect(within(acq).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['항목', '지금 사면취득 후 1주택']);
  expect(within(acq).getByText('660만원')).toBeInTheDocument();
  expect(tabs[0]).toHaveTextContent('약 660만 원');

  // 보유세 탭
  fireEvent.click(tabs[1]);
  expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel', { name: /보유세/ })).toBeVisible();
  expect(document.getElementById('stage-panel-acquisition')).not.toBeVisible();
  expect(screen.getByRole('link', { name: /공시가격 알리미에서 조회/ })).toHaveAttribute('href', 'https://www.realtyprice.kr/');
  // 공시가격 15억 실거주 1주택 → 계산식 표에 2026 현행 / 2027~2029 2026 세제개편안
  type('공시가격', '15'); // 억 단위 입력
  const f = screen.getByRole('region', { name: '연도별 보유세 계산식' });
  expect(within(f).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['항목', '2026현행', '20272026 세제개편안', '20282026 세제개편안', '20292026 세제개편안']);
  expect(within(f).getByRole('rowheader', { name: '− 기본공제' })).toBeInTheDocument();
  expect(within(f).getAllByText('14억')).toHaveLength(3); // 2027~2029 실거주 공제
  expect(within(f).getByText('412만')).toBeInTheDocument(); // 2026 합계 4,120,200원
  expect(within(f).getAllByText('370만')).toHaveLength(3); // 2027~2029 합계 3,697,800원
  // 공시가격 10억 → 종부세는 없고 재산세만 — 합계 아래에 나눠 보여 줌
  type('공시가격', '10');
  expect(within(f).getByRole('rowheader', { name: /종부세 \(12월\)/ })).toBeInTheDocument();
  expect(within(f).getAllByText('없음')).toHaveLength(4);
  expect(within(f).getAllByText('203만').length).toBeGreaterThanOrEqual(4); // 합계 = 재산세

  // 양도 탭
  fireEvent.click(screen.getAllByRole('tab')[2]);
  type('파는 가격 (양도가액)', '15');
  type('산 가격 (취득가액)', '6');
  const t = screen.getByRole('region', { name: '연도별 양도소득세 계산식' });
  expect(within(t).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['항목', '2026보유 0년현행', '2027보유 1년2026 세제개편안', '2028보유 2년2026 세제개편안', '2029보유 3년2026 세제개편안']);
  expect(within(t).getAllByText('(15억 − 12억) ÷ 15억')).toHaveLength(2); // 보유 0년 시작 → 2년을 채우는 2028·2029만 1주택 비과세(고가주택 과세 비율)
  // 명의: 단독명의(기본) → 부부 공동명의를 고르면 내 지분 50%
  expect(screen.queryByLabelText('내 지분')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: '부부 공동명의' }));
  expect(screen.getByLabelText('내 지분')).toHaveValue('50');
  fireEvent.click(screen.getByRole('radio', { name: '단독명의' }));
  // 다른 탭에 갔다 와도 입력값 유지
  fireEvent.click(screen.getAllByRole('tab')[0]);
  expect(screen.getByLabelText('매수 가격')).toHaveValue('6');
});

it('세율 안내: 누진세율 8구간', async () => {
  renderApp('/rules');
  const rows = await screen.findAllByRole('row', {}, { timeout: 3000 });
  expect(rows.length).toBe(9); // 헤더 1 + 8구간
});

it('SEO: 단계 주소·예전 ?tab= 주소, 페이지별 제목·canonical', () => {
  renderApp('/?tab=holding');
  expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true');
  expect(document.title).toMatch(/^보유세 계산기/);
  expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://apttaxs.com/holding/');

  fireEvent.click(screen.getAllByRole('tab')[2]);
  expect(document.title).toMatch(/^양도소득세 계산기/);
  expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', expect.stringMatching(/^index/));

  fireEvent.click(screen.getAllByRole('link', { name: /계산 이력/ })[0]);
  expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  expect(document.querySelector('link[rel="canonical"]')).toBeNull();
});
