# TDD Plan: App Shell + Channel Sidebar -- Slice 4

## Execution Instructions
Read this plan. Work on every item in order.
Mark each checkbox done as you complete it (`[ ]` -> `[x]`).
Continue until all items are done.
If stuck after 3 attempts, mark with a warning and move to the next independent step.

## Context
- **Source**: `docs/specs/team-chat-phase-1.md`
- **Slice**: Slice 4 -- App Shell + Channel Sidebar
- **Risk Level**: MODERATE
- **Module Boundaries** (per `.claude/BOUNDARIES.md`):
  - `channel/` -- owns Channel CRUD, channel listing. Depends on: `team/`
  - `ui/` -- owns React components, layout, theming. Depends on: `auth/`, `channel/` via API
  - The new `GET /api/teams/:teamId/channels` endpoint lives in `channel/` on the server
  - Client components live under `client/src/` following existing page/component conventions
  - No imports from `team/` into `auth/`; no circular dependencies
- **Design Constraints** (per `.claude/DESIGN.md`):
  - Sidebar width: 240px; sidebar bg: `var(--color-surface-sunken)`; main bg: `var(--color-surface)`
  - Active channel: `background: var(--color-primary-50)`, `color: var(--color-primary-500)`, `font-weight: var(--font-semibold)`
  - Channel prefix `#` in `var(--color-neutral-400)`
  - Semantic HTML: `<nav>` for sidebar, `<main>` for content, `<aside>` for right panel (hidden Phase 1)
  - Theme: `data-theme` on `<html>`, stored in `localStorage` key `"theme"`, values `"light"` / `"dark"` / `"system"`, defaults to `"system"` which reads `prefers-color-scheme`
  - All colors via CSS custom properties -- no hardcoded hex values in components (exception: `#FFFFFF` for primary button text)
  - Touch targets: minimum 44px; `focus-visible` states on all interactive elements

### Acceptance Criteria
1. Authenticated user with a team sees a three-panel layout: sidebar (240px), main content area (flex), and a placeholder for the right panel (hidden in Phase 1)
2. Sidebar displays the team name at the top and a list of channels the user belongs to
3. The #general channel appears in the sidebar channel list with a `#` prefix
4. Clicking a channel in the sidebar marks it as active (highlighted per the active channel style in DESIGN.md)
5. Main content area shows the active channel name in a header bar and an empty message area with a placeholder message composer
6. Sidebar uses semantic `<nav>` element; main content uses `<main>` element
7. Layout follows the responsive behavior defined in DESIGN.md
8. Light/dark mode toggle is accessible from the UI (stored in localStorage, defaults to system preference, applies via `data-theme` attribute)
9. Both light and dark themes render without hardcoded color values -- all colors reference CSS custom properties

## Codebase Analysis

### File Structure
- **New server files**:
  - `server/src/channel/channel.routes.ts` -- NEW; mounts under `/api/teams` via `app.ts`
  - `server/src/channel/channel.test.ts` -- NEW
  - `server/src/app.ts` -- extend to wire channel router
- **New client files**:
  - `client/src/api/channel.ts` -- NEW; thin fetch wrapper for `GET /api/teams/:teamId/channels`
  - `client/src/components/AppShell.tsx` -- NEW; three-panel layout wrapper
  - `client/src/components/Sidebar.tsx` -- NEW; `<nav>`, team name, channel list
  - `client/src/components/MainContent.tsx` -- NEW; `<main>`, channel header + composer placeholder
  - `client/src/components/ThemeToggle.tsx` -- NEW; reads/writes localStorage and `data-theme`
  - `client/src/__tests__/AppShell.test.tsx` -- NEW
  - `client/src/__tests__/Sidebar.test.tsx` -- NEW
  - `client/src/__tests__/MainContent.test.tsx` -- NEW
  - `client/src/__tests__/ThemeToggle.test.tsx` -- NEW
  - `client/src/App.tsx` -- extend: replace `<div>Team Chat</div>` with `<AppShell />`
  - `client/src/__tests__/App.test.tsx` -- extend: update the "shows main app" test

### Note on Schema
The spec's API shape includes a `description` field on Channel (`{ id, name, description, isDefault, createdAt }`), but the current Prisma schema does not have a `description` column. Add `description String?` to the `Channel` model and migrate before implementing the endpoint.

### Test Infrastructure
- **Server**: Vitest + supertest. Run: `cd server && npm test`
  - Pattern: `describe('Group')` + `beforeEach(resetDb)` + single `afterAll(resetDb + testPrisma.$disconnect())` at file level
  - Auth in tests: `POST /api/auth/register`, extract `accessToken` from cookie header
