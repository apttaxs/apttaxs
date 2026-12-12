import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

import { MoneyInput } from './MoneyInput';

function Harness({ onValue }: { onValue?: (n: number) => void }) {
  const [v, setV] = useState(0);
  return (
    <MoneyInput
      id="m"
      value={v}
      onChange={(n) => {
        setV(n);
        onValue?.(n);
      }}
    />
  );
}

it('쉼표를 넣고 한글 단위를 표시합니다', () => {
  render(<Harness />);
  const input = screen.getByRole('textbox') as HTMLInputElement;
  fireEvent.change(input, { target: { value: '1500000000' } });
  expect(input.value).toBe('1,500,000,000');
  expect(screen.getByText('15억 원')).toBeInTheDocument();
});

it('숫자 이외 문자는 무시합니다', () => {
  const spy = vi.fn();
  render(<Harness onValue={spy} />);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '12a3,4' } });
  expect(spy).toHaveBeenLastCalledWith(1234);
});

it('"1.5억" 붙여넣기를 해석합니다', () => {
  const spy = vi.fn();
  render(<Harness onValue={spy} />);
  fireEvent.paste(screen.getByRole('textbox'), { clipboardData: { getData: () => '1.5억' } });
  expect(spy).toHaveBeenLastCalledWith(150_000_000);
});
