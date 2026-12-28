# AlgoQuant · Powered by Orbex

One app that serves three addresses:

| Address | What it shows |
|---|---|
| `algoquant-sy.com` | Redirects to the AI site |
| `ai.algoquant-sy.com` | AI & business services (agents, CRM/ERP/POS, websites, automations, contact) |
| `trading.algoquant-sy.com` | Trading (live markets, practice mode, Bot Vault, Orbex account, risk & FAQ) |
| `any-of-the-above/admin` | Admin panel for all sites |

The site picks what to show from the hostname, so all three domains point to the same container.

## Stack

- React + Vite + Tailwind + Framer Motion (frontend)
- Node + Hono (server and API)
- SQLite (database file in `/data`, keep it on a volume)
- OpenRouter for the Algo guide agent

## Motion

Everything is off with the system's reduced motion setting, and the admin has none of it.

- **Opening screen** (`index.html`, ended by `src/lib/intro.ts`): once per visit; leaves by itself after 5 seconds at most.
- **Between pages** (`src/components/PageTransition.tsx`): the candle curtain. Pages must read their address with `usePageLocation()` where the old page should stay until the curtain is closed. Back, redirects and the guided tour change the page at once.
- **Page names** (`src/lib/pageNames.ts`): the name typed on the curtain. Add a line there for every new page; without one it types "AlgoQuant".
- **Sounds** (`src/lib/sound.ts`): a quiet tick on hover, soft typing and a breath of air between pages. Nothing plays before the visitor's first click, and "Sounds on" in the footer turns them all off.
- **With the scroll**: `src/lib/reveal.ts` (sections and cards come up), `src/lib/scrollProgress.ts` (lines and words that follow the scroll).

## Run locally

```bash
npm install
cp .env.example .env   # set ADMIN_PASSWORD and OPENROUTER_API_KEY
npm run build && node --env-file=.env server/index.mjs
```

Open `http://localhost:3000/?site=ai`, `?site=trading` or `?site=hub` to switch sites on localhost.
For live editing: `npm run dev` and open `http://localhost:5173/?site=ai`.

## Deploy on Coolify (VPS)

1. **New Resource → Application → GitHub** and pick `ZIZO1608/algoquant-sy`, branch `main`.
2. **Build pack: Dockerfile.** Port: `3000`.
3. **Domains:** add all three, comma separated:
   `https://algoquant-sy.com,https://ai.algoquant-sy.com,https://trading.algoquant-sy.com`
4. **Environment variables:**
   - `ADMIN_PASSWORD` a strong password for `/admin`, **at least 16 characters** (shorter ones are refused in production)
   - `SESSION_SECRET` a long random string (`openssl rand -hex 32`). Without it admin login stays off in production.
   - `OPENROUTER_API_KEY` your OpenRouter key
   - `OPENROUTER_MODEL` e.g. `openai/gpt-4o-mini` (can also be changed from the admin)
   - `ROOT_DOMAIN` `algoquant-sy.com`
   - `SMTP_USER` `info@algoquant-sy.com` and `SMTP_PASS` its mailbox password. With these set, every quote request emails the team, and the client gets a confirmation ("we'll reply within 24–48 hours") when they leave an email. Without them, quotes are still saved; only the emails are off. `SMTP_HOST` and `SMTP_PORT` default to Hostinger (`smtp.hostinger.com`, `465`).
   - `TRUST_CLOUDFLARE` leave it unset unless the site sits behind Cloudflare's proxy (orange cloud). With `1` the server reads the visitor's address and country from Cloudflare's `CF-Connecting-IP` / `CF-IPCountry`; without Cloudflare anyone could send those headers to dodge the rate limits, so by default the server uses the address Coolify's proxy adds to `X-Forwarded-For`.
   - Optional, off-server backups (a gzipped database copy once a week to S3-compatible storage: Backblaze B2, Cloudflare R2, Wasabi or AWS): `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_ENDPOINT` (e.g. `https://s3.eu-central-003.backblazeb2.com` or `https://<account>.r2.cloudflarestorage.com`; leave empty for AWS), `BACKUP_S3_REGION` (default `auto`), `BACKUP_S3_PREFIX` (default `algoquant/`). Give the key write access to that bucket only. Without them, Settings shows "Backups are only on this server".
   - Optional: `EVENTS_KEEP_DAYS` (default `400`): visitor events (page views, clicks) older than this are deleted once a day. Leads and chats are kept. `BACKUP_KEEP_DAYS` (default `14`): daily snapshots kept on the server.
