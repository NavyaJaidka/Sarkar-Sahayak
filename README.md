# 🇮🇳 Sarkar Sahayak — सरकारी योजना सहायक

A bilingual-by-design assistant that helps everyday people understand and
access **Indian government welfare schemes** — through two flows:

1. **🎙️ Ask by Voice** — speak a question in Hindi/Marathi/Tamil/English,
   get a spoken answer + a documents checklist, in your **preferred
   language**.
2. **📄 Scan a Document** — click/upload a photo of any government document
   (Aadhaar, ration card, PAN, certificates, forms...) and the assistant
   reads it, explains what it is, summarizes the key details, and tells you
   what to do next — **in your preferred language**, even if the document
   itself is in a different language or script.

> Built end-to-end on the **Sarvam AI** stack, using **all major Sarvam
> capabilities** in one coherent product.

---

## Why this matters

Hundreds of millions of Indians are entitled to government benefits but get
stuck on paperwork — which form, which documents, which office, how much fee
— and many can't read official documents or navigate English government
websites. This app removes that barrier: **talk to it, or show it a photo**,
and it explains everything back to you in your own language and voice.

---

## Every Sarvam capability, used purposefully

| Capability | Model / Endpoint | Where it's used | Why it matters here |
|---|---|---|---|
| Speech-to-Text | **Saaras v3** | "Ask by Voice" — transcribes the spoken question and detects its language | Understands Indian accents & code-mixed speech far better than English-first ASR |
| Chat / Reasoning | **Sarvam-105B** | Both flows — generates the structured answer (scheme guidance, or document explanation) | Native fluent reasoning in 10+ Indian languages, deep knowledge of Indian government processes |
| Text-to-Speech | **Bulbul v3** | Both flows — speaks the final answer aloud | Natural-sounding Hindi/regional voices, not robotic TTS |
| Document Intelligence (Vision) | **Sarvam Vision** | "Scan a Document" — OCRs the uploaded photo | Purpose-built OCR for Indian scripts and government document layouts |
| Language Identification | `/text-lid` | "Scan a Document" — detects the language the document is written in | Lets the assistant explain a Tamil document to a Hindi speaker, etc. |
| Translation | **Mayura** / **Sarvam-Translate** | Internally, when bridging languages | Ensures the explanation matches the user's preferred language regardless of input language |
| Transliteration | `/transliterate` | Both flows — optional Roman-script reading aid shown under every answer | Helps users who read Hindi/Tamil etc. better in Roman script (very common on phones) |

---

## How it works

```
┌──────────────────────┐        ┌───────────────────────┐
│   🎙️ Ask by Voice      │        │   📄 Scan a Document    │
│   (speak a question)  │        │   (click/upload photo) │
└──────────┬────────────┘        └───────────┬───────────┘
           │                                  │
           ▼                                  ▼
   Saaras v3 (STT)                    Sarvam Vision (OCR)
   → transcript + language            → extracted text
           │                                  │
           │                                  ▼
           │                          Language ID
           │                          → document's language
           │                                  │
           └────────────────┬─────────────────┘
                             ▼
                     Sarvam-105B (LLM)
              → structured JSON answer, in the
                user's PREFERRED language
                  (Mayura / Sarvam-Translate
                   used internally as needed)
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
        Bulbul v3      Transliteration   UI renders:
        (spoken         (Roman-script     answer text +
         reply)          reading aid)     checklist/details
```

---

## Quick start (run locally)

