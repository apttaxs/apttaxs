import { fireEvent, render, screen } from '@testing-library/react';

import { StepRow } from './StepRow';

it('차감 단계는 − 를 붙이고, 누르면 계산식을 펼칩니다', () => {
  render(
    <ol>
      <StepRow order={7} step={{ code: 'LTCG_DEDUCTION', title: '장기보유특별공제', amount: 140_800_000, formula: '176,000,000 × 80%', note: null }} />
    </ol>,
  );
  expect(screen.getByText('−140,800,000원')).toBeInTheDocument();
  const btn = screen.getByRole('button', { name: /장기보유특별공제/ });
  expect(btn).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(btn);
  expect(btn).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('176,000,000 × 80%')).toBeVisible();
});

it('일반 단계는 − 없이 표시합니다', () => {
  render(
    <ol>
      <StepRow order={1} step={{ code: 'TRANSFER_GAIN', title: '양도차익', amount: 880_000_000, formula: null, note: null }} />
    </ol>,
  );
  expect(screen.getByText('880,000,000원')).toBeInTheDocument();
});