5. **Storage:** add a persistent volume mounted at `/data`. This keeps the database (bots, prices, leads, chats, stats) across deploys.
   The server runs as the unprivileged `node` user. On start, `scripts/start.sh` hands `/data` to that user (a volume from an older deploy belongs to root). If it can't, it logs `[start] /data is not writable for the node user` and runs as root like before. If you see that line, run `chown -R 1000:1000` on the volume's folder on the server once (Coolify → the app → Storages shows the path).
6. **DNS at your domain provider:** create `A` records pointing to the VPS IP for `@`, `ai` and `trading`. Coolify issues the SSL certificates.
7. Deploy, then open `https://algoquant-sy.com/admin`, sign in with the username `owner` and your `ADMIN_PASSWORD`, and add the Orbex referral link under **Settings & Orbex link**.

## Admin panel

Open `/admin` on any of the sites. On a phone it installs as its own app (“AQ Admin”).

- **Overview:** page views, visitors, leads, chats, Orbex clicks and practice trades, each compared with the previous period; traffic chart; conversion rates; latest leads; top pages, sites, referrers, countries, devices and languages
- **Leads:** a small CRM. Status (New → Contacted → Qualified → Won / Lost), private notes, search, filters, WhatsApp / email / call buttons, CSV export (opens in Excel with Arabic intact)
- **Algo chats:** search every conversation, read it, delete it
- **Site admins:** everyone signs in with a username and a password. The owner's username is `owner` until you change it, and works on both addresses. Under **Settings → Site admins** each site can get one admin of its own: the trading admin signs in only on `trading.<domain>/admin` (green look), the AI admin only on `ai.<domain>/admin` (violet look). They see only their site's pages, leads, chats, numbers and notifications. The server checks this on every request (`server/admins.mjs`); a new admin route is the owner's only until it is listed there.
- **Customers:** accounts on the trading site: search, block, make a new-password link, give a paid bot for a number of days and MetaTrader accounts, take it back
- **Bots:** upload the bot as files or as a whole folder, choose which files customers get, lock it to Orbex (see *Bot files and the lock*); cards with image preview (the Bot Vault filters by MT4/MT5 and by market, and marks bots added in the last 30 days as New), show/hide in one click, edit in a dialog, optional results (profit, win rate, drawdown)
- **AI services:** add new services to the AI site pages (shown with a "New" tag for 30 days)
- **Prices:** grouped by service type, with an unsaved-changes bar
- **Notifications:** phone alerts for you, the inbox, and push messages to visitors (see below)
- **Settings:** Orbex link, contact details, AI model and the daily limit for AI replies, database backup download, "Sign out of all devices"
- **Activity log:** sign-ins (including failed attempts) and every change made in the admin

### Trading site sections

Switched on and off under **Settings → Trading site sections**.

