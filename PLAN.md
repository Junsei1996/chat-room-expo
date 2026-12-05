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

### Phase 0: Hardening (before anything else)

Problems found in the current code:

- [ ] `backend/src/socket.ts` falls back to `JWT_SECRET || "secret"`. **Remove the fallback** and fail at startup if the secret is missing. Check the HTTP auth middleware for the same fallback.
- [ ] `backend/.env` is being removed from git (staged deletion), but it is still in git history. **Rotate `JWT_SECRET` and the database password.**
- [ ] `join-room` adds the user as a member of **any** room ID, which bypasses private rooms. Check access on the server (public room, or a valid invite code for a private room).
- [ ] `send-message` doesn't check that the sender is a member of the room. Add that check, plus a message length limit.
- [ ] Add `User.role` (`USER | ADMIN`) and `User.status` (`ACTIVE | MUTED | SUSPENDED | BANNED`), and enforce status on login, on socket connect and on send.

### Phase 1: Language rooms

Backend (`prisma/schema.prisma`):

- `Room`: replace `category` with `baseLanguage`, `targetLanguage` (ISO 639-1 codes such as `ur`, `es`) and `level` (`BEGINNER | INTERMEDIATE | ADVANCED`, optionally CEFR later). Add `type` (`STANDARD | EXCHANGE | SPONSORED`).
- `User`: add `birthDate` (or `ageConfirmedAt`), `nativeLanguages` and `learningLanguages`, the latter with a level for each, stored as JSON or a `UserLanguage` table.
- Room list endpoint: filter by `baseLanguage`, `targetLanguage` and `level`.

App:

- `data/mock-chat.ts` / `services/api.ts`: replace `RoomCategory` with language and level types, plus a shared `LANGUAGES` list (code, English name, native name, RTL flag).
- Register: add the 18+ confirmation, then a **language onboarding** step ("I speak…", "I'm learning…", level).
- Create room: pickers for base language, target language and level, replacing the category selection.
- Rooms tab: filtered by the user's languages by default, with filters for language pair and level. `RoomCard` and `CategoryPill` show the pair ("🇵🇰 Urdu → 🇪🇸 Spanish · Beginner").
- **Right-to-left support:** detect the text direction of each message (Urdu, Arabic, Persian) in `MessageBubble` and `ChatInput` and set `writingDirection` / `textAlign`. Consider a Nastaliq font for Urdu (needs approval as a new asset).

### Phase 2: Message status and AI moderation

Backend:

- `Message`: add `status` (`SENT | BLOCKED | HIDDEN`), `moderationCategory`, `moderationReason`, `clientId`.
- New `Strike` model (`userId`, `messageId`, `weight`, `expiresAt`, `revokedAt`) and `ReviewRequest` model (`messageId`, `userId`, `status`, `adminNote`, `resolvedAt`).
- `backend/src/services/ai.ts`: provider-agnostic interface with a Gemini implementation. **Needs approval: a new dependency (the Google GenAI SDK) and `GEMINI_API_KEY` in `backend/.env`.**
- `backend/src/services/moderation.ts`: rule checks (contact info, links for new accounts), then an AI check, returning `{ allowed, category, reason, severity }`.
- `send-message` handler: validate → moderate → save → ack the sender → broadcast if allowed. On a block, save it as `BLOCKED`, add a strike, apply the escalation rules and ack `blocked`.
- `POST /api/messages/:id/review`: request a review of a blocked message.
- `GET /api/me/standing`: strikes and status.

Socket events (update `services/socket.ts` and `backend/src/socket.ts` together):

- `send-message`: add `clientId` and `replyToId?` to the payload and add the ack callback.
- New server → client `account-status` event (`{ status, until?, reason? }`) to mute or disconnect a user right away.
- New server → client `message-hidden` event (`{ roomId, messageId }`) for flag thresholds and admin removals.

App:

- `chat-context.tsx`: optimistic messages, ack handling, a timeout that marks a message `failed`, and retry.
- `MessageBubble`: status icon and tap behavior as described in §4.1. The blocked-message dialog has a Request review button.
- `ChatInput`: disabled with an explanation while muted or suspended.
- Profile: an **Account standing** row.

### Phase 3: Reply and flag

- `Message.replyToId` (self-relation). Message payloads include a `replyTo` preview (`id`, sender name, text snippet).
- New `Flag` model (`messageId`, `reporterId`, `reason`, `note`, `status`), unique on (`messageId`, `reporterId`).
- `POST /api/messages/:id/flag`: rate-limited, and auto-hides the message at 3 or more distinct flags.
- App: a long-press action sheet on `MessageBubble`, a reply preview bar in `ChatInput`, quoted replies in bubbles, and a flag dialog with reason options.
- Block/mute a user from their profile sheet, which hides their messages for you only.

### Phase 4: Metadata API and ad display

Backend:

- `AppConfig` (a single-row JSON config) and `Ad` models, plus `AdEvent` (`adId`, `type`, `userId?`, `createdAt`) or daily counters.
- `GET /api/meta` builds `AppMetadata` from config and active ads within their date range.
- `POST /api/ads/:id/impression` and `/click`.

App:

- `context/meta-context.tsx` (`MetaProvider`, `useAppMeta()`): fetch on launch and on foreground, with an AsyncStorage cache.
- Force-update and maintenance screens.
- `AdBanner` component (`expo-image`, "Sponsored" label, opens `clickUrl`) placed on the rooms list and room info screens.
- `AdDialog` at launch, respecting the frequency cap.
- Launch with `showAds: false` and `ads: []`.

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

- **Admin panel stack:** a separate web project (for example `admin/` with Vite + React) or Expo Router web inside this repo? A separate project is cleaner, but it's a new project with its own dependencies.
- **Launch languages:** which language pairs to seed at launch (for example Urdu, Hindi, Arabic and English as base languages; Spanish, English, Arabic and French as targets)?
- **Strike numbers:** confirm the thresholds and the 90-day expiry.
- **New dependencies to approve:** the Google GenAI SDK (backend), possibly a Nastaliq font, and a rate-limiting package for the backend.
- **Privacy screen:** update `app/privacy.tsx` to say that messages are processed by an AI provider for moderation and translation.
