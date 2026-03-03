# TDD Plan: Phase 4 Slice 1 — Relative Message Timestamps

## Execution Instructions

Read this plan. Work on every item in order.
Mark each checkbox done as you complete it ([ ] -> [x]).
Continue until all items are done.
If stuck after 3 attempts, mark with WARNING and move to the next independent step.

---

## Context

- **Source**: `docs/specs/team-chat-phase-4.md`
- **Slice**: Slice 1 — Relative Message Timestamps
- **Risk Level**: LOW
- **Acceptance Criteria**:
  1. Each message displays a relative timestamp next to the sender's name ("just now", "N min ago", "N hr ago", "Yesterday", "Mon Feb 23", "Feb 23, 2025")
  2. A message sent within the last 60 seconds shows "just now"
  3. A message sent 1–59 minutes ago shows "N min ago"
  4. A message sent 1–23 hours ago shows "N hr ago"
  5. A message sent on the previous calendar day shows "Yesterday"
  6. A message older than yesterday shows abbreviated weekday + date; messages older than 7 days include the year
  7. Timestamps update automatically every 60 seconds while the channel is open
  8. The timestamp renders using `--text-xs` and `--color-neutral-400`, positioned right of sender name with `--space-2` left margin
  9. Collapsed messages (same sender within 5 min) show no timestamp beside the name (name is hidden), but hovering the message body reveals a full absolute timestamp tooltip

---

## Codebase Analysis

### File Structure

| Role | Path |
|---|---|
| New utility (pure function) | `client/src/utils/formatTimestamp.ts` |
| New utility tests (new file) | `client/src/__tests__/formatTimestamp.test.ts` |
| Component to update | `client/src/components/MessageList.tsx` |
| Existing component tests | `client/src/__tests__/MessageList.test.tsx` |

No server files are touched. No new stores are needed — the auto-refresh is a local `useState`/`useEffect` tick inside `MessageList`.

### Test Infrastructure

- **Framework**: Vitest 4.x with `@testing-library/react`
- **Environment**: jsdom (configured in `client/vite.config.ts`)
- **Setup file**: `client/src/test-setup.ts`
- **Run command (from `client/` directory)**: `npm test`
- **Watch mode**: `npm run test:watch`
- **Existing helpers**: `useMessageStore.setState(...)` used heavily in `MessageList.test.tsx` to seed store state without API calls

### Key design tokens referenced in this slice (from DESIGN.md)

- Timestamp font: `var(--text-xs)` (11px)
- Timestamp color: `var(--color-neutral-400)` (`#A1A1AA` light / `#71717A` dark)
- Gap between sender name and timestamp: `var(--space-2)` left margin
- Tooltip pattern: `--color-neutral-900` background, `--color-neutral-0` text, `--text-xs`, `--font-medium`, `--space-1`/`--space-2` padding, `--radius-sm`, `--shadow-sm`

### Module boundary note (BOUNDARIES.md)

`formatTimestamp` is a pure client utility. It belongs to `ui/` module and has no dependencies on `auth/`, `channel/`, or `chat/`. The implementation file lives in `client/src/utils/` which is owned by `ui/`.

---

## SETUP

- [x] From the `client/` directory, run `npm test` and confirm all existing tests pass before touching any code. If any test is already failing, stop and fix it first.

---

## Part A — The Utility Function (`formatTimestamp`)

Build and fully test the pure formatting logic before touching the component. Pure functions are the easiest to drive with TDD: no DOM, no timers, no stores.

The function signature: `formatTimestamp(isoString: string, now: Date): string`

Accepting `now` as a parameter (instead of calling `new Date()` internally) makes every boundary case trivially testable without fake timers.

---

### Behavior 1: "just now" for messages sent within the last 60 seconds

**Given** a message whose `createdAt` is 0–59 seconds before `now`
**When** `formatTimestamp(createdAt, now)` is called
**Then** it returns `"just now"`

