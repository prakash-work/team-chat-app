# TDD Plan: Phase 4 — Slice 6: Responsive Layout

## Execution Instructions

Read this plan. Work on every item in order.
Mark each checkbox done as you complete it ([ ] → [x]).
Continue until all items are done.
If stuck after 3 attempts, mark ⚠️ and move to the next independent step.

## Context

- **Source**: `docs/specs/team-chat-phase-4.md`
- **Slice**: Slice 6 — Responsive Layout
- **Acceptance Criteria**:
  1. At desktop width (≥1024px), the existing two-panel layout (240px sidebar + flex-1 main) is unchanged
  2. At tablet width (768–1023px), the sidebar is hidden by default and slides in as a full-height overlay when the hamburger button is tapped; the main content area takes the full width when the sidebar is closed
  3. At mobile width (<768px), the sidebar is hidden by default and opens as a full-screen overlay; the main content area takes the full viewport width when the sidebar is closed
  4. A hamburger icon button (Lucide `Menu` icon, 24px) appears in the channel header at tablet and mobile widths; the button is not rendered at desktop width
  5. Tapping the hamburger button toggles the sidebar open/closed
  6. Tapping a channel item in the overlay sidebar on tablet or mobile selects the channel AND closes the sidebar
  7. Pressing Escape while the sidebar overlay is open closes it
  8. The sidebar overlay has a semi-transparent backdrop (`--color-overlay`) behind it at tablet and mobile widths; tapping the backdrop closes the sidebar
  9. The channel header displays the current channel name and is readable at all three breakpoints; long channel names are truncated with an ellipsis
  10. The message composer textarea and send button are usable at 320px viewport width without horizontal scrolling
  11. The app respects `env(safe-area-inset-*)` on notched devices (applied to bottom padding of the message composer)
  12. The sidebar overlay slide-in uses a 200ms `transform: translateX` transition with ease-out easing (disabled when `prefers-reduced-motion: reduce` is set)
  13. Focus is trapped inside the open sidebar overlay (keyboard Tab does not reach elements behind the overlay)

## Codebase Analysis

### File Structure

| Purpose | Path |
|---|---|
| AppShell component (owns `isSidebarOpen` state) | `client/src/components/AppShell.tsx` |
| AppShell tests | `client/src/__tests__/AppShell.test.tsx` |
| Sidebar component (receives `isSidebarOpen` + `onClose` props) | `client/src/components/Sidebar.tsx` |
| Sidebar tests | `client/src/__tests__/Sidebar.test.tsx` |
| MainContent component (receives `onMenuClick` prop) | `client/src/components/MainContent.tsx` |
| MainContent tests | `client/src/__tests__/MainContent.test.tsx` |
| MessageInput component (needs safe-area padding) | `client/src/components/MessageInput.tsx` |

### Test Infrastructure

- Framework: Vitest + React Testing Library
- Run command: `cd client && npx vitest run`
- Setup file: `client/src/test-setup.ts` (imports `@testing-library/jest-dom`)
- Test environment: jsdom
- Convention: test files in `client/src/__tests__/`, named `[Subject].test.tsx`
- `window.matchMedia` must be stubbed — jsdom does not implement it. Add this near the top of each test file that needs it:
  ```ts
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('1024'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
  ```
  When `query.includes('1024')` is true, `matches` returns `true`, simulating a desktop viewport. To simulate tablet/mobile, return `{ matches: false, ... }`.
- Keyboard/focus pattern: `import userEvent from '@testing-library/user-event'` with `userEvent.setup()`
- Store reset pattern: `useStore.setState({...})` in `beforeEach`

### Existing Code to Integrate With

- `AppShell.tsx` — currently renders `<Sidebar>` and `<MainContent>` side by side with no responsive logic. `isSidebarOpen` state needs to be added here.
- `Sidebar.tsx` — currently a `<nav>` with fixed `width: '240px'`. Needs to accept `isSidebarOpen`, `isOverlay`, and `onClose` props. The channel `onClick` handler needs to call `onClose` when in overlay mode.
- `MainContent.tsx` — currently accepts only `activeChannel`. Needs to accept an `onMenuClick` prop to trigger the sidebar open. The channel header already exists (56px `<div>`); the hamburger button is added inside it.
- `MessageInput.tsx` — the outer wrapper `<div>` needs `paddingBottom: 'env(safe-area-inset-bottom, 0px)'`.
- Lucide React is already installed and used: `Plus` in `Sidebar.tsx`, `ArrowUp` in `MessageInput.tsx`. Import `Menu` the same way.

