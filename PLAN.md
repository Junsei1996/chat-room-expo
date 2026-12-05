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
- [ ] **You:** rotate `JWT_SECRET` and the database password. The old `backend/.env` is still in git history.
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
- [ ] Later: a Nastaliq font for Urdu (needs approval as a new asset), a per-language level in the user profile, a level filter on the Rooms tab, and `EXCHANGE` / `SPONSORED` room types (with Phase 4).
- Known issue, not part of this phase: `Room.online` and `Room.lastActive` are stored values that never update (presence is in memory), so "Live now" on the Rooms tab is always empty. Fix this when presence is reworked.

### Phase 1b: App interface translation (done 2026-12-06)

- [x] `i18next` + `react-i18next` + `expo-localization`. All interface strings are in `i18n/locales/{en,es,ar,ur}.json` (358 keys each, checked for matching keys and placeholders).
- [x] **The Spanish, Arabic and Urdu files are machine-quality drafts.** Have native speakers review them before launch.
- [x] The interface language defaults to the device language (the first supported one) and can be changed in Profile → App language. The choice is saved on the device.
- [x] RTL layout: Arabic and Urdu set `I18nManager.forceRTL`. React Native applies that only after a restart, so the app asks the user to reopen it. Back/forward arrows and chevrons flip, and bubble tails use start/end corners. `app.json` lists the locales for iOS.
- [x] Server errors carry a stable `code` (`EMAIL_EXISTS`, `ROOM_NOT_FOUND`, ...), and the app shows them through `errors.*`.
- [x] Language names and levels are translated. The language picker searches English, native and translated names.
- [ ] To add a language: copy `en.json`, translate it, and add it to `UI_LANGUAGES` in `i18n/index.ts` and to `supportedLocales` in `app.json`. Candidates: French, Hindi, Farsi, Turkish.
- [ ] Not done: in-app restart (would need `expo-updates`), and plural forms (strings avoid count-dependent grammar for now).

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
- [ ] Admin side of reviews (approve: revoke the strike and restore the message) comes with Phase 5. Until then, use Prisma Studio.
- [ ] `message-hidden` event moves to Phase 3, where flags first hide messages.

### Phase 3: Reply, report and block (done 2026-12-06)

- [x] **Long-press menu** on any message: a native sheet with **Reply**, **Report** and **Block {name}**. Your own messages offer Reply only. Screen readers get it as an accessibility action. `zeego` native menus would need approval, so this uses a native `Modal`. Copying works through native text selection; a Copy button would need `expo-clipboard`.
- [x] **Replies:** `Message.replyToId` (same room, delivered messages only; anything else is sent without the quote). Messages carry a `replyTo` preview (`{ id, userId, userName, content, type }`, or `{ id, unavailable: true }` once the original is blocked or hidden). Bubbles show a quote; tapping it scrolls to the original and highlights it. A reply bar above the input has a cancel button.
- [x] **Reports:** `Flag` model, `POST /api/messages/:id/flag` with a reason (spam, harassment, sexual, hate, contact info, scam, other) and an optional note. One report per person per message, 10 reports an hour, and you can't report your own.
  - **3 reports from different people hide the message** (`HIDDEN`) and broadcast `message-hidden`. It disappears for everyone else, and its sender sees it marked hidden with an explanation (no strike).
  - [ ] Moderators uphold or dismiss reports in the admin panel (Phase 5); false reports can count against the reporter there.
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
- [ ] Follow-ups: type the api's Socket.IO server with the shared events (needs Date to string handling); move the api to TypeScript 6 once its CommonJS/`node` resolution settings are updated; `expo-doctor` reports Expo patch updates and an SDK 57 Hermes fix (these predate the move).

### Phase 5: Admin panel

A separate web app, plus `/api/admin/*` routes protected by a `requireAdmin` middleware.

- **Review queue:** review requests for blocked messages (overturn, which removes the strike, or uphold).
- **Reports queue:** flagged messages (restore, remove, or strike the sender).
- **Users:** search, strike history, mute, suspend, ban and unban, device bans.
- **Rooms:** list, edit, close, create sponsored rooms.
- **Ads:** create, edit, schedule, pause, impression and click stats per ad.
- **App config:** `showAds`, feature flags, strike thresholds, minimum app version, maintenance mode.
- Audit log of admin actions.

Until this exists, Phase 2–3 reviews can be done in Prisma Studio (`npx prisma studio`).

### Phase 5b: Compliance before store submission

- In-app **account deletion** (Apple requirement), removing or anonymizing the user's messages.
- **Data export** (GDPR): a download of the user's profile and messages.
- Terms of service and privacy policy pages, linked from signup.
- App Store / Play Store age rating 18+ and content declarations.

### Phase 6: AI learning features

- **Tap to translate:** into the viewer's native language, private, cached in a `MessageTranslation` table (`messageId`, `language`, `text`).
- **Check before sending:** a button in `ChatInput` returns a private corrected version with a short explanation. The user chooses to use it or ignore it.
- **Explain:** grammar and idiom explanation of a message, given in the viewer's native language.
- **AI room host:** daily conversation prompts per room, and a nudge when a room has been quiet for N hours. It posts as a clearly labeled bot user.
- Daily per-user quotas for AI features, controlled by metadata config.

### Phase 7: Later

- Premium tier (higher AI quotas, no ads).
- Saved vocabulary and flashcards from chat messages.
- Streaks and XP for messages written in the target language.
- Voice messages and pronunciation feedback.
- Exchange-room matching (pairing an Urdu→Spanish room with a Spanish→Urdu room).
- Age verification, if minors ever become a target market.

---

## 6. Open questions

- ~~Admin panel stack~~: decided. Vite + React + TypeScript in `apps/admin`, part of the monorepo.
- ~~Launch languages~~: decided. Pairs are open and the list is in §3.4.
- **Strike numbers:** confirm the thresholds and the 90-day expiry.
- **New dependencies:** Gemini is called with plain `fetch` (no SDK), and the rate limits are in-memory (no package). Still open: a Nastaliq font, and `expo-updates` for an in-app restart after switching to or from an RTL language.
- **Privacy screen:** update `app/privacy.tsx` to say that messages are processed by an AI provider for moderation and translation.
