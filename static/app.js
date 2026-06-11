// Sarkar Sahayak â€” frontend logic
// Two flows:
//   1. Voice tab   -> /api/voice-query  (Saaras v3 STT -> Sarvam-105B -> Bulbul v3 TTS
//                      -> Transliteration)
//   2. Document tab -> /api/document-query (Sarvam Vision OCR -> Language ID
//                      -> Sarvam-105B -> Mayura/Sarvam-Translate -> Bulbul v3 TTS
//                      -> Transliteration)
// `preferred_language` (set via the language switcher) controls the language
// of every answer, independent of the language spoken/written in the input.

const API_BASE = ""; // same origin

let currentLang = "hi-IN";
let mediaRecorder = null;
let audioChunks = [];
let selectedDocFile = null;

// ---------------------------------------------------------------------------
// Language strings
// ---------------------------------------------------------------------------
const LABELS = {
  "hi-IN": {
    tabVoice: "à¤†à¤µà¤¾à¤œà¤¼ à¤¸à¥‡ à¤ªà¥‚à¤›à¥‡à¤‚",
    tabDoc: "à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤¸à¥à¤•à¥ˆà¤¨ à¤•à¤°à¥‡à¤‚",
    idlePrompt: "à¤…à¤ªà¤¨à¤¾ à¤¸à¤µà¤¾à¤² à¤¬à¥‹à¤²à¥‡à¤‚ à¤¯à¤¾ à¤¨à¥€à¤šà¥‡ à¤¸à¥‡ à¤šà¥à¤¨à¥‡à¤‚",
    listening: "à¤¸à¥à¤¨ à¤°à¤¹à¤¾ à¤¹à¥‚à¤...",
    listeningSub: "à¤¬à¥‹à¤²à¤¨à¤¾ à¤¬à¤‚à¤¦ à¤•à¤°à¤¨à¥‡ à¤•à¥‡ à¤²à¤¿à¤ à¤¨à¥€à¤šà¥‡ à¤¦à¤¬à¤¾à¤à¤‚",
    stop: "à¤°à¥‹à¤•à¥‡à¤‚",
    yourQuestion: "à¤†à¤ªà¤•à¤¾ à¤¸à¤µà¤¾à¤²",
    answer: "Sarkar Sahayak à¤•à¤¾ à¤œà¤µà¤¾à¤¬",
    listenAudio: "à¤†à¤µà¤¾à¤œà¤¼ à¤®à¥‡à¤‚ à¤¸à¥à¤¨à¥‡à¤‚ Â· Bulbul v3",
    newQuestion: "à¤¨à¤¯à¤¾ à¤¸à¤µà¤¾à¤² à¤ªà¥‚à¤›à¥‡à¤‚",
    whereToGo: "à¤•à¤¹à¤¾à¤ à¤œà¤¾à¤à¤‚",
    feeTimeline: "à¤«à¥€à¤¸ / à¤¸à¤®à¤¯",
    documents: "à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤¸à¥‚à¤šà¥€",
    error: "à¤•à¥à¤› à¤—à¤¡à¤¼à¤¬à¤¡à¤¼ à¤¹à¥‹ à¤—à¤ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¦à¥‹à¤¬à¤¾à¤°à¤¾ à¤•à¥‹à¤¶à¤¿à¤¶ à¤•à¤°à¥‡à¤‚à¥¤",
    micError: "à¤®à¤¾à¤‡à¤•à¥à¤°à¥‹à¤«à¤¼à¥‹à¤¨ à¤•à¥€ à¤…à¤¨à¥à¤®à¤¤à¤¿ à¤¨à¤¹à¥€à¤‚ à¤®à¤¿à¤²à¥€à¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤…à¤¨à¥à¤®à¤¤à¤¿ à¤¦à¥‡à¤‚ à¤”à¤° à¤¦à¥‹à¤¬à¤¾à¤°à¤¾ à¤•à¥‹à¤¶à¤¿à¤¶ à¤•à¤°à¥‡à¤‚à¥¤",
    retry: "à¤«à¤¿à¤° à¤¸à¥‡ à¤•à¥‹à¤¶à¤¿à¤¶ à¤•à¤°à¥‡à¤‚",
    sttStep: "à¤†à¤µà¤¾à¤œà¤¼ à¤•à¥‹ à¤Ÿà¥‡à¤•à¥à¤¸à¥à¤Ÿ à¤®à¥‡à¤‚ à¤¬à¤¦à¤² à¤°à¤¹à¥‡ à¤¹à¥ˆà¤‚ (Saaras v3)...",
    llmStep: "Sarvam-105B à¤œà¤µà¤¾à¤¬ à¤¤à¥ˆà¤¯à¤¾à¤° à¤•à¤° à¤°à¤¹à¤¾ à¤¹à¥ˆ...",
    ttsStep: "à¤†à¤µà¤¾à¤œà¤¼ à¤¬à¤¨à¤¾ à¤°à¤¹à¥‡ à¤¹à¥ˆà¤‚ (Bulbul v3)...",
    translitStep: "à¤°à¥‹à¤®à¤¨ à¤²à¤¿à¤ªà¤¿ à¤¬à¤¨à¤¾ à¤°à¤¹à¥‡ à¤¹à¥ˆà¤‚ (Transliteration)...",
    // Document tab
    docIdlePrompt: "à¤•à¤¿à¤¸à¥€ à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤•à¥€ à¤«à¥‹à¤Ÿà¥‹ à¤²à¥‡à¤‚ à¤¯à¤¾ à¤…à¤ªà¤²à¥‹à¤¡ à¤•à¤°à¥‡à¤‚",
    docDropTitle: "à¤¯à¤¹à¤¾à¤‚ à¤•à¥à¤²à¤¿à¤• à¤•à¤°à¥‡à¤‚",
    docDropSub: "à¤†à¤§à¤¾à¤° à¤•à¤¾à¤°à¥à¤¡, à¤°à¤¾à¤¶à¤¨ à¤•à¤¾à¤°à¥à¤¡, à¤¯à¤¾ à¤•à¥‹à¤ˆ à¤­à¥€ à¤¸à¤°à¤•à¤¾à¤°à¥€ à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼",
    docCamera: "à¤•à¥ˆà¤®à¤°à¤¾",
    docUpload: "à¤—à¥ˆà¤²à¤°à¥€ à¤¸à¥‡ à¤šà¥à¤¨à¥‡à¤‚",
    docOcrStep: "à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤ªà¤¢à¤¼ à¤°à¤¹à¥‡ à¤¹à¥ˆà¤‚ (Sarvam Vision OCR)...",
    docLidStep: "à¤­à¤¾à¤·à¤¾ à¤ªà¤¹à¤šà¤¾à¤¨ à¤°à¤¹à¥‡ à¤¹à¥ˆà¤‚ (Language ID)...",
    docLlmStep: "Sarvam-105B à¤¸à¤®à¤à¤¾ à¤°à¤¹à¤¾ à¤¹à¥ˆ...",
    docAnswerLabel: "à¤¯à¤¹ à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤•à¥à¤¯à¤¾ à¤¹à¥ˆ",
    docDetailsTitle: "à¤®à¥à¤–à¥à¤¯ à¤œà¤¾à¤¨à¤•à¤¾à¤°à¥€",
    docStepsTitle: "à¤†à¤—à¥‡ à¤•à¥à¤¯à¤¾ à¤•à¤°à¥‡à¤‚",
    docNewScan: "à¤¨à¤¯à¤¾ à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤¸à¥à¤•à¥ˆà¤¨ à¤•à¤°à¥‡à¤‚",
    docError: "à¤¦à¤¸à¥à¤¤à¤¾à¤µà¥‡à¤œà¤¼ à¤ªà¤¢à¤¼à¤¨à¥‡ à¤®à¥‡à¤‚ à¤¸à¤®à¤¸à¥à¤¯à¤¾ à¤¹à¥à¤ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¸à¤¾à¤«à¤¼ à¤«à¥‹à¤Ÿà¥‹ à¤²à¥‡à¤•à¤° à¤¦à¥‹à¤¬à¤¾à¤°à¤¾ à¤•à¥‹à¤¶à¤¿à¤¶ à¤•à¤°à¥‡à¤‚à¥¤",
  },
  "mr-IN": {
    tabVoice: "à¤†à¤µà¤¾à¤œà¤¾à¤¨à¥‡ à¤µà¤¿à¤šà¤¾à¤°à¤¾",
    tabDoc: "à¤•à¤¾à¤—à¤¦à¤ªà¤¤à¥à¤° à¤¸à¥à¤•à¥…à¤¨ à¤•à¤°à¤¾",
    idlePrompt: "à¤¤à¥à¤®à¤šà¤¾ à¤ªà¥à¤°à¤¶à¥à¤¨ à¤¬à¥‹à¤²à¤¾ à¤•à¤¿à¤‚à¤µà¤¾ à¤–à¤¾à¤²à¥€à¤²à¤ªà¥ˆà¤•à¥€ à¤¨à¤¿à¤µà¤¡à¤¾",
    listening: "à¤à¤•à¤¤ à¤†à¤¹à¥‡...",
    listeningSub: "à¤¬à¥‹à¤²à¤£à¥‡ à¤¥à¤¾à¤‚à¤¬à¤µà¤£à¥à¤¯à¤¾à¤¸à¤¾à¤ à¥€ à¤–à¤¾à¤²à¥€ à¤¦à¤¾à¤¬à¤¾",
    stop: "à¤¥à¤¾à¤‚à¤¬à¤µà¤¾",
    yourQuestion: "à¤¤à¥à¤®à¤šà¤¾ à¤ªà¥à¤°à¤¶à¥à¤¨",
    answer: "Sarkar Sahayak à¤šà¥‡ à¤‰à¤¤à¥à¤¤à¤°",
    listenAudio: "à¤†à¤µà¤¾à¤œà¤¾à¤¤ à¤à¤•à¤¾ Â· Bulbul v3",
    newQuestion: "à¤¨à¤µà¥€à¤¨ à¤ªà¥à¤°à¤¶à¥à¤¨ à¤µà¤¿à¤šà¤¾à¤°à¤¾",
    whereToGo: "à¤•à¥à¤ à¥‡ à¤œà¤¾à¤¯à¤šà¥‡",
    feeTimeline: "à¤«à¥€ / à¤µà¥‡à¤³",
    documents: "à¤•à¤¾à¤—à¤¦à¤ªà¤¤à¥à¤°à¤¾à¤‚à¤šà¥€ à¤¯à¤¾à¤¦à¥€",
    error: "à¤•à¤¾à¤¹à¥€à¤¤à¤°à¥€ à¤šà¥à¤•à¤²à¥‡. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾.",
    micError: "à¤®à¤¾à¤¯à¤•à¥à¤°à¥‹à¤«à¥‹à¤¨à¤šà¥€ à¤ªà¤°à¤µà¤¾à¤¨à¤—à¥€ à¤®à¤¿à¤³à¤¾à¤²à¥€ à¤¨à¤¾à¤¹à¥€. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤ªà¤°à¤µà¤¾à¤¨à¤—à¥€ à¤¦à¥à¤¯à¤¾ à¤†à¤£à¤¿ à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾.",
    retry: "à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾",
    sttStep: "à¤†à¤µà¤¾à¤œà¤¾à¤šà¥‡ à¤®à¤œà¤•à¥à¤°à¤¾à¤¤ à¤°à¥‚à¤ªà¤¾à¤‚à¤¤à¤° à¤•à¤°à¤¤ à¤†à¤¹à¥‹à¤¤ (Saaras v3)...",
    llmStep: "Sarvam-105B à¤‰à¤¤à¥à¤¤à¤° à¤¤à¤¯à¤¾à¤° à¤•à¤°à¤¤ à¤†à¤¹à¥‡...",
    ttsStep: "à¤†à¤µà¤¾à¤œ à¤¤à¤¯à¤¾à¤° à¤•à¤°à¤¤ à¤†à¤¹à¥‹à¤¤ (Bulbul v3)...",
    translitStep: "à¤°à¥‹à¤®à¤¨ à¤²à¤¿à¤ªà¥€ à¤¤à¤¯à¤¾à¤° à¤•à¤°à¤¤ à¤†à¤¹à¥‹à¤¤...",
    docIdlePrompt: "à¤à¤–à¤¾à¤¦à¥à¤¯à¤¾ à¤•à¤¾à¤—à¤¦à¤ªà¤¤à¥à¤°à¤¾à¤šà¤¾ à¤«à¥‹à¤Ÿà¥‹ à¤•à¤¾à¤¢à¤¾ à¤•à¤¿à¤‚à¤µà¤¾ à¤…à¤ªà¤²à¥‹à¤¡ à¤•à¤°à¤¾",
    docDropTitle: "à¤‡à¤¥à¥‡ à¤•à¥à¤²à¤¿à¤• à¤•à¤°à¤¾",
    docDropSub: "à¤†à¤§à¤¾à¤° à¤•à¤¾à¤°à¥à¤¡, à¤°à¥‡à¤¶à¤¨ à¤•à¤¾à¤°à¥à¤¡, à¤•à¤¿à¤‚à¤µà¤¾ à¤•à¥‹à¤£à¤¤à¥‡à¤¹à¥€ à¤¸à¤°à¤•à¤¾à¤°à¥€ à¤•à¤¾à¤—à¤¦à¤ªà¤¤à¥à¤°",
    docCamera: "à¤•à¥…à¤®à¥‡à¤°à¤¾",
    docUpload: "à¤—à¥…à¤²à¤°à¥€à¤¤à¥‚à¤¨ à¤¨à¤¿à¤µà¤¡à¤¾",
    docOcrStep: "à¤•à¤¾à¤—à¤¦à¤ªà¤¤à¥à¤° à¤µà¤¾à¤šà¤¤ à¤†à¤¹à¥‹à¤¤ (Sarvam Vision OCR)...",
    docLidStep: "à¤­à¤¾à¤·à¤¾ à¤“à¤³à¤–à¤¤ à¤†à¤¹à¥‹à¤¤ (Language ID)...",
    docLlmStep: "Sarvam-105B à¤¸à¤®à¤œà¤¾à¤µà¥‚à¤¨ à¤¸à¤¾à¤‚à¤—à¤¤ à¤†à¤¹à¥‡...",
    docAnswerLabel: "à¤¹à¥‡ à¤•à¤¾à¤—à¤¦à¤ªà¤¤à¥à¤° à¤•à¤¾à¤¯ à¤†à¤¹à¥‡",
    docDetailsTitle: "à¤®à¥à¤–à¥à¤¯ à¤®à¤¾à¤¹à¤¿à¤¤à¥€",
    docStepsTitle: "à¤ªà¥à¤¢à¥‡ à¤•à¤¾à¤¯ à¤•à¤°à¤¾à¤µà¥‡",
    docNewScan: "à¤¨à¤µà¥€à¤¨ à¤•à¤¾à¤—à¤¦à¤ªà¤¤à¥à¤° à¤¸à¥à¤•à¥…à¤¨ à¤•à¤°à¤¾",
    docError: "à¤•à¤¾à¤—à¤¦à¤ªà¤¤à¥à¤° à¤µà¤¾à¤šà¤¤à¤¾à¤¨à¤¾ à¤¸à¤®à¤¸à¥à¤¯à¤¾ à¤†à¤²à¥€. à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¸à¥à¤ªà¤·à¥à¤Ÿ à¤«à¥‹à¤Ÿà¥‹ à¤˜à¥‡à¤Šà¤¨ à¤ªà¥à¤¨à¥à¤¹à¤¾ à¤ªà¥à¤°à¤¯à¤¤à¥à¤¨ à¤•à¤°à¤¾.",
  },
  "ta-IN": {
    tabVoice: "à®•à¯à®°à®²à¯ à®®à¯‚à®²à®®à¯ à®•à¯‡à®³à¯à®™à¯à®•à®³à¯",
    tabDoc: "à®†à®µà®£à®¤à¯à®¤à¯ˆ à®¸à¯à®•à¯‡à®©à¯ à®šà¯†à®¯à¯à®¯à¯à®™à¯à®•à®³à¯",
    idlePrompt: "à®‰à®™à¯à®•à®³à¯ à®•à¯‡à®³à¯à®µà®¿à®¯à¯ˆà®ªà¯ à®ªà¯‡à®šà¯à®™à¯à®•à®³à¯ à®…à®²à¯à®²à®¤à¯ à®•à¯€à®´à¯‡ à®¤à¯‡à®°à¯à®¨à¯à®¤à¯†à®Ÿà¯à®•à¯à®•à®µà¯à®®à¯",
    listening: "à®•à¯‡à®Ÿà¯à®•à®¿à®±à¯‡à®©à¯...",
    listeningSub: "à®ªà¯‡à®šà¯à®µà®¤à¯ˆ à®¨à®¿à®±à¯à®¤à¯à®¤ à®•à¯€à®´à¯‡ à®…à®´à¯à®¤à¯à®¤à®µà¯à®®à¯",
    stop: "à®¨à®¿à®±à¯à®¤à¯à®¤à¯",
    yourQuestion: "à®‰à®™à¯à®•à®³à¯ à®•à¯‡à®³à¯à®µà®¿",
    answer: "Sarkar Sahayak à®ªà®¤à®¿à®²à¯",
    listenAudio: "à®•à¯à®°à®²à®¿à®²à¯ à®•à¯‡à®³à¯à®™à¯à®•à®³à¯ Â· Bulbul v3",
    newQuestion: "à®ªà¯à®¤à®¿à®¯ à®•à¯‡à®³à¯à®µà®¿ à®•à¯‡à®³à¯à®™à¯à®•à®³à¯",
    whereToGo: "à®Žà®™à¯à®•à¯ à®šà¯†à®²à¯à®² à®µà¯‡à®£à¯à®Ÿà¯à®®à¯",
    feeTimeline: "à®•à®Ÿà¯à®Ÿà®£à®®à¯ / à®•à®¾à®²à®®à¯",
    documents: "à®†à®µà®£à®™à¯à®•à®³à¯ à®ªà®Ÿà¯à®Ÿà®¿à®¯à®²à¯",
    error: "à®à®¤à¯‹ à®¤à®µà®±à¯ à®¨à®Ÿà®¨à¯à®¤à®¤à¯. à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯.",
    micError: "à®®à¯ˆà®•à¯à®°à¯‹à®ƒà®ªà¯‹à®©à¯ à®…à®©à¯à®®à®¤à®¿ à®•à®¿à®Ÿà¯ˆà®•à¯à®•à®µà®¿à®²à¯à®²à¯ˆ. à®…à®©à¯à®®à®¤à®¿ à®…à®³à®¿à®¤à¯à®¤à¯ à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯.",
    retry: "à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿ à®šà¯†à®¯à¯",
    sttStep: "à®•à¯à®°à®²à¯ˆ à®‰à®°à¯ˆà®¯à®¾à®• à®®à®¾à®±à¯à®±à¯à®•à®¿à®±à¯‹à®®à¯ (Saaras v3)...",
    llmStep: "Sarvam-105B à®ªà®¤à®¿à®²à¯ˆà®¤à¯ à®¤à®¯à®¾à®°à®¿à®•à¯à®•à®¿à®±à®¤à¯...",
    ttsStep: "à®•à¯à®°à®²à¯ˆ à®‰à®°à¯à®µà®¾à®•à¯à®•à¯à®•à®¿à®±à¯‹à®®à¯ (Bulbul v3)...",
    translitStep: "à®°à¯‹à®®à®©à¯ à®Žà®´à¯à®¤à¯à®¤à¯à®°à¯à®µà¯ˆ à®‰à®°à¯à®µà®¾à®•à¯à®•à¯à®•à®¿à®±à¯‹à®®à¯...",
    docIdlePrompt: "à®†à®µà®£à®¤à¯à®¤à®¿à®©à¯ à®ªà¯à®•à¯ˆà®ªà¯à®ªà®Ÿà®¤à¯à®¤à¯ˆ à®Žà®Ÿà¯à®•à¯à®•à®µà¯à®®à¯ à®…à®²à¯à®²à®¤à¯ à®ªà®¤à®¿à®µà¯‡à®±à¯à®±à®µà¯à®®à¯",
    docDropTitle: "à®‡à®™à¯à®•à¯‡ à®•à®¿à®³à®¿à®•à¯ à®šà¯†à®¯à¯à®¯à®µà¯à®®à¯",
    docDropSub: "à®†à®¤à®¾à®°à¯ à®•à®¾à®°à¯à®Ÿà¯, à®°à¯‡à®·à®©à¯ à®•à®¾à®°à¯à®Ÿà¯, à®…à®²à¯à®²à®¤à¯ à®Žà®¨à¯à®¤ à®…à®°à®šà¯ à®†à®µà®£à®®à¯à®®à¯",
    docCamera: "à®•à¯‡à®®à®°à®¾",
    docUpload: "à®•à¯‡à®²à®°à®¿à®¯à®¿à®²à¯ à®‡à®°à¯à®¨à¯à®¤à¯ à®¤à¯‡à®°à¯à®¨à¯à®¤à¯†à®Ÿà¯",
    docOcrStep: "à®†à®µà®£à®¤à¯à®¤à¯ˆà®ªà¯ à®ªà®Ÿà®¿à®•à¯à®•à®¿à®±à¯‹à®®à¯ (Sarvam Vision OCR)...",
    docLidStep: "à®®à¯Šà®´à®¿à®¯à¯ˆà®•à¯ à®•à®£à¯à®Ÿà®±à®¿à®•à®¿à®±à¯‹à®®à¯ (Language ID)...",
    docLlmStep: "Sarvam-105B à®µà®¿à®³à®•à¯à®•à¯à®•à®¿à®±à®¤à¯...",
    docAnswerLabel: "à®‡à®¤à¯ à®Žà®©à¯à®© à®†à®µà®£à®®à¯",
    docDetailsTitle: "à®®à¯à®•à¯à®•à®¿à®¯ à®¤à®•à®µà®²à¯",
    docStepsTitle: "à®…à®Ÿà¯à®¤à¯à®¤à¯ à®Žà®©à¯à®© à®šà¯†à®¯à¯à®µà®¤à¯",
    docNewScan: "à®ªà¯à®¤à®¿à®¯ à®†à®µà®£à®¤à¯à®¤à¯ˆ à®¸à¯à®•à¯‡à®©à¯ à®šà¯†à®¯à¯à®¯à®µà¯à®®à¯",
    docError: "à®†à®µà®£à®¤à¯à®¤à¯ˆà®ªà¯ à®ªà®Ÿà®¿à®ªà¯à®ªà®¤à®¿à®²à¯ à®šà®¿à®•à¯à®•à®²à¯. à®¤à¯†à®³à®¿à®µà®¾à®© à®ªà¯à®•à¯ˆà®ªà¯à®ªà®Ÿà®®à¯ à®Žà®Ÿà¯à®¤à¯à®¤à¯ à®®à¯€à®£à¯à®Ÿà¯à®®à¯ à®®à¯à®¯à®±à¯à®šà®¿à®•à¯à®•à®µà¯à®®à¯.",
  },
  "en-IN": {
    tabVoice: "Ask by Voice",
    tabDoc: "Scan a Document",
    idlePrompt: "Speak your question or pick one below",
    listening: "Listening...",
    listeningSub: "Press below to stop speaking",
    stop: "Stop",
    yourQuestion: "Your question",
    answer: "Sarkar Sahayak's answer",
    listenAudio: "Listen to audio Â· Bulbul v3",
    newQuestion: "Ask a new question",
    whereToGo: "Where to go",
    feeTimeline: "Fee / Timeline",
    documents: "Documents checklist",
    error: "Something went wrong. Please try again.",
    micError: "Microphone permission denied. Please allow access and try again.",
    retry: "Try again",
    sttStep: "Converting speech to text (Saaras v3)...",
    llmStep: "Sarvam-105B is preparing an answer...",
    ttsStep: "Generating voice reply (Bulbul v3)...",
    translitStep: "Generating Roman script reading aid...",
    docIdlePrompt: "Take a photo of a document or upload one",
    docDropTitle: "Click here",
    docDropSub: "Aadhaar card, ration card, or any government document",
    docCamera: "Camera",
    docUpload: "Choose from gallery",
    docOcrStep: "Reading the document (Sarvam Vision OCR)...",
    docLidStep: "Detecting language (Language ID)...",
    docLlmStep: "Sarvam-105B is explaining...",
    docAnswerLabel: "What this document is",
    docDetailsTitle: "Key details",
    docStepsTitle: "What to do next",
    docNewScan: "Scan another document",
    docError: "Couldn't read the document. Please try a clearer photo.",
  },
};