- [x] **RED**: Write a failing test in `client/src/__tests__/formatTimestamp.test.ts`
  - Test name: `'returns "just now" for a message sent 0 seconds ago'`
  - Input: `now = new Date('2026-02-26T14:00:00.000Z')`, `createdAt = '2026-02-26T14:00:00.000Z'`
  - Expected: `"just now"`
  - Second test name: `'returns "just now" for a message sent 59 seconds ago'`
  - Input: `createdAt` is 59 seconds before `now`
  - Expected: `"just now"`

- [x] **RUN**: Confirm the tests FAIL (the file does not exist yet; expect a module-not-found error)

- [x] **GREEN**: Create `client/src/utils/formatTimestamp.ts` and export `formatTimestamp`. Implement only the < 60 seconds branch returning `"just now"`.

- [x] **RUN**: Confirm both tests PASS

- [x] **REFACTOR**: None needed at this stage.

- [x] **COMMIT**: `feat: formatTimestamp returns "just now" for messages under 60 seconds`

---

### Behavior 2: "N min ago" for 1–59 minutes ago

**Given** a message sent 1 to 59 minutes before `now`
**When** `formatTimestamp(createdAt, now)` is called
**Then** it returns `"N min ago"` where N is the whole number of minutes elapsed

- [x] **RED**: Add tests in `formatTimestamp.test.ts`
  - Test name: `'returns "1 min ago" for a message sent exactly 60 seconds ago'`
  - Input: `createdAt` is exactly 60 seconds before `now`
  - Expected: `"1 min ago"`
  - Test name: `'returns "5 min ago" for a message sent 5 minutes ago'`
  - Input: `createdAt` is 5 minutes before `now`
  - Expected: `"5 min ago"`
  - Test name: `'returns "59 min ago" for a message sent 59 minutes ago'`
  - Input: `createdAt` is 59 minutes before `now`
  - Expected: `"59 min ago"`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Add the 1–59 minute branch. Use `Math.floor(diffMs / 60_000)` for the minute count.

- [x] **RUN**: Confirm all tests PASS

- [x] **REFACTOR**: Check that the `< 60 seconds` boundary condition is still clearly expressed. Rename any magic numbers to named constants if two or more branches share them.

- [x] **COMMIT**: `feat: formatTimestamp returns "N min ago" for 1–59 minutes`

---

### Behavior 3: "N hr ago" for 1–23 hours ago

**Given** a message sent 1 to 23 hours before `now`
**When** `formatTimestamp(createdAt, now)` is called
**Then** it returns `"N hr ago"` where N is the whole number of hours elapsed

- [x] **RED**: Add tests in `formatTimestamp.test.ts`
  - Test name: `'returns "1 hr ago" for a message sent exactly 60 minutes ago'`
  - Input: `createdAt` is exactly 60 minutes before `now`
  - Expected: `"1 hr ago"`
  - Test name: `'returns "3 hr ago" for a message sent 3 hours ago'`
  - Expected: `"3 hr ago"`
  - Test name: `'returns "23 hr ago" for a message sent 23 hours ago'`
  - Expected: `"23 hr ago"`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Add the 1–23 hour branch using `Math.floor(diffMs / 3_600_000)`.

- [x] **RUN**: Confirm all tests PASS

- [x] **REFACTOR**: If the three numeric branches are getting verbose, extract a `diffMinutes` / `diffHours` local variable to reduce repetition in the conditionals.

- [x] **COMMIT**: `feat: formatTimestamp returns "N hr ago" for 1–23 hours`

---

### Behavior 4: "Yesterday" for the previous calendar day

**Given** a message sent on the calendar day immediately before `now`'s local date
**When** `formatTimestamp(createdAt, now)` is called
**Then** it returns `"Yesterday"`

Note: "yesterday" is a calendar-day comparison, not a fixed 24-hour window. A message sent at 11 PM yesterday is "Yesterday" even if it was only 3 hours ago (if now is 2 AM today). Conversely, a message sent 25 hours ago but on the same calendar day as `now` is still "N hr ago".

