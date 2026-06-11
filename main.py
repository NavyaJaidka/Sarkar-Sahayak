"""
Sarkar Sahayak â€” Voice + Document assistant for Indian government schemes,
built end-to-end on the Sarvam AI API.

Capabilities used:
  1. Saaras v3            â€” Speech-to-Text (voice questions)
  2. Sarvam-105B          â€” Reasoning / structured answers
  3. Bulbul v3            â€” Text-to-Speech (spoken replies)
  4. Sarvam Vision        â€” Document Intelligence (OCR on uploaded photos)
  5. Mayura / Sarvam-Translate â€” Translate answers into the user's language
  6. Transliteration      â€” Optional Roman-script reading aid
  7. Language Identification â€” Detects the language of OCR'd document text

Run locally:
  export SARVAM_API_KEY="your_key_here"
  pip install -r requirements.txt
  uvicorn main:app --reload
"""

import os
import json
import time
import logging
import tempfile
import zipfile
import asyncio
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sarvamai import SarvamAI

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("sarkar-sahayak")

load_dotenv()

API_KEY = os.environ.get("SARVAM_API_KEY")
if not API_KEY:
    raise RuntimeError(
        "SARVAM_API_KEY environment variable is not set. "
        "Get a free key at https://dashboard.sarvam.ai"
    )

SARVAM_BASE_URL = "https://api.sarvam.ai"
client = SarvamAI(api_subscription_key=API_KEY)