const CHIPS = {
  "hi-IN": [
    { q: "à¤°à¤¾à¤¶à¤¨ à¤•à¤¾à¤°à¥à¤¡ à¤•à¥ˆà¤¸à¥‡ à¤¬à¤¨à¤µà¤¾à¤à¤‚?", label: "à¤°à¤¾à¤¶à¤¨ à¤•à¤¾à¤°à¥à¤¡" },
    { q: "PM Kisan à¤¯à¥‹à¤œà¤¨à¤¾ à¤•à¥€ à¤œà¤¾à¤¨à¤•à¤¾à¤°à¥€ à¤¦à¥‡à¤‚", label: "PM Kisan" },
    { q: "à¤†à¤¯à¥à¤·à¥à¤®à¤¾à¤¨ à¤­à¤¾à¤°à¤¤ à¤•à¤¾à¤°à¥à¤¡ à¤•à¥ˆà¤¸à¥‡ à¤¬à¤¨à¥‡à¤—à¤¾?", label: "à¤†à¤¯à¥à¤·à¥à¤®à¤¾à¤¨ à¤­à¤¾à¤°à¤¤" },
    { q: "MNREGA à¤®à¥‡à¤‚ à¤•à¤¾à¤® à¤•à¥ˆà¤¸à¥‡ à¤®à¤¿à¤²à¥‡à¤—à¤¾?", label: " MNREGA" },
    { q: "à¤†à¤§à¤¾à¤° à¤¸à¥‡ à¤ªà¥ˆà¤¨ à¤²à¤¿à¤‚à¤• à¤•à¥ˆà¤¸à¥‡ à¤•à¤°à¥‡à¤‚?", label: "à¤†à¤§à¤¾à¤°-à¤ªà¥ˆà¤¨ à¤²à¤¿à¤‚à¤•" },
  ],
  "mr-IN": [
    { q: "à¤°à¥‡à¤¶à¤¨ à¤•à¤¾à¤°à¥à¤¡ à¤•à¤¸à¥‡ à¤¬à¤¨à¤µà¤¾à¤¯à¤šà¥‡?", label: "à¤°à¥‡à¤¶à¤¨ à¤•à¤¾à¤°à¥à¤¡" },
    { q: "PM Kisan à¤¯à¥‹à¤œà¤¨à¥‡à¤šà¥€ à¤®à¤¾à¤¹à¤¿à¤¤à¥€ à¤¦à¥à¤¯à¤¾", label: "PM Kisan" },
    { q: "à¤†à¤¯à¥à¤·à¥à¤®à¤¾à¤¨ à¤­à¤¾à¤°à¤¤ à¤•à¤¾à¤°à¥à¤¡ à¤•à¤¸à¥‡ à¤¬à¤¨à¤µà¤¾à¤¯à¤šà¥‡?", label: "à¤†à¤¯à¥à¤·à¥à¤®à¤¾à¤¨ à¤­à¤¾à¤°à¤¤" },
    { q: "à¤®à¤¨à¤°à¥‡à¤—à¤¾à¤®à¤§à¥à¤¯à¥‡ à¤•à¤¾à¤® à¤•à¤¸à¥‡ à¤®à¤¿à¤³à¥‡à¤²?", label: " à¤®à¤¨à¤°à¥‡à¤—à¤¾" },
    { q: "à¤†à¤§à¤¾à¤° à¤†à¤£à¤¿ à¤ªà¥…à¤¨ à¤²à¤¿à¤‚à¤• à¤•à¤¸à¥‡ à¤•à¤°à¤¾à¤¯à¤šà¥‡?", label: "à¤†à¤§à¤¾à¤°-à¤ªà¥…à¤¨ à¤²à¤¿à¤‚à¤•" },
  ],
  "ta-IN": [
    { q: "à®°à¯‡à®·à®©à¯ à®•à®¾à®°à¯à®Ÿà¯ à®Žà®ªà¯à®ªà®Ÿà®¿ à®ªà¯†à®±à¯à®µà®¤à¯?", label: "à®°à¯‡à®·à®©à¯ à®•à®¾à®°à¯à®Ÿà¯" },
    { q: "PM Kisan à®¤à®¿à®Ÿà¯à®Ÿà®®à¯ à®ªà®±à¯à®±à®¿ à®šà¯Šà®²à¯à®²à¯à®™à¯à®•à®³à¯", label: "PM Kisan" },
    { q: "à®†à®¯à¯à®·à¯à®®à®¾à®©à¯ à®ªà®¾à®°à®¤à¯ à®•à®¾à®°à¯à®Ÿà¯ à®Žà®ªà¯à®ªà®Ÿà®¿ à®ªà¯†à®±à¯à®µà®¤à¯?", label: "à®†à®¯à¯à®·à¯à®®à®¾à®©à¯ à®ªà®¾à®°à®¤à¯" },
    { q: "MNREGA-à®µà®¿à®²à¯ à®µà¯‡à®²à¯ˆ à®Žà®ªà¯à®ªà®Ÿà®¿ à®ªà¯†à®±à¯à®µà®¤à¯?", label: " MNREGA" },
    { q: "à®†à®¤à®¾à®°à¯ à®®à®±à¯à®±à¯à®®à¯ à®ªà®¾à®©à¯ à®‡à®£à¯ˆà®ªà¯à®ªà®¤à¯ à®Žà®ªà¯à®ªà®Ÿà®¿?", label: "à®†à®¤à®¾à®°à¯-à®ªà®¾à®©à¯" },
  ],
  "en-IN": [
    { q: "How do I get a ration card?", label: "Ration Card" },
    { q: "Tell me about the PM Kisan scheme", label: "PM Kisan" },
    { q: "How do I get an Ayushman Bharat card?", label: "Ayushman Bharat" },
    { q: "How do I get work under MNREGA?", label: " MNREGA" },
    { q: "How do I link Aadhaar with PAN?", label: "Aadhaar-PAN Link" },
  ],
};

