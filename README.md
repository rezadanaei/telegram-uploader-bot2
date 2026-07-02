# Cloudflare Workers Telegram Movie Bot

Serverless Telegram bot for movie and series distribution on Cloudflare Workers.
It uses Telegram webhooks plus Cloudflare KV for roles, user records, sessions,
content records, and archived file mappings.

## Features

- Owner, Admin, Publisher, and Regular User roles.
- Persian/English language support with global `fa`, `en`, or user-choice mode.
- Wizard-based publishing state machine with `/cancel`.
- Poster, titles, year, audio options, genre/synopsis, IMDb, duration, and file upload steps.
- Automatic file size formatting.
- Automatic quality detection from `video.height` or document filename tokens.
- Manual quality fallback buttons.
- Hidden database channel archiving through `copyMessage`.
- Dynamic main-channel posts with deep-link download buttons.
- Force-join check before serving files in private chat.
- Series parent entries and episode publishing via `/new_series` and `/add_episode`.
- Broadcast flow for Owners and Admins.
- Owner/Admin configurable post template.

## Setup

1. Create a KV namespace:

   ```bash
   wrangler kv namespace create BOT_KV
   wrangler kv namespace create BOT_KV --preview
   ```

2. Put the generated ids into `wrangler.toml`.

3. Configure variables in `wrangler.toml`:

   - `OWNER_ID`
   - `MAIN_CHANNEL_ID`
   - `DB_CHANNEL_ID`
   - `BOT_USERNAME`
   - `MAIN_CHANNEL_URL`
   - `DEFAULT_LANGUAGE_MODE`

4. Store the Telegram bot token as a secret:

   ```bash
   wrangler secret put BOT_TOKEN
   ```

5. Deploy:

   ```bash
   npm install
   npm run deploy
   ```

6. Set the Telegram webhook:

   ```bash
   curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://<worker-url>"
   ```

## Commands

- `/start`
- `/help`
- `/cancel`
- `/upload`
- `/new_series`
- `/add_episode`
- `/broadcast`
- `/setlang fa|en|choice`
- `/settemplate <template>`
- `/addadmin <telegram_id>`
- `/removeadmin <telegram_id>`
- `/addpublisher <telegram_id>`
- `/removepublisher <telegram_id>`

## Template Tokens

The default template can be replaced by the Owner/Admin using `/settemplate`.
Supported tokens:

- `{title}`
- `{english_title}`
- `{title_line}`
- `{type}`
- `{type_label}`
- `{year}`
- `{audio}`
- `{genres}`
- `{description}`
- `{imdb}`
- `{duration}`
- `{season}`
- `{episode}`

Template text may contain Telegram HTML. User-provided token values are escaped.