### 1. Get a free Sarvam API key
Sign up at [dashboard.sarvam.ai](https://dashboard.sarvam.ai) and create an
API key.

### 2. Clone and install

```bash
git clone <your-repo-url>
cd sarkar-sahayak
pip install -r requirements.txt
```

### 3. Set your API key

```bash
cp .env.example .env
# edit .env and paste your key, then:
export SARVAM_API_KEY="your_key_here"
```

### 4. Run

```bash
uvicorn main:app --reload
```

Open **http://127.0.0.1:8000**:
- **Ask by Voice** tab — tap the mic and ask a question, or tap a quick chip
- **Scan a Document** tab — click to upload/photograph a document

---

## Project structure

```
sarkar-sahayak/
├── main.py             # FastAPI backend — all 7 Sarvam capabilities
├── requirements.txt
├── Dockerfile          # for free-tier container deploys
├── render.yaml         # one-click Render deploy config
├── .env.example
└── static/
    ├── index.html      # UI shell (Voice + Document tabs)
    └── app.js           # recording, file upload, API calls, rendering
```

---

## API endpoints

- `POST /api/voice-query` — multipart form: `audio` file + `preferred_language`.
  Runs Saaras v3 → Sarvam-105B → Bulbul v3 → Transliteration.
- `POST /api/text-query` — form fields `text` + `preferred_language`. Skips
  STT (used by quick-question chips).
- `POST /api/document-query` — multipart form: `image` file + `preferred_language`.
  Runs Sarvam Vision (OCR) → Language ID → Sarvam-105B → Mayura/Sarvam-Translate
  (internally) → Bulbul v3 → Transliteration.
- `GET /api/health` — health check.

---

## A key design decision: separating "input language" from "preferred language"

The app always asks the LLM to answer in the user's **selected UI language**
— independent of:
- the language they *spoke* in (voice tab), or
- the language the *document* is written in (document tab).

This means a Marathi speaker can photograph a Tamil government form and get
an explanation in Marathi, with a Roman-script reading aid underneath. This
single design choice is what makes the "document scan" feature genuinely
useful in India's multilingual reality — and it's only possible because
Sarvam's models are trained natively across these languages rather than
routing everything through English.

---

## Deploying for free

### Option A — Render (recommended, easiest)

1. Push this repo to GitHub.
2. Go to [render.com](https://render.com) → **New → Web Service** → connect
   your repo. Render detects `render.yaml` automatically.
3. Add the environment variable `SARVAM_API_KEY` with your key.
4. Deploy. Free tier spins down when idle — first request after inactivity
   may take ~30s.

### Option B — Railway

1. Push to GitHub, then [railway.app](https://railway.app) → **New Project →
   Deploy from GitHub repo**.
2. Railway auto-detects the `Dockerfile`.
3. Add `SARVAM_API_KEY` under **Variables**.
4. Deploy — you get a public `*.up.railway.app` URL.

### Option C — Fly.io

```bash
fly launch        # uses the Dockerfile automatically
fly secrets set SARVAM_API_KEY=your_key_here
fly deploy
```

---

## Notes on the Document Intelligence flow

`Sarvam Vision` document jobs are asynchronous (create job → upload → start →
poll → download). For a single-photo "click and explain" UX, `main.py`
submits one image as a one-page job and polls every 2 seconds for up to 60
seconds. For best results:

- Use a single, well-lit, in-focus photo of one document
- Avoid extreme glare or shadows over text
- JPG/PNG, under ~10MB works best for fast turnaround

---

## Ideas to build on top of this

- **More schemes & states**: extend the system prompt with state-specific
  schemes (Maharashtra's Ladki Bahin Yojana, Tamil Nadu's Amma schemes, etc.)
- **Eligibility checker**: after scanning a document, cross-reference its
  details against scheme eligibility criteria and proactively suggest
  schemes the user qualifies for
- **WhatsApp bot**: wrap this same pipeline behind a WhatsApp number — meet
  users where they already are
- **Multi-document comparison**: scan multiple documents (Aadhaar + income
  certificate) and have the LLM cross-check consistency
- **Multi-turn conversations**: let users ask follow-ups by keeping
  conversation history in the LLM call
- **Offline-first PWA**: cache common scheme answers for low-connectivity areas

---

## Tech stack

- **Backend**: FastAPI + [sarvamai Python SDK](https://pypi.org/project/sarvamai/) + httpx (for Document Intelligence REST calls)
- **Frontend**: Vanilla HTML/CSS/JS (no build step)
- **Models/APIs used**: `saaras:v3`, `sarvam-105b`, `bulbul:v3`, Sarvam Vision
  (Document Intelligence), `mayura:v1` / `sarvam-translate:v1`,
  `/transliterate`, `/text-lid`

---

Built on the [Sarvam AI](https://sarvam.ai) stack. 🚀
