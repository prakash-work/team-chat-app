import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import MessageSkeleton from '../components/MessageSkeleton';

describe('MessageSkeleton', () => {
  test('renders an avatar placeholder and two text line placeholders', () => {
    render(<MessageSkeleton />);
    expect(screen.getAllByTestId('skeleton-row')).toHaveLength(2);
    expect(screen.getByTestId('skeleton-avatar')).toBeInTheDocument();
  });
});
