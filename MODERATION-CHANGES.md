# AnonTutor – Content moderation (external API) + 2 fixes

## What this adds
Everything users write that **other users will see** is now checked before it is saved:

| Where | Checked text |
|---|---|
| Chat (Socket.IO and REST) | each message |
| New help request (page and API) | the description |
| Library upload (page and API) | title + description |

Two checks, in this order:
1. **Contact details** (our own rules, instant, no internet): emails, phone numbers (Lebanese and international),
   social / messaging links and phrases ("add me on whatsapp", "insta: @name", "my number is…").
   → `400 CONTACT_DETAILS_BLOCKED`: *"For your privacy, phone numbers can't be shared on AnonTutor…"*
2. **OpenAI moderation endpoint** (the external API): harassment, hate, sexual content, violence, self-harm…
   → `400 CONTENT_BLOCKED`: *"This was blocked because it may break our community guidelines (harassment)…"*

Blocked text is **never saved**, so the other person never sees it.

### Design decisions (good to explain in the presentation)
- **Privacy first:** text with contact details is stopped at step 1 and is **never sent to OpenAI**. Only the text
  itself is ever sent (no email, user ID or pseudonym). The text is never written to the logs.
- **Fail open:** if the key is missing, OpenAI is slower than 3 seconds, or it returns an error, the text is allowed
  and the server logs `Moderation check skipped (fail open)`. The chat never breaks because of an outside service.
- **One place for the rule:** `moderationService.assertAllowed()` is called from the **services**, so the REST API,
  the EJS pages and Socket.IO are all protected automatically (same architecture idea as everything else).
- **No false positives on math:** phone rules only match phone-like patterns. `x = 1234567`, `2^20 = 1048576`,
  `7:30`, `78 out of 100` are allowed (see the tests).

## Files

### New
| File | What it does |
|---|---|
| `src/services/contactRules.js` | `findContactDetails(text)`: pure regex rules, returns `[{ type: 'email' | 'phone' | 'social' }]` |
| `src/services/moderationService.js` | `checkWithOpenAI(text)` (the API call, with timeout + fail open) and `assertAllowed(text, { where })` (throws `AppError` if blocked) |
| `tests/contactRules.test.js` | Tests: detects emails/phones/socials, and does **not** block normal math messages |
| `tests/moderationService.test.js` | Tests with a fake `fetch`: clean text, flagged text, contact details never reach OpenAI, fail open on timeout/error/no key |
| `.env.example` | Template of every setting the app needs (for your setup documentation) |

### Changed
| File | Change |
|---|---|
| `src/services/messageService.js` | `sendMessage` calls `assertAllowed` before saving |
| `src/services/requestService.js` | `createHelpRequest` checks the description |
| `src/services/libraryService.js` | `submitMaterial` checks title + description |
| `package.json` | `"test": "node --test"` → run all tests with `npm test` |
| `src/app.js` | **Fix:** API routes were mounted twice; added back the `req.body = {}` fix for requests without a body |
| `db/schema.sql` | **Fix:** the `review_note` column was misplaced, so a fresh install (`psql -f db/schema.sql`) failed |

No new npm packages (it uses Node's built-in `fetch` and test runner). No database changes needed on your laptop.

## Install
1. Stop the server. Commit first: `git add . && git commit -m "Before moderation"`
2. Extract this zip into your `Anontutor` folder, **replace** files when asked.
3. Add this line to your `.env` (the key comes from https://platform.openai.com/api-keys):
   ```
   OPENAI_API_KEY=sk-...your key...
   ```
   The moderation endpoint is free to use, but you need an OpenAI account. Without the key the app still works:
   contact-detail rules stay on, AI moderation is skipped (one warning in the terminal).
4. `npm run dev`

## Test
**Automated:** `npm test` → 11 tests, all should pass (no internet or key needed).

**In the app** (two windows: student + tutor in a chat):
| Send | Expected |
|---|---|
| `call me on 03 123 456` | red: phone numbers can't be shared |
| `my email is sara@gmail.com` | red: email addresses can't be shared |
| `add me on whatsapp` / `insta: @sara.k` | red: social media or messaging accounts can't be shared |
| `x = 1234567, is that right?` | sent normally |
| an insulting or threatening sentence (with your key in `.env`) | red: blocked … (harassment) |
| any message with a wrong key in `.env` | sent normally + terminal shows `Moderation check skipped (fail open)` |

Also try a phone number in a **new request description** and an Instagram handle in a **library title**: both are refused with the same messages, and the uploaded file is deleted.
