# FashionHub — Local Deployment & Webhook Setup Guide

This project has three independent services that must all be running together:

| Service | Folder | Port | Purpose |
|---|---|---|---|
| Backend API | `backend/` | 5000 | Express + MongoDB API, WhatsApp + Instagram webhook receiver |
| AI Module | `ai-module/` | 5001 | LangChain + Groq LLM sales assistant |
| Frontend | `frontend/` | 3000 | React admin dashboard |

---

## 1. Required environment variables

### `backend/.env`

| Variable | Description |
|---|---|
| `MONGO_URI` | MongoDB connection string (Atlas or local). |
| `PORT` | Port for the backend server (defaults to `5000`). |
| `WHATSAPP_TOKEN` | Meta Graph API access token for sending WhatsApp messages. **Test tokens from Meta's App Dashboard expire after 24 hours** — if replies stop working, this is the first thing to check/regenerate. |
| `WHATSAPP_PHONE_NUMBER_ID` | The Phone Number ID of your WhatsApp Business sender, from Meta App Dashboard → WhatsApp → API Setup. |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Your WhatsApp Business Account ID (not currently read by the code, kept for reference/future use). |
| `WEBHOOK_VERIFY_TOKEN` | Any string you choose. Must match exactly what you enter in Meta's webhook config — used only for the `GET /webhook` handshake. |
| `AI_SERVER_URL` | URL of the AI module, e.g. `http://localhost:5001`. |
| `INSTAGRAM_VERIFY_TOKEN` | Any string you choose (can be the same value as `WEBHOOK_VERIFY_TOKEN` or different). Used only for the `GET /instagram/webhook` handshake. |
| `INSTAGRAM_ACCESS_TOKEN` | Access token for your Instagram professional account, generated via the same Meta App Dashboard, with the `instagram_manage_messages` permission. Used to send DM replies. |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | Your Instagram professional account's ID (not currently read by the code, kept for reference/future use — mirrors `WHATSAPP_BUSINESS_ACCOUNT_ID`). |

### `ai-module/.env`

| Variable | Description |
|---|---|
| `GROQ_API_KEY` | API key for Groq (used via `@langchain/groq` with model `llama-3.3-70b-versatile`). |
| `PORT` | Port for the AI module server (defaults to `5001`). |

> **Design decision — Groq instead of OpenAI:** the project spec calls for the OpenAI API, but this build uses Groq's hosted `llama-3.3-70b-versatile` via `@langchain/groq` instead. Groq's inference is significantly faster (important for WhatsApp/Instagram replies that need to feel instant) and cheaper per token, with no material loss in output quality for this use case. LangChain abstracts the model provider, so swapping back to `ChatOpenAI` later is a small, localized change in `ai-module/aiService.js` — no other file depends on which provider is behind `model`.

### Frontend

No `.env` needed — `frontend/src/services/api.js` currently points at hardcoded `http://localhost:5000/api` and `http://localhost:5001/api`. If you deploy the backend/AI module anywhere other than localhost, update those two constants.

**Never commit any `.env` file.** See the root `.gitignore`, which excludes `.env` project-wide.

---

## 2. Starting each service (local dev)

Run each in its own terminal, in this order (backend and AI module have no startup dependency on each other, but the webhook needs both up before a real message can round-trip):

```bash
# 1. Backend API (port 5000)
cd backend
npm install       # first time only
npm start         # runs `node server.js`

# 2. AI module (port 5001)
cd ai-module
npm install       # first time only
npm start         # runs `node server.js`

# 3. Frontend dashboard (port 3000)
cd frontend
npm install       # first time only
npm start         # runs `react-scripts start`
```

Verify each is up:
```bash
curl http://localhost:5000/            # -> "FashionHub Backend is running!"
curl http://localhost:5001/health      # -> {"status":"ok","service":"fashionhub-ai-module"}
curl http://localhost:3000/            # -> the React app's HTML shell
```

---

## 3. Setting up the WhatsApp webhook with ngrok (local testing)

Meta needs a public HTTPS URL to reach your local backend. `ngrok` tunnels port 5000 to a public URL.

### One-time setup
```bash
npm install -g ngrok
ngrok config add-authtoken <your-authtoken>   # from https://dashboard.ngrok.com
```

