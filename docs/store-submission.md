# Store submission guide

What App Store Connect and Google Play Console will ask, and where ChatFlow already answers it. Check every answer against the live forms: the wording changes, and these are notes, not legal advice.

## Before you submit

- [ ] Host the api over **HTTPS** on a real domain and point the app at it (`EXPO_PUBLIC_API_URL` in `apps/mobile/.env`).
- [ ] Set `COMPANY_NAME` and `CONTACT_EMAIL` in `apps/api/.env`. Until then the legal pages show `[Company name]` placeholders.
- [ ] Have the Privacy Policy and Terms (`apps/api/legal/*.html`) reviewed by someone qualified for the countries you launch in.
- [ ] Rotate `JWT_SECRET` and the database password (the old `backend/.env` is in git history).
- [ ] Use a **paid-tier** `GEMINI_API_KEY` (free-tier content may be used by Google to improve its products).
- [ ] Native speakers review the Spanish, Arabic, Urdu, French, Hindi, Farsi and Turkish app translations.
- [ ] Create a **demo account for reviewers**, with languages set and at least one room with messages, and put its email and password in the review notes.

## URLs both stores ask for

| Field | URL |
|---|---|
| Privacy policy | `https://<your-api-domain>/legal/privacy` |
| Terms of use (EULA) | `https://<your-api-domain>/legal/terms` |
| Support / contact | `https://<your-api-domain>/legal/support` |
| Account deletion (Google Play, web) | `https://<your-api-domain>/legal/support` (section "Delete your account without the app") |

## Apple App Store

### Age rating: 18+

ChatFlow is for adults only: sign-up requires an 18+ confirmation and the Terms say so. In the age-rating questionnaire, declare honestly that the app has **user-generated content and chat between users** (moderated), and choose the **18+** rating. There is no content for or aimed at children.

### Guideline 1.2 (user-generated content)

| Apple requires | Where ChatFlow does it |
|---|---|
| Filter objectionable content | Rule checks plus AI moderation on every message and photo before others see it (`apps/api/src/services/moderation.ts`) |
| Report offensive content | Long-press a message, then **Report** (reasons plus optional note) |
| Block abusive users | Long-press, then **Block**; Profile, then **Blocked people** to undo |
| Act on reports quickly | Admin panel **Reports** queue; 3 reports hide a message automatically |
| Published contact information | Help screen links to the support page with the contact email |

### Guideline 5.1.1(v) (account deletion)

Profile, then **Delete account**: deletes in the app, no email or website needed. It asks for the password and lists what is deleted.

### App Privacy ("nutrition label")

Data **linked to the user**, **not used for tracking**:

| Data type | Collected | Used for |
|---|---|---|
| Name | Yes | App functionality |
| Email address | Yes | App functionality |
| User ID | Yes | App functionality |
| Photos | Yes (only photos the user sends) | App functionality |
| Other user content (messages) | Yes | App functionality |
| Product interaction (ad views and taps) | Yes | Developer's advertising or marketing; analytics |
| Device ID (hashed Android ID / identifierForVendor) | Yes | App functionality (preventing banned users from returning) |
| Other data (languages, 18+ confirmation, reports, blocks, strikes) | Yes | App functionality |

**Tracking: No.** Ads are sold directly; no ad networks, no IDFA (the device ID above is the vendor ID, used only for bans), no cross-app tracking, so no App Tracking Transparency prompt.

Mention in the review notes that messages and photos are checked by Google Gemini for moderation, that members can ask Gemini to translate or explain messages and check drafts (on request, with daily limits), that the "ChatFlow host" in some rooms is an AI labeled as such, and that ads are first-party. AI host messages can be reported like any other message, and admins can switch the host off globally or per room.

## Google Play

### Content rating (IARC questionnaire)

Answer **yes** to users interacting or exchanging content (chat), and describe the moderation (filtering, reporting, blocking). Declare no violence, sexual content, gambling or drugs in the app's own content.

### Target audience and content

Target age group **18 and over** only. The app is not designed for children, so the Families policy doesn't apply.

### Data safety form

| Data type | Collected | Shared | Purpose | Optional |
|---|---|---|---|---|
| Name | Yes | No | Account management, app functionality | No |
| Email address | Yes | No | Account management | No |
| User IDs | Yes | No | App functionality | No |
| Photos | Yes | Yes, with Google (moderation) | App functionality | Yes (only if sent) |
| Other in-app messages | Yes | Yes, with Google (moderation) | App functionality | No |
| App interactions (ad views and taps) | Yes | No | Advertising or marketing, analytics | No |
| Device or other IDs (hashed Android ID) | Yes | No | Fraud prevention, security, and compliance | No |

- Data is **encrypted in transit** (HTTPS: make sure production uses it).
- Users **can request deletion**: in the app (Profile, then Delete account) and on the web (support page).
- Under Play's definitions, sending data to a service provider that processes it on your behalf (Google Gemini for moderation, translation, explanation and message checks) may not count as "sharing". Check the current guidance and answer accordingly.

### Account deletion

Play requires both an **in-app** path (Profile, then Delete account) and a **web link** that works without the app (the support page section). Both exist.

## After submission

- Watch the admin panel's **Reviews** and **Reports** queues daily: reviewers sometimes test reporting.
- Keep the demo account's room tidy, with no blocked or reported content.
