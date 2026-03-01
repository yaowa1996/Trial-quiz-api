# PDF Quiz Generator — Cloud Deployment Guide

## Files in this package

| File | Purpose |
|------|---------|
| `main.py` | FastAPI backend (the API server) |
| `App.jsx` | React frontend — paste into Claude.ai artifact |
| `requirements.txt` | Python dependencies |
| `Procfile` | Tells the cloud how to start the server |
| `runtime.txt` | Pins Python 3.11 |
| `railway.toml` | Railway-specific config |
| `render.yaml` | Render-specific config |
| `.gitignore` | Excludes secrets from git |

---

## Step 1 — Get Your Anthropic API Key

1. Go to https://console.anthropic.com/
2. Sign in → **API Keys** → **Create Key**
3. Copy the key — looks like `sk-ant-api03-...`
4. Keep it safe — you'll paste it into your cloud dashboard

---

## Option A — Deploy to Railway (Recommended, free tier available)

### 1. Push your code to GitHub

```bash
git init
git add .
git commit -m "Initial commit"

# Create a new repo on github.com, then:
git remote add origin https://github.com/YOUR_USERNAME/pdf-quiz-api.git
git push -u origin main
```

### 2. Deploy on Railway

1. Go to https://railway.app → **New Project**
2. Click **Deploy from GitHub repo** → select your repo
3. Railway auto-detects Python and starts deploying

### 3. Add your API key in Railway

1. Click your service → **Variables** tab
2. Add:
   - `ANTHROPIC_API_KEY` = `sk-ant-your-key-here`
   - `ALLOWED_ORIGINS` = `*` (or your frontend URL)
3. Railway auto-redeploys

### 4. Get your API URL

- Go to **Settings** → **Networking** → copy the public URL
- Looks like: `https://pdf-quiz-api-production.up.railway.app`

---

## Option B — Deploy to Render (Also free tier)

### 1. Push to GitHub (same as above)

### 2. Deploy on Render

1. Go to https://render.com → **New** → **Web Service**
2. Connect your GitHub repo
3. Render reads `render.yaml` automatically

### 3. Add environment variable

In the Render dashboard → **Environment**:
- `ANTHROPIC_API_KEY` = `sk-ant-your-key-here`

### 4. Get your API URL

- Looks like: `https://pdf-quiz-api.onrender.com`

> **Note:** Render's free tier spins down after 15 min of inactivity.
> First request after sleep takes ~30 seconds to wake up.
> Railway does not have this issue.

---

## Step 2 — Update the Frontend

Once deployed, open `App.jsx` and change line 8:

```javascript
// BEFORE
const API_BASE = "https://YOUR-API-URL-HERE";

// AFTER (use your actual URL)
const API_BASE = "https://pdf-quiz-api-production.up.railway.app";
```

Then paste the updated `App.jsx` into a Claude.ai conversation to use it as an artifact.

---

## Step 3 — Test Your Deployment

```bash
# Health check
curl https://YOUR-API-URL/health

# Expected response:
# {"status":"ok","model":"claude-sonnet-4-20250514"}

# Test question generation
curl -X POST https://YOUR-API-URL/api/generate-questions \
  -F "file=@sample.pdf" \
  -F "num_questions=5"
```

---

## API Reference

### GET /health
Returns server status.

### POST /api/generate-questions
| Field | Type | Description |
|-------|------|-------------|
| `file` | PDF file (multipart) | The PDF to generate questions from |
| `num_questions` | int (5–30) | How many questions to generate |

**Response:**
```json
{
  "topic_summary": "This document covers...",
  "questions": [
    {
      "id": 1,
      "question": "What is...?",
      "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
      "correct": 2,
      "explanation": "Because..."
    }
  ]
}
```

### POST /api/remediation
**Body:**
```json
{
  "wrong_questions": [
    {
      "question": "What is X?",
      "correct_answer": "B) The right answer",
      "explanation": "X is defined as..."
    }
  ]
}
```

**Response:** Same structure as above, 3× as many questions as wrong_questions.

---

## Interactive API Docs

Once deployed, visit:
- Swagger: `https://YOUR-API-URL/docs`
- ReDoc: `https://YOUR-API-URL/redoc`

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Build fails | Check Python version in `runtime.txt` matches what cloud supports |
| 401 Unauthorized | `ANTHROPIC_API_KEY` env var is wrong or missing |
| CORS error in browser | Set `ALLOWED_ORIGINS` to your exact frontend URL |
| "No questions parsed" | PDF may be a scanned image — needs readable text |
| Render cold start slow | Switch to Railway, or upgrade Render plan |
