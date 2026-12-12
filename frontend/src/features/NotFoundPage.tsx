import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="card mx-auto max-w-page p-12 text-center">
      <p className="num text-5xl font-extrabold text-primary">404</p>
      <h1 className="mt-2 text-lg font-bold">페이지를 찾을 수 없습니다</h1>
      <Link to="/" className="btn-primary mt-6">
        계산기로 가기
      </Link>
    </div>
  );
}
