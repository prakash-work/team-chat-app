# TDD Plan: Phase 4 — Slice 5: Avatar Popover

## Execution Instructions

Read this plan. Work on every item in order.
Mark each checkbox done as you complete it ([ ] → [x]).
Continue until all items are done.
If stuck after 3 attempts, mark ⚠️ and move to the next independent step.

## Context

- **Source**: `docs/specs/team-chat-phase-4.md`
- **Slice**: Slice 5 — Avatar Popover
- **Acceptance Criteria**:
  1. Clicking the avatar image (or initials fallback) on any message row in `MessageList` opens a popover anchored near the clicked avatar
  2. The popover displays the author's 40px initials avatar (colored circle + white initials, per the design brief avatar pattern) and their display name in `--text-md`, `--font-semibold`, `--color-neutral-900`
  3. The popover is dismissed by clicking anywhere outside it, pressing Escape, or clicking the same avatar again
  4. Only one popover is open at a time; opening a second popover closes the first
  5. The popover uses `--color-surface-raised` background, `--radius-lg` border radius, `--shadow-md` shadow, and `--space-4` padding, consistent with the design brief popover pattern
  6. The popover appears with a 150ms opacity fade-in transition (disabled when `prefers-reduced-motion: reduce` is set)
  7. The popover is keyboard accessible: the avatar is focusable, Enter or Space opens it, Escape closes it
  8. Clicking a collapsed message row's avatar spacer (the empty 32px div) does not open a popover — only the actual avatar circle is interactive
  9. The author data (display name) needed for the popover is already present in the message payload in the existing `messageStore`; no additional API call is required

## Codebase Analysis

### File Structure

| Purpose | Path |
|---|---|
| MessageList component | `client/src/components/MessageList.tsx` |
| MessageList tests | `client/src/__tests__/MessageList.test.tsx` |
| New AvatarPopover component | `client/src/components/AvatarPopover.tsx` |
| New AvatarPopover tests | `client/src/__tests__/AvatarPopover.test.tsx` |
| Avatar utility (already exists) | `client/src/utils/avatar.ts` |
| Avatar utility tests (already exist) | `client/src/__tests__/avatar.test.ts` |
| Message store | `client/src/store/messageStore.ts` |

### Test Infrastructure

- Framework: Vitest + React Testing Library
- Run command: `cd client && npx vitest run`
- Setup file: `client/src/test-setup.ts` (imports `@testing-library/jest-dom`)
- Test environment: jsdom
- Convention: test files in `client/src/__tests__/`, named `[Subject].test.tsx`
- Keyboard testing pattern: `import userEvent from '@testing-library/user-event'` — see `CreateChannelModal.test.tsx` for `userEvent.keyboard('{Escape}')` and `userEvent.setup()` patterns
- Outside-click testing: render the component, then `await userEvent.click(document.body)` or click a known element outside
- Store reset pattern: `useMessageStore.setState({...})` in `beforeEach`

### Existing Code to Integrate With

- `client/src/utils/avatar.ts` — already exists from Slice 3. Exports `getInitials(displayName)` and `getAvatarColor(displayName)`. No changes needed.
- `client/src/__tests__/avatar.test.ts` — already exists and covers the utility. No new tests needed for the utility itself.
- `client/src/components/MessageList.tsx` — the non-collapsed avatar is currently a plain `<div>` with `--radius-full` styling and no interactivity. It will become a `<button>` (or a `<div role="button">`) that triggers the popover.
- `client/src/store/messageStore.ts` — `Message.author` already has `{ id: string, displayName: string }`. No store changes needed.
- No new Zustand store — the open/closed state of the popover is local `useState` inside `MessageList` (or a shared parent if extracted to `AvatarPopover`).

### Module Boundary

- `ui/` owns all new components. No server changes. No new stores.

### Design Constraints (from DESIGN.md — Avatars and Component Patterns)

