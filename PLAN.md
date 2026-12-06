# Language-learning chat rooms: product and implementation plan

_Last updated: 2026-12-06_

This document records the decision to turn chat-room-expo from a general chat-room app into a language-learning one, what we discussed along the way, and a phased plan for building it.

---

## 1. The idea

People join group rooms built around a language pair. For example, a room for Urdu speakers learning Spanish, where the conversation and help happen through the language they already know.

What sets it apart:

- **You learn through your own language.** Most apps assume you learn through English. Rooms here are "Urdu → Spanish", "Arabic → English" and so on.
- **There are no direct messages.** Everything happens in group rooms. Language-exchange apps are known for unwanted private messages and harassment, so "no 1-1 chats" is a selling point.
- **AI is part of the room.** It moderates every message, translates on request, corrects your writing privately and keeps quiet rooms going.

---

## 2. Decisions so far

| Topic | Decision |
|---|---|
| Room model | Every room has a **base language**, a **target language** and a **level**. |
| Language pairs | **Open:** users create rooms for any pair, but both languages come from a fixed, curated list (no free text, so filtering and search stay clean). The list starts with about 35 major languages and grows over time. |
| Launch market | **International** from day one. |
| App interface | **Translated** into the user's language (see Phase 1b). |
| Direct messages | None, ever. Group rooms only. |
| Age | **18+ only at launch.** No rooms for minors. Supporting minors needs real age verification and comes much later, if at all. |
| AI provider | **Google Gemini API** to start, behind a provider-agnostic backend module so we can switch later. |
| Moderation | AI checks every message before anyone else sees it. Blocked messages give the account strikes, and strikes lead to escalating penalties. |
| Message actions | Status icons (sent / blocked / failed) and a long-press menu (reply, flag). |
| Remote config | A public **metadata API** called on app launch controls ads and feature flags. |
| Monetization | **Ads we sell directly** (language centers, tutors) managed from the admin panel. A premium tier for heavy AI use comes later. |
| Admin | A separate **admin panel** for reviews, reports, bans, ads and app config. |

---

## 3. Discussion notes

### 3.1 AI provider: Gemini

- A Google Workspace subscription **does not include Gemini API access**. Workspace Gemini covers Gmail, Docs and the Gemini app. The backend needs a separate key from **Google AI Studio** (or Vertex AI), billed separately.
- **Free tier:** good for prototyping. Google may use free-tier content to improve its products, which conflicts with our privacy pitch. **Switch to paid billing before real users arrive.** Check the current terms when we do.
- **Test before committing:** run about 50 real messages (Urdu, Roman Urdu such as "kya haal hai", code-mixed Urdu/English, Spanish learner mistakes) through moderation, translation and correction, and check the quality.
- **Keep the provider swappable:** all AI calls go through `backend/src/services/ai.ts` (`moderate()`, `translate()`, `correct()`, `explain()`). The app never calls the AI directly, and the API key lives only in `backend/.env`.
- **Cost control:** moderation runs on every message with the cheapest fast model. Translation and correction run only when a user asks. Translations are cached per message and language in the database.

### 3.2 Age and safety

- Users can lie about a self-declared age, so **we don't create teen or minor rooms**. Gathering minors in one place that adults can lie their way into would put them at risk.
- At launch:
  - Ask for date of birth or an 18+ confirmation at signup, and state the 18+ rule in the terms.
  - Set the matching App Store / Play Store age rating.
  - Check Apple's **Declared Age Range** and Google Play's **Age Signals** APIs when we implement signup, and use them where available to turn away known minors.
- Safety features we need regardless of age (Apple guideline 1.2 requires filtering, reporting and blocking for apps with user-generated content):
  - **Detect attempts to move people off the platform.** Without DMs, bad actors post phone numbers, Instagram/WhatsApp handles and emails. Moderation must flag these.
  - **Limits for new accounts:** no images or links for the first few days, plus message rate limits.
  - **Report (flag), block/mute users** and an admin review queue.
  - **Device-level bans** as well as account bans.
- Later, if minors become a target market: third-party age verification (for example Yoti or Persona), parental consent, and COPPA / UK Children's Code compliance.

### 3.3 Ads

- Selling ads directly to language centers fits the audience. "Reach Urdu speakers learning Spanish" is targeting that general ad networks can't sell.
- **Formats, best first:**
  1. **Sponsored rooms:** "Spanish Conversation Hour, hosted by X Academy". The advertiser gets leads and users get a teacher.
  2. **Banners** on the rooms list and room info screens, **never over the chat itself**.
  3. **Dialogs only at launch, with a frequency cap** (for example once a day at most), never mid-conversation.
- Every ad is labeled **"Sponsored"** and approved in the admin panel. Language learning attracts "guaranteed fluency" and visa scams.
- Track **impressions and clicks** from the first ad. Advertisers will ask for numbers.
- **Self-served ads with no third-party ad SDKs** probably mean we don't need Apple's tracking permission prompt, which fits the privacy pitch.
- **Timing:** ad sales need an audience to show, but AI costs start with the first message. A **premium tier** (for example, free users get a daily quota of translations and corrections) keeps AI costs in line with revenue.

