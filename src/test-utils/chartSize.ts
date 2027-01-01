import { afterEach, beforeEach } from 'vitest';

// Responsive Recharts measures the container's client size, which jsdom reports as 0, so the chart
// draws nothing (RESEARCH Pitfall 4). Call once at the top of a test file.
export function stubChartSize(width: number, height: number): void {
  const saved: { width?: PropertyDescriptor; height?: PropertyDescriptor } = {};
  beforeEach(() => {
    saved.width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
    saved.height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => width,
    });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => height,
    });
  });
  afterEach(() => {
    if (saved.width) Object.defineProperty(HTMLElement.prototype, 'clientWidth', saved.width);
    else Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
    if (saved.height) Object.defineProperty(HTMLElement.prototype, 'clientHeight', saved.height);
    else Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
  });
}