- [x] **RED**: Add tests in `formatTimestamp.test.ts`
  - Test name: `'returns "Yesterday" for a message sent on the previous calendar day'`
  - Input: `now = new Date('2026-02-26T02:00:00.000Z')` (2 AM UTC on Feb 26). Use a `createdAt` that represents 11 PM on Feb 25 in UTC — e.g. `'2026-02-25T23:00:00.000Z'`. (Note: the spec says "browser's local timezone"; in jsdom tests use UTC to keep tests deterministic.)
  - Expected: `"Yesterday"`
  - Test name: `'does not return "Yesterday" for a message from 25 hours ago that is still the same calendar day'`
  - Input: `now = new Date('2026-02-26T23:00:00.000Z')` (11 PM), `createdAt = '2026-02-25T22:00:00.000Z'` — this is 25 hours ago but in UTC it IS the previous calendar day, so this should return `"Yesterday"`. Write the test to match the actual correct behavior.

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Compare `new Date(createdAt).toDateString()` against `new Date(now.getTime() - 86_400_000).toDateString()` to detect the previous calendar day (this works in the test environment's fixed timezone). Return `"Yesterday"` if they match, and guard that neither branch overlaps with the < 24 hr branches by checking the calendar-day comparison before the hour fallback.

- [x] **RUN**: Confirm all tests PASS

- [x] **REFACTOR**: Consider extracting a helper `isSameCalendarDay(a: Date, b: Date): boolean` if the date comparison logic is repeated elsewhere in the function.

- [x] **COMMIT**: `feat: formatTimestamp returns "Yesterday" for previous calendar day`

---

### Behavior 5: Abbreviated weekday + date for older messages, year included beyond 7 days

**Given** a message older than yesterday
**When** `formatTimestamp(createdAt, now)` is called
**Then** it returns `"Mon Feb 23"` for messages within the last 7 days, and `"Feb 23, 2025"` for messages older than 7 days

- [x] **RED**: Add tests in `formatTimestamp.test.ts`
  - Test name: `'returns abbreviated weekday and date for a message 3 days old'`
  - Input: `now = new Date('2026-02-26T12:00:00.000Z')`, `createdAt = '2026-02-23T12:00:00.000Z'` (Mon Feb 23, 3 days ago)
  - Expected: `"Mon Feb 23"` (verify the day-of-week with a JS date to be sure — Feb 23, 2026 is a Monday)
  - Test name: `'returns month, date, and year for a message older than 7 days'`
  - Input: `createdAt = '2026-02-10T12:00:00.000Z'` (16 days before `now`)
  - Expected: `"Feb 10, 2026"`
  - Test name: `'includes year for messages in a different year'`
  - Input: `createdAt = '2025-01-15T12:00:00.000Z'`
  - Expected: `"Jan 15, 2025"`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Use `Intl.DateTimeFormat` with appropriate options to produce the day abbreviation, short month name, and date. For the "within 7 days" format use `{ weekday: 'short', month: 'short', day: 'numeric' }`. For "older than 7 days" use `{ month: 'short', day: 'numeric', year: 'numeric' }`. Use the `timeZone: 'UTC'` option in the Intl formatter so tests are deterministic regardless of the machine's local timezone.

- [x] **RUN**: Confirm all tests PASS

- [x] **REFACTOR**: Review the full conditional chain. Ensure branches are ordered from smallest diff to largest (< 60s, < 60 min, < 24 hr, yesterday, < 7 days, older). Extract the Intl formatter calls into clearly named variables or small internal helpers if the function is getting long.

- [x] **COMMIT**: `feat: formatTimestamp returns weekday+date or month+date+year for older messages`

---

### Behavior 6: Absolute timestamp string for tooltip use

The collapsed-message tooltip needs a full human-readable absolute timestamp string (e.g. `"Feb 26, 2026 at 2:34 PM"`). This is a separate exported function so it can be used in the component independently.

**Given** any ISO 8601 timestamp string
**When** `formatAbsoluteTimestamp(isoString)` is called
**Then** it returns a string in the format `"Feb 26, 2026 at 2:34 PM"` (or equivalent local time string)

- [x] **RED**: Add tests in `formatTimestamp.test.ts`
  - Test name: `'formatAbsoluteTimestamp returns full date and time'`
  - Input: `'2026-02-26T14:34:00.000Z'` (interpret as UTC)
  - Expected: a string containing `"2026"` and a time component. Use a broad check like `expect(result).toMatch(/2026/)` and `expect(result).toMatch(/\d{1,2}:\d{2}/)` rather than an exact string, because the local time varies by timezone. Alternatively, fix the expectation to UTC output by using `Intl.DateTimeFormat` with `timeZone: 'UTC'` in the test setup comment.
  - Test name: `'formatAbsoluteTimestamp includes AM/PM marker'`
  - Expected: the result matches `/AM|PM/i`

- [x] **RUN**: Confirm tests FAIL

- [x] **GREEN**: Export `formatAbsoluteTimestamp(isoString: string): string` from `formatTimestamp.ts`. Implement using `Intl.DateTimeFormat` with `{ month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }`.

- [x] **RUN**: Confirm all tests PASS

- [x] **REFACTOR**: None expected.

- [x] **COMMIT**: `feat: formatAbsoluteTimestamp for tooltip full date/time display`

---

## Part B — Component Integration (`MessageList`)

With the utility fully tested, wire it into the component. Component tests focus on rendered output and user-facing behavior, not on re-testing the formatting rules (those are covered in Part A).

---

### Behavior 7: Timestamp in the message row uses `formatTimestamp` output

**Given** a message in the store
**When** `MessageList` renders
**Then** the timestamp element shows the relative string produced by `formatTimestamp`, not the raw `toLocaleTimeString()` output

- [x] **RED**: Add a test in `client/src/__tests__/MessageList.test.tsx`
  - Test name: `'displays relative timestamp next to sender name'`
  - Setup: seed the store with a message whose `createdAt` is 5 minutes before `Date.now()` (use `new Date(Date.now() - 5 * 60 * 1000).toISOString()`)
  - After render, check that the timestamp element contains `"5 min ago"` (or matches `/\d+ min ago/`)
  - Also verify the timestamp element does NOT contain a colon character (`:`), which the old `toLocaleTimeString()` always produced (e.g. `"12:34:56 PM"`)

- [x] **RUN**: Confirm the test FAILS (the component still uses `toLocaleTimeString()`)

- [x] **GREEN**: In `MessageList.tsx`, import `formatTimestamp` from `../utils/formatTimestamp`. Replace the `new Date(message.createdAt).toLocaleTimeString()` call with `formatTimestamp(message.createdAt, new Date())`.

- [x] **RUN**: Confirm the test PASSES. Also confirm that all pre-existing `MessageList` tests still pass.

- [x] **REFACTOR**: None needed — this is a one-line change.

- [x] **COMMIT**: `feat: MessageList uses relative formatTimestamp instead of toLocaleTimeString`

---

### Behavior 8: Timestamp styled per design spec

**Given** a rendered non-collapsed message row
**When** the timestamp span is inspected
**Then** it has `fontSize: var(--text-xs)`, `color: var(--color-neutral-400)`, and `marginLeft: var(--space-2)`

- [x] **RED**: Add a test in `MessageList.test.tsx`
  - Test name: `'timestamp span has correct design token styles'`
  - After rendering a non-collapsed message, select the timestamp element. Query it by its text matching `/min ago|hr ago|just now|Yesterday/` or by a `data-testid="message-timestamp"` attribute (add the attribute to the component as part of making this test pass).
  - Assert `element.style.fontSize === 'var(--text-xs)'`
  - Assert `element.style.color === 'var(--color-neutral-400)'`
  - Assert `element.style.marginLeft === 'var(--space-2)'`

- [x] **RUN**: Confirm the test FAILS (no `data-testid` exists yet, or styles don't match)

- [x] **GREEN**: Add `data-testid="message-timestamp"` to the timestamp `<span>` in `MessageList.tsx`. Verify the existing inline style already uses `var(--text-xs)`, `var(--color-neutral-400)`, and `var(--space-2)` left margin. The current implementation already sets these tokens on line 107; confirm they match and adjust if needed.

- [x] **RUN**: Confirm the test PASSES

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `feat: timestamp span has data-testid and confirmed design token styles`

---

### Behavior 9: Auto-refresh every 60 seconds

**Given** `MessageList` is mounted
**When** 60 seconds pass
**Then** the timestamps re-render with the updated relative values (i.e., "just now" becomes "1 min ago")

- [x] **RED**: Add a test in `MessageList.test.tsx`
  - Test name: `'timestamps re-render after 60 seconds'`
  - Use `vi.useFakeTimers()` in a `beforeEach` and `vi.useRealTimers()` in `afterEach`
  - Seed the store with a message whose `createdAt` equals `Date.now()` (so initial render shows "just now")
  - Render the component and assert the timestamp reads `"just now"`
  - Advance fake timers by 61 seconds: `vi.advanceTimersByTime(61_000)`
  - Assert the timestamp now reads `"1 min ago"` (the component re-rendered because the interval ticked)

- [x] **RUN**: Confirm the test FAILS (no interval exists in the component yet)

- [x] **GREEN**: In `MessageList.tsx`, add a `useState<Date>` called `now` initialised to `new Date()`. Add a `useEffect` that sets up a `setInterval` calling `setNow(new Date())` every 60 000 ms and clears the interval on unmount. Pass `now` as the second argument to each `formatTimestamp(message.createdAt, now)` call.

- [x] **RUN**: Confirm the test PASSES

- [x] **REFACTOR**: Ensure the interval `clearInterval` cleanup is in the `useEffect` return. If the `now` state and interval are repeated across the file, consider extracting a `useNow(intervalMs: number)` custom hook into `client/src/utils/useNow.ts`. Only do this if it makes the component materially cleaner — do not create a hook speculatively.

- [x] **COMMIT**: `feat: MessageList auto-refreshes timestamps every 60 seconds`

---

### Behavior 10: Collapsed messages show no timestamp next to the name

**Given** a collapsed message row (same sender within 5 minutes, name is hidden)
**When** `MessageList` renders
**Then** no timestamp element is rendered beside the (hidden) sender name

- [x] **RED**: Add a test in `MessageList.test.tsx`
  - Test name: `'collapsed messages do not render a timestamp beside the name'`
  - Seed the store with two consecutive messages from the same author within 5 minutes
  - Render `MessageList`
  - Query all elements with `data-testid="message-timestamp"`
  - Assert there is exactly one (only the first, non-collapsed message has a timestamp next to the name)

- [x] **RUN**: Confirm the test FAILS (currently both messages render a timestamp, or timestamps are present in collapsed rows)

- [x] **GREEN**: In `MessageList.tsx`, the timestamp `<span>` with `data-testid="message-timestamp"` is already inside the `{!collapsed && ...}` block. If it is not, move it there. This should be a no-op code change since the existing structure already conditionally renders the name block.

- [x] **RUN**: Confirm the test PASSES

- [x] **REFACTOR**: None expected.

- [x] **COMMIT**: `test: collapsed messages do not render a visible timestamp`

---

### Behavior 11: Hovering a collapsed message body shows absolute timestamp tooltip

**Given** a collapsed message row
**When** the user hovers the message body paragraph
**Then** a tooltip with the full absolute timestamp (e.g. `"Feb 26, 2026 at 2:34 PM"`) is visible via the HTML `title` attribute

- [x] **RED**: Add a test in `MessageList.test.tsx`
  - Test name: `'collapsed message body has a title attribute with the full absolute timestamp'`
  - Seed the store with two messages from the same author within 5 minutes (so the second is collapsed). The second message's `createdAt` should be a fixed ISO string so the expected title value is predictable.
  - Render `MessageList`
  - Find the `<p>` element (message body) of the second (collapsed) message by its content text
  - Assert it has a `title` attribute whose value matches the output of `formatAbsoluteTimestamp(createdAt)` — you can import and call the function directly in the test to build the expected string
  - Also assert the first (non-collapsed) message body does NOT have a `title` attribute (or has an empty one)

- [x] **RUN**: Confirm the test FAILS (the `<p>` element currently has no `title` attribute)

- [x] **GREEN**: In `MessageList.tsx`, import `formatAbsoluteTimestamp` alongside `formatTimestamp`. On the message body `<p>` element, add `title={collapsed ? formatAbsoluteTimestamp(message.createdAt) : undefined}`.

- [x] **RUN**: Confirm the test PASSES

- [x] **REFACTOR**: None needed — the `title` attribute is the simplest tooltip approach permitted by the spec.

- [x] **COMMIT**: `feat: collapsed message body shows absolute timestamp as title tooltip`

---

## Edge Cases

Risk level is LOW, so this section covers the one meaningful boundary condition and one error-protection case for the utility.

### Always

- [x] **RED**: Test — `formatTimestamp` handles a `createdAt` in the future (e.g. clock skew where `createdAt > now`)
  - Test name: `'returns "just now" when createdAt is in the future (clock skew)'`
  - Input: `createdAt` is 30 seconds AFTER `now`
  - Expected: `"just now"` (negative diff should be treated as 0, not crash or produce "-1 min ago")

- [x] **GREEN**: Guard the diff calculation: `const diffMs = Math.max(0, now.getTime() - new Date(isoString).getTime())`. This one-character change makes the function safe for clock skew.

- [x] **REFACTOR**: None needed.

- [x] **RED**: Test — `formatTimestamp` handles an invalid date string
  - Test name: `'returns an empty string or "just now" for an unparseable date string'`
  - Input: `isoString = 'not-a-date'`
  - Expected: function does not throw; returns either `"just now"` or `""` (pick one and be consistent)
  - Implement the chosen behavior in GREEN.

- [x] **GREEN**: Add a guard at the top of `formatTimestamp`: if `isNaN(new Date(isoString).getTime())` return `""` (empty string is the safest — it renders nothing rather than a misleading label).

- [x] **REFACTOR**: None needed.

- [x] **COMMIT**: `test: formatTimestamp handles clock skew and invalid date strings`

---

## Final Check

- [x] **Run full client test suite**: From the `client/` directory run `npm test`. All tests pass. (157 tests across 17 files)
- [x] **Review test names in `formatTimestamp.test.ts`**: Read them top to bottom — do they read as complete documentation of the formatting rules? A developer unfamiliar with the spec should understand every boundary from the test names alone.
- [x] **Review `MessageList.tsx`**: No `toLocaleTimeString()` call remains. The `now` state and interval are clean. The tooltip title is only set on collapsed messages.
- [x] **Review `formatTimestamp.ts`**: No dead code, no unreachable branches. The conditional chain is in ascending order of time distance. The two exports (`formatTimestamp` and `formatAbsoluteTimestamp`) are clearly named.

---

## Test Summary

| Category | # Tests | Status |
|---|---|---|
| `formatTimestamp` — "just now" | 2 | done |
| `formatTimestamp` — "N min ago" | 3 | done |
| `formatTimestamp` — "N hr ago" | 3 | done |
| `formatTimestamp` — "Yesterday" | 2 | done |
| `formatTimestamp` — weekday/date/year | 3 | done |
| `formatAbsoluteTimestamp` | 2 | done |
| `MessageList` — relative timestamp renders | 1 | done |
| `MessageList` — timestamp styles | 1 | done |
| `MessageList` — auto-refresh | 1 | done |
| `MessageList` — no timestamp on collapsed | 1 | done |
| `MessageList` — tooltip on collapsed body | 1 | done |
| Edge cases (clock skew, invalid date) | 2 | done |
| **Total** | **22** | done |

[x] Reviewed
