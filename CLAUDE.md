# ChatFlow (chat-room-expo)

Real-time language-learning chat rooms (group rooms for speakers of one language learning another; no direct messages). An npm workspaces monorepo:

- `apps/mobile` (`@chatflow/mobile`): the Expo Router app
- `apps/api` (`@chatflow/api`): Node/Express + Socket.IO + Prisma backend
- `apps/admin` (`@chatflow/admin`): Vite + React admin panel (moderation queues, users, rooms, ads, settings, audit log)
- `packages/shared` (`@chatflow/shared`): types and constants all three use

## Stack

- **Mobile:** Expo SDK 56, React 19.2, React Native 0.85, Expo Router (typed routes), React Compiler enabled, TypeScript strict. Managed workflow: `apps/mobile/ios` and `apps/mobile/android` are generated and gitignored.
- **API:** Express 4, Socket.IO 4, Prisma 5 on PostgreSQL, JWT auth, Multer uploads. CommonJS output, TypeScript 6 (`module`/`moduleResolution: NodeNext`). The Socket.IO server is typed with the shared events. A background job deletes uploads no message references (`services/uploadsCleanup.ts`).
- **Admin:** Vite 8, React 19.2 (same version as mobile), TypeScript 6.
- **Shared:** dependency-free TypeScript. Mobile (Metro) and admin (Vite) read its `src/`; the api reads its compiled `dist/` (the `require` branch of its `exports`; keep `react-native` first so Metro takes `src`).
- One TypeScript version (6.0.3) across the repo.

## Commands

Run from the repo root. `npm install` installs every workspace, builds `packages/shared` and generates the Prisma client.
- `npm run mobile`: Expo dev server (or `cd apps/mobile` and use `npm run ios` / `android` / `web`)
- `npm run api`: api in watch mode on port 4000 (`PORT` overrides it)
- `npm run admin`: admin panel on http://localhost:5173
- `npm run typecheck`: `tsc --noEmit` in every workspace
- `npm run lint`: ESLint for the mobile app (`expo lint`)
- `npm run build`: builds shared, api and admin
- Prisma (`cd apps/api`): `npx prisma migrate dev --name <name>` after editing `prisma/schema.prisma`; `npx prisma studio` to inspect data
- `npm run set-role -w @chatflow/api -- <email> ADMIN`: make an account an admin (`USER` to undo)
- `npm run reset-2fa -w @chatflow/api -- <email>`: turn off an admin's two-factor sign-in (lost authenticator and recovery codes); they set it up again at next sign-in

There is no test suite. Verify with `npm run typecheck`, `npm run lint`, and `npm run build` for api/admin/shared changes.

## Layout