- Avatar in popover: 40px circle (`--radius-full`), background from `getAvatarColor(displayName)`, white initials from `getInitials(displayName)`, `--font-semibold`
- Display name in popover: `--text-md`, `--font-semibold`, `--color-neutral-900`
- Popover background: `--color-surface-raised`
- Popover border radius: `--radius-lg`
- Popover shadow: `--shadow-md`
- Popover padding: `--space-4`
- Popover animation: opacity, 150ms, ease-out — disabled under `prefers-reduced-motion: reduce`
- Focus: `--shadow-focus` on `:focus-visible` for the avatar button

---

## Unit 1: `AvatarPopover` Component — Core Display

Build the popover UI component standalone before wiring it into `MessageList`.

---

### Behavior 1: Popover renders the author's display name and initials avatar

**Given** `AvatarPopover` is rendered with `displayName="Alice Smith"` and `isOpen={true}`
**When** the component mounts
**Then** the author's display name is visible, and the initials "AS" are visible inside the avatar circle

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AvatarPopover.test.tsx` (new file)
  - Test name: `'renders display name and initials avatar when open'`
  - Props: `<AvatarPopover displayName="Alice Smith" isOpen={true} onClose={vi.fn()} anchorRef={...} />`
  - Note: `anchorRef` can be `{ current: document.createElement('div') }` — a dummy ref
  - Expected: `screen.getByText('Alice Smith')` is in the document; `screen.getByText('AS')` is in the document

- [x] **RUN**: Confirm test FAILS (component does not exist)

- [x] **GREEN**: Create `client/src/components/AvatarPopover.tsx`.
  - Props: `{ displayName: string; isOpen: boolean; onClose: () => void; anchorRef: React.RefObject<HTMLElement> }`
  - When `!isOpen` return null
  - When `isOpen`: render a `<div role="dialog">` containing: a 40px avatar circle using `getAvatarColor` + `getInitials` from `avatar.ts`, and a `<span>` with the display name

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None yet — the component is minimal.

- [x] **COMMIT**: `feat: AvatarPopover renders display name and initials avatar`

---

### Behavior 2: Popover applies the correct design token styles

**Given** `AvatarPopover` is rendered with `isOpen={true}`
**When** the component mounts
**Then** the popover container has `--color-surface-raised` background, `--radius-lg` border radius, `--shadow-md` shadow, and `--space-4` padding; the display name has `--text-md`, `--font-semibold`, `--color-neutral-900`; the avatar circle is 40px

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'applies correct design token styles to the popover container and display name'`
  - Render with `isOpen={true}` and any display name
  - Get the `role="dialog"` element; assert its inline style has `background: 'var(--color-surface-raised)'`, `borderRadius: 'var(--radius-lg)'`, `boxShadow: 'var(--shadow-md)'`, `padding: 'var(--space-4)'`
  - Get the display name element (e.g. by `data-testid="popover-display-name"`); assert its style has `fontSize: 'var(--text-md)'`, `fontWeight: 'var(--font-semibold)'`, `color: 'var(--color-neutral-900)'`
  - Get the avatar circle element (e.g. by `data-testid="popover-avatar"`); assert its style has `width: '40px'` and `height: '40px'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Apply all required styles in `AvatarPopover.tsx`. Add `data-testid` attributes (`"popover-avatar"`, `"popover-display-name"`) for targeted style assertions.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `feat: AvatarPopover design token styles`

---

### Behavior 3: Popover is not rendered when `isOpen` is false

**Given** `AvatarPopover` is rendered with `isOpen={false}`
**When** the component mounts
**Then** nothing is rendered — the dialog element is absent from the DOM

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'renders nothing when isOpen is false'`
  - Render with `isOpen={false}`
  - Expected: `screen.queryByRole('dialog')` is null

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The `if (!isOpen) return null` guard added in Behavior 1 should make this pass. If not, verify the condition.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: AvatarPopover renders nothing when closed`

---

## Unit 2: `AvatarPopover` Component — Dismissal Behaviors

---

### Behavior 4: Popover calls `onClose` when Escape is pressed

**Given** `AvatarPopover` is rendered with `isOpen={true}`
**When** the user presses Escape
**Then** `onClose` is called

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'calls onClose when Escape key is pressed'`
  - Pattern: `const onClose = vi.fn(); render(<AvatarPopover ... isOpen={true} onClose={onClose} />);`
  - Action: `await userEvent.keyboard('{Escape}')`
  - Expected: `expect(onClose).toHaveBeenCalledOnce()`
  - Import: `import userEvent from '@testing-library/user-event'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `AvatarPopover.tsx`, add a `useEffect` that registers a `keydown` listener on `document`. When `event.key === 'Escape'` and `isOpen`, call `onClose()`. Clean up the listener on unmount or when `isOpen` changes.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify the cleanup function is correct — the listener should be removed when `isOpen` becomes false so stale listeners don't accumulate.

- [x] **COMMIT**: `feat: AvatarPopover closes on Escape key`

---

### Behavior 5: Popover calls `onClose` when clicking outside it

**Given** `AvatarPopover` is rendered with `isOpen={true}`
**When** the user clicks somewhere outside the popover (e.g. `document.body`)
**Then** `onClose` is called

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'calls onClose when clicking outside the popover'`
  - Render with `isOpen={true}`
  - Action: `await userEvent.click(document.body)`
  - Expected: `expect(onClose).toHaveBeenCalledOnce()`
  - Note: clicks inside the dialog itself must NOT trigger `onClose` — add a separate assertion for that if needed (see Behavior 6)

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `AvatarPopover.tsx`, add a `useEffect` that registers a `mousedown` (or `pointerdown`) listener on `document`. When the event target is outside the popover's own DOM node, call `onClose()`. Use a `ref` on the dialog `div` to check `dialogRef.current?.contains(event.target as Node)`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Check that the ref is correctly placed on the outermost dialog element. Ensure the outside-click handler does not fire on the first render (no stray `onClose` call on mount).

