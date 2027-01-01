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
});