- **Opportunities** (`server/signals.mjs`): every hour the server checks 11 markets. When several indicator settings that made money in the yearly study agree, it publishes an entry, stop and target with the reasons, then follows how it ends. By default a new one waits for approval in the admin (you get an alert), and so does each new market text; **Settings** can switch either to publish by itself. You can also add your own.
- **Five checks before a signal shows** (`gate()` in `server/signals.mjs`): fresh data and an open market, enough past trades, money made in the older 9 months *and* the last 3 (out of sample), the spread counted, and money made in today's market state. A signal that fails one is held back, and the board on the Opportunities page says why ("wait", or "not enough data"). The page also splits day trading (1-hour chart) from longer trades (4-hour and daily).
- **Market states** (`server/regime.mjs`, page `/regimes`): every market and timeframe is sorted into rising, falling, sideways, very volatile or unclear by a plain rule (ADX, the 50 average, volatility against the last 250 bars), using only past bars. The yearly study records how each indicator did in each state.
- **Academy** (`/academy`, text in `src/content/academy.ts`): 24 short lessons in 5 units, Arabic and English, each with a quiz and one of four simulators (margin, pending orders, pips, candles). Progress stays in the visitor's browser.
- **Market view** (`server/brief.mjs`): a short text per market, twice a day, from real prices, the tested indicators and your notes. The server writes every number and direction itself; the AI (OpenRouter key) only adds a sentence or two from your notes, and a sentence with a number that isn't in the notes is dropped.
- **Developers & ideas** (`server/submissions.mjs`): visitors suggest bots and vote; developers send a bot, and each gets a private page. You test it, talk about the share, send the offer, sign the agreement and record sales. Offers stay off until the legal name and governing law are set under **Settings → Legal**. The legal texts (`server/agreement.mjs`, `src/content/legal.ts`) are drafts: **have a lawyer read them**.
- **Accounts** (`server/accounts.mjs`, page `/account`): email and password. Looking around is open; an account is needed only for bots, favourites and alerts. The terms must be scrolled to the end before they can be accepted, and the version, time and IP are kept. With SMTP set, a 6-digit code confirms the email and forgotten passwords get a link; without SMTP both are skipped, and the admin can make a password link under **Customers**. When the terms change, update `LEGAL_UPDATED` (`src/content/legal.ts`) and `TERMS_VERSION` (`server/submissions.mjs`) together: sign-up refuses a mismatch, and everyone is asked again.
- **My desk** (`server/profile.mjs`): favourites, alerts and messages, part of the account. Desks saved in a browser before accounts existed keep working and move into the account at sign-in. An alert can wait for up, down or both.
- **Best numbers** (`server/optimizer.mjs`, `server/optimize.mjs`): on each indicator, tries many values on real prices in a few seconds, or tests the numbers the visitor types, with an exit by signal, volatility, day, or stop loss and take profit. It searches the older part of the prices and shows the result on the newest part, which the search never saw. Past results; no accuracy is promised.
- **Bot files and the lock** (`server/botfiles.mjs`, `server/licence.mqh`): uploaded files are private and stored in `DATA_DIR/bots`. Free bots go to anyone with an account; the team gives paid ones under **Customers**. **The database backup doesn't include these files: keep a copy of them, or back up the whole `DATA_DIR`.**
  - A website can't lock a finished .ex4/.ex5 from outside. To lock a bot: switch on **Lock**, download its lock code, add the three lines it explains to the bot's source, compile in MetaEditor, try it on a demo account, upload the result. The bot then opens new trades only at the allowed brokers (Settings → *Brokers a locked bot runs at*, default Orbex) and only on the account number its customer added. It asks the site every 6 hours; one yes lasts a day, so a short outage doesn't stop it. Open trades are never touched.
  - The customer allows the site once in MetaTrader: Tools → Options → Expert Advisors → Allow WebRequest.
  - Never hand out the source code or the lock code: whoever has them can take the lock out. The website hides the source of a locked bot from customers.
- **Extra indicators** (`server/catalog.mjs`): indicators added by hand, from Orbex or your own.
- **Orbex live prices** (`server/orbex.mjs`, `mt5/AlgoQuantFeed.mq5`): off until `MT5_FEED_KEY` is set. An Expert Advisor in our own MetaTrader (a read-only login, in its own container on the VPS) sends gold, silver, forex, oil, index and crypto prices every second, the chart history of each market (M1 to D1) and MetaTrader's economic calendar. The Markets page draws its chart, currency heatmap and calendar from it (`server/chart.mjs`); nothing is loaded from TradingView. It also uploads years of history once, into `DATA_DIR/prices.db` (`server/history.mjs`, not in the backups: it is uploaded again when missing). The indicator tests, "Best numbers" and the opportunities use it, and Yahoo Finance for a market Orbex isn't sending. An opportunity remembers its price source and is judged only on that one. It only reads prices. If it stops, the board goes back to gold-api and Yahoo within about 20 seconds.
- **Accept on MetaTrader 5** (`server/mt5.mjs`, `mt5/AlgoQuantConnector.mq5`): **off by default**. The visitor runs our Expert Advisor in their own MetaTrader with a link key; no trading password ever reaches the site. Before switching it on: compile the file in MetaEditor, test it on a demo account, host the `.ex5` and paste its link in Settings.

### Research engine

`research/` is a separate Python service that studies indicators on Orbex prices and offers at most one approved model per
section, market and indicator. Setup, limits and commands: `research/README.md`. Approvals are in Admin > Research. The
visitors' page, `/research`, is off until you switch on Settings > Tested models. It is kept out of search engines
for now (`PRIVATE` in `src/seo/titles.ts`).

## Notifications

Built on standard Web Push, so no app store and no extra service.

**Alerts for you (new leads, new chats)**
1. On your phone open `https://ai.algoquant-sy.com/admin` and sign in.
   - **iPhone (iOS 16.4+):** in Safari tap Share → *Add to Home Screen*, then open **AQ Admin** from the Home Screen. iPhones only allow notifications from Home Screen apps.
   - **Android:** works straight from Chrome. Installing (menu → *Install app*) is optional.