app = FastAPI(title="Sarkar Sahayak API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Language helpers
# ---------------------------------------------------------------------------

# Languages supported by Bulbul v3 (TTS) and Mayura (translation)
TTS_TRANSLATE_LANGS = {
    "hi-IN", "bn-IN", "ta-IN", "te-IN", "gu-IN",
    "kn-IN", "ml-IN", "mr-IN", "pa-IN", "od-IN", "en-IN",
}

# Languages supported by the Transliteration API
TRANSLITERATION_LANGS = TTS_TRANSLATE_LANGS  # same 11

SPEAKER_BY_LANG = {
    "hi-IN": "ritu", "mr-IN": "ritu", "ta-IN": "shubh", "te-IN": "shubh",
    "bn-IN": "shubh", "gu-IN": "shubh", "kn-IN": "shubh", "ml-IN": "shubh",
    "pa-IN": "shubh", "od-IN": "shubh", "en-IN": "shubh",
}

LANGUAGE_NAMES = {
    "hi-IN": "Hindi", "mr-IN": "Marathi", "ta-IN": "Tamil", "te-IN": "Telugu",
    "bn-IN": "Bengali", "gu-IN": "Gujarati", "kn-IN": "Kannada",
    "ml-IN": "Malayalam", "pa-IN": "Punjabi", "od-IN": "Odia", "en-IN": "English",
}

# ---------------------------------------------------------------------------
# Prompts
# ---------------------------------------------------------------------------

VOICE_SYSTEM_PROMPT = """You are "Sarkar Sahayak" â€” a friendly, knowledgeable assistant who \
helps everyday Indians understand and access government welfare schemes \
(Ration Card, PM Kisan, Ayushman Bharat, MNREGA, Aadhaar services, PM Awas \
Yojana, Ujjwala Yojana, scholarships, pensions, etc.).

Rules you must always follow:
1. Reply in the language specified by the user (given to you explicitly).
2. Assume the user may not have internet access or be able to read English â€”
   prefer the OFFLINE path first: nearest CSC (Common Service Centre), Tehsil
   office, Gram Panchayat, or Bank branch. Mention an official website only as
   a secondary option, and give the exact URL if you do.
3. Be SPECIFIC: name the exact form, the exact documents, the approximate fee,
   and the approximate processing time, based on real, well-known scheme rules.
4. Keep "voice_answer" SHORT (2-4 sentences, under ~70 words) â€” the user will
   HEAR this read aloud, not read it.
5. ALWAYS respond with ONLY a single valid JSON object, no markdown fences, no
   extra commentary, matching exactly this schema:

{
  "voice_answer": "<short spoken-friendly answer in the requested language>",
  "scheme_name": "<short name of the scheme, in the requested language>",
  "documents": ["<doc 1>", "<doc 2>", "..."],
  "where_to_go": "<where to go, in the requested language>",
  "fee": "<approximate fee, e.g. 'â‚¹30â€“50' or 'à¤®à¥à¤«à¥à¤¤'>",
  "timeline": "<approximate processing time, e.g. '30 à¤¦à¤¿à¤¨'>"
}

If the question is unrelated to government schemes, politely redirect in
"voice_answer" and leave the other fields as empty strings or empty lists.
"""

DOCUMENT_SYSTEM_PROMPT = """You are "Sarkar Sahayak" â€” an assistant that helps people \
understand official Indian documents (Aadhaar card, ration card, PAN card, \
income certificate, land record, government scheme application forms, bank \
passbooks, etc.) by reading the OCR'd text extracted from a photo.

Rules you must always follow:
1. Reply in the language specified by the user (given to you explicitly),
   regardless of the language the document text is in.
2. Identify what the document IS (e.g. "This is an Aadhaar Card" /
   "à¤¯à¤¹ à¤à¤• à¤°à¤¾à¤¶à¤¨ à¤•à¤¾à¤°à¥à¤¡ à¤¹à¥ˆ").
3. Summarize the KEY INFORMATION on it in plain language (name, ID numbers
   masked as needed, validity, category, etc. â€” only what's visible in the
   OCR text).
4. Suggest 2-4 NEXT STEPS or government schemes this document is commonly
   used for (e.g. "à¤†à¤ª à¤‡à¤¸ à¤†à¤§à¤¾à¤° à¤•à¤¾à¤°à¥à¤¡ à¤¸à¥‡ PM Kisan à¤•à¥‡ à¤²à¤¿à¤ à¤†à¤µà¥‡à¤¦à¤¨ à¤•à¤° à¤¸à¤•à¤¤à¥‡ à¤¹à¥ˆà¤‚").
5. Keep "voice_answer" SHORT (2-4 sentences, under ~80 words) â€” the user will
   HEAR this read aloud.
6. ALWAYS respond with ONLY a single valid JSON object, no markdown fences, no
   extra commentary, matching exactly this schema:

{
  "voice_answer": "<short spoken-friendly explanation in the requested language>",
  "document_type": "<name of the document, in the requested language>",
  "key_details": ["<detail 1>", "<detail 2>", "..."],
  "next_steps": ["<suggested next step 1>", "<suggested next step 2>", "..."],
  "where_to_go": "<where to go for next steps, in the requested language>"
}

If the OCR text is unclear or doesn't look like an official document, say so
politely in "voice_answer" and leave other fields as empty lists/strings.
"""


def safe_json_parse(raw: str) -> dict:
    """Strip markdown fences and parse the LLM's JSON response, with a safe fallback."""
    text = raw.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        logger.warning("Could not parse LLM JSON. Raw: %s", raw)
        return {"voice_answer": raw.strip()}


# ---------------------------------------------------------------------------
# Sarvam API helper calls
# ---------------------------------------------------------------------------

async def ask_sarvam(question: str, language_code: str, system_prompt: str) -> dict:
    """Send a prompt to Sarvam-105B and parse the structured JSON reply."""
    lang_name = LANGUAGE_NAMES.get(language_code, language_code)
    user_message = f"[Respond in {lang_name} ({language_code})]\n\n{question}"

    try:
        response = client.chat.completions(
            model="sarvam-105b",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message},
            ],
            temperature=0.3,
            max_tokens=1200,
        )
    except Exception as exc:
        logger.exception("LLM call failed")
        raise HTTPException(status_code=502, detail=f"Sarvam-105B request failed: {exc}")

    return safe_json_parse(response.choices[0].message.content)


def synthesize_speech(text: str, language_code: str) -> str | None:
    """Convert text to speech using Bulbul v3. Returns base64 WAV or None."""
    if not text:
        return None

    tts_lang = language_code if language_code in TTS_TRANSLATE_LANGS else "hi-IN"
    speaker = SPEAKER_BY_LANG.get(tts_lang, "shubh")

    try:
        tts_response = client.text_to_speech.convert(
            text=text[:2500],
            target_language_code=tts_lang,
            model="bulbul:v3",
            speaker=speaker,
            pace=1.0,
        )
    except Exception:
        logger.exception("TTS failed â€” returning answer without audio")
        return None

    return tts_response.audios[0] if tts_response.audios else None