const LANG_NAMES = {
  "hi-IN": "Hindi", "mr-IN": "Marathi", "ta-IN": "Tamil", "te-IN": "Telugu",
  "bn-IN": "Bengali", "gu-IN": "Gujarati", "kn-IN": "Kannada",
  "ml-IN": "Malayalam", "pa-IN": "Punjabi", "od-IN": "Odia", "en-IN": "English",
  "unknown": "Unknown",
};

function cleanText(value) {
  return String(value || "")
    .replace(/\u00f0\u0178\S*\s*/g, "")
    .replace(/\u00c3\u00b0\u00c5\u00b8\S*\s*/g, "")
    .replace(/[\u2600-\u27BF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------
// Theme switching
// ---------------------------------------------------------------------------
const themeToggle = document.getElementById("theme-toggle");
const themeIcon = document.getElementById("theme-icon");
const storedTheme = localStorage.getItem("sarkar-theme");
const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

function setTheme(theme) {
  document.body.dataset.theme = theme;
  localStorage.setItem("sarkar-theme", theme);
  themeToggle.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  themeIcon.innerHTML = theme === "dark"
    ? '<path d="M21 12.79A9 9 0 0 1 11.21 3a7 7 0 1 0 9.79 9.79z"/>'
    : '<path d="M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zm0 4a1 1 0 0 1-1-1v-1a1 1 0 1 1 2 0v1a1 1 0 0 1-1 1zm0-18a1 1 0 0 1-1-1V2a1 1 0 1 1 2 0v1a1 1 0 0 1-1 1zM4.93 19.07a1 1 0 0 1 0-1.41l.7-.71a1 1 0 0 1 1.42 1.42l-.71.7a1 1 0 0 1-1.41 0zM16.95 7.05a1 1 0 0 1 0-1.42l.71-.7a1 1 0 0 1 1.41 1.41l-.7.71a1 1 0 0 1-1.42 0zM2 13a1 1 0 1 1 0-2h1a1 1 0 1 1 0 2H2zm19 0a1 1 0 1 1 0-2h1a1 1 0 1 1 0 2h-1zM5.63 7.05l-.7-.71a1 1 0 0 1 1.41-1.41l.71.7a1 1 0 0 1-1.42 1.42zm12.03 12.02-.71-.7a1 1 0 0 1 1.42-1.42l.7.71a1 1 0 0 1-1.41 1.41z"/>';
}

themeToggle.addEventListener("click", () => {
  setTheme(document.body.dataset.theme === "dark" ? "light" : "dark");
});

setTheme(storedTheme || preferredTheme);

// ---------------------------------------------------------------------------
// Tab switching
// ---------------------------------------------------------------------------
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`panel-${btn.dataset.tab}`).classList.add("active");
  });
});

