import { AlertOctagon } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

/** 화면 단위 오류 처리. resetKey가 바뀌면(예: 경로 이동) 오류 상태를 초기화합니다. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('화면 오류', error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card mx-auto mt-10 max-w-md p-6 text-center">
        <AlertOctagon className="mx-auto h-10 w-10 text-danger" aria-hidden />
        <h2 className="mt-3 text-lg font-bold">화면을 표시하는 중 문제가 생겼습니다</h2>
        <p className="mt-1 text-sm text-subtle">새로고침하거나 잠시 후 다시 시도해 주세요.</p>
        <div className="mt-5 flex justify-center gap-2">
          <button type="button" className="btn-secondary" onClick={() => this.setState({ error: null })}>
            다시 시도
          </button>
          <button type="button" className="btn-primary" onClick={() => window.location.assign('/')}>
            처음으로
          </button>
        </div>
      </div>
    );
  }
}