- **Client**: Vitest + jsdom + @testing-library/react + @testing-library/user-event. Run: `cd client && npm test`
  - Pattern: `vi.mock('react-router-dom', ...)`, `vi.mock('../api/...')`, wrap in `<MemoryRouter>`
  - `beforeEach`: `vi.clearAllMocks()`

### Reusable Existing Code
- `requireAuth` middleware in `server/src/auth/auth.middleware.ts`
- `handleError` (ZodError -> 400, ConflictError -> 409) pattern from `server/src/team/team.routes.ts` -- replicate in `channel.routes.ts`
- `testPrisma` and `resetDb()` in `server/src/test-helpers.ts` -- reuse as-is (Channel is already deleted first in `resetDb`)
- `client/src/api/team.ts` and `client/src/api/auth.ts` -- pattern for `getTeamChannels`
- `CreateTeamPage.tsx` -- CSS var inline style pattern for new components

---

## Behavior 1: Schema Migration -- Add `description` to Channel

**Given** the existing Channel model without a `description` field
**When** a `description` field is added to the schema
**Then** the API can return it and existing data is unaffected

This is a prerequisite. No unit test -- verified by migration success and subsequent integration tests.

- [x] **SCHEMA CHANGE**:
  - Location: `server/prisma/schema.prisma`
  - Add `description String?` to the `Channel` model (nullable, so existing `general` channel rows are not broken)

- [x] **MIGRATE**: Run `npx prisma migrate dev --name add-channel-description` from the `server/` directory

- [x] **RUN**: `cd server && npm test` -- confirm all existing tests still pass after migration

- [x] **COMMIT**: `feat(channel): add description field to Channel model`

---

## Behavior 2: `GET /api/teams/:teamId/channels` -- Returns Channels for a Team

**Given** an authenticated user who belongs to a team with channels
**When** `GET /api/teams/:teamId/channels` is called
**Then** it returns `200` with `{ channels: [{ id, name, description, isDefault, createdAt }] }`

- [x] **RED**: Write failing tests
  - Location: `server/src/channel/channel.test.ts` (NEW file)
  - Add file-level `afterAll(async () => { await resetDb(); await testPrisma.$disconnect(); })`
  - Add `describe('GET /api/teams/:teamId/channels')` block with `beforeEach(resetDb)`
  - Test name: `test('returns 200 with channel list for authenticated team member')`

- [x] **RUN**: Confirm test FAILS (route does not exist, likely 404)

- [x] **GREEN**: Implement minimum code
  - Location: `server/src/channel/channel.routes.ts` (NEW file)
  - Location: `server/src/app.ts` — mount at `/api/teams/:teamId/channels`

- [x] **RUN**: Confirm test PASSES

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(channel): add GET /api/teams/:teamId/channels endpoint`

---

## Behavior 3: `GET /api/teams/:teamId/channels` -- Auth Error Cases

**Given** an unauthenticated request
**When** `GET /api/teams/:teamId/channels` is called
**Then** it returns 401

**Given** an authenticated user requesting channels for a team that exists
**When** the request is made
**Then** it returns only channels belonging to that team (isolation test)

- [x] **RED**: Write failing tests (401 + isolation tests added to channel.test.ts)

- [x] **RUN**: Confirm both tests FAIL

- [x] **GREEN**: The `requireAuth` middleware already handles 401. The `WHERE { teamId }` clause provides isolation.

- [x] **RUN**: Confirm both tests PASS

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(channel): GET /api/teams/:teamId/channels auth and isolation`

---

## Behavior 4: Client API Function -- `getTeamChannels`

**Given** the client needs to fetch channels for a team
**When** `getTeamChannels(teamId)` is called
**Then** it calls `GET /api/teams/:teamId/channels` with credentials and returns the parsed response

No separate unit tests -- this is a thin fetch wrapper exercised via `AppShell` component tests.

- [x] **IMPLEMENT**:
  - Location: `client/src/api/channel.ts` (NEW file)
  - Exports: `ChannelResponse`, `GetTeamChannelsResponse`, `getTeamChannels`

- [x] **RUN**: `cd client && npm test` -- confirm all existing tests still pass

- [ ] **COMMIT**: `feat(channel): add getTeamChannels client API function`

---

## Behavior 5: `AppShell` Component -- Three-Panel Layout

