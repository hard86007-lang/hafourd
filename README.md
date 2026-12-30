# HAFOURD | هافورد

Professional Connect Four web/PWA game: public online play, private rooms by link/code, local two-player, computer opponent, named knockout tournaments for 4/8/16/32/64 players, permanent accounts, +3 points per win, global ranking, profile photos or first-letter avatars, Arabic (fusha) and English, evening navy / morning cream themes, pixel video-game lettering inside the game, synthesized sounds, vibration, chat/emotes, spectating, friends, block/report, achievements, reconnect and weak-network indicators.

The 5-second intro is code-drawn on a clean navy background with no rings/circles: the play mark appears, **HARD** settles, **FOU** bursts from its middle to form **HAFOURD**, then the play mark grows and opens directly onto the real internal game screen. No board image is shown inside the intro.

## Run

Requires Node.js 22+ (uses built-in `node:sqlite`, no npm dependencies).

```bash
npm test
npm start
# http://localhost:3000
```

## Configuration

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port (default 3000) |
| `DATABASE_PATH` | SQLite database path (default `data/hafourd.db`) |
| `PUBLIC_URL` | Public origin, used for Google OAuth redirect |
| `GOOGLE_CLIENT_ID` | Google OAuth client id |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |

Guest and email/password accounts work without extra configuration. Google sign-in activates only after the two Google variables are set and the redirect URI `PUBLIC_URL/auth/google/callback` is registered in Google Cloud. Guest accounts can be linked later from the profile by adding email + password, keeping points and history.

## Publish free

- **Render**: `render.yaml` is included (free web service). Note: free Render disk is ephemeral, so set `DATABASE_PATH` to a persistent disk path on a paid instance, or use a host with a volume, for permanent production data.
- **Railway**: `Procfile` is included; attach a volume and set `DATABASE_PATH` to a path on that volume.
- Any Node 22 host works: `npm start`, expose `PORT`, persist `DATABASE_PATH`.

## Architecture

- `server.js` — authoritative game server (all moves, timers, wins, points and tournament advancement are decided server-side), SQLite database, SSE realtime, scrypt password hashing, Google OAuth.
- `lib/game.js` — board rules and tournament draw logic.
- `public/` — PWA frontend (manifest + service worker), code-drawn logo/icons, synthesized WebAudio sounds.
- `test/` — unit tests plus an API integration test (accounts, queue match, anti-cheat turn check, +3 points, 4-player tournament auto-start).

Online rooms live in server memory; accounts, points, history, tournaments and social data persist in SQLite. Run a single server instance (or add sticky sessions / a shared store before scaling horizontally).
