# FlyZenith Helpline Bot

Discord DM helpline (modmail) for FlyZenith.

## Member flow
1. Member DMs the bot -> **Almost Connected** (Yes / No buttons)
2. Yes -> **Choose One** dropdown: Human Resource, Operations, Public Relations, Other
3. Select -> **Ticket Created**; a private channel opens in the ticket category
4. Member's DMs are relayed to the channel; staff replies are relayed back

## Staff commands (prefix `.`, only the staff role)
| Command | What it does |
|---|---|
| `.claim` | Take the ticket; member gets the **Connected** embed with their username |
| `.reply <msg>` | Send to the member as **Zaayed, Customer Service Agent** (auto-claims if unclaimed; attachments are forwarded) |
| `.snippet <name>` / `.snippet send <name>` | Send a saved reply |
| `.snippet list` / `add <name> <text>` / `edit <name> <text>` / `delete <name>` | Manage snippets |
| `.hold` | Sends the **Please Hold..** embed |
| `.close [reason]` | Sends **Disconnected** + feedback link + star-rating dropdown, saves a transcript, posts it to the log channel, deletes the ticket channel |

Messages without a known `.command` stay internal (staff-only chat).
Snippet placeholders: `{user}` `{ticket}` `{agent}` `{brand}`

## Setup
1. **Discord Developer Portal** -> your app -> Bot:
   - Copy the token.
   - Turn on **Message Content Intent**.
2. Invite the bot with permissions: View Channels, Manage Channels, Send Messages, Embed Links, Attach Files, Read Message History, Add Reactions, Use External Emojis.
   Make sure it can see the ticket category and the log channel, and that it is in the server that owns the FZ_ emojis.
3. Put your feedback form link in `src/config.js` (`feedbackUrl`).

## Deploy on Railway
1. Push this folder to a GitHub repo (the `.env` file is git-ignored).
2. Railway -> New Project -> Deploy from GitHub repo.
3. **Variables:** `DISCORD_TOKEN=<your token>` and `DATA_DIR=/data`
4. **Volume:** add a Volume to the service and mount it at `/data`.
   Without it, Railway wipes the disk on every redeploy and snippets, open tickets and ratings are lost.
5. Deploy. Logs should show `FlyZenith helpline online as ...`. No port or domain is needed.

## Run locally
```
npm install
cp .env.example .env   # add DISCORD_TOKEN
npm start
```

## Config
All IDs, colors, emojis, departments and texts are in `src/config.js` and `src/embeds.js`.
