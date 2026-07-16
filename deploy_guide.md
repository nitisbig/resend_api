# Deploy Guide — Resend Email API (Backend Only)

This service is a standalone backend exposing one endpoint:

```
POST /api/v1/resend/send
Body: { "email": "user@example.com" }
```

Your frontend can be hosted anywhere (Vercel, Netlify, GitHub Pages, etc.) and call this API cross-origin — CORS is already enabled in `app.js`.

Environment variables used:

| Variable | Required | Description |
|---|---|---|
| `RESEND_API_KEY` | Yes | Your Resend API key (`re_...`) |
| `RESEND_FROM_EMAIL` | No | Verified sender address. Defaults to `onboarding@resend.dev` (test only) |
| `ALLOWED_ORIGIN` | No | Your frontend's origin, e.g. `https://mysite.vercel.app`. Defaults to `*` (allow all) |

---

## Option 1: Deploy to Render

Render runs your Express app as-is. Free tier available.

### Step 1 — Push code to GitHub

```bash
git init                     # skip if already a repo
git add app.js package.json package-lock.json
git commit -m "resend email api"
```

Create a repo on GitHub, then:

```bash
git remote add origin https://github.com/<your-username>/resend-email-api.git
git branch -M main
git push -u origin main
```

> **Important:** never commit `.env`. Add it to `.gitignore`:
> ```bash
> echo .env >> .gitignore
> echo node_modules >> .gitignore
> ```

### Step 2 — Create the Web Service

1. Go to [https://dashboard.render.com](https://dashboard.render.com) and sign in (GitHub login is easiest).
2. Click **New +** → **Web Service**.
3. Connect your GitHub account and select the repo.
4. Fill in the settings:
   - **Name:** `resend-email-api` (anything you like)
   - **Region:** closest to your users
   - **Branch:** `main`
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free

### Step 3 — Add environment variables

In the same creation screen (or later under **Environment** tab):

| Key | Value |
|---|---|
| `RESEND_API_KEY` | `re_xxxxxxxxxxxx` |
| `RESEND_FROM_EMAIL` | `you@yourdomain.com` |
| `ALLOWED_ORIGIN` | `https://your-frontend.com` |

### Step 4 — Deploy

Click **Create Web Service**. Render builds and deploys automatically. You get a URL like:

```
https://resend-email-api.onrender.com
```

### Step 5 — Test it

```bash
curl -X POST https://resend-email-api.onrender.com/api/v1/resend/send \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'
```

> **Free tier note:** Render free services spin down after 15 minutes of inactivity — the first request after idle takes ~30–60s to wake up. The `/health` endpoint can be pinged by an uptime monitor (e.g. UptimeRobot) to keep it warm.

Render auto-redeploys on every `git push` to `main`.

---

## Option 2: Deploy to Cloudflare Workers

Cloudflare Workers **do not run Express**. Instead, use a small Worker script that does the same job by calling Resend's REST API directly. It's free (100k requests/day) and has no cold-start spin-down.

### Step 1 — Install Wrangler and log in

```bash
npm install -g wrangler
wrangler login
```

### Step 2 — Create the Worker project

```bash
mkdir resend-worker && cd resend-worker
```

Create `wrangler.toml`:

```toml
name = "resend-email-api"
main = "worker.js"
compatibility_date = "2026-07-16"

[vars]
RESEND_FROM_EMAIL = "onboarding@resend.dev"
ALLOWED_ORIGIN = "*"
```

Create `worker.js`:

```js
export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (url.pathname !== '/api/v1/resend/send' || request.method !== 'POST') {
      return Response.json({ error: 'Not found' }, { status: 404, headers: cors });
    }

    let email;
    try {
      ({ email } = await request.json());
    } catch {
      return Response.json({ error: 'Invalid JSON body' }, { status: 400, headers: cors });
    }

    if (!email) {
      return Response.json({ error: 'email is required' }, { status: 400, headers: cors });
    }

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
        to: email,
        subject: 'Thanks for subscribing!',
        html: "<h1>Thanks for subscribing!</h1><p>We're glad to have you on board.</p>",
      }),
    });

    const data = await resendRes.json();

    if (!resendRes.ok) {
      return Response.json({ error: data }, { status: 500, headers: cors });
    }

    return Response.json({ message: 'Email sent', data }, { status: 200, headers: cors });
  },
};
```

### Step 3 — Add the API key as a secret

Secrets are encrypted and never appear in code or `wrangler.toml`:

```bash
wrangler secret put RESEND_API_KEY
# paste your re_... key when prompted
```

### Step 4 — Deploy

```bash
wrangler deploy
```

You get a URL like:

```
https://resend-email-api.<your-subdomain>.workers.dev
```

### Step 5 — Test it

```bash
curl -X POST https://resend-email-api.<your-subdomain>.workers.dev/api/v1/resend/send \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'
```

---

## Pointing your frontend at the deployed API

In `index.html` (or wherever your frontend lives), change the fetch URL from the relative path to the full deployed URL:

```js
// before (same-origin, local dev)
fetch('/api/v1/resend/send', { ... })

// after (deployed backend)
fetch('https://resend-email-api.onrender.com/api/v1/resend/send', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email }),
})
```

Then set `ALLOWED_ORIGIN` on the backend to your frontend's exact origin (e.g. `https://mysite.vercel.app`) instead of `*` — this restricts who can call your API from a browser.

---

## Production checklist

- [ ] `.env` is in `.gitignore` and was never committed
- [ ] `RESEND_API_KEY` set as env var (Render) / secret (Cloudflare)
- [ ] Verified your own domain in [Resend dashboard](https://resend.com/domains) and set `RESEND_FROM_EMAIL` — `onboarding@resend.dev` only delivers to your own Resend account email
- [ ] `ALLOWED_ORIGIN` locked to your frontend's origin (not `*`)
- [ ] Consider rate limiting (e.g. Cloudflare WAF rules or `express-rate-limit` on Render) so strangers can't spam emails through your endpoint

## Which one should you pick?

| | Render | Cloudflare Workers |
|---|---|---|
| Runs your Express code as-is | ✅ | ❌ (needs the Worker rewrite above) |
| Cold starts on free tier | ~30–60s after idle | None |
| Free tier limit | 750 hrs/month | 100k requests/day |
| Setup effort | Lower (just connect repo) | Slightly more (CLI, separate script) |

For this small single-endpoint API, **Cloudflare Workers** is the better fit long-term (always instant, generous free tier). **Render** is the fastest path if you want to deploy the exact code you already have.
