# JESUS CRASH V2

Multi-user WhatsApp bot platform: a Base44 dashboard (auth, database, coins, commands, menu editor, admin console) plus a persistent Node.js service that owns the real WhatsApp sessions through Baileys.

## Repository layout

- Base44 app (dashboard, server functions, entities, auth) lives in the Base44 project.
- `whatsapp-backend/` — the always-on Node.js service: pairing codes, per-user sessions, auto-reconnect, command handling.

## 1. Publish the Base44 app

Publish from the editor. Copy the published URL — the backend needs it as `BASE44_APP_URL`.

## 2. Deploy `whatsapp-backend`

Requires Node.js 20.9+ and an always-on host (Render, Railway, Fly.io or a VPS). Serverless functions cannot hold WhatsApp sessions.

```bash
cd whatsapp-backend
npm install
npm start
```

Environment variables:

| Variable | Purpose |
| --- | --- |
| `PORT` | Listen port (default 8080) |
| `BASE44_APP_URL` | Published app URL, e.g. https://your-app.base44.app |
| `WHATSAPP_BACKEND_KEY` | Long random shared secret, identical on both sides |
| `SESSIONS_DIR` | Where Baileys auth files are stored (mount a persistent volume) |
| `PAIRING_TTL_MINUTES` | Pairing code lifetime (default 20) |

Never commit `.env` or `sessions/` — both are git-ignored.

## 3. Add the matching values in the Base44 app

Dashboard > Secrets:

- `WHATSAPP_BACKEND_URL` — public URL of the deployed service
- `WHATSAPP_BACKEND_KEY` — the same secret as above

Pairing stays disabled until both exist.

## 4. How the two sides talk

- App to service: `/sessions/pair`, `/sessions/:ref`, `/sessions/:ref/reconnect`, `/sessions/:ref/disconnect` — every call sends `x-api-key`.
- Service to app: `POST /api/public-routes/whatsapp/sync` with `action` = `config` | `execution` | `event`, authorised by the same key.
- The service never touches the database directly; the app owns all data.

## 5. Built-in commands

`.menu` `.alive` `.ping` `.owner` `.info` `.time` `.sticker` `.photo` `.help` plus each user's custom commands. The `.menu` reply is generated from the menu published in the dashboard.

## Publishing files to this repository

Admin Console > GitHub tab commits files straight into `Dah-Glow/JESUS-CRASH` using the connected GitHub account.