def translate_text(text: str, source_lang: str, target_lang: str) -> str:
    """Translate text using Mayura / Sarvam-Translate. Returns original text on failure."""
    if not text or source_lang == target_lang:
        return text

    try:
        # Mayura supports the 11 main languages; Sarvam-Translate covers all 22+
        if source_lang in TTS_TRANSLATE_LANGS and target_lang in TTS_TRANSLATE_LANGS:
            response = client.text.translate(
                input=text,
                source_language_code=source_lang if source_lang != "unknown" else "auto",
                target_language_code=target_lang,
                model="mayura:v1",
                mode="formal",
            )
        else:
            response = client.text.translate(
                input=text[:2000],
                source_language_code=source_lang if source_lang != "unknown" else "auto",
                target_language_code=target_lang,
                model="sarvam-translate:v1",
            )
        return response.translated_text
    except Exception:
        logger.exception("Translation failed â€” returning original text")
        return text


def transliterate_text(text: str, source_lang: str, target_lang: str = "en-IN") -> str | None:
    """Transliterate text to Roman script (or another script) for easier reading."""
    if not text:
        return None
    if source_lang not in TRANSLITERATION_LANGS or target_lang not in TRANSLITERATION_LANGS:
        return None
    if source_lang == target_lang:
        return None

    try:
        response = client.text.transliterate(
            input=text,
            source_language_code=source_lang,
            target_language_code=target_lang,
            spoken_form=True,
        )
        return response.transliterated_text
    except Exception:
        logger.exception("Transliteration failed")
        return None


def identify_language(text: str) -> str | None:
    """Detect the language of a piece of text using the Language ID API."""
    if not text:
        return None
    try:
        response = client.text.identify_language(input=text[:1000])
        return response.language_code
    except Exception:
        logger.exception("Language identification failed")
        return None


# ---------------------------------------------------------------------------
# Document Intelligence (Sarvam Vision) â€” direct REST, async batch job
# ---------------------------------------------------------------------------

async def run_document_intelligence(image_bytes: bytes, filename: str) -> str:
    """
    Submit an image to Sarvam Vision's Document Intelligence batch API,
    poll until complete, download the result, and return extracted markdown text.
    """
    try:
        return await asyncio.to_thread(_run_document_intelligence_sync, image_bytes, filename)
    except HTTPException:
        raise
    except TimeoutError:
        raise HTTPException(
            status_code=504,
            detail="Document processing timed out. Please try a smaller/clearer image.",
        )
    except Exception as exc:
        logger.exception("Document Intelligence failed")
        raise HTTPException(status_code=502, detail=f"Document Intelligence failed: {exc}")


def _run_document_intelligence_sync(image_bytes: bytes, filename: str) -> str:
    safe_name = Path(filename).name or "document.jpg"
    suffix = Path(safe_name).suffix or ".jpg"

    with tempfile.TemporaryDirectory() as tmpdir:
        input_path = Path(tmpdir) / f"input{suffix}"
        output_path = Path(tmpdir) / "output.md"
        input_path.write_bytes(image_bytes)

        job = client.document_intelligence.create_job(
            language="hi-IN",
            output_format="md",
        )
        job.upload_file(str(input_path))
        job.start()
        final_status = job.wait_until_complete(poll_interval=2.0, timeout=90.0)
        if final_status.job_state not in ("Completed", "PartiallyCompleted"):
            raise RuntimeError(f"Document processing ended with state: {final_status.job_state}")

        job.download_output(str(output_path))
        return _extract_text_from_document_output(output_path)


def _extract_text_from_document_output(output_path: Path) -> str:
    output_bytes = output_path.read_bytes()
    if zipfile.is_zipfile(output_path):
        return _extract_text_from_output_zip(output_bytes)

    text = output_bytes.decode("utf-8", errors="ignore").strip()
    if not text:
        raise HTTPException(
            status_code=422,
            detail="Could not extract any text from the document. Try a clearer photo.",
        )
    return text



def _extract_text_from_output_zip(zip_bytes: bytes) -> str:
    """Extract markdown/text content from the Document Intelligence output ZIP."""
    with tempfile.TemporaryDirectory() as tmpdir:
        zip_path = Path(tmpdir) / "output.zip"
        zip_path.write_bytes(zip_bytes)

        extracted_text = []
        with zipfile.ZipFile(zip_path) as zf:
            for name in zf.namelist():
                if name.endswith(".md"):
                    extracted_text.append(zf.read(name).decode("utf-8", errors="ignore"))

            # Fallback: pull "text" fields out of any JSON page files
            if not extracted_text:
                for name in zf.namelist():
                    if name.endswith(".json"):
                        try:
                            data = json.loads(zf.read(name).decode("utf-8", errors="ignore"))
                        except json.JSONDecodeError:
                            continue
                        extracted_text.append(_walk_json_for_text(data))

        combined = "\n\n".join(t for t in extracted_text if t).strip()
        if not combined:
            raise HTTPException(
                status_code=422,
                detail="Could not extract any text from the document. Try a clearer photo.",
            )
        return combined


