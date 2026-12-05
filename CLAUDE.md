# ChatFlow (chat-room-expo)

Real-time language-learning chat rooms (group rooms for speakers of one language learning another; no direct messages). An npm workspaces monorepo:

- `apps/mobile` (`@chatflow/mobile`): the Expo Router app
- `apps/api` (`@chatflow/api`): Node/Express + Socket.IO + Prisma backend
- `apps/admin` (`@chatflow/admin`): Vite + React admin panel (scaffold; built out in Phase 5)
- `packages/shared` (`@chatflow/shared`): types and constants all three use

## Stack

- **Mobile:** Expo SDK 56, React 19.2, React Native 0.85, Expo Router (typed routes), React Compiler enabled, TypeScript strict. Managed workflow: `apps/mobile/ios` and `apps/mobile/android` are generated and gitignored.
- **API:** Express 4, Socket.IO 4, Prisma 5 on PostgreSQL, JWT auth, Multer uploads. CommonJS, TypeScript 5.9 (its own copy).
- **Admin:** Vite 8, React 19.2 (same version as mobile), TypeScript 6.
- **Shared:** dependency-free TypeScript. Mobile (Metro) and admin (Vite) read its `src/`; the api reads its compiled `dist/`.

## Commands

Run from the repo root. `npm install` installs every workspace, builds `packages/shared` and generates the Prisma client.
- `npm run mobile`: Expo dev server (or `cd apps/mobile` and use `npm run ios` / `android` / `web`)
- `npm run api`: api in watch mode on port 4000 (`PORT` overrides it)
- `npm run admin`: admin panel on http://localhost:5173
- `npm run typecheck`: `tsc --noEmit` in every workspace
- `npm run lint`: ESLint for the mobile app (`expo lint`)
- `npm run build`: builds shared, api and admin
- Prisma (`cd apps/api`): `npx prisma migrate dev --name <name>` after editing `prisma/schema.prisma`; `npx prisma studio` to edit data (AppConfig, ads, reviews until the admin panel has them)

There is no test suite. Verify with `npm run typecheck`, `npm run lint`, and `npm run build` for api/admin/shared changes.

## Layout

### apps/mobile
- `app/`: Expo Router routes. `(auth)/` holds login and register, `(tabs)/` holds rooms, create and profile, `room/[id].tsx` is the chat screen, `languages.tsx` is language onboarding and editing, `standing.tsx` is account standing (strikes), `blocked.tsx` lists blocked people, `app-language.tsx` picks the UI language, plus the `join` (modal), `theme`, `notifications`, `privacy` and `help` screens. `index.tsx` redirects to `/login`, `/languages` (no languages set yet) or `/rooms`. `_layout.tsx` loads the saved UI language, then wraps everything in `ThemePreferenceProvider > ThemeProvider > MetaProvider > MetaGate > AuthProvider > ChatDataProvider`.
- `components/ui/`: design-system primitives (`Screen`, `Header`, `Button`, `IconButton`, `TextField`, `PressableScale` + `triggerHaptic`, `SegmentedControl`, `SettingsRow`/`SettingsGroup`, `Avatar`, `Skeleton`, `LiveDot`, `EmptyState`) and chat pieces (`RoomCard`, `MessageBubble`, `MessageActionSheet` (long-press reply/report/block), `ChatInput`, `FilterPill`, `LanguageBadge`, `LanguagePicker`/`LanguageField`, `AuthShell`, `InfoScreen`), plus `AdBanner`, `LaunchAdDialog` and `MetaGate` (maintenance and forced-update screens).
- `context/`: `theme-context.tsx` (`useTheme()` gives `colors`, `scheme`, and the persisted light/dark/system `preference`), `auth-context.tsx` (token and user persisted in AsyncStorage), `chat-context.tsx` (`useChatData()`) and `meta-context.tsx` (`useAppMeta()` / `useAds()`: server config, feature flags and ads from `/api/meta`).
- `services/api.ts`: axios instance (`/api` base), request functions, `setAuthToken()`; re-exports the shared types. `services/socket.ts`: Socket.IO client singleton typed with the shared events.
- `i18n/`: `index.ts` (i18next setup, `UI_LANGUAGES`, language preference and RTL switching), `helpers.ts` (`languageLabel`, `levelText`, `pairText`, `apiErrorMessage`, `formatTime`/`formatDate`, `directionalIcon`) and `locales/{en,es,ar,ur}.json`.
- `constants/theme.ts`: design tokens. `Colors` (light/dark), `Spacing` (8pt grid), `Radius`, `Type` (4 sizes), `colorForSeed`, `shadow()`, `Fonts`.
- `constants/languages.ts`: re-exports the shared language list and levels, and adds app helpers (`getLanguage`, `matchesLanguage`, `textDirection()` / `textDirectionStyle()` for RTL text).

