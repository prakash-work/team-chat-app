import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import SkeletonRow from '../components/SkeletonRow';

describe('SkeletonRow', () => {
  test('renders a div with neutral-200 background and radius-sm border radius', () => {
    render(<SkeletonRow />);
    const el = screen.getByTestId('skeleton-row');
    expect(el.style.background).toBe('var(--color-neutral-200)');
    expect(el.style.borderRadius).toBe('var(--radius-sm)');
  });

  test('has data-testid skeleton-row', () => {
    render(<SkeletonRow />);
    expect(screen.getByTestId('skeleton-row')).toBeInTheDocument();
  });

  test('renders without crashing when no props are passed', () => {
    expect(() => render(<SkeletonRow />)).not.toThrow();
  });
});