- [x] **COMMIT**: `feat: AvatarPopover closes on outside click`

---

### Behavior 6: Clicking inside the popover does NOT call `onClose`

**Given** `AvatarPopover` is rendered with `isOpen={true}`
**When** the user clicks on the display name text inside the popover
**Then** `onClose` is NOT called

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'does not call onClose when clicking inside the popover'`
  - Render with `isOpen={true}` and `displayName="Alice"`
  - Action: `await userEvent.click(screen.getByText('Alice'))`
  - Expected: `expect(onClose).not.toHaveBeenCalled()`

- [x] **RUN**: Confirm test FAILS (or passes if the `contains` guard from Behavior 5 already handles this)

- [x] **GREEN**: The `dialogRef.current?.contains(event.target)` guard from Behavior 5 already prevents `onClose` on inside clicks. If the test fails, verify the ref is on the outermost container and that the check uses `!contains`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: AvatarPopover inside click does not close`

---

## Unit 3: `MessageList` — Avatar Button Integration

Wire the avatar in `MessageList` so clicking it opens `AvatarPopover` with the correct author data.

---

### Behavior 7: Clicking a non-collapsed message avatar opens the popover with the correct author

**Given** `MessageList` is rendered with messages from "Alice" and "Bob"
**When** the user clicks Alice's avatar
**Then** a popover appears showing "Alice" and her initials

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'clicking a non-collapsed message avatar opens the popover with the correct author'`
  - Use the existing `beforeEach` store setup (messages from Alice at `u1` and Bob at `u2`)
  - Render `<MessageList channelId="c1" />`
  - Find the avatar button: `screen.getByRole('button', { name: /alice/i })` — the avatar button should have `aria-label="Alice's avatar"` (or similar) on it
  - Action: `await userEvent.click(avatarButton)`
  - Expected: `screen.getByRole('dialog')` is in the document; `screen.getByText('Alice')` appears inside the dialog

- [x] **RUN**: Confirm test FAILS (avatar is not a button; no popover exists)

- [x] **GREEN**: In `MessageList.tsx`:
  - Import `useState` (already imported), `AvatarPopover`, `getInitials`, `getAvatarColor` from `avatar.ts`
  - Add `const [activePopover, setActivePopover] = useState<{ authorId: string; displayName: string; anchorRef: React.RefObject<HTMLElement> } | null>(null)`
  - Replace the plain avatar `<div>` in the non-collapsed branch with a `<button>` element:
    - `aria-label="{message.author.displayName}'s avatar"`
    - `onClick` handler: if `activePopover?.authorId === message.author.id`, call `setActivePopover(null)` (toggle off); otherwise set the new active popover with `authorId`, `displayName`, and a ref to the button element
    - Style: same 32px circle styles; add `cursor: 'pointer'` and remove any default button styles (`border: 'none'`, `padding: 0`, `background: ...` from `getAvatarColor`)
    - Display the initials inside: `{getInitials(message.author.displayName)}`
  - Render `<AvatarPopover>` at the bottom of the JSX (once, outside the message map), driven by `activePopover` state

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The avatar button currently uses `getAvatarColor` for the background and `getInitials` for the text. Verify the existing plain avatar `<div>` (with `--color-neutral-300` background) is fully replaced and the initials utility is used correctly.

- [x] **COMMIT**: `feat: MessageList avatar button opens AvatarPopover`

---

### Behavior 8: Clicking the same avatar again closes the popover (toggle)

**Given** a popover is already open for Alice's avatar
**When** the user clicks Alice's avatar a second time
**Then** the popover closes (is removed from the DOM)

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'clicking the same avatar again closes the popover'`
  - Render the list, click Alice's avatar (popover opens), click it again
  - Expected: `screen.queryByRole('dialog')` is null after the second click

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The toggle guard added in Behavior 7 (`if activePopover?.authorId === authorId, set null`) handles this. If the test fails, verify the toggle condition uses `authorId` (not `displayName`) as the key.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: clicking same avatar again closes the popover`

---

### Behavior 9: Opening a second avatar's popover closes the first

**Given** Alice's popover is open
**When** the user clicks Bob's avatar
**Then** Alice's popover is replaced by Bob's popover — only one popover is in the DOM

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'opening a second avatar popover closes the first one'`
  - Use a store setup with Alice and Bob as separate non-collapsed messages (different authors, far apart in time)
  - Click Alice's avatar button (popover shows Alice)
  - Click Bob's avatar button (popover should now show Bob)
  - Expected: `screen.queryAllByRole('dialog').length === 1`; `screen.getByText('Bob')` is inside the dialog; `screen.queryByRole('dialog')` does NOT contain Alice's display name as the popover author

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Because there is only one `activePopover` state slot, setting it to a new value automatically replaces the previous one. The `AvatarPopover` is rendered once, driven by `activePopover` — only one can ever be open. If the test fails, verify `AvatarPopover` is rendered once outside the `.map()`, not inside it.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: only one avatar popover open at a time`

---

### Behavior 10: Closing the popover (Escape or outside click) sets state back to null

**Given** Alice's popover is open in `MessageList`
**When** the user presses Escape
**Then** the popover is removed from the DOM

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'pressing Escape closes the avatar popover in MessageList'`
  - Click Alice's avatar to open the popover
  - Action: `await userEvent.keyboard('{Escape}')`
  - Expected: `screen.queryByRole('dialog')` is null

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: `AvatarPopover`'s `onClose` prop is wired to `() => setActivePopover(null)` in `MessageList`. The Escape key handler in `AvatarPopover` calls `onClose`. No additional code is needed — verify the prop is correctly passed.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: Escape closes avatar popover in MessageList`