// ---------------------------------------------------------------------------
// Language switching
// ---------------------------------------------------------------------------
document.getElementById("lang-switch").addEventListener("click", (e) => {
  const btn = e.target.closest(".lang-btn");
  if (!btn) return;
  document.querySelectorAll(".lang-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  currentLang = btn.dataset.lang;
  applyLanguage();
});

function applyLanguage() {
  const t = LABELS[currentLang];

  document.getElementById("tab-voice-label").textContent = cleanText(t.tabVoice);
  document.getElementById("tab-doc-label").textContent = cleanText(t.tabDoc);

  // Voice tab
  document.getElementById("idle-prompt").textContent = cleanText(t.idlePrompt);
  document.getElementById("listening-label").textContent = cleanText(t.listening);
  document.getElementById("listening-sub").textContent = cleanText(t.listeningSub);
  document.getElementById("stop-btn").textContent = cleanText(t.stop);
  document.getElementById("voice-q-label").textContent = cleanText(t.yourQuestion);
  document.getElementById("voice-q-label-done").textContent = cleanText(t.yourQuestion);
  document.getElementById("voice-answer-label").textContent = cleanText(t.answer);
  document.getElementById("voice-checklist-title").textContent = cleanText(t.documents);
  document.getElementById("voice-where-label").textContent = cleanText(t.whereToGo);
  document.getElementById("voice-fee-label").textContent = cleanText(t.feeTimeline);
  document.getElementById("voice-new-question-btn").querySelector("span").textContent = cleanText(t.newQuestion);

  // Document tab
  document.getElementById("doc-idle-prompt").textContent = cleanText(t.docIdlePrompt);
  document.getElementById("doc-drop-title").textContent = cleanText(t.docDropTitle);
  document.getElementById("doc-drop-sub").textContent = cleanText(t.docDropSub);
  document.getElementById("doc-camera-label").textContent = cleanText(t.docCamera);
  document.getElementById("doc-upload-label").textContent = cleanText(t.docUpload);
  document.getElementById("doc-answer-label").textContent = cleanText(t.docAnswerLabel);
  document.getElementById("doc-details-title").textContent = cleanText(t.docDetailsTitle);
  document.getElementById("doc-steps-title").textContent = cleanText(t.docStepsTitle);
  document.getElementById("doc-where-label").textContent = cleanText(t.whereToGo);
  document.getElementById("doc-new-scan-btn").querySelector("span").textContent = cleanText(t.docNewScan);

  // Rebuild voice chips
  const chipsContainer = document.getElementById("chips");
  chipsContainer.innerHTML = "";
  CHIPS[currentLang].forEach((c) => {
    const span = document.createElement("span");
    span.className = "chip";
    span.textContent = cleanText(c.label);
    span.dataset.q = c.q;
    span.addEventListener("click", () => askTextQuestion(c.q));
    chipsContainer.appendChild(span);
  });
}

// =============================================================================
// VOICE TAB
// =============================================================================
const voiceStates = {
  idle: document.getElementById("voice-state-idle"),
  listening: document.getElementById("voice-state-listening"),
  processing: document.getElementById("voice-state-processing"),
  done: document.getElementById("voice-state-done"),
  error: document.getElementById("voice-state-error"),
};

function showVoiceState(name) {
  Object.values(voiceStates).forEach((el) => el.classList.remove("active"));
  voiceStates[name].classList.add("active");
}

const micBtn = document.getElementById("mic-btn");
const stopBtn = document.getElementById("stop-btn");
const ripple1 = document.getElementById("ripple1");
const ripple2 = document.getElementById("ripple2");

micBtn.addEventListener("click", startRecording);
stopBtn.addEventListener("click", stopRecording);

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = (e) => audioChunks.push(e.data);
    mediaRecorder.onstop = handleRecordingStop;
    mediaRecorder.start();

    ripple1.classList.add("active");
    ripple2.classList.add("active");
    showVoiceState("listening");
  } catch (err) {
    showVoiceError(LABELS[currentLang].micError);
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
    mediaRecorder.stream.getTracks().forEach((track) => track.stop());
  }
  ripple1.classList.remove("active");
  ripple2.classList.remove("active");
}

