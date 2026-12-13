<div align="center">

<p align="center"><img src="docs/banner.png" alt="Toast" width="680"></p>

# 🍞 ¦ Toast

### High-Performance Discord Moderation Bot & Dashboard

*A precision-engineered Discord moderation system built for control, visibility, and real-time server management.*

---

![Node.js](https://img.shields.io/badge/Node.js-LTS-339933?style=for-the-badge\&logo=nodedotjs\&logoColor=white)
![Discord.js](https://img.shields.io/badge/Discord.js-v14-5865F2?style=for-the-badge\&logo=discord\&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?style=for-the-badge\&logo=docker\&logoColor=white)
![SQLite](https://img.shields.io/badge/Storage-SQLite-003B57?style=for-the-badge\&logo=sqlite\&logoColor=white)

</div>

---

## ✦ Dashboard Screenshots

Shown with made-up sample data.

### Login

![Login](docs/screenshots/login.png)

### Server picker

![Server picker](docs/screenshots/servers.png)

### Overview

![Overview](docs/screenshots/overview.png)

### Case log

![Case log](docs/screenshots/cases.png)

### Warnings

![Warnings](docs/screenshots/warnings.png)

### Server logs

![Server logs](docs/screenshots/logs.png)

### Statistics

![Statistics](docs/screenshots/stats.png)

### Auto moderation

![Auto moderation](docs/screenshots/automod.png)

---

## ✦ Features

* **⚔️ Moderation Commands** — Execute `ban`, `kick`, `timeout`, `warn`, `unmute`, and `clearwarnings` via modern slash commands
* **🛡️ Auto Moderation** — Advanced automated moderation with multiple filters:

  * **Banned Words** — Filter profanity with contains, exact, or regex match types
  * **Spam Protection** — Rate limiting with configurable message limits and time windows
  * **Link Filter** — Block Discord invites and external URLs with domain whitelisting
  * **Caps Lock Filter** — Detect excessive capitalization with threshold settings
  * **Mention Spam** — Limit user/role mentions per message
  * **Anti-Raid Detection** — Detect sudden member join spikes with automatic countermeasures
  * **Warning Escalation** — Automatic punishment escalation (3 warns → mute, 5 warns → ban)
* **📋 Advanced Logging** — Records every moderation action with full moderator + user details
* **⚠️ Warning System** — Tracks warnings and complete moderation history per user
* **📁 Case Logs** — Structured logs for accountability and audits
* **📝 Message Logs** — Tracks deletions, edits, joins, and leaves in real time
* **🚩 Risk Detection** — Flags newly created accounts for potential threats
* **💾 Persistent Storage** — Data survives restarts
* **⚡ Lightweight System** — Built-in SQLite storage, no database server required

---

## ✦ Dashboard System

* **🌐 Web Control Panel** — Manage your server remotely with a cozy pixel-art interface
* **📊 Logs & Cases Viewer** — Clean interface for logs, cases, and user history
* **🛡️ Auto Moderation Panel** — Configure all automod filters with toggles, sliders, and word management
* **⚙️ Configurable Settings** — Adjust moderation settings without touching code
* **📡 Real-Time Monitoring** — Live server activity tracking with uptime counter
* **📈 Statistics & Analytics** — Visual charts and metrics for moderation activity
* **🎨 Premium UI** — Warm pixel-art design with a bread-slice mascot

---

## ✦ Run with Docker (localhost only)

Toast runs **only in Docker**, and the dashboard is reachable **only from the machine
running it**, at http://localhost:3000. The container's port is published on `127.0.0.1`,
so nothing on your network or the internet can reach it. Running `node index.js` directly
is blocked on purpose.

### Requirements

* [Docker](https://docs.docker.com/get-docker/) with Docker Compose v2 (`docker compose`)
* A Discord account

### 1. Create the Discord application

At https://discord.com/developers/applications create an application, then:

| Page | Do this |
| --- | --- |
| General Information | Copy the **Application ID** (`CLIENT_ID`) |
| Bot | Reset and copy the **token** (`DISCORD_TOKEN`) |
| Bot | Turn on **Server Members Intent** and **Message Content Intent** |
| OAuth2 | Copy the **Client Secret** (`CLIENT_SECRET`) |
| OAuth2 → Redirects | Add `http://localhost:3000/auth/callback` |

### 2. Configure and start

```bash
git clone https://github.com/Takumi-Labs-Dev/Toast-Bot.git
cd Toast-Bot
cp .env.example .env      # then fill in DISCORD_TOKEN, CLIENT_ID and CLIENT_SECRET
docker compose up -d --build
docker compose logs -f toast
```

Slash commands register themselves at startup. Stop with `docker compose down`
(data is kept) and restart with `docker compose up -d`.

### 3. Open the dashboard and add the bot

Go to http://localhost:3000, log in with Discord, and press **Add Toast to a Server**.
You only see servers where you have **Manage Server**.

In each server, drag the **Toast role above** the roles it needs to moderate, then run
`/link-log-channel`.

### Changing the port

Set `DASHBOARD_PORT=8080` in `.env`, add `http://localhost:8080/auth/callback` to the Discord
OAuth2 redirects, then run `docker compose up -d --build`. It stays bound to `127.0.0.1`.

### Troubleshooting

* **`Missing DISCORD_TOKEN...`** — `.env` is missing or incomplete.
* **Login redirect error** — the redirect in the Developer Portal must exactly match
  `http://localhost:<port>/auth/callback`.
* **Port already in use** — change `DASHBOARD_PORT`.
* **`Toast only runs in Docker`** — start it with `docker compose up -d --build`, not `node`.

### Look and art

The dashboard uses an original pixel-art theme. `python3 tools/make_art.py` redraws every sprite.
For the bot's profile picture, upload `dashboard/public/assets/discord-avatar.png` on the portal's **Bot** page.

### Growing

* At 100 servers Discord requires bot verification (Developer Portal) to join more.
* Above 10,000 users the two intents need
  [Discord's approval](https://docs.discord.com/developers/gateway/getting-started-with-privileged-intent-review).
* At 2,500 servers Discord requires sharding, which this bot does not do yet.
* You hold other servers' moderation records and deleted or edited message text, so publish a privacy policy.

### Backup, update, and old data

```bash
# Back up
docker compose stop toast
docker compose cp toast:/app/data ./backup
docker compose start toast

# Update after changing the code
docker compose up -d --build
```

To bring over `cases.json`, `warnings.json`, `config.json` and `logs.json` from version 1,
put them in a folder named `import`, then (before the bot has recorded anything new):

```bash
docker compose cp ./import toast:/app/data/
docker compose restart toast
```

`docker compose down -v` deletes all data.

---

## ✦ Bot Commands

| Command             | Description                         |
| ------------------- | ----------------------------------- |
| `/ban`              | Ban a user from the server          |
| `/kick`             | Kick a user                         |
| `/mute`             | Temporarily mute a user (timeout)   |
| `/unmute`           | Remove timeout from a user          |
| `/warn`             | Issue a warning                     |
| `/clearwarnings`    | Clear all warnings for a user       |
| `/warnings`         | View a user's warning history       |
| `/case`             | View moderation case details        |
| `/link-log-channel` | Set the channel for moderation logs |

---

## ✦ How It Works

### Manual Moderation

Moderator executes command
↓
Toast processes action
↓
User affected (ban/kick/etc.)
↓
Action logged with full details
↓
Dashboard updates in real-time

### Auto Moderation

User sends message
↓
Toast runs message through enabled filters
↓
Filter detects violation (spam, banned words, etc.)
↓
Configured actions executed (delete, warn, mute, etc.)
↓
Action logged with automod details
↓
Dashboard updates in real-time

---

## ✦ System Highlights

| Feature              | Description                         |
| -------------------- | ----------------------------------- |
| Precision Moderation | Fast and reliable command execution |
| Full Visibility      | Every action tracked and viewable   |
| Per-Server Isolation | Each server sees only its own data  |
| Real-Time Insight    | Instant logging + dashboard updates |

---

## ✦ Version

**Current Version:** `2.0.0`

---

## ✦ License

Private — All rights reserved © Takumi Labs

</div>
