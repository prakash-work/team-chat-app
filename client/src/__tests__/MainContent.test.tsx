import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import MainContent from '../components/MainContent';

const mockChannel = {
  id: 'c1',
  name: 'general',
  description: null,
  isDefault: true,
  createdAt: '2024-01-01T00:00:00.000Z',
};

describe('MainContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('displays the active channel name in the header', () => {
    render(<MainContent activeChannel={mockChannel} />);

    expect(screen.getByText('general')).toBeInTheDocument();
  });

  test('renders a message composer placeholder', () => {
    render(<MainContent activeChannel={mockChannel} />);

    const composer = screen.getByPlaceholderText(/message #general/i);
    expect(composer).toBeInTheDocument();
  });

  test('uses main element for accessibility', () => {
    render(<MainContent activeChannel={mockChannel} />);

    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  test('renders gracefully when activeChannel is null', () => {
    render(<MainContent activeChannel={null} />);

    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