---

### Behavior 11: The collapsed row spacer div is NOT a button and does not open a popover

**Given** `MessageList` has two consecutive messages from Alice (the second is collapsed)
**When** the collapsed row's 32px spacer is inspected
**Then** it is not a button, has no click handler, and clicking it does not open any popover

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'collapsed message row spacer is not interactive and does not open a popover'`
  - Store setup: two messages from `u1` (Alice) within 5 minutes (so the second is collapsed)
  - Render the list
  - Assert: there is exactly 1 avatar button in the document (`screen.getAllByRole('button', { name: /avatar/i }).length === 1`) — only the first message has a button
  - Action: click the non-button spacer area for the collapsed message (use `data-testid="collapsed-spacer"`)
  - Expected: `screen.queryByRole('dialog')` is null after the click

- [x] **RUN**: Confirm test FAILS (the collapsed `<div>` may accidentally have a click handler, or the spacer needs a `data-testid`)

- [x] **GREEN**: The collapsed branch in `MessageList.tsx` renders a plain `<div style={{ width: '32px', flexShrink: 0 }} data-testid="collapsed-spacer" />` — no `role`, no `onClick`. Verify the non-collapsed branch renders `<button>` and the collapsed branch renders a plain `<div>`. These are already two separate branches in the existing code.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Add `data-testid="collapsed-spacer"` to the collapsed `<div>` in `MessageList.tsx` for precise test targeting. Ensure the test for Behavior 7 still passes after this addition.

- [x] **COMMIT**: `feat: collapsed spacer is not interactive — only avatar button opens popover`

---

## Unit 4: `MessageList` — Keyboard Accessibility

---

### Behavior 12: Avatar button is keyboard focusable and Enter/Space opens the popover

**Given** `MessageList` is rendered with a non-collapsed message from Alice
**When** the user focuses the avatar button and presses Enter
**Then** the popover opens

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'avatar button opens popover on Enter key press'`
  - Use `userEvent.setup()` for reliable keyboard events
  - Action: `await user.tab()` (or `focus()` the button directly), then `await user.keyboard('{Enter}')`
  - Expected: `screen.getByRole('dialog')` is in the document

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: A `<button>` element natively supports Enter and Space key activation — no explicit `onKeyDown` handler is needed. If the button is a real `<button>` element (not a `<div role="button">`), this behavior is built into the browser/jsdom. Verify the avatar is rendered as `<button>`, not `<div>`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Confirm `type="button"` is set on the avatar button to prevent accidental form submission in any future context.

