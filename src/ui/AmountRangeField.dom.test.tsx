import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AmountRangeField } from './AmountRangeField.tsx';

afterEach(cleanup);

const STOPS = [500, 1000, 1200, 2000, 5000];

describe('AmountRangeField only rewrites the handle that moved (WR-01)', () => {
  it('keeps a stored min that is no longer a stop when only the max handle moves', () => {
    const onChange = vi.fn();
    render(<AmountRangeField stops={STOPS} value={{ min: 1234, max: null }} onChange={onChange} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Importe máximo' }), {
      target: { value: '3' },
    });
    expect(onChange).toHaveBeenCalledWith({ min: 1234, max: 2000 });
  });

  it('keeps a stored max that is no longer a stop when only the min handle moves', () => {
    const onChange = vi.fn();
    render(<AmountRangeField stops={STOPS} value={{ min: 1000, max: 2345 }} onChange={onChange} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: '2' },
    });
    expect(onChange).toHaveBeenCalledWith({ min: 1200, max: 2345 });
  });

  it('keeps a stored min below the first stop when the max handle moves', () => {
    const onChange = vi.fn();
    render(<AmountRangeField stops={STOPS} value={{ min: 100, max: null }} onChange={onChange} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Importe máximo' }), {
      target: { value: '3' },
    });
    expect(onChange).toHaveBeenCalledWith({ min: 100, max: 2000 });
  });

  it('turns a side off when its own handle reaches the end', () => {
    const onChange = vi.fn();
    render(<AmountRangeField stops={STOPS} value={{ min: 1200, max: 2345 }} onChange={onChange} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: '0' },
    });
    expect(onChange).toHaveBeenLastCalledWith({ min: null, max: 2345 });
    fireEvent.change(screen.getByRole('slider', { name: 'Importe máximo' }), {
      target: { value: '4' },
    });
    expect(onChange).toHaveBeenLastCalledWith({ min: 1200, max: null });
  });

  it('still stops the handles from crossing', () => {
    const onChange = vi.fn();
    render(<AmountRangeField stops={STOPS} value={{ min: 1200, max: 2000 }} onChange={onChange} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: '4' },
    });
    expect(onChange).toHaveBeenLastCalledWith({ min: 2000, max: 2000 });
    fireEvent.change(screen.getByRole('slider', { name: 'Importe máximo' }), {
      target: { value: '0' },
    });
    expect(onChange).toHaveBeenLastCalledWith({ min: 1200, max: 1200 });
  });

  it('never stores min > max when the other bound is off-stop (WR-04)', () => {
    const onChange = vi.fn();
    // 1234 snaps to the 1200 stop, so dragging max to 0 lands on 1200, below the stored 1234.
    const { unmount } = render(
      <AmountRangeField stops={STOPS} value={{ min: 1234, max: null }} onChange={onChange} />,
    );
    fireEvent.change(screen.getByRole('slider', { name: 'Importe máximo' }), {
      target: { value: '0' },
    });
    expect(onChange).toHaveBeenLastCalledWith({ min: 1200, max: 1200 });
    unmount();
    // 3600 snaps up to the 5000 stop, so dragging min to 4 lands on 5000, above the stored 3600.
    render(<AmountRangeField stops={STOPS} value={{ min: null, max: 3600 }} onChange={onChange} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: '4' },
    });
    expect(onChange).toHaveBeenLastCalledWith({ min: 5000, max: 5000 });
  });
});

describe('AmountRangeField with a single stop (IN-05)', () => {
  it('offers no clear control while no range is stored', () => {
    render(<AmountRangeField stops={[1500]} value={{ min: null, max: null }} onChange={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('lets a stored range be cleared', () => {
    const onChange = vi.fn();
    render(
      <AmountRangeField stops={[1500]} value={{ min: 1000, max: null }} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtro de importe' }));
    expect(onChange).toHaveBeenCalledWith({ min: null, max: null });
  });
});