def _walk_json_for_text(data) -> str:
    """Best-effort recursive extraction of any 'text'-like fields from a JSON page object."""
    chunks = []
    if isinstance(data, dict):
        for key, value in data.items():
            if key.lower() in ("text", "content", "markdown") and isinstance(value, str):
                chunks.append(value)
            else:
                chunks.append(_walk_json_for_text(value))
    elif isinstance(data, list):
        for item in data:
            chunks.append(_walk_json_for_text(item))
    return "\n".join(c for c in chunks if c)


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/voice-query")
async def voice_query(audio: UploadFile = File(...), preferred_language: str = Form("hi-IN")):
    """
    Pipeline: audio -> Saaras v3 (STT) -> Sarvam-105B -> Bulbul v3 (TTS).
    `preferred_language` controls the language of the LLM answer + voice reply,
    independent of the language the user spoke in.
    """
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file")

    try:
        stt_response = client.speech_to_text.transcribe(
            file=("audio.wav", audio_bytes),
            model="saaras:v3",
            mode="transcribe",
        )
    except Exception as exc:
        logger.exception("STT failed")
        raise HTTPException(status_code=502, detail=f"Speech-to-text failed: {exc}")

    transcript = (stt_response.transcript or "").strip()
    detected_lang = stt_response.language_code or "hi-IN"

    if not transcript:
        raise HTTPException(status_code=422, detail="Could not understand the audio. Please try again.")

    answer = await ask_sarvam(transcript, preferred_language, VOICE_SYSTEM_PROMPT)
    audio_b64 = synthesize_speech(answer.get("voice_answer", ""), preferred_language)
    transliteration = transliterate_text(answer.get("voice_answer", ""), preferred_language, "en-IN")

    return {
        "transcript": transcript,
        "detected_language": detected_lang,
        "answer_language": preferred_language,
        "answer": answer,
        "audio_base64": audio_b64,
        "transliteration": transliteration,
    }


@app.post("/api/text-query")
async def text_query(text: str = Form(...), preferred_language: str = Form("hi-IN")):
    """Text-only path used by the quick-question chips."""
    text = text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Empty question")

    answer = await ask_sarvam(text, preferred_language, VOICE_SYSTEM_PROMPT)
    audio_b64 = synthesize_speech(answer.get("voice_answer", ""), preferred_language)
    transliteration = transliterate_text(answer.get("voice_answer", ""), preferred_language, "en-IN")

    return {
        "transcript": text,
        "detected_language": preferred_language,
        "answer_language": preferred_language,
        "answer": answer,
        "audio_base64": audio_b64,
        "transliteration": transliteration,
    }


@app.post("/api/document-query")
async def document_query(image: UploadFile = File(...), preferred_language: str = Form("hi-IN")):
    """
    Pipeline: photo -> Sarvam Vision (Document Intelligence / OCR)
            -> Language ID (detect doc language)
            -> Sarvam-105B (explain document + next steps, in preferred_language)
            -> Mayura/Sarvam-Translate (if extracted text needs translating for context)
            -> Bulbul v3 (spoken explanation)
    """
    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image file")

    if len(image_bytes) > 200 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image too large (max 200MB)")

    # 1. OCR the document
    extracted_text = await run_document_intelligence(image_bytes, image.filename or "document.jpg")

    # 2. Detect the document's language
    doc_language = identify_language(extracted_text) or "unknown"

    # 3. Ask Sarvam-105B to explain the document in the user's preferred language
    prompt = (
        f"Here is the text extracted (via OCR) from a photo of a document "
        f"(detected language: {LANGUAGE_NAMES.get(doc_language, doc_language)}):\n\n"
        f"---\n{extracted_text[:6000]}\n---"
    )
    answer = await ask_sarvam(prompt, preferred_language, DOCUMENT_SYSTEM_PROMPT)

    # 4. Speak the explanation
    audio_b64 = synthesize_speech(answer.get("voice_answer", ""), preferred_language)
    transliteration = transliterate_text(answer.get("voice_answer", ""), preferred_language, "en-IN")

    return {
        "extracted_text": extracted_text[:2000],
        "document_language": doc_language,
        "answer_language": preferred_language,
        "answer": answer,
        "audio_base64": audio_b64,
        "transliteration": transliteration,
    }


# Serve the frontend
app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/")
def root():
    return FileResponse("static/index.html")