- [x] **COMMIT**: `test: avatar button keyboard accessible — Enter opens popover`

---

### Behavior 13: When Escape closes the popover, focus returns to the avatar button that opened it

**Given** Alice's popover was opened via keyboard (Enter on Alice's avatar button)
**When** the user presses Escape to close the popover
**Then** focus returns to Alice's avatar button

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'focus returns to the avatar button when Escape closes the popover'`
  - Use `userEvent.setup()`; focus and activate Alice's avatar button
  - Press Escape
  - Expected: `document.activeElement` is the avatar button (query it via `screen.getByRole('button', { name: /alice/i })`)

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `MessageList.tsx`, store the button ref when opening the popover. In `AvatarPopover.tsx`, pass an `onClose` callback that first restores focus. A clean approach: after calling `setActivePopover(null)`, call `lastAvatarButtonRef.current?.focus()`. Use a `useRef<HTMLButtonElement | null>` in `MessageList` to track the last-focused button.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify focus is only restored when the popover was closed via Escape, not when it was closed by clicking outside (in the outside-click case, focus naturally stays where the user clicked). This distinction is acceptable if both paths restore focus; the test only covers the Escape case.

- [x] **COMMIT**: `feat: focus returns to avatar button on Escape close`

---

## Unit 5: `AvatarPopover` — Animation

---

### Behavior 14: Popover has a 150ms opacity fade-in transition

**Given** `AvatarPopover` is rendered with `isOpen={true}`
**When** the component mounts
**Then** the popover dialog element has `transition: 'opacity 150ms ease-out'` in its inline styles (or the equivalent CSS)

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'popover dialog has opacity fade-in transition style'`
  - Render with `isOpen={true}`
  - Get the `role="dialog"` element
  - Expected: the element's computed or inline style includes `transition` referencing `150ms` and `opacity`
  - Note: test the presence of the CSS property in inline styles, e.g. `expect(dialogEl.style.transition).toContain('opacity')`; `expect(dialogEl.style.transition).toContain('150ms')`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: Add `transition: 'opacity 150ms ease-out'` to the dialog container style in `AvatarPopover.tsx`. Wrap the `@media (prefers-reduced-motion: reduce)` override in CSS, or conditionally apply the transition in JSX. In jsdom, the simplest approach is to always set the transition in inline style — the media query override is a CSS-level concern that is not verifiable in jsdom. Document this distinction in a comment.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Add a CSS comment (or code comment) noting that `prefers-reduced-motion` disables the transition via a CSS `@media` rule in the app's stylesheet, not via inline JS — the inline style sets the default, and the media query overrides it. This satisfies the spec without making the test fragile.