---

### 3.4 Open language pairs and the international launch

- Users may create a room for **any pair** from the supported list. We can't predict which pairs people want (Farsi→German, Tagalog→Japanese), and a fixed set of pairs would turn away the users an international launch is meant to reach.
- **Languages come from a list, not free text.** Typed languages turn into "Spanish", "spanish", "Español" and "Spansih", and filtering breaks. Each language has an ISO code, an English name, a native name and a right-to-left flag.
- **No flags for languages.** A language isn't a country (which flag is Arabic? Spanish? English?). Rooms show language names and codes.
- **Starting list (33):**

| Region | Languages |
|---|---|
| Europe | English, Spanish, French, German, Italian, Portuguese, Dutch, Russian, Ukrainian, Polish, Turkish, Greek, Swedish |
| Middle East / South Asia | Arabic, Farsi, Urdu, Hindi, Bengali, Punjabi, Tamil, Hebrew |
| East / Southeast Asia | Chinese (Mandarin), Cantonese, Japanese, Korean, Vietnamese, Thai, Indonesian, Malay, Filipino |
| Africa | Swahili, Amharic, Hausa |

  Right-to-left: Arabic, Farsi, Urdu, Hebrew.

- **Users spread across too many rooms.** With thousands of possible pairs, most rooms will be empty early on. Mitigations:
  - Show users rooms that match their languages first ("For you").
  - Sort by activity.
  - Show similar existing rooms while someone creates a new one.
  - Later, the AI host (Phase 6).
- **AI quality varies by language.** Moderation and correction will be strong for Spanish or French and weaker for Amharic or Hausa. Test the less-common languages before marketing them.
- **Privacy law.** An international launch means GDPR and similar laws. Apple also requires in-app account deletion for any app with sign-up. We need **account deletion and data export** before App Store submission (see Phase 5b).

## 4. Feature specifications

### 4.1 Message status icons

Each of your own messages shows a small status icon in its bubble.

| Status | Icon | Tap action |
|---|---|---|
| `sending` | clock / spinner | none |
| `sent` | check | shows the exact send time |
| `failed` | warning | **Retry** or **Delete** (never reached the server, for example because of a timeout or disconnect) |
| `blocked` | blocked symbol | dialog with the **reason** (category plus a short explanation) and a **Request review** button |

Mechanics:

- The client creates a temporary `clientId` and adds the message locally as `sending`.
- `send-message` uses a **Socket.IO acknowledgement**. The server replies `{ status: "sent", message }` or `{ status: "blocked", messageId, reason }`.
- No ack within about 10 seconds, or the socket is disconnected, marks the message `failed`.
- Blocked messages are **stored, but only the sender sees them**. They are never broadcast to the room. Message history returns them only to their sender.
- Moderation runs **before** the broadcast, so other users never see blocked content. A fast model keeps the delay under about a second. If the AI is down, fall back to rule-based checks (word lists, contact-info patterns) instead of blocking all chat.

### 4.2 Strikes and bans

The original idea was five blocked messages and the account is banned permanently. AI makes mistakes, especially with Roman Urdu and code-mixed text, so the plan softens this:

- Each blocked message adds **one strike** (severe categories can count more).
- **A strike is removed if a review overturns the block.** While a review is pending, the strike counts toward warnings but can't trigger a permanent ban.
- **Strikes expire** after 90 days (configurable).
- **Escalation** (numbers are configurable through the metadata/admin config):