async function handleRecordingStop() {
  const blob = new Blob(audioChunks, { type: "audio/webm" });
  const t = LABELS[currentLang];

  showVoiceState("processing");
  document.getElementById("voice-processing-question").textContent = "...";
  resetVoiceSteps();
  setStepActive("voice-step-stt", t.sttStep);

  const formData = new FormData();
  formData.append("audio", blob, "recording.webm");
  formData.append("preferred_language", currentLang);

  try {
    const res = await fetch(`${API_BASE}/api/voice-query`, { method: "POST", body: formData });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    const data = await res.json();
    document.getElementById("voice-processing-question").textContent = data.transcript;
    setStepDone("voice-step-stt");

    setStepActive("voice-step-llm", t.llmStep);
    await sleep(250);
    setStepDone("voice-step-llm");

    setStepActive("voice-step-tts", t.ttsStep);
    await sleep(200);
    setStepDone("voice-step-tts");

    if (data.transliteration) {
      setStepActive("voice-step-translit", t.translitStep);
      await sleep(150);
      setStepDone("voice-step-translit");
    }

    renderVoiceAnswer(data);
  } catch (err) {
    console.error(err);
    showVoiceError(t.error);
  }
}

async function askTextQuestion(question) {
  const t = LABELS[currentLang];
  showVoiceState("processing");
  document.getElementById("voice-processing-question").textContent = question;
  resetVoiceSteps();
  setStepDone("voice-step-stt"); // no STT needed for chip questions
  setStepActive("voice-step-llm", t.llmStep);

  const formData = new FormData();
  formData.append("text", question);
  formData.append("preferred_language", currentLang);

  try {
    const res = await fetch(`${API_BASE}/api/text-query`, { method: "POST", body: formData });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    const data = await res.json();
    setStepDone("voice-step-llm");

    setStepActive("voice-step-tts", t.ttsStep);
    await sleep(200);
    setStepDone("voice-step-tts");

    if (data.transliteration) {
      setStepActive("voice-step-translit", t.translitStep);
      await sleep(150);
      setStepDone("voice-step-translit");
    }

    renderVoiceAnswer(data);
  } catch (err) {
    console.error(err);
    showVoiceError(t.error);
  }
}