- [x] **COMMIT**: `feat: AvatarPopover fade-in transition`

---

## Edge Cases

### Always

- [x] **RED**: Test — `AvatarPopover` renders correctly for a single-word display name (initials is a single letter)
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'renders correctly for a single-word display name'`
  - Input: `displayName="Alice"`, `isOpen={true}`
  - Expected: `screen.getByText('A')` is in the document (initials); `screen.getByText('Alice')` is in the document (name)
- [x] **GREEN → REFACTOR**: `getInitials('Alice')` already returns `'A'` — verify the popover renders it.

- [x] **RED**: Test — `AvatarPopover` renders correctly for a display name with extra whitespace
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'renders initials correctly when displayName has extra whitespace'`
  - Input: `displayName="  Bob   "`, `isOpen={true}`
  - Expected: `screen.getByText('B')` (initials) is in the document
- [x] **GREEN → REFACTOR**: `getInitials` already strips extra whitespace — this verifies end-to-end use in the popover.

- [x] **COMMIT**: `test: AvatarPopover edge cases — single name, whitespace name`

### Moderate Risk

- [x] **RED**: Test — Popover `onClose` is not called on mount (no spurious close on initial render)
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'does not call onClose on initial render'`
  - Render with `isOpen={true}` and `onClose={vi.fn()}`
  - Assert immediately (no interaction): `expect(onClose).not.toHaveBeenCalled()`
- [x] **GREEN → REFACTOR**: The `pointerdown` handler must only fire on actual events, not on mount. Verify the `useEffect` does not fire synchronously.

- [x] **RED**: Test — When `MessageList` unmounts with a popover open, no errors are thrown (cleanup)
  - Location: `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'unmounting MessageList with an open popover does not throw'`
  - Open the popover (click Alice's avatar), then call `unmount()` from the render result
  - Expected: no error is thrown; `screen.queryByRole('dialog')` is null
- [x] **GREEN → REFACTOR**: The `useEffect` cleanup in `AvatarPopover` removes the `keydown` and `pointerdown` listeners on unmount. Verify this covers the unmount-while-open case.

- [x] **RED**: Test — Pressing Escape when no popover is open does not call `onClose` (guard against stale listener)
  - Location: `client/src/__tests__/AvatarPopover.test.tsx`
  - Test name: `'Escape key does not trigger onClose when popover is closed'`
  - Render with `isOpen={false}`, press Escape
  - Expected: `onClose` is never called
  - Note: when `isOpen={false}`, the component returns null — verify no `keydown` listener is registered
- [x] **GREEN → REFACTOR**: The `useEffect` for the Escape listener should depend on `isOpen` and not register when `isOpen` is false, or the early-return `if (!isOpen) return null` before any hooks prevents this (if hooks are not called when not open — but hooks must not be conditional; put the guard inside the effect callback).

- [x] **COMMIT**: `test: AvatarPopover moderate-risk edge cases`

---

## Final Check

- [x] **Run full client test suite**: `cd client && npx vitest run` — all tests pass
- [x] **TypeScript check**: `cd client && npx tsc --noEmit` — no errors
- [x] **Review test names**: Read them top to bottom — do they describe each behavior unambiguously?
- [x] **Review implementation**: No raw hex/rgb values in `AvatarPopover.tsx` or the updated `MessageList.tsx` — all colors reference CSS variables. The avatar button has `type="button"`. The collapsed spacer `<div>` has no `role` or `onClick`. Focus is restored on Escape.

## Test Summary

| Category | # Tests | Files |
|---|---|---|
| `AvatarPopover` core display | 3 | `AvatarPopover.test.tsx` |
| `AvatarPopover` dismissal | 3 | `AvatarPopover.test.tsx` |
| `MessageList` avatar button integration | 5 | `MessageList.test.tsx` |
| `MessageList` keyboard accessibility | 2 | `MessageList.test.tsx` |
| `AvatarPopover` animation | 1 | `AvatarPopover.test.tsx` |
| Edge cases | 5 | `AvatarPopover.test.tsx`, `MessageList.test.tsx` |
| **Total** | **19** | |

---

[x] Reviewed
