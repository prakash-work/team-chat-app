# Spec: Phase 1 -- Auth + Team Setup (Walking Skeleton)

## Overview

A user can sign up with email and password, log in, create a team, and land on an empty chat screen showing a sidebar with a #general channel. This is the walking skeleton -- the simplest end-to-end path through the app, establishing the database schema, auth system, team model, and app shell that all future phases build on.

---

## Slice 1: Registration

A new user can create an account with email and password. Full vertical: signup form, API endpoint, database record, success feedback.

### Acceptance Criteria

- [x] User can sign up by providing email, password, and display name
- [x] Password is stored as a hash, never in plain text
- [x] Shows error when email is already taken
- [x] Shows error when email format is invalid
- [x] Shows error when password is shorter than 8 characters
- [x] Shows error when display name is empty
- [x] After successful signup, user receives a JWT session (httpOnly cookie) and is logged in automatically
- [x] Registration form follows the input and button patterns defined in `.claude/DESIGN.md`

### API Shape

```
POST /api/auth/register
{ email, password, displayName }
-> 201 { user: { id, email, displayName, createdAt } }

Sets httpOnly cookie: accessToken
Sets httpOnly cookie: refreshToken
```

---

## Slice 2: Login + Session

A returning user can log in with their credentials and maintain an authenticated session. Protected routes reject unauthenticated requests.

### Acceptance Criteria

- [x] User can log in with email and password
- [x] Shows error when email does not exist
- [x] Shows error when password is incorrect
- [x] Login issues a JWT access token and a refresh token, both as httpOnly cookies
- [x] Access token has a short expiry (15 minutes); refresh token has a longer expiry (7 days)
- [x] User can refresh their session without re-entering credentials (refresh token rotation -- old refresh token is invalidated when a new one is issued)
- [x] Requests to protected API routes are rejected with an auth error when no valid token is present
- [x] User can log out, which clears auth cookies

### API Shape

```
POST /api/auth/login
{ email, password }
-> 200 { user: { id, email, displayName, createdAt } }

Sets httpOnly cookie: accessToken
Sets httpOnly cookie: refreshToken

POST /api/auth/refresh
(reads refreshToken from cookie)
-> 200 { user: { id, email, displayName } }

Sets new httpOnly cookies: accessToken, refreshToken
Invalidates the previous refreshToken

POST /api/auth/logout
-> 200 {}

Clears httpOnly cookies: accessToken, refreshToken

GET /api/auth/me
(reads accessToken from cookie)
-> 200 { user: { id, email, displayName, createdAt } }
-> 401 when not authenticated
```

---

## Slice 3: Team Creation

An authenticated user can create a team. Creating a team automatically creates a #general channel and makes the creator the team owner.

### Acceptance Criteria

- [x] Authenticated user can create a team by providing a team name
- [x] Shows error when team name is empty
- [x] Creating a team automatically creates a #general channel marked as the default
- [x] The user who creates the team is added as a TeamMember with the OWNER role
- [x] After team creation, the user is redirected to the main app view showing the new team
- [x] User who has no team sees a "Create Team" screen (not the chat shell)
- [x] Team creation logic lives in the `team/` module; default channel creation lives in `channel/` module (per BOUNDARIES.md)

### API Shape

```
POST /api/teams
{ name }
-> 201 { team: { id, name, createdAt, ownerId }, defaultChannel: { id, name, teamId } }

GET /api/teams/me
-> 200 { team: { id, name, createdAt, ownerId } }
-> 200 { team: null } (when user has no team)
```

---

## Slice 4: App Shell + Channel Sidebar

An authenticated user who belongs to a team sees the chat layout: a sidebar listing their channels (with #general highlighted) and a main content area. This is the visual skeleton -- no messaging yet, just the structure.

### Acceptance Criteria

- [x] Authenticated user with a team sees a three-panel layout: sidebar (240px), main content area (flex), and a placeholder for the right panel (hidden in Phase 1)
- [x] Sidebar displays the team name at the top and a list of channels the user belongs to
- [x] The #general channel appears in the sidebar channel list with a `#` prefix
- [x] Clicking a channel in the sidebar marks it as active (highlighted per the active channel style in DESIGN.md)
- [x] Main content area shows the active channel name in a header bar and an empty message area with a placeholder message composer
- [x] Sidebar uses semantic `<nav>` element; main content uses `<main>` element (per DESIGN.md accessibility commitments)
- [x] Layout follows the responsive behavior defined in DESIGN.md: full sidebar on desktop (>=1024px), collapsible overlay on tablet (768-1023px), single panel with toggle on mobile (<768px)
- [x] Light/dark mode toggle is accessible from the UI (stored in localStorage, defaults to system preference, applies via `data-theme` attribute per DESIGN.md)
- [x] Both light and dark themes render without hardcoded color values -- all colors reference CSS custom properties

### API Shape

```
GET /api/teams/:teamId/channels
-> 200 { channels: [{ id, name, description, isDefault, createdAt }] }
```

---

## Out of Scope
@bee  vcha
Phase 1 explicitly does NOT include:

- Real-time messaging or Socket.IO (Phase 2)
- Sending or displaying chat messages (Phase 2)
- Channel creation by users (Phase 2)
- Invite codes or joining existing teams (Phase 3)
- Online/offline presence indicators (Phase 4)
- Typing indicators (Phase 4)
- Unread badges (Phase 4)
- User avatar uploads (out of scope entirely -- avatar uses initial-based fallback)
- Multiple teams per user
- OAuth or social login
- Password reset flow
- Email verification

---

## Technical Context

- **Greenfield project.** No existing code -- schema, project scaffolding, and all configuration are part of this phase.
- **Stack:** React, Node.js (Express), PostgreSQL, Prisma ORM, Zustand, Tailwind CSS
- **Auth pattern:** JWT with httpOnly cookies. Access token (short-lived) + refresh token (long-lived) with rotation.
- **Module boundaries (per BOUNDARIES.md):** `auth/` has no dependencies. `team/` depends on `auth/`. `channel/` depends on `team/`. `ui/` depends on `auth/` and `channel/` via API. No circular dependencies.
- **Design system:** All UI must follow `.claude/DESIGN.md` -- color tokens as CSS variables, Inter font, 4px spacing grid, component patterns for buttons/inputs/sidebar. Both light and dark modes are first-class.
- **Data model for Phase 1:** User, Team, TeamMember, Channel (no Message or InviteCode tables needed yet, but creating them in the schema is acceptable for forward compatibility).
- **Risk level:** MODERATE -- JWT + cookie auth and Prisma are well-understood, but there is integration surface across four vertical slices on a greenfield codebase.

---

[x] Reviewed