function resetVoiceSteps() {
  ["voice-step-stt", "voice-step-llm", "voice-step-tts", "voice-step-translit"].forEach((id) => {
    const el = document.getElementById(id);
    el.style.display = "none";
    el.classList.remove("done");
    const spinnerHtml = '<div class="spinner"></div>';
    if (!el.querySelector(".spinner")) {
      el.innerHTML = spinnerHtml + "<span></span>";
    }
  });
}

function renderVoiceAnswer(data) {
  const t = LABELS[currentLang];
  const answer = data.answer || {};

  document.getElementById("voice-done-question").textContent = data.transcript || "";
  document.getElementById("voice-answer-text").textContent = answer.voice_answer || t.error;

  // Meta pills: detected language -> answer language
  const pills = document.getElementById("voice-meta-pills");
  pills.innerHTML = "";
  if (data.detected_language) {
    pills.appendChild(makePill(`Detected: ${LANG_NAMES[data.detected_language] || data.detected_language}`, "#7F77DD"));
  }
  if (data.answer_language) {
    pills.appendChild(makePill(`Reply: ${LANG_NAMES[data.answer_language] || data.answer_language}`, "#1D9E75"));
  }

  // Transliteration
  const translitEl = document.getElementById("voice-translit-text");
  if (data.transliteration) {
    translitEl.style.display = "block";
    translitEl.textContent = data.transliteration;
  } else {
    translitEl.style.display = "none";
  }

  // Audio player
  const audioPlayer = document.getElementById("voice-audio-player");
  const audioEl = document.getElementById("audio-element");
  if (data.audio_base64) {
    audioEl.src = "data:audio/wav;base64," + data.audio_base64;
    audioPlayer.style.display = "flex";
    document.getElementById("voice-audio-label").textContent = cleanText(t.listenAudio);
    resetPlayer("voice");
  } else {
    audioPlayer.style.display = "none";
  }

  // Checklist
  const checklistCard = document.getElementById("voice-checklist-card");
  const docs = answer.documents || [];
  if (docs.length > 0) {
    checklistCard.style.display = "block";
    document.getElementById("voice-checklist-title").textContent = cleanText(answer.scheme_name || t.documents);
    const body = document.getElementById("voice-checklist-body");
    body.innerHTML = "";
    docs.forEach((doc, i) => {
      const row = document.createElement("div");
      row.className = "doc-item";
      row.innerHTML = `
        <div class="doc-checkbox" data-idx="${i}">
          <svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>
        </div>
        <span class="doc-label hindi">${escapeHtml(doc)}</span>
      `;
      row.addEventListener("click", () => toggleDoc(row, "voice"));
      body.appendChild(row);
    });
    document.getElementById("voice-checklist-count").textContent = `0 / ${docs.length}`;
    document.getElementById("voice-where-to-go").textContent = answer.where_to_go || "â€”";
    document.getElementById("voice-fee-timeline").textContent =
      [answer.fee, answer.timeline].filter(Boolean).join(" Â· ") || "â€”";
  } else {
    checklistCard.style.display = "none";
  }

  showVoiceState("done");
}