| Active strikes | Result |
|---|---|
| 1–2 | Warning shown to the user ("2 of 5 strikes") |
| 3 | Muted for 24 hours (can read, can't send) |
| 4 | Suspended for 7 days |
| 5 | **Permanent ban, confirmed by an admin**: the account is suspended immediately and an admin finalizes the ban |
| Severe (threats, sexual content involving minors, scams) | Immediate suspension pending admin review, whatever the count |

- Users can see their strike count and status in **Profile → Account standing**.

### 4.3 Long-press message actions

Long-pressing **another user's** message opens an action sheet:

- **Reply:** shows a reply preview above `ChatInput`. The message is sent with `replyToId`, and the bubble shows a quoted snippet that scrolls to the original when tapped.
- **Flag:** a dialog with reasons (spam, harassment, sexual content, hate, sharing contact info, scam, other with an optional note) and a **Submit** button.
  - One flag per user per message, and flagging is rate-limited per user.
  - Flags from **3 or more different users** hide the message for everyone until an admin reviews it.
  - False flags can count against the person who flagged.
- Added in Phase 6: **Copy, Translate, Explain, Save word**.

Long-pressing **your own** message offers Reply and Copy (and Delete later).

### 4.4 Metadata API (remote config)

`GET /api/meta` is public and needs no token. The app calls it on launch and when it returns to the foreground if the cached copy is older than about 15 minutes. It caches the last response in AsyncStorage so the app works offline and at startup.

```ts
type AppMetadata = {
  minSupportedVersion: string;          // force-update screen if the app is older
  maintenance: { enabled: boolean; message?: string };
  features: {
    aiTranslate: boolean;
    aiCorrect: boolean;
    aiExplain: boolean;
    imageMessages: boolean;
  };
  moderation: {
    strikeLimit: number;                // 5
    strikeExpiryDays: number;           // 90
  };
  showAds: boolean;                     // master switch: false at launch
  ads: Ad[];                            // empty at launch
};

type Ad = {
  id: string;
  placement: "rooms-banner" | "room-info-banner" | "launch-dialog";
  advertiser: string;
  title: string;
  body?: string;
  imageUrl: string;
  ctaText: string;
  clickUrl: string;
  targetLanguages?: string[];           // filter on the client by the user's languages
  startsAt: string;
  endsAt: string;
  priority: number;
  maxImpressionsPerDayPerUser?: number; // frequency cap, mainly for dialogs
};
```

- The admin panel edits everything here. `showAds: false` hides ads everywhere, even when the `ads` array has entries.
- Tracking: `POST /api/ads/:id/impression` and `POST /api/ads/:id/click`, batched and fire-and-forget.
- Exposed in the app through a `MetaProvider` (`useAppMeta()`) placed in `app/_layout.tsx`.

---

## 5. Phased implementation plan

The order is deliberate. Security fixes come first, moderation comes before growth, and AI learning features come after safety is in place. Each phase ends with `npx tsc --noEmit`, `npm run lint` and `cd backend && npm run build`.

### Phase 0: Hardening (done 2026-12-06, except rotating secrets)

- [x] Removed the `JWT_SECRET || "secret"` fallback. `backend/src/config.ts` now refuses to start if the secret is missing, is the placeholder, or is shorter than 32 characters.
- [ ] **You:** rotate `JWT_SECRET` and the database password. The old `backend/.env` is still in git history. (Also on the Phase 5b launch checklist.)
- [x] `join-room` only admits users to public rooms or private rooms they're members of. Joining a private room goes through `POST /api/rooms/join` with its code, rate-limited to 10 attempts a minute.
- [x] All `/api/rooms` routes and `/api/upload` need a token. Private rooms and their messages return 404 to non-members, and room lists show public rooms plus your own private ones.
- [x] Room codes are 8 random characters from `crypto` (no 0/O/1/I/L), no longer the name plus 4 digits.
- [x] `send-message` checks room membership, trims text, caps it at 2,000 characters and only accepts image URLs this server uploaded.
- [x] Uploads: images only, random UUID filenames (the client's filename is ignored), and one `backend/uploads/` folder. Before this, files were saved to `src/uploads` but served from `uploads`.
- [x] `User.role` (`USER | ADMIN`) and `User.status` (`ACTIVE | MUTED | SUSPENDED | BANNED`) plus `statusUntil`. Enforced on login, every API request, socket connect and every message. A mute or suspension ends automatically after `statusUntil`.
- [x] Async route errors go to a JSON error handler and no longer crash the server, and online counts now drop when someone disconnects.

### Phase 1: Language rooms (done 2026-12-06)

- [x] `Room` has `baseLanguage`, `targetLanguage` (codes from the shared list) and `level` (`BEGINNER | INTERMEDIATE | ADVANCED | MIXED`). `category` is gone. Pairs are open; both languages must be supported and different.
- [x] `User` has `ageConfirmedAt`, `nativeLanguages` and `learningLanguages` (up to 5 each, no overlap). The API is `GET /api/me` and `PUT /api/me/languages`, and login and register return the languages.
- [x] Signup requires an 18+ confirmation, which the server enforces.
- [x] Language onboarding (`app/languages.tsx`) after signup, suggesting the device language. It also serves as the "edit your languages" screen from Profile.
- [x] Rooms tab: **For you** (base in my native languages and target in my learning languages), **All**, and a pill for each learning language. Search also matches language names ("japan" finds Japanese rooms).
- [x] Create room: language pickers with a swap button, a level choice, and **"rooms like this already exist"** suggestions for the chosen pair.
- [x] Room cards, live cards and the chat header show a language-code badge and "Urdu → Spanish · Beginner". No flags.
- [x] RTL: message bubbles and the chat input align right for Urdu, Arabic, Farsi and Hebrew text, detected per message.
- [ ] Leftovers moved: Nastaliq font, per-language level, level filter and the "Live now" presence bug go to **Phase 5d**; sponsored rooms to **Phase 5c**; exchange rooms to **Phase 7**.

### Phase 1b: App interface translation (done 2026-12-06)

- [x] `i18next` + `react-i18next` + `expo-localization`. All interface strings are in `i18n/locales/{en,es,ar,ur}.json` (358 keys each, checked for matching keys and placeholders).
- [x] **The Spanish, Arabic and Urdu files are machine-quality drafts.** Have native speakers review them before launch.
- [x] The interface language defaults to the device language (the first supported one) and can be changed in Profile → App language. The choice is saved on the device.
- [x] RTL layout: Arabic and Urdu set `I18nManager.forceRTL`. React Native applies that only after a restart, so the app asks the user to reopen it. Back/forward arrows and chevrons flip, and bubble tails use start/end corners. `app.json` lists the locales for iOS.
- [x] Server errors carry a stable `code` (`EMAIL_EXISTS`, `ROOM_NOT_FOUND`, ...), and the app shows them through `errors.*`.
- [x] Language names and levels are translated. The language picker searches English, native and translated names.
- To add a language: copy `en.json`, translate it, and add it to `UI_LANGUAGES` in `i18n/index.ts` and to `supportedLocales` in `app.json`.
- [ ] Leftovers moved to **Phase 5d**: more interface languages, plural forms, and the in-app restart after an RTL switch.

### Phase 2: Message status and AI moderation (done 2026-12-06)

- [x] Schema: `Message.status` (`SENT | BLOCKED | HIDDEN`), `clientId`, `moderationCategory`, `moderationReason`. New `Strike` and `ReviewRequest` models.
- [x] `send-message` has an **ack**: `{ status: "sent" | "blocked" | "rejected" }`. The app shows messages immediately as *sending*, confirms them by `clientId`, and marks them *failed* after 10 s without an answer (tap for Retry or Delete).
- [x] Sent messages show a check (tap for the exact time). Blocked messages show a dashed bubble and a block icon; tapping opens the reason, the strike count and **Request review**. Blocked messages are stored but only their sender ever sees them.
- [x] Moderation (`backend/src/services/moderation.ts`):
  - Rules run first: emails, phone numbers (Urdu and Arabic digits too), messaging links, and a platform name plus a handle or "add me". New accounts (under 3 days) can't post links or photos, which blocks without a strike.
  - Then AI (`services/ai.ts`): Gemini via the Interactions API, model `gemini-3.5-flash-lite` (override with `GEMINI_MODEL`), JSON verdict with category and severity, 5 s timeout.
  - "Low" severity is let through. If the AI fails, the message is allowed (the rules already ran).
  - **No `GEMINI_API_KEY` means rules only.** The AI path is written against the docs but untested until a key is added.
- [x] Strikes (`services/strikes.ts`): 3 = muted 24 h, 4 = suspended 7 days, 5 = suspended until an admin reviews. A severe violation suspends immediately. Strikes expire after 90 days and never lower a status. Values are in `MODERATION` in `config.ts`.
- [x] `account-status` socket event reaches all of a user's devices. Muting disables the input with a banner; suspension or ban signs the user out with an explanation, and so does any API call returning those codes.
- [x] `POST /api/messages/:id/review` (own blocked messages, once) and `GET /api/me/standing`. New **Account standing** screen in Profile.
- [x] Per-user message rate limit (10 per 10 s).
- [x] Admin side of reviews: done in Phase 5.
- [x] `message-hidden` event: done in Phase 3.

### Phase 3: Reply, report and block (done 2026-12-06)

- [x] **Long-press menu** on any message: a native sheet with **Reply**, **Report** and **Block {name}**. Your own messages offer Reply only. Screen readers get it as an accessibility action. `zeego` native menus would need approval, so this uses a native `Modal`. Copying works through native text selection; a Copy button would need `expo-clipboard`.
- [x] **Replies:** `Message.replyToId` (same room, delivered messages only; anything else is sent without the quote). Messages carry a `replyTo` preview (`{ id, userId, userName, content, type }`, or `{ id, unavailable: true }` once the original is blocked or hidden). Bubbles show a quote; tapping it scrolls to the original and highlights it. A reply bar above the input has a cancel button.
- [x] **Reports:** `Flag` model, `POST /api/messages/:id/flag` with a reason (spam, harassment, sexual, hate, contact info, scam, other) and an optional note. One report per person per message, 10 reports an hour, and you can't report your own.
  - **3 reports from different people hide the message** (`HIDDEN`) and broadcast `message-hidden`. It disappears for everyone else, and its sender sees it marked hidden with an explanation (no strike).
  - [x] Moderators uphold or dismiss reports in the admin panel: done in Phase 5.
  - [ ] False reports counting against the reporter: moved to **Phase 5c**.
- [ ] Copy button and `zeego` native menus: moved to **Phase 5d**.
- [x] **Blocking:** `UserBlock` model, `POST/DELETE /api/users/:id/block`, `GET /api/me/blocks`. The blocked person's messages disappear from history and live chat for the blocker only, and they aren't told. Profile → Blocked people lists them with Unblock.
- [x] 48 new strings in all four languages, and the `message-hidden` socket event from Phase 2's list.

### Phase 4: Metadata API and ads (done 2026-12-06)

- [x] **`GET /api/meta`** (public, `no-store`): `minSupportedVersion`, `updateUrl` (ios/android), `maintenance`, `features` (`imageMessages`, `aiTranslate`, `aiCorrect`, `aiExplain`), `moderation` (read from `MODERATION`), `showAds`, `ads`.
  - Settings live in one `AppConfig` row as JSON. Missing or wrongly typed keys fall back to defaults in `backend/src/services/meta.ts` (ads off, no maintenance, version `1.0.0`). Cached for 30 s on the server.
  - **Launch state: no config row means `showAds: false` and `ads: []`.**
- [x] **Ads:** `Ad` model with placement `ROOMS_BANNER` or `LAUNCH_DIALOG`, advertiser, title, body, image, CTA, click URL, target languages, start and end dates, priority, daily cap and an `active` switch. Only active ads inside their dates with **https** image and link URLs are served, highest priority first.
- [x] **Tracking:** `POST /api/ads/:id/impression` and `/click` save `AdEvent`s (user id when signed in). Repeats from the same viewer are ignored for 30 min (impressions) or 5 s (clicks). The app also counts each banner once per session.
- [x] **App** (`context/meta-context.tsx`): fetch at launch and when returning to the foreground after 15 min, cached in AsyncStorage, falling back to the cache or the defaults offline. `useAds(placement, languages)` filters by date and the user's languages.
  - **Rooms tab banner** (`AdBanner`): labeled "Sponsored · Advertiser", opens in an in-app browser, hidden while searching.
  - **Launch dialog** (`LaunchAdDialog`): once per launch at most, respecting `maxImpressionsPerDayPerUser` per device per day, mounted with the tabs so it never interrupts a chat.
  - **`MetaGate`**: maintenance screen (with retry) and update-required screen (store link if `updateUrl` is set) replace the app when needed.
  - `features.imageMessages: false` hides the photo button in chat.
- [x] The room-info banner placement was dropped, since there's no room-info screen yet. Add it with that screen.
- **Until the admin panel exists**, manage this in Prisma Studio (`cd backend && npx prisma studio`):
  - `AppConfig`: add a row with id `1` and data like `{ "showAds": true }`.
  - `Ad`: add ads.
  - Settings take up to 30 s to apply; apps pick them up on the next launch or foreground.

### Monorepo (done 2026-12-06, branch `feature/create-monorepo`)

- [x] npm workspaces: `apps/mobile`, `apps/api` (was `backend/`), `apps/admin`, `packages/shared`. Files moved with `git mv`, so history is kept. One root lockfile, and React pinned to 19.2.3 in root `overrides`.
- [x] `@chatflow/shared` holds the language list, room levels, moderation categories, report reasons, error codes, REST shapes and socket events, so the hand-maintained copies between app and backend are gone.
- [x] `apps/admin` scaffold: Vite 8 + React 19.2.3 + TypeScript 6, typed fetch client, placeholder home showing api status and live settings.
- [ ] Leftovers moved: the Expo SDK 57 upgrade to **Phase 5b** (launch checklist); socket server typing and TypeScript 6 for the api to **Phase 5d**.

### Phase 5: Admin panel (done 2026-12-06)

- [x] **`/api/admin/*`**: `authenticateToken` plus `requireAdmin`. The role is re-read on every request, so removing it takes effect immediately. Every change writes an **`AdminAction`** audit entry.
- [x] **Admins:** `npm run set-role -w @chatflow/api -- <email> ADMIN` (or `USER` to remove). Admins can't restrict themselves or other admins.
- [x] **Sign-in protection:** 10 failed attempts per email and IP lock that pair out for 15 minutes (all accounts, admins included).
- [x] **Reviews:** restore (message back to `SENT`, strike revoked) or keep blocked, with an optional note. Tabs for waiting, restored and kept blocked.
- [x] **Reports:** grouped per message, most-reported first. Choose dismiss (shown again if it was hidden), remove (hidden, reports upheld), or remove and add a strike (category from the most common reason).
- [x] **Users:** search by name or email, filter by status, view details (languages, strike history including revoked, message and report counts), mute 24 h, suspend 7 days, suspend until reviewed, ban, restore, remove a strike. Open sessions hear about changes live and are disconnected when locked out.
- [x] **Rooms:** search by name or code, edit name, description and privacy, close and reopen. **`Room.closedAt`**: closed rooms leave all lists, refuse join-by-code and new messages (`ROOM_CLOSED`), and stay readable for members. The app shows a "closed" banner and disables the input.
- [x] **Ads:** list with state (live, scheduled, ended, paused), views, taps and tap rate; create, edit, pause and resume. Validation: https only, end after start, known languages, priority 0–100, daily cap 1–20.
- [x] **Settings:** ads switch, maintenance mode and message, minimum version, store links, feature flags. Saving clears the server cache, so `/api/meta` changes immediately.
- [x] **Audit log:** the latest 200 actions with admin, action and details.
- [x] **UI** (`apps/admin`): Vite + React, no new dependencies (hash routing, plain CSS). Same palette as the mobile app, light and dark, responsive down to phone width. Queue items show the message as a chat bubble. The session lives in `sessionStorage`.
- [ ] Follow-ups are scheduled in **Phase 5c**.

### Phase 5b: Compliance before store submission (done 2026-12-06, except the items marked **You**)

- [x] **Account deletion** (Apple 5.1.1(v), Google Play): Profile, then **Delete account**. It lists what's deleted, offers a data download first, re-asks for the password and confirms. `DELETE /api/me` removes the user, their messages and photo files, reports, blocks (both ways), strikes, review requests and memberships (member counts adjusted, room previews recomputed). Replies to their messages lose the quote, ad events are anonymized, and open sessions are disconnected. Admins must lose the role first (`ADMIN_ACCOUNT`), so the audit log stays intact.
- [x] **Data export** (GDPR access and portability): Profile, then **Download my data** opens a 10-minute link (`POST /api/me/export` → `GET /api/export/:token`) that downloads a JSON file of the account, languages, rooms, messages (including blocked), reports, blocks, strikes and review requests. Export tokens are single-purpose: they can't sign in or open a socket (sign-in tokens now refuse any token with a `purpose`). 5 exports per hour.
- [x] **Legal pages** served by the api: `/legal/privacy`, `/legal/terms`, `/legal/support` (templates in `apps/api/legal/`, filled from `COMPANY_NAME`, `CONTACT_EMAIL`, `LEGAL_EFFECTIVE_DATE`). They describe what the app actually does: Gemini moderation, first-party ads with per-account counts, strikes, deletion and export. The support page includes a web deletion request for Google Play.
- [x] Sign-up links the Terms and Privacy Policy; the app's Privacy and Help screens open these pages (the third-party template and help-site links are gone). Privacy screen adds "Ads without tracking" and "Your data, your call".
- [x] **`docs/store-submission.md`**: age rating (18+), Apple 1.2 checklist mapped to features, App Privacy label, Google Play content rating, Data safety form, URLs to enter, reviewer demo account.
- **Launch checklist:**
  - [ ] **You:** set `COMPANY_NAME` and `CONTACT_EMAIL`; have the Privacy Policy and Terms reviewed by someone qualified (they're drafts).
  - [ ] **You:** rotate `JWT_SECRET` and the database password (the old `backend/.env` is in git history).
  - [ ] Upgrade to Expo SDK 57 (`expo@57.0.9` or later). `expo-doctor` flags a Hermes memory regression in SDK 56 that 57 fixes. Run `npx expo install expo@^57 --fix` in `apps/mobile`, then rebuild and retest. Kept as a separate step (it touches every Expo package).
  - [ ] **You:** switch `GEMINI_API_KEY` to a paid-tier key (§3.1).
  - [ ] **You:** native speakers review the Spanish, Arabic and Urdu translations.
  - [ ] **You:** host the api over HTTPS on a real domain; create the reviewer demo account.
- Known gap: photos uploaded but never sent aren't linked to an account, so deletion can't find them. Clean up unreferenced files in `uploads/` with a periodic job (add to Phase 5d).

### Phase 5c: Admin and safety follow-ups (done 2026-12-06)

Leftovers from Phase 5. Schema changes are in the `phase_5c` migration (`User.twoFactor*`, `Device`/`UserDevice`, `Room.sponsor*`).

1. [x] **Two-factor sign-in for admins.** A time-based code (authenticator app) on top of the password for ADMIN accounts only, since an admin account can ban anyone. Recovery codes, and a `set-role`-style script to reset 2FA. Done: password sign-in gives a token that only reaches `/api/admin/2fa*`; the admin panel sets up TOTP (setup key plus `otpauth://` link, no QR library), shows 10 single-use recovery codes once, and asks for a code on every sign-in. Secrets are AES-GCM encrypted (`TWO_FACTOR_KEY`), codes can't be replayed, 5 wrong codes lock for 15 minutes. `npm run reset-2fa -w @chatflow/api -- <email>`.
2. [x] **Live updates for restored messages.** When a review is approved or reports are dismissed, push the message into rooms that are open right now (a `message-restored` socket event in `packages/shared/src/socket.ts`), placed by its original time. Today it appears on the next load.
3. [x] **Pagination.** Admin lists stop at 100 rows (200 for the audit log). Add cursor-based "Load more" to users, rooms, reviews, reports and the audit log, plus room history in the app.
4. [x] **Strike limits in Settings.** Move `MODERATION` (mute/suspend thresholds, durations, strike expiry, new-account days, rate limits) into `AppConfig`, editable on the admin Settings page with sensible minimums. Done: `AppConfig.data.moderationPolicy` over `DEFAULT_MODERATION_POLICY` (`config.ts`); ranges in the shared `MODERATION_POLICY_RANGES`, plus mute < suspend < suspend-until-reviewed. The Settings page has Strikes and Spam and reports sections and checks before saving. Changes apply to the next strike (existing strikes keep their expiry, current mutes their end time).
5. [x] **Device bans.** Done with `expo-application` (approved): the app sends the Android ID or iOS identifierForVendor (a stored random id on web) as `X-Device-Id`/`X-Device-Platform` and in the socket handshake (`services/device.ts`). The api stores only a SHA-256 hash (`services/devices.ts`) and refuses a banned device at register, sign-in, every authenticated request and socket connect (`DEVICE_BANNED`, which signs the app out). The admin user page lists devices with the other accounts seen on each, and bans or unbans them (audit-logged; devices used by an admin can't be banned; banning disconnects the device's sockets). Account deletion removes device links and unbanned orphan devices; bans survive. Export includes devices. Privacy policy and store forms updated. Known limits: the header is optional (the admin panel and older builds don't send it), so a custom client can omit it; iOS identifierForVendor resets once every app from us is uninstalled.
6. [x] **False reports.** Track how often each member's reports are dismissed. Repeated false reports lower that reporter's weight toward auto-hiding, and admins see a "reports dismissed" count on the user page. Done (`services/reports.ts`, no schema change): from 3 dismissed reports, and more dismissed than upheld, a report counts 0.5 toward `hideAtReports`; from 5 dismissed, and 3 or more per upheld, it counts 0. Reports still reach the queue. The user page shows upheld and dismissed counts and the current weight.
7. [x] **Sponsored rooms.** Rooms run by a paying partner (for example "Spanish Conversation Hour, hosted by X Academy"): `Room.sponsor` (name, logo, link) set from the admin Rooms page, a "Sponsored" label in room lists and the chat header, and tracking like ads. Sold alongside banner ads (§3.3). Done without a logo (name and https link only): set on the admin Rooms page, which shows tap counts. Room cards show "Sponsored · name"; the chat screen has a strip under the header that opens the link (`RoomSponsorStrip`). Taps are a plain per-room counter (`POST /api/rooms/:id/sponsor-click`, once per member, room and hour, no per-member record). Sponsored labels show even with ads switched off. Privacy policy and Terms mention them. Later: partner logo, impressions.

### Phase 5d: App polish and tech debt (done 2026-12-06)

Leftovers from Phases 1, 1b, 3 and the monorepo move.

**Fix first:**
- [x] **"Live now" is always empty.** Presence now lives in `services/presence.ts` (distinct people per room, not sockets) and fills `Room.online` in every room response. The dead `online`/`lastActive` columns are gone; `Room.lastMessageAt` (backfilled from messages) sorts rooms by activity (§3.4) and shows on room cards. The Rooms tab refreshes when you return to it. Room previews no longer store English text: photo-only messages show a translated "Photo", and new rooms show their description.

**Rooms and languages:**
- [x] Level filter on the Rooms tab: Beginner, Intermediate, Advanced pills (tap again to clear). A learner level also matches "All levels" rooms.
- [x] A level for each learning language (`User.learningLevels`, set on the languages screen). "For you" shows each learning language at your level plus all-levels rooms; languages without a level match any. Included in the data export.
- [x] Nastaliq font for Urdu: Noto Nastaliq Urdu 4.000 (OFL, Regular and Bold, `assets/fonts/` with its license) embedded by the `expo-font` plugin. `textScriptStyle()` applies it, with taller line height, only to text containing Urdu-only letters, so Arabic and Farsi keep Naskh. Used for messages, quotes, previews, room names and the message input. Not in Expo Go (fonts embed at build time). The Urdu interface itself still uses the system font.

**Interface translation:**
- [x] French, Hindi, Farsi (right-to-left) and Turkish, added to `UI_LANGUAGES` and `supportedLocales`. Drafts: native speakers should review them with the others.
- [x] Plural forms via i18next (`_one`, Arabic's `_zero`/`_two`/`_few`/`_many`) for online counts, durations and strike rules. `i18n/plurals.ts` installs CLDR rules for the interface languages only if Hermes lacks `Intl.PluralRules` (both paths give the same output).
- [x] The standing screen's strike rules and the new-account block reasons now use the live policy from `/api/meta` (they were hard-coded to 3/24 h/4/7 days/5 and 3 days, which Phase 5c made editable). Unused `nowMuted`, `nowSuspended` and `moderation.warning` strings removed.
- [x] Automatic restart after switching to or from an RTL language: the alert offers "Restart now", which calls `reloadAppAsync` from the `expo` package (works in release builds). `expo-updates` (approved) wasn't needed, so it wasn't added.

**Chat:**
- [x] Copy in the message menu (`expo-clipboard`).
- [x] Native context menus for messages with `zeego` 3.0.6, plus `@react-native-menu/menu` 1.2.2 and `react-native-ios-context-menu` 3.2.1 / `react-native-ios-utilities` 5.2.0. zeego pins 3.1.0 / 5.1.2, but those need the `RCT-Folly` pod React Native 0.85 no longer has, so the app uses the newer releases; npm still installs zeego's pinned copies at the root, and `apps/mobile/metro.config.js` points zeego's imports at the app's copies so JS and native match (remove that when zeego widens its peer ranges): Reply, Copy, Report…, Block. Report opens the report form directly. The sheet stays for the report form and as the screen-reader route. Message text is no longer `selectable` (Copy replaces it).

**Code health:**
- [x] Unsent uploads: `services/uploadsCleanup.ts` deletes files in `uploads/` that no message or ad references, once they're a day old; runs a minute after start and every 6 hours.
- [x] The api's Socket.IO server is typed with the shared events; message payloads send ISO dates (`serializeMessage` returns the shared `Message`), standings go out via `standingPayload()`.
- [x] One TypeScript (6.0.3) everywhere. The api and shared use `module`/`moduleResolution: NodeNext` (still CommonJS output). Shared's `exports` now has a `require` branch so the api reads `dist/` while Metro (`react-native`) and Vite keep reading `src/`.

### Phase 6: AI learning features (done 2026-12-07, except the items marked **You**)

All AI calls go through `services/ai.ts` (`translate`, `explain`, `correct`, `hostPrompt` next to moderation). `GEMINI_TUTOR_MODEL` can pick a different model for these (defaults to `GEMINI_MODEL`); they wait up to 15 s.

- [x] **Translate:** long-press a message, then Translate. The translation shows under the original in the bubble (Hide translation to remove it). Into the viewer's first native language. Cached per message and language in `MessageAiText` (deleted with the message), so it's generated once and repeat requests are free.
- [x] **Explain:** long-press, then Explain. Meaning plus grammar, vocabulary and idioms, written in the viewer's native language for a learner of the room's language, in a sheet. Cached the same way (so not tailored to each viewer's level).
- [x] **Check before sending:** a sparkles button inside the message field (when there's text) returns a corrected version and a short explanation; "Use this" replaces the draft, "Keep mine" closes. Uses the room's language and the member's level there. Not stored.
- [x] **Daily quotas** per member and feature (`AiUsage`, UTC days), editable on the admin Settings page (`aiQuotas`, 0–500; defaults 30 translations, 20 explanations, 20 checks). Only real AI calls count. Errors `AI_DISABLED`, `AI_UNAVAILABLE`, `AI_QUOTA_REACHED`. The three feature flags (Settings) switch each feature on; all start off.
- [x] **AI room host** (`services/aiHost.ts`): a bot account ("ChatFlow host", `User.isBot`, can't sign in) shown with an "AI" badge and a translated name. Checks every 15 minutes and posts one conversation starter (in the room's language, with the members' language in parentheses) when a room has had no messages for `aiHost.quietHours` (default 6) but someone posted in the last 14 days; at most once per room per 24 hours, 20 rooms per check. Off by default (Settings), and can be switched off per room (Rooms page, `Room.aiHostEnabled`). Host posts don't change the room preview or activity sort. Members can report host messages (moderators remove them; no strikes for a bot), but can't block the host. Hidden from the admin user list and counts.
- [x] Privacy Policy (AI learning features section, usage counts), Terms (AI features can be wrong), in-app Privacy and Help screens, data export (`aiUsage`), store review notes. Strings in all eight languages.
- Verified with a scripted run against the dev database using a stand-in AI provider (flags, missing provider, cache, quotas, correction, host rules); not yet with a real Gemini key.
- [ ] **You:** set `GEMINI_API_KEY` (paid tier, §3.1) and run the quality test from §3.1 on translation, explanation and correction before switching the flags on.
- Later: per-viewer explanations by level, a "regenerate" option, and room creators switching the host off for their own rooms.

### Phase 7: Later

- Premium tier (higher AI quotas, no ads).
- Saved vocabulary and flashcards from chat messages.
- Streaks and XP for messages written in the target language.
- Voice messages and pronunciation feedback.
- Exchange rooms: an `EXCHANGE` room type where both languages are practiced, and matching that pairs an Urdu→Spanish room with a Spanish→Urdu one.
- Age verification, if minors ever become a target market.

---

## 6. Open questions

- ~~Admin panel stack~~: decided. Vite + React + TypeScript in `apps/admin`, part of the monorepo.
- ~~Launch languages~~: decided. Pairs are open and the list is in §3.4.
- ~~Strike numbers~~: decided. the account will be banned on the 5th strike and if no new strikes are added for 90 days then the strikes are removed.
- **New dependencies:** decided in Phases 5c/5d: `expo-application`, `expo-clipboard`, `zeego` (+ peers) and the Nastaliq font added; `expo-updates` not needed.
- ~~Privacy screen~~: done in Phase 1b, updated in Phase 6 for translation, explanation and checks.