2. Go to **Notifications → Enable alerts**, allow, then **Send test**.
3. Choose which alerts you want (new leads, new chats, leads waiting over a day). Every alert also lands in the bell in the admin.

**Leads waiting over a day.** If a lead is still marked *New* 24 hours after it came in, your phone gets one reminder for it (several are grouped into one alert). Nothing is sent between 11 pm and 8 am Damascus time; those wait for the morning. The Overview also shows how many leads are waiting.

**Push messages to visitors**
- Visitors turn notifications on from the bell in the site header (same iPhone rule: Home Screen app).
- In **Notifications → Send a push notification to visitors**, write the title and message in English and/or Arabic, choose the site and the page it opens, and send. Each visitor gets their language. Sent messages and delivery counts are listed underneath.

**Topics.** In the bell menu, visitors choose what they follow. Trading: *New bots*, *Bot results*, *Market moves*. AI: *New services*, *Prices & offers*. Unticking everything turns notifications off. Subscriptions made before topics existed follow everything.

**Ask first: drafts after a change.** When you save one of these, a "Tell your visitors?" window opens with the notification already written in English and Arabic. Edit it if you like, then **Send** or **Skip**. Nothing goes out unless you press Send.
- a new bot that shows on the site, or a hidden bot switched on → *New bots*
- new or changed bot results (profit %, win rate, max drawdown, period, under **Bots → Results**) → *Bot results*
- a price set or changed under **Prices** (clearing a price is not announced) → *Prices & offers*
- a new service under **AI services** → *New services*

Other edits (typos, images, order) never ask. The window warns you if that site already got a notification in the last 6 hours.

**Automatic: market move alerts.** Every 2 minutes the server reads the last hour of BTC, ETH and gold (PAXG) from Binance's public market data. When one moves past its level (defaults: BTC ±3%, ETH ±4%, gold ±1.5%), visitors who follow *Market moves* get an alert such as "📉 Gold down 1.6% in the last hour. Now at $2,684.20. Our Gold Scalper bot trades gold: see it in the Bot Vault. Not investment advice." The bot is mentioned only when a visible bot's Market field matches (XAUUSD/gold, BTC, ETH); otherwise the alert opens the live chart. Each market waits 6 hours before alerting again, with at most 3 alerts per 24 hours in total. Change all of this, or switch it off, under **Notifications → Market move alerts**. Set `MARKET_ALERTS=off` to disable the watcher on a server (e.g. a staging copy).

**Sent notifications** lists everything, marked *Manual*, *Approved* (a draft you sent) or *Automatic*, with how many devices got it and how many people opened it. The Overview has the same numbers for the latest five, plus subscribers per site and topic.

The keys that sign push messages (VAPID) are created on first start and kept in the database, so keep `/data` on a volume. To pin your own, set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (`npx web-push generate-vapid-keys`). Changing keys means everyone has to turn notifications on again.

## Instagram agent

Answers direct messages on Instagram through ManyChat, using the same OpenRouter key as Algo. Everything is under **Admin → Instagram**.

How a message travels: ManyChat's External Request → `POST /api/manychat/webhook` (saved, answered at once) → a short wait so several quick messages get one reply → `server/ig-brain.mjs` writes and checks the reply → a draft for you, or sent through `server/manychat.mjs`.

**Connect it once**
1. The site must be deployed on its https address, with an OpenRouter key (Settings → AI key) and a ManyChat plan that has External Request and the API.
2. ManyChat → Settings → API → generate a token. Paste it in **Instagram → Setup**; it is checked and stored encrypted.
3. In ManyChat, open the Instagram **Default Reply** (run every time) and add Action → **External Request**: `POST`, the address and the `X-AlgoQuant-Secret` header shown in Setup, Body → **Add Full Contact Data**. Remove any other text reply from that flow, then set it live.
4. Write your common questions and allowed prices in Setup, and test them under **Try it** (nothing is sent).
5. Send a message from another Instagram account. Setup shows when it arrived, and the draft shows up under Chats.
6. Stay on **Drafts** until the replies are good, then switch to **Automatic**.