function showVoiceError(message) {
  document.getElementById("voice-error-message").textContent = message;
  const retryBtn = document.getElementById("voice-error-retry-btn");
  retryBtn.querySelector("span").textContent = cleanText(LABELS[currentLang].retry);
  showVoiceState("error");
}

document.getElementById("voice-new-question-btn").addEventListener("click", () => {
  document.getElementById("audio-element").pause();
  resetPlayer("voice");
  showVoiceState("idle");
});
document.getElementById("voice-error-retry-btn").addEventListener("click", () => showVoiceState("idle"));

// =============================================================================
// DOCUMENT TAB
// =============================================================================
const docStates = {
  idle: document.getElementById("doc-state-idle"),
  processing: document.getElementById("doc-state-processing"),
  done: document.getElementById("doc-state-done"),
  error: document.getElementById("doc-state-error"),
};

function showDocState(name) {
  Object.values(docStates).forEach((el) => el.classList.remove("active"));
  docStates[name].classList.add("active");
}

const docFileInput = document.getElementById("doc-file-input");
const docCameraInput = document.getElementById("doc-camera-input");
const docDrop = document.getElementById("doc-drop");
const docCameraBtn = document.getElementById("doc-camera-btn");
const docUploadBtn = document.getElementById("doc-upload-btn");

docDrop.addEventListener("click", () => docFileInput.click());
docUploadBtn.addEventListener("click", () => docFileInput.click());
docCameraBtn.addEventListener("click", () => docCameraInput.click());

docFileInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file) handleDocumentUpload(file);
});
docCameraInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file) handleDocumentUpload(file);
});

async function handleDocumentUpload(file) {
  selectedDocFile = file;
  const t = LABELS[currentLang];
  const previewUrl = URL.createObjectURL(file);

  document.getElementById("doc-preview-img").src = previewUrl;
  showDocState("processing");
  resetDocSteps();
  setStepActive("doc-step-ocr", t.docOcrStep);

  const formData = new FormData();
  formData.append("image", file);
  formData.append("preferred_language", currentLang);

  try {
    const res = await fetch(`${API_BASE}/api/document-query`, { method: "POST", body: formData });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }
    const data = await res.json();
    setStepDone("doc-step-ocr");

    setStepActive("doc-step-lid", t.docLidStep);
    await sleep(150);
    setStepDone("doc-step-lid");

    setStepActive("doc-step-llm", t.docLlmStep);
    await sleep(250);
    setStepDone("doc-step-llm");

    if (data.audio_base64) {
      setStepActive("doc-step-tts", LABELS[currentLang].ttsStep);
      await sleep(150);
      setStepDone("doc-step-tts");
    }

    document.getElementById("doc-done-img").src = previewUrl;
    renderDocumentAnswer(data);
  } catch (err) {
    console.error(err);
    showDocError(err.message && err.message.length < 200 ? err.message : t.docError);
  }
}

function resetDocSteps() {
  ["doc-step-ocr", "doc-step-lid", "doc-step-llm", "doc-step-tts"].forEach((id) => {
    const el = document.getElementById(id);
    el.style.display = "none";
    el.classList.remove("done");
    if (!el.querySelector(".spinner")) {
      el.innerHTML = '<div class="spinner"></div><span></span>';
    }
  });
}

