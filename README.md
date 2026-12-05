# ChatFlow

Group chat rooms for learning languages: speakers of one language practice another together, with AI moderation and no private messages.

## Projects

| Folder | Package | What it is |
|---|---|---|
| `apps/mobile` | `@chatflow/mobile` | Expo / React Native app |
| `apps/api` | `@chatflow/api` | Express + Socket.IO + Prisma (PostgreSQL) backend |
| `apps/admin` | `@chatflow/admin` | Vite + React admin panel |
| `packages/shared` | `@chatflow/shared` | Types and constants used by all three |

## Getting started

1. `npm install` from the repo root. This installs every workspace, builds `packages/shared`, and generates the Prisma client.
2. API: copy `apps/api/.env.example` to `apps/api/.env`, fill it in, then `cd apps/api && npx prisma migrate dev`.
3. Run what you need:
   - `npm run api`: backend on http://localhost:4000
   - `npm run mobile`: Expo dev server
   - `npm run admin`: admin panel on http://localhost:5173

Checks: `npm run typecheck`, `npm run lint`, `npm run build`.

See `PLAN.md` for the product plan and roadmap, and `CLAUDE.md` for conventions.
