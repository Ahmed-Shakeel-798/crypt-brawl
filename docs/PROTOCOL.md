# Crypt Brawl — Client/Server Protocol

Real-time messages between the web app and the game server, over Socket.IO.
The source of truth is [`packages/shared/src/protocol.ts`](../packages/shared/src/protocol.ts)
(event names, Zod schemas and TypeScript types). Protocol version: **2**.

## Connecting

1. The client connects; the server sends `server:hello` with `protocolVersion`.
   A client with a different version should ask the user to refresh.
2. The client either creates a guest session or resumes one:
   - `session:create { displayName }` → `{ session: { playerId, displayName }, token }`.
     Store `token` (e.g. in `localStorage`); it is the only way back into this identity.
   - `session:resume { token }` → `{ session, roomCode }`. `roomCode` is the room the player
     is still in, or `null`.
3. After either, the server sends `room:state` (and `game:state` if a match is running).

A player may have several tabs open; they count as connected while any tab is.

## Commands (client → server)

Every command is sent with an acknowledgement callback and gets back either
`{ ok: true, ... }` or `{ ok: false, error: { code, message } }`. Payloads with unknown
fields are rejected (`BAD_REQUEST`). Commands other than `session:*` need a session
(`NO_SESSION`).

| Command              | Payload                           | Result         | Who / when                              |
| -------------------- | --------------------------------- | -------------- | --------------------------------------- |
| `session:create`     | `{ displayName }` (1–20 chars)    | session, token | anyone                                  |
| `session:resume`     | `{ token }`                       | session, room  | anyone                                  |
| `room:create`        | `{}`                              | `{ roomCode }` | leaves any current room first           |
| `room:join`          | `{ roomCode }` (case-insensitive) | `{ roomCode }` | room in lobby, fewer than 4 players     |
| `room:leave`         | `{}`                              | —              | in a match this is a forfeit            |
| `lobby:pick-hero`    | `{ heroId \| null }`              | —              | lobby; heroes are unique; clears ready  |
| `lobby:ready`        | `{ ready }`                       | —              | lobby; needs a hero                     |
| `game:start`         | `{}`                              | —              | host; 2–4 players, all ready, connected |
| `game:play`          | `{ cardUid, choices? }`           | —              | the active player (see GAME_RULES §10)  |
| `room:back-to-lobby` | `{}`                              | —              | host, after the match ends              |

`choices` fields: `target`, `hitTargets`, `guardUid`, `discardUids`, `recoverUid`. Which
ones a card needs comes from `cardNeeds(card)` in the engine.

## Server events (server → client)

| Event          | Payload                   | Sent to                                 |
| -------------- | ------------------------- | --------------------------------------- |
| `server:hello` | `{ protocolVersion }`     | each new connection                     |
| `room:state`   | `RoomView` or `null`      | everyone in the room, after any change  |
| `game:events`  | `{ events: GameEvent[] }` | everyone in the room, after each action |
| `game:state`   | `GameView`                | each player separately (their own view) |

For one action the order is `room:state`, then `game:events`, then `game:state`. Use
the events for animations and the action log; treat `game:state` as the truth.

`GameView` contains your own hand and only counts for everyone else's hand and draw pile.
The random seed and draw-pile order never leave the server.

## Error codes

| Code                                                                                                       | Meaning                                        |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `BAD_REQUEST`                                                                                              | Payload failed validation                      |
| `RATE_LIMITED`                                                                                             | Too many commands (default 10/s, bursts of 20) |
| `NO_SESSION`, `SESSION_NOT_FOUND`                                                                          | Create or resume a session                     |
| `ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_IN_PROGRESS`                                                          | Can't join that room                           |
| `NOT_IN_ROOM`, `NOT_HOST`, `WRONG_PHASE`                                                                   | Command not allowed right now                  |
| `HERO_TAKEN`, `NO_HERO`, `NOT_READY`                                                                       | Lobby rules                                    |
| `NOT_YOUR_TURN`, `CARD_NOT_IN_HAND`, `INVALID_CHOICE`, `PLAYER_KNOCKED_OUT`, `GAME_OVER`, `UNKNOWN_PLAYER` | From the rules engine                          |
| `SERVER_ERROR`                                                                                             | Unexpected failure (logged on the server)      |

## Health check

`GET /health` returns `{ status, protocolVersion, uptimeSeconds, database }`, where `database` is
`ok`, `disabled` (no `DATABASE_URL`) or `error`.

## Disconnects

- **In a lobby:** a player whose last tab closes keeps their seat for 60 s, then is removed.
- **In a match:** they have 60 s to come back (R-9.3) before forfeiting. Other players see
  `connected: false` on their seat meanwhile.
- Reconnecting with `session:resume` cancels the timer and resends the current state.
- Rooms with nobody connected for 10 minutes are deleted; unused sessions after 24 hours.