function renderDocumentAnswer(data) {
  const t = LABELS[currentLang];
  const answer = data.answer || {};

  document.getElementById("doc-answer-text").textContent = answer.voice_answer || t.docError;

  // Meta pills: document language -> answer language
  const pills = document.getElementById("doc-meta-pills");
  pills.innerHTML = "";
  if (data.document_language) {
    pills.appendChild(makePill(`Document: ${LANG_NAMES[data.document_language] || data.document_language}`, "#BA7517"));
  }
  if (data.answer_language) {
    pills.appendChild(makePill(`Reply: ${LANG_NAMES[data.answer_language] || data.answer_language}`, "#1D9E75"));
  }
  if (answer.document_type) {
    pills.appendChild(makePill(`Type: ${answer.document_type}`, "#7F77DD"));
  }

  // Transliteration
  const translitEl = document.getElementById("doc-translit-text");
  if (data.transliteration) {
    translitEl.style.display = "block";
    translitEl.textContent = data.transliteration;
  } else {
    translitEl.style.display = "none";
  }

  // Audio player
  const audioPlayer = document.getElementById("doc-audio-player");
  const audioEl = document.getElementById("audio-element");
  if (data.audio_base64) {
    audioEl.src = "data:audio/wav;base64," + data.audio_base64;
    audioPlayer.style.display = "flex";
    document.getElementById("doc-audio-label").textContent = cleanText(t.listenAudio);
    resetPlayer("doc");
  } else {
    audioPlayer.style.display = "none";
  }

  // Key details
  const detailsCard = document.getElementById("doc-details-card");
  const details = answer.key_details || [];
  if (details.length > 0) {
    detailsCard.style.display = "block";
    const body = document.getElementById("doc-details-body");
    body.innerHTML = "";
    details.forEach((d) => {
      const row = document.createElement("div");
      row.className = "info-item";
      row.innerHTML = `<div class="info-bullet amber"></div><span class="hindi">${escapeHtml(d)}</span>`;
      body.appendChild(row);
    });
  } else {
    detailsCard.style.display = "none";
  }

  // Next steps
  const stepsCard = document.getElementById("doc-steps-card");
  const steps = answer.next_steps || [];
  if (steps.length > 0) {
    stepsCard.style.display = "block";
    const body = document.getElementById("doc-steps-body");
    body.innerHTML = "";
    steps.forEach((s) => {
      const row = document.createElement("div");
      row.className = "info-item";
      row.innerHTML = `<div class="info-bullet"></div><span class="hindi">${escapeHtml(s)}</span>`;
      body.appendChild(row);
    });
    const whereRow = document.getElementById("doc-where-row");
    if (answer.where_to_go) {
      whereRow.style.display = "flex";
      document.getElementById("doc-where-to-go").textContent = answer.where_to_go;
    } else {
      whereRow.style.display = "none";
    }
  } else {
    stepsCard.style.display = "none";
  }

  showDocState("done");
}

function showDocError(message) {
  document.getElementById("doc-error-message").textContent = message;
  const retryBtn = document.getElementById("doc-error-retry-btn");
  retryBtn.querySelector("span").textContent = cleanText(LABELS[currentLang].retry);
  showDocState("error");
}

document.getElementById("doc-new-scan-btn").addEventListener("click", () => {
  document.getElementById("audio-element").pause();
  resetPlayer("doc");
  docFileInput.value = "";
  docCameraInput.value = "";
  selectedDocFile = null;
  showDocState("idle");
});
document.getElementById("doc-error-retry-btn").addEventListener("click", () => showDocState("idle"));

// =============================================================================
// SHARED HELPERS
// =============================================================================
function setStepActive(id, label) {
  const el = document.getElementById(id);
  el.style.display = "flex";
  el.querySelector("span").textContent = cleanText(label);
}

function setStepDone(id) {
  const el = document.getElementById(id);
  el.classList.add("done");
  const spinner = el.querySelector(".spinner");
  if (spinner) {
    spinner.outerHTML =
      '<div class="step-check"><svg width="10" height="10" viewBox="0 0 24 24" fill="#0F6E56"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg></div>';
  }
}

function toggleDoc(row, prefix) {
  const checkbox = row.querySelector(".doc-checkbox");
  const label = row.querySelector(".doc-label");
  const checked = checkbox.classList.toggle("checked");
  label.classList.toggle("done", checked);

  const total = document.querySelectorAll(`#${prefix}-checklist-body .doc-checkbox`).length;
  const done = document.querySelectorAll(`#${prefix}-checklist-body .doc-checkbox.checked`).length;
  document.getElementById(`${prefix}-checklist-count`).textContent = `${done} / ${total}`;
}

function makePill(text, color) {
  const span = document.createElement("span");
  span.className = "meta-pill";
  span.innerHTML = `<span class="dot" style="background:${color}"></span>${escapeHtml(cleanText(text))}`;
  return span;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// ---------- Shared audio player ----------
const audioEl = document.getElementById("audio-element");

document.getElementById("voice-play-btn").addEventListener("click", () => togglePlay("voice"));
document.getElementById("doc-play-btn").addEventListener("click", () => togglePlay("doc"));

let activePlayerPrefix = null;

function togglePlay(prefix) {
  const playIcon = document.getElementById(`${prefix}-play-icon`);
  if (audioEl.paused || activePlayerPrefix !== prefix) {
    // If switching players, reset the other one's icon
    if (activePlayerPrefix && activePlayerPrefix !== prefix) {
      resetPlayer(activePlayerPrefix);
    }
    activePlayerPrefix = prefix;
    audioEl.play();
    playIcon.innerHTML = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';
  } else {
    audioEl.pause();
    playIcon.innerHTML = '<path d="M8 5v14l11-7z"/>';
  }
}

audioEl.addEventListener("timeupdate", () => {
  if (audioEl.duration && activePlayerPrefix) {
    const fill = document.getElementById(`${activePlayerPrefix}-progress-fill`);
    if (fill) fill.style.width = `${(audioEl.currentTime / audioEl.duration) * 100}%`;
  }
});

audioEl.addEventListener("ended", () => {
  if (activePlayerPrefix) resetPlayer(activePlayerPrefix);
});

function resetPlayer(prefix) {
  const fill = document.getElementById(`${prefix}-progress-fill`);
  const icon = document.getElementById(`${prefix}-play-icon`);
  if (fill) fill.style.width = "0%";
  if (icon) icon.innerHTML = '<path d="M8 5v14l11-7z"/>';
}

// ---------- Init ----------
applyLanguage();


