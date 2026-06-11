// Sarkar Sahayak — frontend logic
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
    tabVoice: "आवाज़ से पूछें",
    tabDoc: "दस्तावेज़ स्कैन करें",
    idlePrompt: "अपना सवाल बोलें या नीचे से चुनें",
    listening: "सुन रहा हूँ...",
    listeningSub: "बोलना बंद करने के लिए नीचे दबाएं",
    stop: "रोकें",
    yourQuestion: "आपका सवाल",
    answer: "Sarkar Sahayak का जवाब",
    listenAudio: "आवाज़ में सुनें · Bulbul v3",
    newQuestion: "नया सवाल पूछें",
    whereToGo: "कहाँ जाएं",
    feeTimeline: "फीस / समय",
    documents: "दस्तावेज़ सूची",
    error: "कुछ गड़बड़ हो गई। कृपया दोबारा कोशिश करें।",
    micError: "माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया अनुमति दें और दोबारा कोशिश करें।",
    retry: "फिर से कोशिश करें",
    sttStep: "आवाज़ को टेक्स्ट में बदल रहे हैं (Saaras v3)...",
    llmStep: "Sarvam-105B जवाब तैयार कर रहा है...",
    ttsStep: "आवाज़ बना रहे हैं (Bulbul v3)...",
    translitStep: "रोमन लिपि बना रहे हैं (Transliteration)...",
    // Document tab
    docIdlePrompt: "किसी दस्तावेज़ की फोटो लें या अपलोड करें",
    docDropTitle: "यहाँ क्लिक करें",
    docDropSub: "आधार कार्ड, राशन कार्ड, या कोई भी सरकारी दस्तावेज़",
    docCamera: "कैमरा",
    docUpload: "गैलरी से चुनें",
    docOcrStep: "दस्तावेज़ पढ़ रहे हैं (Sarvam Vision OCR)...",
    docLidStep: "भाषा पहचान रहे हैं (Language ID)...",
    docLlmStep: "Sarvam-105B समझा रहा है...",
    docAnswerLabel: "यह दस्तावेज़ क्या है",
    docDetailsTitle: "मुख्य जानकारी",
    docStepsTitle: "आगे क्या करें",
    docNewScan: "नया दस्तावेज़ स्कैन करें",
    docError: "दस्तावेज़ पढ़ने में समस्या हुई। कृपया साफ़ फोटो लेकर दोबारा कोशिश करें।",
  },
  "mr-IN": {
    tabVoice: "आवाजाने विचारा",
    tabDoc: "कागदपत्र स्कैन करा",
    idlePrompt: "तुमचा प्रश्न बोला किंवा खालीलपैकी निवडा",
    listening: "एकत आहे...",
    listeningSub: "बोलणे थांबवण्यासाठी खाली दाबा",
    stop: "थांबवा",
    yourQuestion: "तुमचा प्रश्न",
    answer: "Sarkar Sahayak चे उत्तर",
    listenAudio: "आवाजात एका · Bulbul v3",
    newQuestion: "नवीन प्रश्न विचारा",
    whereToGo: "कुठे जायचे",
    feeTimeline: "फी / वेळ",
    documents: "कागदपत्राांची यादी",
    error: "काहीतरी चुकले. कृपया पुन्हा प्रयत्न करा.",
    micError: "माईक्रोफोनची परवानगी मिळाली नाही. कृपया परवानगी द्या आणि पुन्हा प्रयत्न करा.",
    retry: "पुन्हा प्रयत्न करा",
    sttStep: "आवाजाचे मजकूरात रूपांतर करत आहोत (Saaras v3)...",
    llmStep: "Sarvam-105B उत्तर तयार करत आहे...",
    ttsStep: "आवाज तयार करत आहोत (Bulbul v3)...",
    translitStep: "रोमन लिपी तयार करत आहोत...",
    docIdlePrompt: "एखाद्या कागदपत्राचा फोटो काढा किंवा अपलोड करा",
    docDropTitle: "इथे क्लिक करा",
    docDropSub: "आधार कार्ड, रेशन कार्ड, किंवा कोणतेही सरकारी कागदपत्र",
    docCamera: "कॅमेरा",
    docUpload: "गॅलरीतून निवडा",
    docOcrStep: "कागदपत्र वाचत आहोत (Sarvam Vision OCR)...",
    docLidStep: "भाषा ओळखत आहोत (Language ID)...",
    docLlmStep: "Sarvam-105B समजावून सांगत आहे...",
    docAnswerLabel: "हे कागदपत्र काय आहे",
    docDetailsTitle: "मुख्य माहिती",
    docStepsTitle: "पुढे काय करावे",
    docNewScan: "नवीन कागदपत्र स्कैन करा",
    docError: "कागदपत्र वाचतांना समस्या आली. कृपया स्पष्ट फोटो घेऊन पुन्हा प्रयत्न करा.",
  },
  "ta-IN": {
    tabVoice: "குரலில் மூலமு கேளுங்கள்",
    tabDoc: "ஆவணத்தை சுகேன் செய்யுங்கள்",
    idlePrompt: "உங்கள் கேள்வி கேளுங்கள் அல்லது கீழ்ந்திருந்து தேர்ந்தெடுக்கவும்",
    listening: "கேட்கிறேன்...",
    listeningSub: "பேசுவதை நிறுத்த கீழே தொக்கவும்",
    stop: "நிறுத்து",
    yourQuestion: "உங்கள் கேள்வி",
    answer: "Sarkar Sahayak பதில்",
    listenAudio: "குரலில் கேளுங்கள் · Bulbul v3",
    newQuestion: "புதிய கேள்வி கேளுங்கள்",
    whereToGo: "எங்கு செல்ல வேண்டும்",
    feeTimeline: "கட்டணம் / காலம்",
    documents: "ஆவணங்கள் பட்டியல்",
    error: "எதோ தவறு நடந்தது. மீண்டும் முயற்சி செய்யவும்.",
    micError: "மைக்ரோஃபோன் அனுமதி கிடைக்கவில்லை. அனுமதி அளித்து மீண்டும் முயற்சி செய்யவும்.",
    retry: "மீண்டும் முயற்சி செய்யவும்",
    sttStep: "குரலை உரைக்கு மாற்றிக்கொண்டு இருக்கிறேன் (Saaras v3)...",
    llmStep: "Sarvam-105B பதிலை தயாரிக்கிறது...",
    ttsStep: "குரலை உருவாக்கிக்கொண்டு இருக்கிறேன் (Bulbul v3)...",
    translitStep: "ரோமன் லிपि உருவாக்கிக்கொண்டு இருக்கிறேன்...",
    docIdlePrompt: "ஆவணத்தின் புகை எடுக்கவும் அல்லது பதிவேற்றவும்",
    docDropTitle: "இங்கே கிளிக் செய்யவும்",
    docDropSub: "ஆதார் கார்ட், ரேஷன் கார்ட், அல்லது எந்த அரச ஆவணம்",
    docCamera: "கேமரா",
    docUpload: "கேலரியில் இருந்து தேர்ந்து கொள்ளவும்",
    docOcrStep: "ஆவணத்தைப் படிக்கிறேன் (Sarvam Vision OCR)...",
    docLidStep: "மொழியைக் கண்டறிகிறேன் (Language ID)...",
    docLlmStep: "Sarvam-105B விளக்கிக்கொண்டு இருக்கிறது...",
    docAnswerLabel: "இது என்ன ஆவணம்",
    docDetailsTitle: "முக்கிய தகவல்",
    docStepsTitle: "அடுத்து என்ன செய்ய வேண்டும்",
    docNewScan: "புதிய ஆவணத்தை சுகேன் செய்யவும்",
    docError: "ஆவணத்தைப் பகிர்ந்திட முடியவில்லை. தெளிவான புகை எடுத்து மீண்டும் முயற்சி செய்யவும்.",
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
    listenAudio: "Listen to audio · Bulbul v3",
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
    { q: "राशन कार्ड कैसे बनवाएं?", label: "राशन कार्ड" },
    { q: "PM Kisan योजना की जानकारी दें", label: "पीएम किसान" },
    { q: "आयुष्मान भारत कार्ड कैसे बनेगा?", label: "आयुष्मान भारत" },
    { q: "MNREGA में काम कैसे मिलेगा?", label: "मनरेगा" },
    { q: "आधार से पैन लिंक कैसे करें?", label: "आधार-पैन लिंक" },
  ],
  "mr-IN": [
    { q: "रेशन कार्ड कसे बनवायचे?", label: "रेशन कार्ड" },
    { q: "PM Kisan योजनेची माहिती द्या", label: "पीएम किसान" },
    { q: "आयुष्मान भारत कार्ड कसे बनवायचे?", label: "आयुष्मान भारत" },
    { q: "मनरेगामध्ये काम कसे मिळेल?", label: "मनरेगा" },
    { q: "आधार आणि पान लिंक कसे करायचे?", label: "आधार-पान लिंक" },
  ],
  "ta-IN": [
    { q: "ரேஷன் கார்ட் எப்பொழுது பெறுவது?", label: "ரேஷன் கார்ட்" },
    { q: "PM Kisan திட்டம் பற்றி சொல்லுங்கள்", label: "பி.எம் கிசான்" },
    { q: "ஆயுஷ்மான் பாரத் கார்ட் எப்பொழுது பெறுவது?", label: "ஆயுஷ்மான் பாரத்" },
    { q: "MNREGA-வில் வேலை எப்பொழுது பெறுவது?", label: "மனரேகா" },
    { q: "ஆதார் மற்றும் பான் இணை பொருந்திக்கொள்ளுவது?", label: "ஆதார்-பான்" },
  ],
  "en-IN": [
    { q: "How do I get a ration card?", label: "Ration Card" },
    { q: "Tell me about the PM Kisan scheme", label: "PM Kisan" },
    { q: "How do I get an Ayushman Bharat card?", label: "Ayushman Bharat" },
    { q: "How do I get work under MNREGA?", label: "MNREGA" },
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
    document.getElementById("voice-where-to-go").textContent = answer.where_to_go || "–";
    document.getElementById("voice-fee-timeline").textContent =
      [answer.fee, answer.timeline].filter(Boolean).join(" · ") || "–";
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
  const playIcon = document.getElementById(`${prefix}-play-icon`);
  if (playIcon) {
    playIcon.innerHTML = '<path d="M8 5v14l11-7z"/>';
  }
  if (activePlayerPrefix === prefix) {
    activePlayerPrefix = null;
  }
}

// Init
applyLanguage();