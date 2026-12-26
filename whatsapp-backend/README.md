# JESUS-CRASH-V2 WhatsApp backend

Persistent Node.js (ES Modules) service that owns every Baileys connection. The
dashboard never talks to WhatsApp directly — it calls this service server-to-server
with a shared secret.

## What it does

- **QR authentication** — real Baileys QR payload rendered to a PNG data URL.
- **Pairing-code authentication** — validated international number, real 8-character code.
- **Session registry** — status, health, reconnect and logout handling per session.
- **Command engine** — registered commands plus 32 additional utility, social, game, and automation commands.
- **Message recovery** — bounded in-memory message cache wired to Baileys `getMessage` for delivery retries; plaintext messages are not written to disk.
- **Automatic reactions** — varied emoji reactions for incoming direct and group messages, enabled by default and configurable per session.
- **Anti-call** — incoming audio/video call offers are automatically rejected by default; the owner can switch this off.
- **Phone-typed commands** — recent commands sent from the linked phone are processed from append events without replaying old synced messages.
- **Encrypted backups** — optional AES-256-GCM snapshots of session credentials (never public links).

## Deploy on Render

1. Create a **Web Service** from this folder (`whatsapp-backend`).
   - Build command: `npm install`
   - Start command: `npm start`
2. Add a **persistent disk** mounted at `/var/data` (1 GB is plenty).
3. Environment:
   - `KNIGHTFLOW_SECRET` — long random string (must match the dashboard secret)
   - `SESSION_DIR=/var/data/sessions`
   - `BACKUP_DIR=/var/data/backups`
   - `BACKUP_KEY` — optional, 32+ characters, enables encrypted backups
4. Deploy, then copy the public URL into the dashboard's `WHATSAPP_BACKEND_URL` secret
   and the same `KNIGHTFLOW_SECRET` into `WHATSAPP_BACKEND_SECRET`.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Redirect to service health |
| GET | `/health` | Uptime, version, session counts |
| POST | `/api/pair` | Start a pairing-code flow |
| POST | `/api/qr` | Start a QR flow |
| GET | `/api/sessions` | List sessions |
| GET | `/api/sessions/:key/status` | Poll status (qr, code, state) |
| POST | `/api/sessions/:key/refresh` | New QR / new code |
| POST | `/api/sessions/:key/reconnect` | Recreate the socket |
| POST | `/api/sessions/:key/disconnect` | Close without logging out |
| DELETE | `/api/sessions/:key` | Close and delete credentials |
| POST | `/api/config/sync` | Receive the published menu + command catalogue |
| GET | `/api/stats` | Counters for the admin console |
| GET | `/api/logs` | Ring buffer of the last 200 log lines |

Every route except `/health` requires the `x-knightflow-secret` header.

## WhatsApp automation commands

- `.autoreact on|off|status` — toggle reactions everywhere.
- `.autoreact dm on|off` and `.autoreact group on|off` — control each chat type.
- `.anticall on|off|status` — control automatic call rejection.
- `.react ❤️` / `.unreact` — react to or remove a reaction from a replied-to message.
- `.menu` — sends the full catalogue first; optional menu image failure falls back to text.

The 32 added commands also include truth/dare, social reactions, playful compatibility, text formatting, binary/Base64/URL tools, SHA-256, UUID, password generation, and JSON validation. The `.password` command is intentionally blocked in groups.

## Notes

- Session credentials stay in `SESSION_DIR`. They are never returned by an endpoint,
  never emailed and never posted into a chat.
- A session directory is **never** deleted before pairing; existing credentials are reused.
- Status 515 (restart required) and 401 (logged out) are handled separately: 515 reconnects,
  401 marks the session as needing a fresh link.