### apps/mobile
- `app/`: Expo Router routes. `(auth)/` holds login and register, `(tabs)/` holds rooms, create and profile, `room/[id].tsx` is the chat screen, `languages.tsx` is language onboarding and editing, `standing.tsx` is account standing (strikes), `blocked.tsx` lists blocked people, `delete-account.tsx` deletes the account, `app-language.tsx` picks the UI language, plus the `join` (modal), `theme`, `notifications`, `privacy` and `help` screens. `index.tsx` redirects to `/login`, `/languages` (no languages set yet) or `/rooms`. `_layout.tsx` loads the saved UI language, then wraps everything in `ThemePreferenceProvider > ThemeProvider > MetaProvider > MetaGate > AuthProvider > ChatDataProvider`.
- `components/ui/`: design-system primitives (`Screen`, `Header`, `Button`, `IconButton`, `TextField`, `PressableScale` + `triggerHaptic`, `SegmentedControl`, `SettingsRow`/`SettingsGroup`, `Avatar`, `Skeleton`, `LiveDot`, `EmptyState`) and chat pieces (`RoomCard`, `MessageBubble`, `MessageContextMenu` (native long-press menu via zeego: reply, copy, report, block; `messageActions()` decides what's allowed), `MessageActionSheet` (the report form, and the screen-reader route to the same actions), `AiSheet` (explain and check-before-sending results), `ChatInput`, `RoomSponsorStrip`/`RoomSponsorLine` (sponsored rooms), `FilterPill`, `LanguageBadge`, `LanguagePicker`/`LanguageField`, `AuthShell`, `InfoScreen`), plus `AdBanner`, `LaunchAdDialog` and `MetaGate` (maintenance and forced-update screens).
- `context/`: `theme-context.tsx` (`useTheme()` gives `colors`, `scheme`, and the persisted light/dark/system `preference`), `auth-context.tsx` (token and user persisted in AsyncStorage), `chat-context.tsx` (`useChatData()`) and `meta-context.tsx` (`useAppMeta()` / `useAds()`: server config, feature flags and ads from `/api/meta`).
- `services/api.ts`: axios instance (`/api` base), request functions, `setAuthToken()`; re-exports the shared types. `services/socket.ts`: Socket.IO client singleton typed with the shared events. `services/device.ts`: the per-install device id (`expo-application`) sent with requests and the socket handshake for device bans.
- `i18n/`: `index.ts` (i18next setup, `UI_LANGUAGES`, language preference and RTL switching), `helpers.ts` (`languageLabel`, `levelText`, `pairText`, `apiErrorMessage`, `formatTime`/`formatDate`, `durationText`/`blockReasonText` (policy numbers from `/api/meta`), `directionalIcon`) and `locales/{en,es,ar,ur,fr,hi,fa,tr}.json`; `plurals.ts` (plural-rules fallback).
- `metro.config.js`: Expo defaults, plus a resolver pin so zeego uses this app's copies of `react-native-ios-context-menu` / `react-native-ios-utilities` (see PLAN.md Phase 5d).
- `constants/theme.ts`: design tokens. `Colors` (light/dark), `Spacing` (8pt grid), `Radius`, `Type` (4 sizes), `colorForSeed`, `shadow()`, `Fonts`.
- `constants/languages.ts`: re-exports the shared language list and levels, and adds app helpers (`getLanguage`, `matchesLanguage`, `textDirection()` / `textDirectionStyle()` for RTL text, and `textScriptStyle()`, which adds the embedded Noto Nastaliq Urdu font and its taller line height for Urdu).

### apps/api
- `src/`: `app.ts` (routes `/api/meta`, `/api/ads`, `/api/auth`, `/api/me`, `/api/rooms`, `/api/messages`, `/api/users`, `/api/upload`, `/api/admin`, `/api/export/:token` (data download), `/legal/*` (privacy, terms, support pages), static `/uploads`), `socket.ts` (JWT-authenticated socket, presence, moderated `send-message` with ack), `config.ts` (env, fails fast, `DEFAULT_MODERATION_POLICY`; the live policy is admin-editable via `getModerationPolicy()` in `services/meta.ts`), `languages.ts` (search helpers over the shared list), `services/` (`access.ts` tokens, account status and room access; `moderation.ts` rules plus AI; `ai.ts` the Gemini provider (moderation, translate, explain, correct, host prompts); `aiLearning.ts` the learning features with daily quotas and the translation/explanation cache; `aiHost.ts` the AI room host bot and its 15-minute scheduler; `strikes.ts` escalation; `messages.ts` the message payload; `meta.ts` app settings and ads; `audit.ts` the admin audit log; `twoFactor.ts` admin TOTP codes and recovery codes; `paging.ts` cursor pagination; `reports.ts` reporter weight for auto-hiding; `devices.ts` hashed device ids and device bans; `presence.ts` who has each room open (fills `Room.online`); `account.ts` data export and account deletion), `controllers/` (`admin/` holds the admin endpoints), `middleware/` (`requireAdmin.ts`), `routes/`. `scripts/set-role.js` grants or removes the admin role; `scripts/reset-2fa.js` resets an admin's two-factor sign-in.
- `prisma/schema.prisma` and migrations. `legal/` holds the Privacy Policy, Terms and Support page templates. `uploads/` (gitignored) holds images.

### apps/admin
- `src/App.tsx` (sign-in gate, sidebar with queue counts, hash routing), `src/api.ts` (typed client for `/api/admin`, session in `sessionStorage`), `src/lib.ts` (`useResource`, `useHashRoute`, formatting and labels), `src/components/ui.tsx` (`Bubble`, `StatusBadge`, `PageHeader`, `ListState`, toasts, `useAction`), `src/pages/` (Login, Overview, Reviews, Reports, Users, Rooms, Ads, Settings, Audit), `src/styles.css` (tokens match the mobile theme, light and dark).
- Admin sign-in is two steps: the password token only reaches `/api/admin/2fa*`; the token from setup or verification (`mfa: true`, 12 h) is the session. `requireAdmin` refuses anything else with `TWO_FACTOR_REQUIRED`.
- Admin conventions: plain CSS and no UI or router libraries; sentence-case labels; every admin action is recorded by the api, so new admin endpoints must call `logAdminAction`.

### packages/shared
- `src/languages.ts` (languages, room levels), `admin.ts` (admin api shapes), `moderation.ts` (block categories, report reasons, statuses, roles), `errors.ts` (every api error code), `api.ts` (REST shapes), `socket.ts` (Socket.IO events).

`PLAN.md`: product decisions and the phased roadmap. Check it before starting new feature work. `docs/store-submission.md`: answers for the App Store and Google Play forms.

## Conventions

- **Anything two apps both need goes in `packages/shared`**, never copied: types, the language list, error codes, categories. Keep it dependency-free (no React Native, DOM or Node-only code). After changing it, the api needs `npm run build -w @chatflow/shared` (its `dev` and `build` scripts do this).
- **Dependencies:** don't add any without asking. Native (React Native) dependencies go in `apps/mobile/package.json` (autolinking only scans the app). Use one version of each package across the repo, exact where possible; React is pinned in the root `overrides`. Install Expo packages with `npx expo install` from `apps/mobile` so versions match the SDK.
- Socket events are typed in `packages/shared/src/socket.ts`. When you add or change one, update the handlers in `apps/api/src/socket.ts` and the client in `apps/mobile` in the same change.
- API shapes in `packages/shared/src/api.ts` mirror the api's controller responses and the Prisma schema. Keep them in sync (for example, Prisma `Message.text`/`image` vs. the shared `Message` type).
- Anything that changes what data is collected or who receives it must update `apps/api/legal/privacy.html`, the export in `services/account.ts`, deletion in the same file, and `docs/store-submission.md`.
- Backend errors return `{ error, code }` with a code from `ERROR_CODES`. Add new codes there and an `errors.<CODE>` translation in every mobile locale file.

Mobile app:
- Import with the `@/` alias (maps to `apps/mobile`), and `@chatflow/shared` for shared code.
- Function components with hooks and `StyleSheet.create`. Static layout goes in the stylesheet, and colors come from `useTheme().colors` inline. Never hard-code a screen color, because every screen must work in light and dark.
- Build screens from the `components/ui` primitives. Use `PressableScale` for tappable things (spring and haptic), and Reanimated `entering`/`layout` animations for motion.
- With the React Compiler on, write Reanimated shared values with `.set()`, not `.value =` (lint enforces this).
- Lists use `FlatList`, and the chat list is `inverted`. Images use `expo-image`.
- Languages are always codes from the shared list, never free text. Show language names (no flags). User-written text (messages, room names, previews, input) uses `textScriptStyle(text, typeToken)` for RTL alignment and the Nastaliq font for Urdu.
- Every user-facing string goes through `t()` from `useTranslation()`. Add new keys to every file in `i18n/locales/` (en, es, ar, ur, fr, hi, fa, tr) together, with the same keys and `{{placeholders}}`. Counts use i18next plurals: pass `count`, keep the base key in every file as the fallback, and add the `_one`/`_two`/`_few`/`_many`/`_zero` variants a language needs (Arabic uses all six; `i18n/plurals.ts` supplies the rules if Hermes lacks `Intl.PluralRules`). Only plural variants may differ between files. Section labels are written in sentence case and uppercased with `textTransform`, not in the string.
- Use start/end (not left/right) for asymmetric styles, and let `Button`/`IconButton` flip arrow icons, so layouts work in RTL.
- Make small, targeted changes and keep the existing folder structure.

## Environment

- Mobile reads `EXPO_PUBLIC_API_URL` from `apps/mobile/.env` (see `apps/mobile/.env.example`). When it's unset, it falls back to the hard-coded LAN IP `DEV_API_URL` in `services/api.ts`. Physical devices need the machine's LAN IP, not `localhost`.
- The api needs `DATABASE_URL` and `JWT_SECRET` (32+ characters) in `apps/api/.env`. `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, `GEMINI_TUTOR_MODEL`) turn on AI moderation and the learning features; without them only rule checks run and the learning features answer `AI_UNAVAILABLE`. `TWO_FACTOR_KEY` encrypts admin 2FA secrets (falls back to `JWT_SECRET`; changing it means every admin runs `reset-2fa`). `COMPANY_NAME`, `CONTACT_EMAIL` and `LEGAL_EFFECTIVE_DATE` fill the legal pages (template: `apps/api/.env.example`).
- Admin reads `VITE_API_URL` from `apps/admin/.env` (defaults to http://localhost:4000).
- Never commit real `.env` files or print their values.

## Skills

Project skills live in `.claude/skills/`:
- `react-native-skills`: RN/Expo performance and correctness rules (lists, animation, images, React Compiler, monorepos). Use it for any mobile component work.
- `mobile-app-ui-design` and `ui-ux-pro-max`: screen and flow design, UX review, palettes and typography. Run `ui-ux-pro-max`'s search script from the repo root with `python3`.
- `frontend-design`: overall aesthetic direction. Use it directly for the admin panel; for mobile, translate its web advice to React Native.

When a mobile UI change touches lists, images or animation, check the relevant `react-native-skills/rules/*.md` first.