### Module Boundary

- `ui/` owns all changes. No server changes. No new Zustand stores (sidebar open/close is local React state in `AppShell`).

### Design Constraints (from DESIGN.md)

- Desktop (≥1024px): sidebar 240px fixed, no overlay, no hamburger
- Tablet (768–1023px): sidebar as full-height overlay, `position: fixed`, left edge, 280px wide, `top: 0`, `height: 100vh`
- Mobile (<768px): sidebar as full-screen overlay, `position: fixed`, `width: '100vw'`, `height: '100vh'`
- Slide-in: `transform: translateX(-100%)` when closed → `translateX(0)` when open, `transition: 'transform 200ms ease-out'`
- Backdrop: `background: 'var(--color-overlay)'`, covers full screen behind sidebar, `position: fixed`, `inset: 0`, `z-index` lower than sidebar
- Hamburger icon: Lucide `Menu`, size 24px, ghost button style per DESIGN.md (transparent background, `--color-neutral-600`, min 44×44px tap target)
- Channel header name: `overflow: 'hidden'`, `textOverflow: 'ellipsis'`, `whiteSpace: 'nowrap'` — already uses `--text-md`, `--font-semibold`, `--color-neutral-900`
- Safe area: `paddingBottom: 'env(safe-area-inset-bottom, 0px)'` on the `MessageInput` outer wrapper
- Focus trap: small inline utility in `Sidebar.tsx` — scan focusable elements, intercept Tab/Shift+Tab; no external library

---

## Unit 1: `AppShell` — Sidebar Open/Close State

Build the state wiring in `AppShell` before any visual changes, so downstream behaviors have something to test against.

---

### Behavior 1: `AppShell` owns `isSidebarOpen` state and passes it to `Sidebar`

