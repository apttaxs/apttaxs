import { Calculator, Download, Info, Menu, Moon, Scale, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';

import { STAGES } from '../features/taxes/types';
import { useTheme } from '../hooks/useTheme';
import { useInstallPrompt } from '../pwa/useInstallPrompt';
import { usePageMeta } from '../seo/usePageMeta';
import { cn } from '../lib/format';
import { ErrorBoundary } from './ErrorBoundary';
import { useToast } from './Toast';

const NAV = [
  { to: '/', label: '계산기', icon: Calculator, end: true },
  { to: '/rules/', label: '세율 안내', icon: Scale, end: false },
];

/** 공통 레이아웃: 헤더(모바일 햄버거) · 콘텐츠 · 면책 푸터 (front.md §2.1) */
export function Layout() {
  const { isDark, toggle } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  usePageMeta();
  const { mode: installMode, install } = useInstallPrompt();
  const toast = useToast();
  const onInstall = () =>
    installMode === 'ios' ? toast('info', "사파리 아래쪽 공유 버튼(□↑)을 누르고 '홈 화면에 추가'를 고르세요.") : void install();
  // '계산기' 메뉴는 / 와 단계 주소(/transfer 등) 모두에서 켜집니다.
  const onCalculator = location.pathname === '/' || STAGES.some((s) => location.pathname.replace(/\/+$/, '') === `/${s}`);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
      isActive ? 'bg-primary-soft text-primary' : 'text-subtle hover:bg-muted hover:text-fg',
    );

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
        본문으로 건너뛰기
      </a>
      <header className="no-print sticky top-0 z-40 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-wide items-center gap-2 px-4">
          <NavLink to="/" className="mr-auto flex items-center gap-2 text-lg font-extrabold tracking-tight">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-sm text-primary-fg">₩</span>
            아파트 세금 계산기
          </NavLink>
          <nav aria-label="주 메뉴" className="hidden items-center gap-1 sm:flex">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={(a) => linkClass({ isActive: to === '/' ? onCalculator : a.isActive })}>
                <Icon className="h-4 w-4" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>
          {installMode && (
            <button type="button" className="btn-ghost gap-1 px-2.5 py-2 text-sm font-semibold" onClick={onInstall} aria-label="앱으로 설치">
              <Download className="h-4 w-4" aria-hidden />
              앱 설치
            </button>
          )}
          <button type="button" className="btn-ghost p-2" onClick={toggle} aria-label={isDark ? '라이트 모드로 전환' : '다크 모드로 전환'}>
            {isDark ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
          </button>
          <button
            type="button"
            className="btn-ghost p-2 sm:hidden"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label="메뉴"
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
        {menuOpen && (
          <nav id="mobile-nav" aria-label="주 메뉴" className="flex flex-col gap-1 border-t border-border px-4 py-2 sm:hidden">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={(a) => linkClass({ isActive: to === '/' ? onCalculator : a.isActive })}>
                <Icon className="h-4 w-4" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main id="main" className="mx-auto w-full max-w-wide flex-1 px-4 py-6 sm:py-8">
        <ErrorBoundary resetKey={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="border-t border-border bg-surface">
        <p className="mx-auto flex max-w-wide items-start gap-1.5 px-4 py-4 text-xs text-subtle">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          본 계산기는 참고용이며 실제 세액과 다를 수 있습니다. 정확한 신고는 세무 전문가와 상담하세요.
        </p>
        <nav aria-label="사이트 안내" className="no-print mx-auto flex max-w-wide flex-wrap gap-x-4 gap-y-2 px-4 pb-4 text-xs text-subtle">
          <Link to="/guide/non-resident-one-house/" className="hover:underline">비거주 1주택 종부세</Link>
          <Link to="/guide/when-to-sell-one-house/" className="hover:underline">1주택 언제 팔까</Link>
          <Link to="/guide/holding-tax-15eok/" className="hover:underline">공시가격 15억 보유세</Link>
          <Link to="/guide/temporary-two-houses/" className="hover:underline">일시적 2주택 처분기한</Link>
          <Link to="/guide/one-house-over-12eok/" className="hover:underline">12억 넘는 1주택 양도세</Link>
          <Link to="/guide/multi-house-surcharge/" className="hover:underline">다주택 양도세 중과</Link>
          <Link to="/guide/deductible-expenses/" className="hover:underline">양도세 필요경비</Link>
          <Link to="/guide/joint-ownership/" className="hover:underline">부부 공동명의 종부세</Link>
          <Link to="/about/" className="hover:underline">사이트 소개</Link>
          <Link to="/privacy/" className="hover:underline">개인정보처리방침</Link>
        </nav>
      </footer>
    </div>
  );
}
