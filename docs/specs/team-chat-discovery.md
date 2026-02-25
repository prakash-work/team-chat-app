# Discovery: Team Chat App

## Why

Teammates need a simple, focused way to chat in real time -- without the bloat of Slack or Teams. The goal is a clean, minimal chat app where a team owner creates a workspace, invites people with a code, and everyone communicates through channels. Text only, no clutter, fast.

## Who

- **Team Owner** -- Creates the team, generates invite codes, manages channels. Wants a quick setup experience.
- **Team Member** -- Joins via invite code, chats in channels. Wants instant messaging that just works.

Both user types share the same core experience (chatting in channels). The owner has a few extra capabilities (invite code generation, team creation).

## Success Criteria

- A user can create a team, invite others via a code, and have a real-time text conversation in under 5 minutes of setup
- Messages appear instantly for all channel members (sub-second delivery)
- The app feels clean, fast, and focused -- no feature overwhelm
- New members can join with just an invite code and a signup form

## Problem Statement

Small teams need a lightweight chat tool. Existing options (Slack, Teams, Discord) are powerful but heavy -- packed with features most small teams never use. This app strips chat down to the essentials: create a team, invite your people, talk in channels. Text messages, real-time delivery, clean UI. That's it.

## Hypotheses

- H1: A single-team model with invite codes is sufficient for the target use case. If teams need multiple workspaces, the data model would need significant rework.
- H2: Text-only messaging covers the core need at launch. If users immediately ask for file sharing or images, we'd need to revisit Phase 1 scope.
- H3: Socket.IO's built-in room abstraction maps cleanly to channels, avoiding custom pub/sub infrastructure.
- H4: A default #general channel reduces friction -- new members land somewhere useful immediately.

## User Stories

### Registration and Team Creation
1. User signs up with email and password
2. User creates a new team (provides a team name)
3. A default #general channel is created automatically
4. User lands in #general, ready to chat

### Joining via Invite Code
1. Existing member shares an invite code (copied from the app)
2. New user signs up (or logs in) and enters the invite code
3. User is added to the team and lands in #general
4. All existing channels become visible

### Chatting
1. User selects a channel from the sidebar
2. User types a message and sends it
3. Message appears instantly for all members in that channel
4. Previous messages load when entering a channel (paginated scroll-back)

### Channel Management
1. Any team member can create a new channel (name + optional description)
2. All channels are visible to all team members (no private channels at launch)
3. Channels appear in the sidebar for everyone

### Invite Code Management
1. Team owner generates an invite code from the team settings
2. Code is displayed for copying/sharing (manual distribution)
3. Codes can be single-use or multi-use (owner chooses)
4. Owner can revoke active codes

## Technical Decisions

| Decision | Choice | Rationale |
|---|---|---|
| **Real-time protocol** | Socket.IO | Built-in rooms map to channels. Automatic reconnection, fallback to polling, and broad browser support. Battle-tested for chat. |
| **Auth** | JWT in httpOnly cookies | Stateless auth simplifies the API. httpOnly cookies prevent XSS token theft. JWT is passed on WebSocket handshake for authentication. Refresh token rotation for session longevity. |
| **Database** | PostgreSQL + Prisma | Data is inherently relational (users belong to teams, messages belong to channels). Prisma gives type-safe queries, auto-generated migrations, and excellent DX with Node.js. |
| **Frontend framework** | React | Specified by the developer. Component model works well for chat UI (sidebar, message list, input). |
| **Backend framework** | Node.js + Express | Specified by the developer. Express for REST endpoints, Socket.IO attaches to the same HTTP server. |
| **Styling approach** | Tailwind CSS | Fits the clean/minimal design goal. Easy to implement light/dark mode with CSS variables or Tailwind's dark: variant. Blue accent color as the primary. |
| **Frontend state** | Zustand | Lightweight, minimal boilerplate. Stores for auth state, channel list, active channel messages, and online presence. Socket events update stores directly. |

## Data Model

### Core Entities

**User**
- id, email, passwordHash, displayName, avatarUrl (optional), createdAt
- Belongs to one Team (via TeamMember)

**Team**
- id, name, createdAt, ownerId (references User)
- Has many Channels, has many TeamMembers, has many InviteCodes

**TeamMember**
- id, userId, teamId, role (OWNER | MEMBER), joinedAt
-  

**Channel**
- id, teamId, name, description (optional), isDefault (boolean), createdById, createdAt
- Belongs to Team, has many Messages

**Message**
- id, channelId, authorId, content (text), createdAt, updatedAt
- Belongs to Channel, belongs to User
- Indexed on (channelId, createdAt) for pagination