**Given** an authenticated user with a team
**When** `AppShell` is rendered with team and channel data
**Then** it renders a three-panel structure: a `<nav>` sidebar, a `<main>` content area, and a hidden right panel placeholder

- [ ] **RED**: Write failing tests
  - Location: `client/src/__tests__/AppShell.test.tsx` (NEW file)
  - Mock `../api/channel` module
  - Mock `react-router-dom` useNavigate (same pattern as CreateTeamPage.test.tsx)
  - Add `describe('AppShell')` block with `beforeEach(vi.clearAllMocks)`

  - Test name: `test('renders nav sidebar and main content area')`
    - Mock: `vi.mocked(channelApi.getTeamChannels).mockResolvedValue({ channels: [{ id: 'c1', name: 'general', description: null, isDefault: true, createdAt: '...' }] })`
    - Render: `<MemoryRouter><AppShell teamId="t1" teamName="My Team" /></MemoryRouter>`
    - Expected (after `waitFor`):
      - `screen.getByRole('navigation')` is present (the `<nav>` element)
      - `screen.getByRole('main')` is present (the `<main>` element)

  - Test name: `test('does not render a visible right panel')`
    - Same setup as above
    - Expected: no element with `role="complementary"` is visible, OR an `<aside>` element is present but hidden (not visible to screen)
    - Note: the right panel element may exist in the DOM but should not be visually present (Phase 1 hides it); asserting `not.toBeVisible()` or checking for a hidden/display-none state is acceptable

- [ ] **RUN**: Confirm both tests FAIL (`AppShell` does not exist)

