# chat-room-expo

Real-time chat-room app: an Expo Router mobile client (repo root) plus a Node/Express + Socket.IO + Prisma backend (`backend/`).

## Stack

- **App:** Expo SDK 56, React 19.2, React Native 0.85, Expo Router (typed routes), React Compiler enabled, TypeScript strict. Managed workflow: `/ios` and `/android` are generated and gitignored.
- **Backend:** Express 4, Socket.IO 4, Prisma 5 on PostgreSQL, JWT auth, Multer uploads. It is a separate npm project with its own `package.json` and `tsconfig.json`, and the root `tsconfig.json` excludes it.

## Commands

App (repo root):
- `npm start`: Expo dev server (`npm run ios` / `npm run android` / `npm run web`)
- `npm run lint`: ESLint via `expo lint`
- `npx tsc --noEmit`: typecheck

Backend (`cd backend`):
- `npm run dev`: ts-node-dev on port 4000 (`PORT` overrides it)
- `npm run build` / `npm start`
- `npx prisma migrate dev --name <name>`: after editing `prisma/schema.prisma`

There is no test suite. Verify changes with `npx tsc --noEmit` and `npm run lint` (and `npm run build` in `backend/` for backend changes).

## Layout

- `app/`: Expo Router routes. `(auth)/` holds login and register, `(tabs)/` holds rooms, create and profile, `room/[id].tsx` is the chat screen, plus the `join` (modal), `theme`, `notifications`, `privacy` and `help` screens. `index.tsx` redirects to `/rooms` or `/login`. `_layout.tsx` wraps everything in `ThemePreferenceProvider > ThemeProvider > AuthProvider > ChatDataProvider`.
- `components/ui/`: design-system primitives (`Screen`, `Header`, `Button`, `IconButton`, `TextField`, `PressableScale` + `triggerHaptic`, `SegmentedControl`, `SettingsRow`/`SettingsGroup`, `Avatar`, `Skeleton`, `LiveDot`, `EmptyState`) and chat pieces (`RoomCard`, `MessageBubble`, `ChatInput`, `CategoryPill`, `AuthShell`, `InfoScreen`).
- `context/`: `theme-context.tsx` (`useTheme()` gives `colors`, `scheme`, and the persisted light/dark/system `preference`), `auth-context.tsx` (token and user persisted in AsyncStorage) and `chat-context.tsx` (`useChatData()`).
- `services/api.ts`: axios instance (`/api` base), shared types (`User`, `Room`, `Message`, ...), `setAuthToken()`.
- `services/socket.ts`: typed Socket.IO client singleton (`getSocket(token)`, `disconnectSocket()`).
- `constants/theme.ts`: design tokens. `Colors` (light/dark), `Spacing` (8pt grid), `Radius`, `Type` (4 sizes), `CategoryStyles`, `colorForSeed`, `shadow()`, `Fonts`.
- `data/mock-chat.ts`: `RoomCategory` / `RoomPrivacy` types and mock data.
- `backend/src/`: `app.ts` (routes `/api/auth`, `/api/rooms`, `/api/upload`, static `/uploads`), `socket.ts` (JWT-authenticated socket, room presence), `controllers/`, `middleware/`, `routes/`.

## Conventions

- Import with the `@/` alias (maps to the repo root).
- Function components with hooks and `StyleSheet.create`. Static layout goes in the stylesheet, and colors come from `useTheme().colors` inline. Never hard-code a screen color, because every screen must work in light and dark.
- Build screens from the `components/ui` primitives. Use `PressableScale` for tappable things (spring and haptic), and Reanimated `entering`/`layout` animations for motion.
- With the React Compiler on, write Reanimated shared values with `.set()`, not `.value =` (lint enforces this).
- Lists use `FlatList`, and the chat list is `inverted`. Images use `expo-image`.
- Use Expo-compatible packages only, and don't add dependencies without asking. Install Expo packages with `npx expo install` so versions match the SDK.
- Socket events are typed on both sides. When you add or change an event, update `ClientToServerEvents` / `ServerToClientEvents` in `services/socket.ts` and the handlers in `backend/src/socket.ts` together.
- API types in `services/api.ts` mirror backend controller responses and the Prisma schema. Keep them in sync (for example, Prisma `Message.text`/`image` vs. the client `Message` type).
- Make small, targeted changes and keep the existing folder structure (see `AGENTS.md`).

## Environment

- The app reads `EXPO_PUBLIC_API_URL` (see `.env.example`). When it's unset, it falls back to the hard-coded LAN IP `DEV_API_URL` in `services/api.ts`. Physical devices need the machine's LAN IP, not `localhost`.
- The backend needs `DATABASE_URL` and `JWT_SECRET` in `backend/.env` (template: `backend/.env.example`). Never commit real `.env` files or print their values.

## Skills

Project skills live in `.claude/skills/`:
- `react-native-skills`: RN/Expo performance and correctness rules (lists, animation, images, React Compiler). Use it for any component work.
- `mobile-app-ui-design` and `ui-ux-pro-max`: screen and flow design, UX review, palettes and typography. Run `ui-ux-pro-max`'s search script from the repo root with `python3`.
- `frontend-design`: overall aesthetic direction. It is web-oriented, so translate its advice to React Native.

When a UI change touches lists, images or animation, check the relevant `react-native-skills/rules/*.md` first.