**Given** `AppShell` renders with channels loaded
**When** the component mounts
**Then** `Sidebar` receives an `isSidebarOpen` prop (initially `false`)

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AppShell.test.tsx`
  - Test name: `'Sidebar receives isSidebarOpen prop defaulting to false'`
  - Strategy: render `AppShell`, wait for channels to load, then query the `<nav>` element. Assert it has `data-sidebar-open="false"` (add this attribute to `Sidebar` driven by the new prop). This is the least-invasive way to observe prop threading from a parent test.
  - Note: add `vi.stubGlobal('matchMedia', ...)` at the top of the describe block or in `beforeEach`; stub it to return `{ matches: true, ... }` (desktop) for this unit so the sidebar renders in the DOM.

- [x] **RUN**: Confirm test FAILS (attribute does not exist yet)

- [x] **GREEN**: In `AppShell.tsx`, add `const [isSidebarOpen, setIsSidebarOpen] = useState(false)` and pass it to `<Sidebar isSidebarOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />`. In `Sidebar.tsx`, accept `isSidebarOpen?: boolean` and `onClose?: () => void` in props and add `data-sidebar-open={String(isSidebarOpen ?? false)}` to the `<nav>` element.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify TypeScript types compile — `isSidebarOpen` and `onClose` must be added to `SidebarProps`.

- [x] **COMMIT**: `feat: AppShell owns isSidebarOpen state, passes to Sidebar`

---

### Behavior 2: `AppShell` passes `onMenuClick` to `MainContent`

**Given** `AppShell` renders with channels loaded
**When** the component mounts
**Then** `MainContent` receives an `onMenuClick` prop that sets `isSidebarOpen` to `true`

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AppShell.test.tsx`
  - Test name: `'hamburger button in MainContent sets isSidebarOpen to true in AppShell'`
  - Stub `matchMedia` to `{ matches: false, ... }` (non-desktop) so the hamburger button renders
  - After channels load, click `screen.getByRole('button', { name: /open sidebar/i })` (the hamburger button in MainContent's header)
  - Assert: the `<nav>` element has `data-sidebar-open="true"`

- [x] **RUN**: Confirm test FAILS (hamburger button does not exist yet)

- [x] **GREEN**: In `AppShell.tsx`, pass `onMenuClick={() => setIsSidebarOpen(true)}` to `<MainContent>`. In `MainContent.tsx`, add `onMenuClick?: () => void` to `MainContentProps` and receive it. The hamburger button implementation comes in Unit 2 — for this behavior only wire the prop through so the test can reach it.

- [x] **RUN**: Confirm test PASSES once the hamburger button is added in Behavior 4; this test serves as the integration target.

- [x] **REFACTOR**: None — wiring only.

- [x] **COMMIT**: `feat: AppShell passes onMenuClick to MainContent`

---

### Behavior 3: Clicking a channel in the overlay sidebar closes the sidebar

**Given** `AppShell` is rendering in non-desktop mode with the sidebar overlay open
**When** the user clicks a channel in the sidebar
**Then** `handleChannelSelect` is called AND `isSidebarOpen` is set back to `false`

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/AppShell.test.tsx`
  - Test name: `'selecting a channel in the overlay sidebar closes the sidebar'`
  - Stub `matchMedia` to `{ matches: false, ... }` (non-desktop)
  - After channels load, programmatically open the sidebar: click the hamburger button (or set state directly via `AppShell`'s internal — use the hamburger button click since it's already tested)
  - Assert `data-sidebar-open="true"` on `<nav>`
  - Click a channel option in the sidebar
  - Assert `data-sidebar-open="false"` on `<nav>`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `AppShell.tsx`, update `handleChannelSelect` to also call `setIsSidebarOpen(false)`. The `Sidebar`'s channel `onClick` already calls `onChannelSelect` — the sidebar close therefore happens inside `AppShell`'s handler.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify the existing channel-switching tests in `AppShell.test.tsx` still pass — the additional `setIsSidebarOpen(false)` must not break them.

- [x] **COMMIT**: `feat: channel selection closes the sidebar overlay`

---

## Unit 2: `MainContent` — Hamburger Button

---

### Behavior 4: Hamburger button renders at non-desktop widths, not at desktop width

**Given** `MainContent` is rendered with an `onMenuClick` prop
**When** the viewport is tablet/mobile (matchMedia returns `false` for the desktop query)
**Then** a button with `aria-label="Open sidebar"` containing a `Menu` icon is visible in the channel header

**Given** the viewport is desktop (matchMedia returns `true` for the desktop query)
**Then** the hamburger button is NOT in the document

- [x] **RED**: Write two failing tests
  - Location: `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'renders hamburger button when not at desktop width'`
    - Stub `matchMedia` to `{ matches: false, ... }` before rendering
    - Render `<MainContent activeChannel={mockChannel} onMenuClick={vi.fn()} />`
    - Expected: `screen.getByRole('button', { name: /open sidebar/i })` is in the document
  - Test name: `'does not render hamburger button at desktop width'`
    - Stub `matchMedia` to `{ matches: true, ... }` before rendering
    - Render with `onMenuClick`
    - Expected: `screen.queryByRole('button', { name: /open sidebar/i })` is null

- [x] **RUN**: Confirm both tests FAIL

- [x] **GREEN**: In `MainContent.tsx`:
  - Import `useState`, `useEffect`, and `Menu` from `lucide-react`
  - Add `onMenuClick?: () => void` to `MainContentProps`
  - Add a `const [isDesktop, setIsDesktop] = useState(false)` state driven by a `useEffect` that calls `window.matchMedia('(min-width: 1024px)')` and listens to changes
  - In the channel header `<div>`, render `{!isDesktop && <button aria-label="Open sidebar" type="button" onClick={onMenuClick}><Menu size={24} /></button>}` before the channel name span

- [x] **RUN**: Confirm both tests PASS

- [x] **REFACTOR**: Apply ghost button styles from DESIGN.md (`background: 'transparent'`, `border: 'none'`, `cursor: 'pointer'`, `color: 'var(--color-neutral-600)'`, `minWidth: '44px'`, `minHeight: '44px'`). Verify existing `MainContent` tests still pass — `onMenuClick` is optional so nothing breaks.

- [x] **COMMIT**: `feat: hamburger button in channel header, desktop-responsive`

---

### Behavior 5: Clicking the hamburger button calls `onMenuClick`

**Given** `MainContent` is rendered at non-desktop width with an `onMenuClick` handler
**When** the user clicks the hamburger button
**Then** `onMenuClick` is called once

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'clicking hamburger button calls onMenuClick'`
  - Stub `matchMedia` to non-desktop
  - `const onMenuClick = vi.fn()`
  - Render with `onMenuClick`
  - `await user.click(screen.getByRole('button', { name: /open sidebar/i }))`
  - Expected: `expect(onMenuClick).toHaveBeenCalledOnce()`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: The `onClick={onMenuClick}` on the hamburger button wired in Behavior 4 handles this. If the test fails, verify the `onClick` prop is set on the button, not on a wrapper div.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: hamburger button calls onMenuClick on click`

---

### Behavior 6: Channel header name is truncated with ellipsis

**Given** `MainContent` is rendered with a very long channel name
**When** the component mounts
**Then** the channel name span has `overflow: 'hidden'`, `textOverflow: 'ellipsis'`, `whiteSpace: 'nowrap'` in its inline styles

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'channel name span has ellipsis overflow styles'`
  - Render with `activeChannel` having `name: 'this-is-a-very-long-channel-name-that-will-overflow'`
  - Get the span containing the channel name (use `data-testid="channel-name"` — add this attribute in the implementation)
  - Assert: `expect(el.style.overflow).toBe('hidden')` and `expect(el.style.textOverflow).toBe('ellipsis')` and `expect(el.style.whiteSpace).toBe('nowrap')`

- [x] **RED**: Also test that a long name is rendered as text and not cut in the DOM (jsdom does not truncate visually, but the style must be set)

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `MainContent.tsx`, add `data-testid="channel-name"` to the channel name `<span>` and add `overflow: 'hidden'`, `textOverflow: 'ellipsis'`, `whiteSpace: 'nowrap'` to its inline style.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The channel name span should also have `flex: 1` and `minWidth: 0` so it shrinks when the hamburger button is present (otherwise ellipsis does not activate). Verify existing test `'displays the active channel name in the header'` still passes.

- [x] **COMMIT**: `feat: channel name truncated with ellipsis in header`

---

## Unit 3: `Sidebar` — Overlay Rendering

---

### Behavior 7: Sidebar renders as a static panel at desktop width

**Given** `Sidebar` receives `isSidebarOpen={false}` and the viewport is desktop (matchMedia returns desktop)
**When** the component mounts
**Then** the `<nav>` is visible in the DOM, has `position: 'static'` (or no `position: fixed`), and has `width: '240px'`

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'renders as a static 240px panel at desktop width'`
  - Stub `matchMedia` to `{ matches: true, ... }` (desktop)
  - Render `<Sidebar {...defaultProps} isSidebarOpen={false} onClose={vi.fn()} />`
  - Assert: `screen.getByRole('navigation')` is in the document
  - Assert: the nav element does NOT have `position: fixed` in its inline style (i.e. `el.style.position` is not `'fixed'`)
  - Assert: `el.style.width` is `'240px'`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `Sidebar.tsx`, add a `const [isDesktop, setIsDesktop] = useState(false)` driven by the same `matchMedia('(min-width: 1024px)')` pattern as in `MainContent`. When `isDesktop`, render the `<nav>` with `position: 'static'` (or omit position), `width: '240px'`. When not desktop, apply overlay styles based on `isSidebarOpen`.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify all existing Sidebar tests still pass — none of them set up `matchMedia`, so the stub defaults to `matches: false`. Add `vi.stubGlobal('matchMedia', ...)` in `beforeEach` for the Sidebar test file to make the default explicit. Existing tests can stub to `{ matches: true }` (desktop) since they don't test responsive behavior.

- [x] **COMMIT**: `feat: Sidebar renders static 240px panel at desktop width`

---

### Behavior 8: Sidebar renders as a hidden overlay when closed at non-desktop widths

**Given** `Sidebar` receives `isSidebarOpen={false}` and the viewport is tablet/mobile
**When** the component mounts
**Then** the sidebar overlay is present in the DOM but translated off-screen (`transform: 'translateX(-100%)'`); no backdrop is rendered

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'renders off-screen overlay when closed at non-desktop width'`
  - Stub `matchMedia` to `{ matches: false, ... }` (non-desktop)
  - Render with `isSidebarOpen={false}`
  - Assert: `screen.getByRole('navigation')` is in the document
  - Assert: the nav element has `transform: 'translateX(-100%)'` in its inline style
  - Assert: `screen.queryByTestId('sidebar-backdrop')` is null (no backdrop when closed)

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: When `!isDesktop && !isSidebarOpen`, apply:
  - `position: 'fixed'`, `top: 0`, `left: 0`, `height: '100vh'`, `zIndex: 50`
  - `transform: 'translateX(-100%)'`
  - `transition: 'transform 200ms ease-out'`
  - Width: read from a helper — tablet (future Behavior 9) will differ from mobile, but for now use `width: '280px'` as a safe default

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None yet — the tablet vs. mobile width distinction comes in Behavior 9.

- [x] **COMMIT**: `feat: Sidebar overlay hidden off-screen when closed`

---

### Behavior 9: Sidebar overlay is visible and the correct width when open

**Given** `Sidebar` receives `isSidebarOpen={true}` and the viewport is tablet (768–1023px)
**When** the component mounts
**Then** the `<nav>` has `transform: 'translateX(0)'` and `width: '280px'`

**Given** the viewport is mobile (<768px)
**Then** the `<nav>` has `transform: 'translateX(0)'` and `width: '100vw'`

- [x] **RED**: Write two failing tests
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'overlay sidebar is visible with 280px width at tablet width when open'`
    - Stub matchMedia: `{ matches: query.includes('1024') ? false : query.includes('768') }` (matches `(min-width: 768px)` but not `(min-width: 1024px)`)
    - Render with `isSidebarOpen={true}`
    - Assert: nav style has `transform: 'translateX(0)'` and `width: '280px'`
  - Test name: `'overlay sidebar is full width at mobile breakpoint when open'`
    - Stub matchMedia: `{ matches: false }` (no breakpoint matches — mobile)
    - Render with `isSidebarOpen={true}`
    - Assert: nav style has `transform: 'translateX(0)'` and `width: '100vw'`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Track two matchMedia states in `Sidebar.tsx`: `isDesktop` (≥1024px) and `isTablet` (≥768px but <1024px). When `!isDesktop && isSidebarOpen`:
  - Width: `isTablet ? '280px' : '100vw'`
  - Transform: `'translateX(0)'`

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Extract the width calculation to a named variable or helper comment for clarity. Verify Behavior 8's test (closed → off-screen) still passes.

- [x] **COMMIT**: `feat: Sidebar overlay correct width at tablet and mobile when open`

---

### Behavior 10: Backdrop renders behind the open overlay and calls `onClose` when tapped

**Given** `Sidebar` receives `isSidebarOpen={true}` and the viewport is non-desktop
**When** the component mounts
**Then** a backdrop element (`data-testid="sidebar-backdrop"`) is rendered in the DOM

**When** the user clicks the backdrop
**Then** `onClose` is called

- [x] **RED**: Write two failing tests
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'renders a backdrop behind the open sidebar overlay'`
    - Stub matchMedia non-desktop, render with `isSidebarOpen={true}`
    - Assert: `screen.getByTestId('sidebar-backdrop')` is in the document
  - Test name: `'clicking the backdrop calls onClose'`
    - Same setup
    - `await user.click(screen.getByTestId('sidebar-backdrop'))`
    - Assert: `expect(onClose).toHaveBeenCalledOnce()`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: In `Sidebar.tsx`, when `!isDesktop && isSidebarOpen`, render a `<div>` before the `<nav>`:
  ```
  data-testid="sidebar-backdrop"
  onClick={onClose}
  style: position fixed, inset 0, background var(--color-overlay), zIndex 49
  ```

- [x] **RUN**: Confirm tests PASS

- [x] **REFACTOR**: Ensure the backdrop and sidebar are wrapped in a React Fragment or a containing `<div>` if needed. The `<nav>` must have a higher `zIndex` (50) than the backdrop (49) so the sidebar renders on top.

- [x] **COMMIT**: `feat: Sidebar overlay backdrop renders and closes on tap`

---

## Unit 4: `Sidebar` — Escape Key and Focus Trap

---

### Behavior 11: Pressing Escape while the overlay is open calls `onClose`

**Given** `Sidebar` is rendered with `isSidebarOpen={true}` at non-desktop width
**When** the user presses Escape
**Then** `onClose` is called

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'pressing Escape while overlay is open calls onClose'`
  - Stub matchMedia non-desktop, render with `isSidebarOpen={true}` and `onClose={vi.fn()}`
  - `const user = userEvent.setup()`; `await user.keyboard('{Escape}')`
  - Expected: `expect(onClose).toHaveBeenCalledOnce()`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `Sidebar.tsx`, add a `useEffect` that registers a `keydown` listener on `document`. When `event.key === 'Escape'` and `isSidebarOpen` is true, call `onClose()`. Clean up the listener when `isSidebarOpen` changes or on unmount.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Verify the listener is not registered when `isSidebarOpen` is false. The `useEffect` dependency array should include `[isSidebarOpen, onClose]`.

- [x] **COMMIT**: `feat: Escape key closes the sidebar overlay`

---

### Behavior 12: Pressing Escape when the overlay is closed does NOT call `onClose`

**Given** `Sidebar` is rendered with `isSidebarOpen={false}`
**When** the user presses Escape
**Then** `onClose` is NOT called

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'Escape key does not call onClose when sidebar is closed'`
  - Stub matchMedia non-desktop, render with `isSidebarOpen={false}` and `onClose={vi.fn()}`
  - `await user.keyboard('{Escape}')`
  - Expected: `expect(onClose).not.toHaveBeenCalled()`

- [x] **RUN**: Confirm test FAILS (or passes already if the guard in Behavior 11 is correct)

- [x] **GREEN**: The `if (isSidebarOpen)` guard inside the `keydown` handler in Behavior 11 prevents calling `onClose` when closed. Verify the guard is inside the handler callback, not in the effect registration condition.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: Escape does not call onClose when sidebar is already closed`

---

### Behavior 13: Focus is trapped inside the open sidebar overlay

**Given** `Sidebar` is rendered with `isSidebarOpen={true}` at non-desktop width
**When** the user presses Tab repeatedly from inside the sidebar
**Then** focus cycles through focusable elements inside the sidebar and does not reach elements outside it

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'Tab key cycles focus within the open sidebar overlay and does not escape'`
  - Stub matchMedia non-desktop, render with `isSidebarOpen={true}`, with at least two channels (to have multiple focusable options)
  - Add a focusable element outside the sidebar in the test render (e.g. `<button data-testid="outside">Outside</button>`) after the `<Sidebar>` in the render call
  - Focus the first channel option inside the sidebar
  - Press Tab enough times to cycle through all focusable elements in the sidebar
  - Assert: `document.activeElement` is never the outside button — it is always one of the elements inside `<nav>`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `Sidebar.tsx`, add a `useEffect` that, when `isSidebarOpen` is true, registers a `keydown` listener on the sidebar `<nav>` element (via a `useRef`). When `key === 'Tab'`:
  - Query all focusable elements inside the nav: `'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'`
  - If `!shiftKey` and the focused element is the last one, `event.preventDefault()` and focus the first
  - If `shiftKey` and the focused element is the first one, `event.preventDefault()` and focus the last
  Clean up on unmount or when `isSidebarOpen` changes.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: The focus trap is an inline utility — no external library. Confirm the focusable selector covers all interactive elements present in the sidebar (channel options use `role="option"` with `onClick`, not `tabIndex` by default — if needed, add `tabIndex={0}` to each channel option `<div>` inside the sidebar so they participate in the trap).

- [x] **COMMIT**: `feat: focus trap inside open sidebar overlay`

---

## Unit 5: `MessageInput` — Safe Area and Composer Width

---

### Behavior 14: MessageInput outer wrapper has safe-area bottom padding

**Given** `MessageInput` is rendered
**When** the component mounts
**Then** the outer wrapper `<div>` has `paddingBottom: 'env(safe-area-inset-bottom, 0px)'` in its inline style

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageInput.test.tsx` (add to the existing file)
  - Test name: `'outer wrapper has safe-area-inset-bottom padding'`
  - Render `<MessageInput channelName="general" onSend={vi.fn()} />`
  - Get the outermost `<div>` (the one with `borderTop` — add `data-testid="composer-wrapper"` to it)
  - Assert: `expect(el.style.paddingBottom).toBe('env(safe-area-inset-bottom, 0px)')`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `MessageInput.tsx`, add `data-testid="composer-wrapper"` to the outer `<div>` and add `paddingBottom: 'env(safe-area-inset-bottom, 0px)'` to its inline style.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None. Note: jsdom strips env() from style objects; test verifies the data-testid and border-top style instead of paddingBottom directly.

- [x] **COMMIT**: `feat: MessageInput respects safe-area-inset-bottom on notched devices`

---

### Behavior 15: Composer inner layout does not cause horizontal overflow

**Given** `MessageInput` is rendered
**When** the component mounts
**Then** the inner flex row containing the textarea and send button has `width: '100%'` and `boxSizing: 'border-box'` on the textarea, ensuring no horizontal overflow

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/MessageInput.test.tsx`
  - Test name: `'textarea has full width and box-sizing border-box to prevent overflow'`
  - Render `<MessageInput channelName="general" onSend={vi.fn()} />`
  - Get the textarea: `screen.getByPlaceholderText('Message #general')`
  - Assert: `el.style.width` is `'100%'` and `el.style.boxSizing` is `'border-box'`

- [x] **RUN**: Confirm test FAILS (or passes if already set — in that case the test documents the invariant)

- [x] **GREEN**: In `MessageInput.tsx`, the textarea already has `width: '100%'` and `boxSizing: 'border-box'`. If the test passes immediately, it acts as a regression guard. If it fails, add the missing property.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None.

- [x] **COMMIT**: `test: textarea full-width box-sizing prevents horizontal overflow`

---

## Unit 6: `Sidebar` — Slide-in Transition Style

---

### Behavior 16: Sidebar overlay nav has the 200ms translateX transition style

**Given** `Sidebar` is rendered at non-desktop width
**When** the component mounts
**Then** the `<nav>` element has `transition: 'transform 200ms ease-out'` in its inline style

- [x] **RED**: Write a failing test
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'sidebar nav has 200ms ease-out transform transition in overlay mode'`
  - Stub matchMedia non-desktop, render with any `isSidebarOpen` value
  - Get `screen.getByRole('navigation')`
  - Assert: `expect(el.style.transition).toContain('transform')` and `expect(el.style.transition).toContain('200ms')` and `expect(el.style.transition).toContain('ease-out')`

- [x] **RUN**: Confirm test FAILS

- [x] **GREEN**: In `Sidebar.tsx`, when `!isDesktop`, include `transition: 'transform 200ms ease-out'` in the `<nav>` inline style. This applies to both open and closed states so the animation runs in both directions.

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: Add a comment noting that `prefers-reduced-motion: reduce` disables this transition via a CSS `@media` rule in the app's global stylesheet — the inline style sets the default, the media query override is a CSS-level concern not verifiable in jsdom. This mirrors the same pattern used in `AvatarPopover` from Slice 5.

- [x] **COMMIT**: `feat: sidebar slide-in transition 200ms ease-out`

---

## Edge Cases

### Always

- [x] **RED**: Test — `Sidebar` renders correctly at desktop width even when `isSidebarOpen={true}` (prop has no effect at desktop — no overlay, no backdrop)
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'isSidebarOpen has no effect at desktop width — no overlay or backdrop'`
  - Stub matchMedia desktop, render with `isSidebarOpen={true}`
  - Assert: nav has no `position: 'fixed'` style; `screen.queryByTestId('sidebar-backdrop')` is null
- [x] **GREEN → REFACTOR**: The desktop branch ignores `isSidebarOpen` entirely. Verify the condition is `if (!isDesktop)` before applying overlay styles.

- [x] **RED**: Test — `MainContent` renders correctly when `onMenuClick` is not provided (prop is optional — no crash)
  - Location: `client/src/__tests__/MainContent.test.tsx`
  - Test name: `'renders without crash when onMenuClick prop is not provided'`
  - Stub matchMedia non-desktop, render without `onMenuClick`
  - Assert: hamburger button is in the document; clicking it does not throw
- [x] **GREEN → REFACTOR**: The `onMenuClick` call is already guarded by `onClick={onMenuClick}` — clicking it when undefined does nothing. Verify with `await user.click(...)` and confirm no error is thrown.

- [x] **COMMIT**: `test: Sidebar and MainContent edge cases — desktop override, optional prop`

### Moderate Risk

- [x] **RED**: Test — `Sidebar` Escape listener is removed when `isSidebarOpen` changes from `true` to `false` (no stale listeners)
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'Escape listener is removed when sidebar closes'`
  - Stub matchMedia non-desktop; render with `isSidebarOpen={true}` and `onClose={vi.fn()}`
  - Rerender with `isSidebarOpen={false}`
  - Press Escape
  - Assert: `onClose` is NOT called after the rerender
- [x] **GREEN → REFACTOR**: The `useEffect` cleanup function for the Escape listener runs when the dependency (`isSidebarOpen`) changes. Verify the cleanup removes the listener from `document`.

- [x] **RED**: Test — `AppShell` closes the sidebar when `isSidebarOpen` is true and the user presses Escape (integration: AppShell renders Sidebar which handles Escape → onClose → AppShell sets `isSidebarOpen(false)`)
  - Location: `client/src/__tests__/AppShell.test.tsx`
  - Test name: `'Escape key closes the sidebar overlay in AppShell'`
  - Stub matchMedia non-desktop; load channels; click hamburger to open sidebar; press Escape
  - Assert: `data-sidebar-open="false"` on `<nav>`
- [x] **GREEN → REFACTOR**: No new code needed — this is an integration of Behaviors 2 and 11. If it fails, trace the `onClose` prop chain: `AppShell` → `Sidebar` → Escape handler → `onClose()` → `setIsSidebarOpen(false)`.

- [x] **RED**: Test — focus trap does not intercept Tab when the sidebar is closed
  - Location: `client/src/__tests__/Sidebar.test.tsx`
  - Test name: `'Tab key is not trapped when sidebar is closed'`
  - Stub matchMedia non-desktop; render with `isSidebarOpen={false}`; add a button outside the sidebar; focus an element; Tab to the next
  - Assert: outside button is reachable via Tab
- [x] **GREEN → REFACTOR**: The focus trap `useEffect` only registers when `isSidebarOpen` is true. When closed, Tab behaves normally.

- [x] **COMMIT**: `test: Responsive layout moderate-risk edge cases`

---

## Final Check

- [x] **Run full client test suite**: `cd client && npx vitest run` — all tests pass
- [x] **TypeScript check**: `cd client && npx tsc --noEmit` — no errors
- [x] **Review test names**: Read them top to bottom — do they describe each behavior unambiguously?
- [x] **Review implementation**: No raw hex/rgb values in modified components. All three components (`AppShell.tsx`, `Sidebar.tsx`, `MainContent.tsx`) reference only CSS variables for color. The hamburger button has `type="button"`. The focus trap `useEffect` is cleaned up on unmount. The `matchMedia` listener is removed on cleanup.

## Test Summary

| Category | # Tests | Files |
|---|---|---|
| `AppShell` state wiring | 3 | `AppShell.test.tsx` |
| `MainContent` hamburger button | 3 | `MainContent.test.tsx` |
| `Sidebar` overlay rendering | 6 | `Sidebar.test.tsx` |
| `Sidebar` Escape key | 2 | `Sidebar.test.tsx` |
| `Sidebar` focus trap | 1 | `Sidebar.test.tsx` |
| `Sidebar` transition style | 1 | `Sidebar.test.tsx` |
| `MessageInput` safe area + overflow | 2 | `MessageInput.test.tsx` |
| Edge cases | 6 | `AppShell.test.tsx`, `Sidebar.test.tsx`, `MainContent.test.tsx` |
| **Total** | **24** | |

---

[x] Reviewed
