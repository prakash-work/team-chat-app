import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AvatarPopover from '../components/AvatarPopover';

function makeAnchorRef(): React.RefObject<HTMLElement> {
  return { current: document.createElement('div') };
}

describe('AvatarPopover', () => {
  test('renders display name and initials avatar when open', () => {
    render(
      <AvatarPopover
        displayName="Alice Smith"
        isOpen={true}
        onClose={vi.fn()}
        anchorRef={makeAnchorRef()}
      />
    );
    expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('AS')).toBeInTheDocument();
  });

  test('applies correct design token styles to the popover container and display name', () => {
    render(
      <AvatarPopover
        displayName="Alice Smith"
        isOpen={true}
        onClose={vi.fn()}
        anchorRef={makeAnchorRef()}
      />
    );

    const dialogEl = screen.getByRole('dialog');
    expect(dialogEl.style.background).toBe('var(--color-surface-raised)');
    expect(dialogEl.style.borderRadius).toBe('var(--radius-lg)');
    expect(dialogEl.style.boxShadow).toBe('var(--shadow-md)');
    expect(dialogEl.style.padding).toBe('var(--space-4)');

    const nameEl = screen.getByTestId('popover-display-name');
    expect(nameEl.style.fontSize).toBe('var(--text-md)');
    expect(nameEl.style.fontWeight).toBe('var(--font-semibold)');
    expect(nameEl.style.color).toBe('var(--color-neutral-900)');

    const avatarEl = screen.getByTestId('popover-avatar');
    expect(avatarEl.style.width).toBe('40px');
    expect(avatarEl.style.height).toBe('40px');
  });

  test('renders nothing when isOpen is false', () => {
    render(
      <AvatarPopover
        displayName="Alice Smith"
        isOpen={false}
        onClose={vi.fn()}
        anchorRef={makeAnchorRef()}
      />
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('calls onClose when Escape key is pressed', async () => {
    const onClose = vi.fn();
    render(
      <AvatarPopover
        displayName="Alice Smith"
        isOpen={true}
        onClose={onClose}
        anchorRef={makeAnchorRef()}
      />
    );
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  test('calls onClose when clicking outside the popover', async () => {
    const onClose = vi.fn();
    render(
      <AvatarPopover
        displayName="Alice Smith"
        isOpen={true}
        onClose={onClose}
        anchorRef={makeAnchorRef()}
      />
    );
    await userEvent.click(document.body);
    expect(onClose).toHaveBeenCalledOnce();
  });

  test('does not call onClose when clicking inside the popover', async () => {
    const onClose = vi.fn();
    render(
      <AvatarPopover
        displayName="Alice"
        isOpen={true}
        onClose={onClose}
        anchorRef={makeAnchorRef()}
      />
    );
    await userEvent.click(screen.getByText('Alice'));
    expect(onClose).not.toHaveBeenCalled();
  });

  test('popover dialog has opacity fade-in transition style', () => {
    render(
      <AvatarPopover
        displayName="Alice Smith"
        isOpen={true}
        onClose={vi.fn()}
        anchorRef={makeAnchorRef()}
      />
    );
    const dialogEl = screen.getByRole('dialog');
    expect(dialogEl.style.transition).toContain('opacity');
    expect(dialogEl.style.transition).toContain('150ms');
  });

  test('renders correctly for a single-word display name', () => {
    render(
      <AvatarPopover
        displayName="Alice"
        isOpen={true}
        onClose={vi.fn()}
        anchorRef={makeAnchorRef()}
      />
    );
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  test('renders initials correctly when displayName has extra whitespace', () => {
    render(
      <AvatarPopover
        displayName="  Bob   "
        isOpen={true}
        onClose={vi.fn()}
        anchorRef={makeAnchorRef()}
      />
    );
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  test('does not call onClose on initial render', () => {
    const onClose = vi.fn();
    render(
      <AvatarPopover
        displayName="Alice Smith"
        isOpen={true}
        onClose={onClose}
        anchorRef={makeAnchorRef()}
      />
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  test('Escape key does not trigger onClose when popover is closed', async () => {
    const onClose = vi.fn();
    render(
      <AvatarPopover
        displayName="Alice Smith"
        isOpen={false}
        onClose={onClose}
        anchorRef={makeAnchorRef()}
      />
    );
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });
});