**InviteCode**
- id, teamId, code (unique string), createdById, maxUses (nullable), useCount, expiresAt (nullable), revokedAt (nullable), createdAt
- Belongs to Team, belongs to User (creator)

### Key Relationships
```
User --< TeamMember >-- Team
Team --< Channel --< Message >-- User
Team --< InviteCode >-- User (creator)
```

## Module Structure

- `auth/` -- owns: User registration, login, JWT issuance/refresh, password hashing. Depends on: (none)
- `team/` -- owns: Team creation, TeamMember management, invite code generation/validation. Depends on: auth
- `channel/` -- owns: Channel CRUD, default channel creation, channel listing. Depends on: team
- `chat/` -- owns: Message sending/receiving, Socket.IO room management, message pagination. Depends on: auth, channel
- `ui/` -- owns: React components, layout, theming (light/dark), Zustand stores. Depends on: auth, channel, chat (via API/WebSocket)

## Milestone Map

### Phase 1: Auth + Team Setup (Walking Skeleton)
The simplest end-to-end path: a user can sign up, create a team, and see an empty chat screen.

- User registration (email + password) and login
- JWT issuance with httpOnly cookies, refresh token rotation
- Team creation (name) with automatic #general channel
- Basic app shell: sidebar (empty channel list) + main area
- Light/dark mode toggle with blue accent theming
- Database schema setup with Prisma migrations

**Shippable outcome:** A logged-in user sees their team with a #general channel in the sidebar.

### Phase 2: Real-Time Messaging (Core Value)
The reason this app exists -- people can actually talk to each other.

- Socket.IO server setup, authenticated connections (JWT on handshake)
- Join Socket.IO room when entering a channel
- Send message -> broadcast to channel room -> persist to DB
- Message list component with scroll-back pagination (cursor-based, 50 messages per page)
- Message input component with send on Enter
- Channel switching in sidebar loads messages and joins the correct room
- Channel creation (name + optional description) by any team member

**Shippable outcome:** Two users in the same team can have a real-time conversation in #general or any channel they create.

### Phase 3: Invite Codes (Team Growth)
Now other people can actually join the team.

- Invite code generation (owner only) -- random 8-character alphanumeric codes
- Options: single-use vs multi-use, optional expiration
- Join team flow: enter invite code during signup (or after login)
- Invite code listing and revocation for the owner
- New member auto-joins all channels, lands in #general

**Shippable outcome:** A team owner can invite others by sharing a code. New users join the team and start chatting immediately.

### Phase 4: Presence and Polish
Make it feel alive and finished.

- Online/offline presence indicators (Socket.IO connection tracking)
- Typing indicators ("User is typing..." in active channel)
- Unread message badges on channels in the sidebar
- Message timestamps with relative formatting ("2 min ago")
- User profile display (display name, avatar placeholder)
- Responsive layout for smaller screens
- Empty states and loading skeletons
- Error handling and reconnection UI for Socket.IO disconnects

**Shippable outcome:** The app feels polished, responsive, and aware of who's online and active.

## Out of Scope

- File sharing, image uploads, or any media attachments
- Threaded replies or message threading
- Emoji reactions on messages
- Multiple teams per user
- Voice or video calls
- Email notifications or push notifications
- Admin panel or moderation tools
- Full-text message search
- Private or direct messages (all channels are team-visible)
- OAuth or social login (email/password only)
- Mobile native apps (responsive web only)
- Message editing or deletion

## Open Questions

- **Message retention:** Should messages be stored indefinitely, or should there be a limit (e.g., last 10,000 messages per channel)? For launch, store everything -- revisit if storage becomes an issue.
- **Invite code sharing UX:** Should the app generate a shareable link (e.g., `app.com/join/ABC123`) or just display the raw code? A link is friendlier but requires a public route.
- **Display names:** Are display names unique within a team, or can duplicates exist? Unique names simplify @mentions if we add them later.
- **Channel deletion:** Can channels be deleted? If so, what happens to messages? For launch, probably no deletion -- just creation.
- **Rate limiting:** How aggressive should rate limiting be on message sending? Important for abuse prevention but needs to feel natural for fast conversations.
- **Deployment target:** Not a discovery question, but will need to be decided before Phase 1 is complete. Likely a single server (Node.js + PostgreSQL) to start.

## Revised Assessment

Size: **EPIC** -- Four distinct phases, each with meaningful scope. The real-time messaging layer (Phase 2) is the most complex single phase.
Greenfield: **Yes** -- Empty repo, building from scratch.
Risk: **MODERATE** -- Socket.IO and JWT are well-understood patterns. The main risk is getting the real-time message flow right (ordering, persistence, delivery guarantees) and making the UI feel responsive. No novel technical challenges, but plenty of integration surface area.

[X] Reviewed
