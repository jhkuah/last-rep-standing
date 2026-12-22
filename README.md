# Last Rep Standing

A weekly boss fight powered by your own [Hevy](https://hevy.com) workouts, made for the Hevy Labs competition.

Every Monday a gym guy turns up, picked from how you train. No legs for a while? Meet the Leg Day Dodger. Every set you log in Hevy hits him, his weak spot counts double, and his armour halves your damage until you train what he is counting on you to avoid. Beat him before Sunday ends and you keep a piece of his outfit. Next week's boss then walks in at once, and workouts before Monday give you a head start on him.

One of his gym buddies is always there too. A buddy takes about one normal workout, so nearly every session beats someone.

Your wins take you through seven gyms, from a garage to the arena. Each has its own room, its own crowd and, after the garage, an owner to beat before you move on. Once a week a gym buddy dares you to do something you rarely do, such as two days off in a row or a warm-up before every heavy lift. Dares never ask for more weight, more days or more sets than usual.

This is an independent project that uses the Hevy API. It is not made, run or endorsed by Hevy.

## Try it

Open `/demo` on the site. It needs no account: pick what a made-up lifter does each day and watch the boss.

To play with your own workouts, choose "Connect with Hevy". While Hevy allows the app only a few accounts, connecting asks for an invite code. The game then replays your last four weeks and shows this week's boss.

## What it does with your data

- It asks Hevy for two permissions, `read-workout` and `read-exercise`, and cannot change anything there.
- It keeps 16 weeks of workouts, without notes or descriptions. Access keys are encrypted.
- "Disconnect" in Settings deletes everything at once.
- It has no ads, analytics or AI, and never compares lifters.

## Run it on your computer

You need Node 24.15 or newer.

```bash
npm ci
cp .env.example .env
npm run dev
```

Fill in `.env` before the last step. Create an OAuth app at [developers.hevy.com](https://developers.hevy.com) with both permissions above and the callback address `http://localhost:3000/oauth/callback`. Without `DATABASE_URL`, data goes to a local database in `.data`.

| Setting | What it is |
|---|---|
| `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET` | From your Hevy OAuth app. The secret also checks Hevy's webhook signatures. |
| `SESSION_PASSWORD` | 32 or more random characters, for the sign-in cookie |
| `TOKEN_KEY` | 32 random bytes in base64, to encrypt Hevy's access keys. Changing it disconnects everyone. |
| `DATABASE_URL` | A Postgres address. Required on a public address. |
| `PUBLIC_URL` | The site's own address, https unless it is localhost |
| `PUBLIC_CONTACT` | The email address on the privacy page |
| `INVITE_CODE` | While set, connecting needs this code |

`node scripts/check-hevy.mjs` asks the real Hevy a few things its documentation leaves open. It only reads, and prints no workouts or keys.

## Tests

```bash
npm test
npm run typecheck
npm run e2e
```

The browser tests use an installed Google Chrome and a stand-in for Hevy, so they never touch a real account. To run the server tests on a real Postgres, set `TEST_DATABASE_URL` to an empty, temporary server. Never use the live one.

## How it is built

- `shared/game`: the rules. Damage is always worked out again from the workouts, never added up, so edits, deletions and repeated messages cannot spoil a fight.
- `shared/art`: the parts library that draws every boss and fighter, 64 by 64 pixels.
- `server`: Hevy sign-in, webhook, syncing and storage.
- `app`: the pages, made with Nuxt.
- `boss-fight-design.md`: the design, and why it works this way.

## Put it online

It runs on Railway as one web service and one Postgres. Railway no longer reads `railway.json` for new projects, so these are set on the service:

| Option | Value |
|---|---|
| Build command | `npm run build` |
| Start command | `npm start` |
| Health check | `/api/health` |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `PORT` | `8080`, the same as the domain's port |
| `RAILPACK_NODE_VERSION` | `24.24.0` |

The other settings are in the table above. Keep one copy of the service running and never let it sleep, because it checks for due syncs every minute. In the Hevy OAuth app, the callback address is `https://<site>/oauth/callback` and the webhook is `https://<site>/api/hevy/webhook`.

Railway follows the `main` branch on GitHub: every push to `main` goes live. Work on another branch and run all tests before merging.