### apps/api
- `src/`: `app.ts` (routes `/api/meta`, `/api/ads`, `/api/auth`, `/api/me`, `/api/rooms`, `/api/messages`, `/api/users`, `/api/upload`, static `/uploads`), `socket.ts` (JWT-authenticated socket, presence, moderated `send-message` with ack), `config.ts` (env, fails fast, `MODERATION` policy), `languages.ts` (search helpers over the shared list), `services/` (`access.ts` tokens, account status and room access; `moderation.ts` rules plus AI; `ai.ts` the Gemini provider; `strikes.ts` escalation; `messages.ts` the message payload; `meta.ts` app settings and ads), `controllers/`, `middleware/`, `routes/`.
- `prisma/schema.prisma` and migrations. `uploads/` (gitignored) holds images.

### apps/admin
- `src/api.ts` (typed fetch client, `VITE_API_URL`), `src/App.tsx` (placeholder home), `src/styles.css`.

### packages/shared
- `src/languages.ts` (languages, room levels), `moderation.ts` (block categories, report reasons, statuses, roles), `errors.ts` (every api error code), `api.ts` (REST shapes), `socket.ts` (Socket.IO events).

`PLAN.md`: product decisions and the phased roadmap. Check it before starting new feature work.

## Conventions

- **Anything two apps both need goes in `packages/shared`**, never copied: types, the language list, error codes, categories. Keep it dependency-free (no React Native, DOM or Node-only code). After changing it, the api needs `npm run build -w @chatflow/shared` (its `dev` and `build` scripts do this).
- **Dependencies:** don't add any without asking. Native (React Native) dependencies go in `apps/mobile/package.json` (autolinking only scans the app). Use one version of each package across the repo, exact where possible; React is pinned in the root `overrides`. Install Expo packages with `npx expo install` from `apps/mobile` so versions match the SDK.
- Socket events are typed in `packages/shared/src/socket.ts`. When you add or change one, update the handlers in `apps/api/src/socket.ts` and the client in `apps/mobile` in the same change.
- API shapes in `packages/shared/src/api.ts` mirror the api's controller responses and the Prisma schema. Keep them in sync (for example, Prisma `Message.text`/`image` vs. the shared `Message` type).
- Backend errors return `{ error, code }` with a code from `ERROR_CODES`. Add new codes there and an `errors.<CODE>` translation in all four mobile locale files.

Mobile app:
- Import with the `@/` alias (maps to `apps/mobile`), and `@chatflow/shared` for shared code.
- Function components with hooks and `StyleSheet.create`. Static layout goes in the stylesheet, and colors come from `useTheme().colors` inline. Never hard-code a screen color, because every screen must work in light and dark.
- Build screens from the `components/ui` primitives. Use `PressableScale` for tappable things (spring and haptic), and Reanimated `entering`/`layout` animations for motion.
- With the React Compiler on, write Reanimated shared values with `.set()`, not `.value =` (lint enforces this).
- Lists use `FlatList`, and the chat list is `inverted`. Images use `expo-image`.
- Languages are always codes from the shared list, never free text. Show language names (no flags). Text that may be in Urdu, Arabic, Farsi or Hebrew needs `textDirection()` / `textDirectionStyle()` for RTL alignment.
- Every user-facing string goes through `t()` from `useTranslation()`. Add new keys to all four files in `i18n/locales/` together, with the same keys and `{{placeholders}}`. Section labels are written in sentence case and uppercased with `textTransform`, not in the string.
- Use start/end (not left/right) for asymmetric styles, and let `Button`/`IconButton` flip arrow icons, so layouts work in RTL.
- Make small, targeted changes and keep the existing folder structure.

## Environment

- Mobile reads `EXPO_PUBLIC_API_URL` from `apps/mobile/.env` (see `apps/mobile/.env.example`). When it's unset, it falls back to the hard-coded LAN IP `DEV_API_URL` in `services/api.ts`. Physical devices need the machine's LAN IP, not `localhost`.
- The api needs `DATABASE_URL` and `JWT_SECRET` (32+ characters) in `apps/api/.env`. `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) turn on AI moderation; without them only rule checks run (template: `apps/api/.env.example`).
- Admin reads `VITE_API_URL` from `apps/admin/.env` (defaults to http://localhost:4000).
- Never commit real `.env` files or print their values.

## Skills

Project skills live in `.claude/skills/`:
- `react-native-skills`: RN/Expo performance and correctness rules (lists, animation, images, React Compiler, monorepos). Use it for any mobile component work.
- `mobile-app-ui-design` and `ui-ux-pro-max`: screen and flow design, UX review, palettes and typography. Run `ui-ux-pro-max`'s search script from the repo root with `python3`.
- `frontend-design`: overall aesthetic direction. Use it directly for the admin panel; for mobile, translate its web advice to React Native.

When a mobile UI change touches lists, images or animation, check the relevant `react-native-skills/rules/*.md` first.