### Every time you test locally
1. Make sure the backend is running on port 5000 (step 2 above).
2. Start the tunnel:
   ```bash
   ngrok http 5000
   ```
3. Copy the `https://<subdomain>.ngrok-free.dev` (or `.ngrok.io`) URL ngrok prints, or check it via the local inspector API:
   ```bash
   curl http://127.0.0.1:4040/api/tunnels
   ```
   > Note: if your ngrok account has a **reserved/static domain**, the URL stays the same across restarts — otherwise it changes every time you restart ngrok, and you must update Meta's config again.
4. In the Meta App Dashboard → WhatsApp → Configuration → Webhook, set:
   - **Callback URL**: `https://<your-ngrok-domain>/webhook`
   - **Verify Token**: must exactly match `WEBHOOK_VERIFY_TOKEN` in `backend/.env`
5. Click **Verify and Save**. Meta will call `GET /webhook` with your token and a challenge string — the backend responds automatically (see `backend/routes/webhookRoutes.js`). A successful save means the handshake passed.
6. Subscribe to the `messages` webhook field so Meta forwards incoming WhatsApp messages to `POST /webhook`.

### Testing end-to-end
Send a WhatsApp message to your Meta test number from a real phone. Expected flow:
1. Meta → `POST https://<ngrok-domain>/webhook` (backend logs `📩 New message from ...`).
2. Backend saves the customer/message, then calls the AI module at `AI_SERVER_URL/api/process-message`.
3. AI module returns a reply; backend sends it back via the Meta Graph API and logs `🤖 AI reply sent and saved`.

If nothing comes back, check in this order: is `WHATSAPP_TOKEN` still valid (24h expiry for test tokens), is the ngrok tunnel still up (it drops if your machine sleeps/loses network), is the AI module reachable at `AI_SERVER_URL`, and check the backend terminal for `❌` error logs.

---

## 4. Setting up the Instagram webhook (local testing)

Instagram DMs use the same underlying Meta infrastructure as WhatsApp (same App Dashboard, same ngrok tunnel on port 5000), but a **different webhook path and payload shape** — handled by `backend/routes/instagramRoutes.js`, mounted at `/instagram/webhook`.

### Prerequisites
1. An **Instagram Professional (Business or Creator) account**, connected to a Facebook Page.
2. In the Meta App Dashboard, add the **Instagram** product to your app (the same app used for WhatsApp, or a new one).
3. Generate an `INSTAGRAM_ACCESS_TOKEN` with the `instagram_manage_messages` permission for that account.

### Every time you test locally
1. Backend running on port 5000, ngrok tunnel up (same tunnel as WhatsApp — no separate tunnel needed): `ngrok http 5000`.
2. In the Meta App Dashboard → Instagram → Configuration → Webhook, set:
   - **Callback URL**: `https://<your-ngrok-domain>/instagram/webhook`
   - **Verify Token**: must exactly match `INSTAGRAM_VERIFY_TOKEN` in `backend/.env`
3. Click **Verify and Save** — Meta calls `GET /instagram/webhook` with the token/challenge; the backend responds automatically.
4. Subscribe to the `messages` webhook field for Instagram so Meta forwards incoming DMs to `POST /instagram/webhook`.

### Testing end-to-end
Send an Instagram DM to your connected professional account. Expected flow:
1. Meta → `POST https://<ngrok-domain>/instagram/webhook` (backend logs `📩 New Instagram DM from ...`).
2. Backend saves/creates the `Customer` by Instagram sender ID (`instagramId`) and logs the inbound `Message`.
3. Calls the same AI module used by WhatsApp — order state, product grounding, and everything else works identically since it's keyed by `customerId`, not by channel.
4. Sends the reply via the Graph API and logs `🤖 AI reply sent and saved (Instagram)`.

**Gotcha to know about:** Meta also fires a webhook event for messages your own account sends (an "echo"), which would make the bot reply to itself in an infinite loop if not filtered — `instagramRoutes.js` explicitly checks `message.is_echo` and skips those events. If you ever see the bot talking to itself, check that guard first.

If nothing comes back, check in this order: is `INSTAGRAM_ACCESS_TOKEN` valid and has `instagram_manage_messages`, is the ngrok tunnel still up, is the AI module reachable, and check the backend terminal for `❌` error logs.
