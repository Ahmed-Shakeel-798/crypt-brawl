# Crypt Brawl — Deploying (Render + Neon, free)

One **Render** web service runs the game: a Docker image with the game server, which also
serves the web app. **Neon** provides the PostgreSQL database for the match log and
sessions. Both have free plans without a credit card; sign up to both with "Sign in with
GitHub".

```
Players' browsers ──HTTPS / WebSocket──▶ Render: crypt-brawl (Docker)
                                               │
                                               ▼
                                      Neon: PostgreSQL
```

## 1. Create the database (Neon)

1. Sign in at [neon.com](https://neon.com) with GitHub.
2. Create a project:
   - **Name:** `crypt-brawl`
   - **Region:** close to your players, and the same area as the Render region in step 2.
     This project uses **AWS US East 1 (N. Virginia)** on Neon and **`virginia`** on Render
     (`render.yaml`). If you move one, move the other.
3. Open **Connect** on the project dashboard and copy the **connection string**. It looks
   like `postgresql://user:password@ep-….neon.tech/neondb?sslmode=require&channel_binding=require`.
   Either the direct or the pooled string works.

The connection string contains the password. Paste it only into Render (step 2); don't put
it in the repository or in chat. The server creates its tables itself on first start.

## 2. Create the service (Render)

1. Sign in at [render.com](https://render.com) with GitHub and allow Render to see the
   `crypt-brawl` repository.
2. **New → Blueprint**, pick `crypt-brawl`. Render reads [`render.yaml`](../render.yaml):
   one free web service, built from the `Dockerfile`, health check on `/health`.
3. When asked for **`DATABASE_URL`**, paste the Neon connection string.
4. Create it. The first build takes a few minutes; you can follow it under **Logs**.

If Blueprints aren't offered, create it by hand instead: **New → Web Service**, choose the
repository, **Language: Docker**, **Instance type: Free**, region as above, **Health Check
Path** `/health`, and add the environment variable `DATABASE_URL`.

## 3. Check it

- Open `https://<your-service>.onrender.com/health`. You should see `"database":"ok"`.
- Open `https://<your-service>.onrender.com`, enter a name, create a room, and open the
  invite link in a private window to play against yourself.

Share the address with friends: that's the game.

## Updates

Every push to `main` deploys automatically once CI has passed (`autoDeployTrigger:
checksPass`). Matches in progress during a deploy are written to the database, rebuilt
when the new version starts, and players reconnect on their own.

## What to expect on the free plans

|                         | Behaviour                                   | Effect on players                                                                   |
| ----------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------- |
| Render free web service | Sleeps after 15 minutes without traffic     | The first visit after a quiet spell waits about a minute while it wakes up          |
|                         | 750 free hours a month                      | Enough for one service running all month                                            |
|                         | Sleeping or redeploying restarts the server | Matches in progress are restored from the database; players reconnect automatically |
| Neon free database      | Pauses after 5 minutes idle                 | First query after a pause takes a moment; the server allows 15 s for it             |
|                         | 1 GB storage                                | A match takes roughly 50 KB, so about 20,000 matches                                |

For an always-on server, a paid Render instance removes the sleeping.

## Looking at matches

Replay any recorded match from your own computer with the Neon connection string:

```bash
DATABASE_URL='<neon connection string>' pnpm --filter @crypt-brawl/server replay --latest
```

See [`MATCH_LOG.md`](MATCH_LOG.md) for exporting matches and using them as tests.

## Troubleshooting

| Symptom                               | Check                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------- |
| `/health` shows `"database":"error"`  | `DATABASE_URL` in Render → Environment; the Neon project isn't deleted             |
| Deploy fails while starting           | Render → Logs. With a wrong `DATABASE_URL` the server stops at start-up on purpose |
| Page loads but says "Connection lost" | Render → Logs for errors; wait a minute if the service was asleep                  |
| Slow moves                            | Render and Neon regions far apart (both should be in the same area)                |

## Running the image yourself

```bash
docker build -t crypt-brawl .
docker run -p 3001:3001 -e DATABASE_URL='<connection string>' crypt-brawl
```

Then open http://localhost:3001. CI builds this image on every push and checks it starts,
serves the web app, accepts connections and shuts down cleanly.
