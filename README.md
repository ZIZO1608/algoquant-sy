# AlgoQuant · Powered by Orbex

One app that serves three addresses:

| Address | What it shows |
|---|---|
| `algoquant-sy.com` | Front page: choose AI or Trading |
| `ai.algoquant-sy.com` | AI & business services (agents, CRM/ERP/POS, websites, automations, contact) |
| `trading.algoquant-sy.com` | Trading (live markets, practice mode, Bot Vault, Orbex account, risk & FAQ) |
| `any-of-the-above/admin` | Admin panel for all sites |

The site picks what to show from the hostname, so all three domains point to the same container.

## Stack

- React + Vite + Tailwind + Framer Motion (frontend)
- Node + Hono (server and API)
- SQLite (database file in `/data`, keep it on a volume)
- OpenRouter for the Algo guide agent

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
   - `ADMIN_PASSWORD` a strong password for `/admin`
   - `SESSION_SECRET` a long random string (`openssl rand -hex 32`)
   - `OPENROUTER_API_KEY` your OpenRouter key
   - `OPENROUTER_MODEL` e.g. `openai/gpt-4o-mini` (can also be changed from the admin)
   - `ROOT_DOMAIN` `algoquant-sy.com`
5. **Storage:** add a persistent volume mounted at `/data`. This keeps the database (bots, prices, leads, chats, stats) across deploys.
6. **DNS at your domain provider:** create `A` records pointing to the VPS IP for `@`, `ai` and `trading`. Coolify issues the SSL certificates.
7. Deploy, then open `https://algoquant-sy.com/admin`, sign in, and add the Orbex referral link under **Settings & Orbex link**.

## Admin panel

- **Overview:** page views, visitors, Orbex clicks, practice trades, leads, chats, top pages, referrers, countries, devices
- **Settings & Orbex link:** referral link, WhatsApp, email, Instagram, number of free practice trades, AI model
- **Bots:** add, edit, hide or delete bots; choose MQL4 or MQL5; download and image links
- **Prices:** price shown on each service card (English and Arabic); empty shows “Ask for a quote”
- **Leads:** messages from the contact form
- **Algo chats:** every conversation with the Algo guide

## Notes

- Every Orbex button goes through `/go/orbex`, which counts the click and redirects to the referral link set in the admin.
- Visitors choose in the cookie bar. Device, country, referrer and a visitor ID are only stored for visitors who accept; others are counted as anonymous page views.
- The Orbex logo files in `public/brand` must not be recolored or edited (Orbex brand book).
- Practice mode uses Binance public price streams (BTC, ETH, PAXG for gold) and switches to simulated prices if they can't be reached.
