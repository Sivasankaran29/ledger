# Ledger: personal money adviser

Next.js 16 app: onboarding profile → personalised emergency-fund plan, monthly budget, spend tracking, SIP planner, portfolio alerts, AI advisor, UPI / HandCash payment prep.

## Run locally
```powershell
npm install
copy .env.example .env.local   # set AUTH_SECRET (and any LLM keys)
npm run dev                    # http://localhost:3000  (SQLite file: ledger.db)
npm test                       # 31 unit tests
npm run build; npx next start -p 3100; node tests/e2e.mjs   # 70 end-to-end checks
```

## Deploy on Vercel (free)
1. Create a free **Turso** database: `turso db create ledger`, then `turso db tokens create ledger`.
2. Push this folder to GitHub, import it in Vercel.
3. Set env vars in Vercel: `AUTH_SECRET` (long random), `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, plus any LLM keys below. Tables are created automatically on first request.

## Free LLMs (set any; tried in order, falls back to built-in answers if none)
| Provider | Env | Notes |
|---|---|---|
| Ollama Cloud (gpt-oss:120b) | `OLLAMA_API_KEY` | free tier with limits |
| Groq (openai/gpt-oss-120b) | `GROQ_API_KEY` | free tier |
| Gemini | `GEMINI_API_KEY` | free tier |
| OpenRouter `:free` models | `OPENROUTER_API_KEY` | free tier |
Free-tier limits change; check each provider. Account numbers, emails, phones, PAN and UPI IDs are masked before any text is sent. All totals are computed in code, not by the model.

## How the onboarding works
New users cannot reach any data page or API until they finish a 6-step profile (personal, work/sector, income & costs, assets & debts, protection & goals, plan review). Emergency-fund months come from employment type + sector risk + income stability + dependents + health insurance. Editing answers in Settings recalculates everything.

## Honest limits
- **Paytm / GPay:** neither offers a personal API. Use statement CSV / SMS import. Payments are UPI deep links you approve in your own app, then "Mark paid".
- **HandCash:** manual mode (handle + per-payment cap + log). Direct HandCash Connect needs your own app id/secret and is not wired to move funds.
- **Stocks:** tracking, indicators and your own alert rules only. No buy/sell recommendations; the advisor refuses them. Market data is free Yahoo data (may be delayed or blocked).
- Insurance/asset-mix figures are rule-of-thumb education, not personal advice.
- Auth is email + password (scrypt) with a signed cookie, not passkeys. Rate limiting is per server instance.

---
Deployed on Vercel; pushes to `main` deploy automatically.