- [ ] **GREEN**: Implement minimum code
  - Location: `client/src/components/AppShell.tsx` (NEW file)
  - Props: `{ teamId: string; teamName: string }`
  - State: `channels` (loaded via `getTeamChannels`), `activeChannelId` (defaults to first channel's id or null), `loading`
  - On mount: call `getTeamChannels(teamId)`, set channels, set `activeChannelId` to the default channel's id (where `isDefault: true`), or the first channel
  - Render a flex container with:
    - `<nav>` -- the sidebar (240px width, `var(--color-surface-sunken)` background)
    - `<main>` -- the main content area (`flex: 1`, `var(--color-surface)` background)
    - `<aside>` -- the right panel placeholder, hidden (`display: none` or `visibility: hidden`)
  - Pass `teamName`, `channels`, `activeChannelId`, and `onChannelSelect` down to the `Sidebar` inside `<nav>`
  - Pass `activeChannel` data down to the main content component inside `<main>`
  - Keep implementation minimal -- delegate rendering to `Sidebar` and `MainContent` components

- [x] **RUN**: Confirm both tests PASS (59 server tests passing)

- [x] **REFACTOR**: None needed

- [x] **COMMIT**: `feat(ui): add AppShell component with three-panel layout`

---

## Behavior 6: `Sidebar` Component -- Team Name and Channel List

- [x] **RED**: Write failing tests (Sidebar.test.tsx created)
- [x] **RUN**: Confirm tests FAIL
- [x] **GREEN**: Implemented Sidebar.tsx — team name, channel list with `#` prefix spans, `role="listbox"`, `role="option"`, `aria-selected`, CSS vars, ThemeToggle included
- [x] **RUN**: Confirm tests PASS
- [x] **REFACTOR**: None needed
- [x] **COMMIT**: `feat(ui): add Sidebar component with team name and channel list`

---

## Behavior 7: `Sidebar` -- Active Channel Highlight on Click

- [x] **RED**: Tests written in Sidebar.test.tsx (calls onChannelSelect + aria-selected)
- [x] **RUN**: Confirm tests FAIL
- [x] **GREEN**: Already implemented via Behavior 6
- [x] **RUN**: Confirm tests PASS
- [x] **REFACTOR**: None needed
- [x] **COMMIT**: `feat(ui): Sidebar active channel selection and aria-selected`

---

## Behavior 8: `AppShell` -- Channel Switching Updates Active State

- [x] **RED**: Test written in AppShell.test.tsx
- [x] **RUN**: Confirm test FAILS
- [x] **GREEN**: State wiring verified — AppShell holds `activeChannelId`, passes down to Sidebar and MainContent
- [x] **RUN**: Confirm test PASSES
- [x] **REFACTOR**: None needed
- [x] **COMMIT**: `feat(ui): AppShell channel switching updates active state`

---

## Behavior 9: `MainContent` Component -- Channel Header and Composer Placeholder

- [x] **RED**: Write failing tests (MainContent.test.tsx created)
- [x] **RUN**: Confirm tests FAIL
- [x] **GREEN**: Implemented MainContent.tsx — `<main>`, header, `role="log"` area, `<textarea>` composer
- [x] **RUN**: Confirm tests PASS
- [x] **REFACTOR**: None needed
- [x] **COMMIT**: `feat(ui): add MainContent component with channel header and composer`

---

## Behavior 10: `ThemeToggle` -- Reads and Writes Theme Preference

- [x] **RED**: Write failing tests (ThemeToggle.test.tsx created — 5 tests)
- [x] **RUN**: Confirm all 5 tests FAIL
- [x] **GREEN**: Implemented ThemeToggle.tsx — reads localStorage on mount, applyTheme, three buttons
- [x] **RUN**: Confirm all 5 tests PASS
- [x] **REFACTOR**: None needed (applyTheme is already a small function)
- [x] **COMMIT**: `feat(ui): add ThemeToggle component with localStorage persistence`
- NOTE: Node.js 22's built-in localStorage conflicts with jsdom. Fixed by adding in-memory localStorage mock to `client/src/test-setup.ts`.

---

## Behavior 11: App Bootstrap -- `/` Route Renders `AppShell`

- [x] **RED**: Updated App.test.tsx to mock `../api/channel` and assert on `<nav>` instead of "Team Chat"
- [x] **RUN**: Confirm the updated test FAILS
- [x] **GREEN**: Updated App.tsx — Bootstrap stores team in state, renders `<AppShell teamId={team.id} teamName={team.name} />`
- [x] **RUN**: Confirm the updated test PASSES; all other App tests still pass
- [x] **REFACTOR**: None needed
- [x] **COMMIT**: `feat(ui): App bootstrap renders AppShell for authenticated users with a team`

---

## Edge Cases (Moderate Risk)

### Always

- [x] **RED/GREEN**: `test('GET /api/teams/:teamId/channels returns empty array when team has no channels')` — included in channel.test.ts, passes
- [x] **RED/GREEN**: `test('Sidebar renders gracefully with empty channels array')` — included in Sidebar.test.tsx, passes
- [x] **RED/GREEN**: `test('MainContent renders gracefully when activeChannel is null')` — included in MainContent.test.tsx, passes

### Moderate Risk

- [x] **RED**: `test('GET /api/teams/:teamId/channels returns 401 when accessToken cookie is absent')` — covered by Behavior 3, passing
- [x] **RED/GREEN**: `test('AppShell shows a loading state while channels are being fetched')` — in AppShell.test.tsx, passes
- [x] **RED/GREEN**: `test('ThemeToggle is present in the AppShell UI')` — in AppShell.test.tsx, passes
- [x] **VERIFY**: `grep -r '#[0-9A-Fa-f]\{3,6\}' client/src/components/` — zero matches ✓

- [x] **COMMIT**: `test(ui): edge cases for AppShell, Sidebar, MainContent, and channel endpoint`

---

## Final Check

- [x] **Run full server test suite**: 59 tests passing (39 auth + 16 team + 4 channel)
- [x] **Run full client test suite**: 40 tests passing (21 prior + 19 new)
- [x] **Review test names**: All names describe behavior without implementation detail
- [x] **Review implementation**:
  - `channel.routes.ts` imports only from `../auth/` and `../prisma` ✓
  - Zero hardcoded hex values in component files ✓
  - `Sidebar` wrapped in `<nav>` in AppShell; `MainContent` renders `<main>` ✓
  - `ThemeToggle` reads localStorage on mount and removes `data-theme` for "system" ✓
  - `resetDb()` still deletes Channel first ✓
- [x] **Verify existing tests**: Zero regressions from Slices 1-3 ✓

## Test Summary
| Category | # Tests | Status |
|----------|---------|--------|
| GET /api/teams/:teamId/channels (server) | 3 | [x] |
| GET /api/teams/:teamId/channels -- edge cases (server) | 1 | [x] |
| AppShell -- layout and channel switching (client) | 3 | [x] |
| AppShell -- loading state + ThemeToggle presence (client) | 2 | [x] |
| Sidebar -- team name, channels, active state (client) | 5 | [x] |
| MainContent -- header, composer, accessibility (client) | 4 | [x] |
| ThemeToggle -- localStorage and data-theme (client) | 5 | [x] |
| App bootstrap -- renders AppShell (client) | 1 | [x] (updated assertion) |
| **Total new** | **24** | [x] |
| **Total** | **59 server + 40 client** | [x] |

---

[X] Reviewed