**What it does by itself**
- Never sends an amount, percentage or link that isn't in your prices or facts, nor a promise of profit. Such a reply is rewritten once, then the chat goes to a person.
- Hands over to a person (alert + pause in that chat) for complaints, payments, negotiation, or when asked. The pause ends by itself (24 hours by default) or with **Resume**.
- Adds customers who give a phone number to **Leads**.
- OpenRouter trouble: tries again after 10 s, 1 min and 5 min, then alerts you. ManyChat timeouts are never sent twice; you get an alert to check the chat.
- The queue is in the database, so a deploy in the middle loses no message.

Replies typed in the Instagram app may not be visible to ManyChat or to this server, so press **Pause** on a chat before answering it there. Photos and voice notes can't be read; the agent asks for text.

Tests: `npm test`.

## Search engines and AI assistants

The app is built with JavaScript, but the server also writes each page as plain HTML, so search engines, AI assistants (ChatGPT, Claude, Perplexity) and link previews (WhatsApp, Facebook, X) can read it:

- Each page gets its own title, description, canonical link, link-preview image (`public/og/`) and schema.org data (company, services with prices, FAQ, bots, breadcrumbs). The text lives in `src/seo/pages.ts`.
- Arabic pages are the same address with `?lang=ar`. Both languages are linked to each other for Google, and the language switch updates the address.
- `/robots.txt`, `/sitemap.xml` and `/llms.txt` (a plain summary for AI assistants) are generated per site, always with the current bots, prices and services.
- Unknown addresses answer 404 and the admin is marked noindex.

- **IndexNow and sitemap dates:** every public page is rendered and hashed on start and a minute after each admin edit (bots, prices, services); the hashes live in the database (`seo_pages`). Only pages whose content changed get a new `<lastmod>` and are sent to Bing, Yandex and others (Bing also feeds ChatGPT search and Copilot), so unchanged pages are never re-sent. The first start only records the hashes. The key is created on first start and served at `/<key>.txt` (and `/indexnow.txt`). It runs only in production with `ROOT_DOMAIN` set; `INDEXNOW=off` turns it off. Status and a "Send all pages now" button are under **Settings → Search engines**; `node scripts/indexnow.mjs` sends by hand from any computer (`--dry` to preview).
- **One address per page:** the server answers `http://`, `www.ai.` / `www.trading.` and `/page/` with a single 301 to `https://ai.…/page`. This needs **Redirect HTTP to HTTPS turned off** for the app in Coolify (Domains → Redirects), because Coolify's own redirect is a temporary 302 and runs first.
- **Verification:** Google and Bing verification codes can be pasted under **Settings → Search engine verification**; the site then serves the tags. Not needed when Google is verified with a DNS record.

**Setup once:** add a *Domain* property for `algoquant-sy.com` in [Google Search Console](https://search.google.com/search-console) (verify with the DNS TXT record it gives you), submit `https://ai.algoquant-sy.com/sitemap.xml` and `https://trading.algoquant-sy.com/sitemap.xml` under Sitemaps, then import the property into [Bing Webmaster Tools](https://www.bing.com/webmasters).

## Notes

- Every Orbex button goes through `/go/orbex`, which counts the click and redirects to the referral link set in the admin.
- Visitors choose in the cookie bar. Device, country, referrer and a visitor ID are only stored for visitors who accept; others are counted as anonymous page views.
- The Orbex logo files in `public/brand` must not be recolored or edited (Orbex brand book).
- Speed: the server preloads the visitor's site code and main font and sends the site data inside the page; fonts are variable (one file per script).
- Practice mode uses Binance public price streams (BTC, ETH, PAXG for gold) and switches to simulated prices if they can't be reached.

## Security notes

- **Rate limits** are per visitor address (see `TRUST_CLOUDFLARE` above). Admin login also closes for everyone for 15 minutes after more than 20 wrong passwords in an hour; you get a phone alert and an entry in the Activity log.
- **AI spend:** Algo chat and the home page demo share a daily limit (Settings → *Daily limit for AI replies*, default 400). Past it, visitors get a friendly "busy" reply and you get one alert that day. Also set a **credit limit on the OpenRouter key itself** (openrouter.ai → Keys → edit → Credit limit) so a bug can never spend more than you chose.
- **Sessions:** Settings → *Sign out of all devices* ends every admin session at once.
- **Headers:** every page is sent with HSTS (on https), `nosniff`, a referrer policy, `X-Frame-Options: DENY` and a Permissions-Policy. The Content-Security-Policy is in **report-only** mode for now (`server/seo.mjs`); what it would block is logged as `[csp]` in the server log. Once the log stays quiet, switch the header name to `Content-Security-Policy` to enforce it.
