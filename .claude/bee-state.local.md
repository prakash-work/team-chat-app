# Bee State

## Feature
Team chat app with invite codes (Slack-like)

## Triage
Size: EPIC
Risk: MODERATE

## Inline Clarification
- Stack: React + Node.js
- Messaging: Text messages only at launch
- Teams: One team, multiple channels
- Real-time: Socket.IO
- Auth: JWT with httpOnly cookies
- Database: PostgreSQL + Prisma
- Frontend state: Zustand
- Styling: Tailwind CSS

## Design Brief
.claude/DESIGN.md — reviewed

## Discovery
docs/specs/team-chat-discovery.md — reviewed

## Boundaries
.claude/BOUNDARIES.md — saved

## Current Phase
Phase 1: Auth + Team Setup (Walking Skeleton) — executing

## Phase Spec
docs/specs/team-chat-phase-1.md — confirmed by developer

## Architecture
Simple (module-per-feature with service functions) → tdd-planner-simple

## Current Slice
Slice 4: App Shell + Channel Sidebar — verified, all slices done

## TDD Plan
docs/specs/team-chat-phase-1-slice-4-tdd-plan.md — all steps complete

## Phase Progress
Phase 1: all slices verified, ready for review — Auth + Team Setup (Walking Skeleton)
Phase 2: not started — Real-Time Messaging (Core Value)
Phase 3: not started — Invite Codes (Team Growth)
Phase 4: not started — Presence and Polish

## Slice Progress
Slice 1: done — Registration (verified, 25 tests passing)
Slice 2: done — Login + Session (verified, 39 server + 13 client tests passing)
Slice 3: done — Team Creation (55 server + 21 client tests passing)
Slice 4: done — App Shell + Channel Sidebar (verified, 59 server + 40 client tests passing)

## Browser Verification
Slice 2: fixed — /login and /register routes wired in App.tsx
