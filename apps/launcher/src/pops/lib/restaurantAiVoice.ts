import type { RestaurantAiLocale } from "@platform/contracts";

export type SpeechLocale = RestaurantAiLocale;

const SPEECH_LANG: Record<SpeechLocale, string> = {
  en: "en-US",
  ur: "ur-PK",
  ar: "ar-SA",
  fr: "fr-FR",
  de: "de-DE",
};

const VOICE_PREFIX: Record<SpeechLocale, string> = {
  en: "en",
  ur: "ur",
  ar: "ar",
  fr: "fr",
  de: "de",
};

export function speechLangForLocale(locale: SpeechLocale): string {
  return SPEECH_LANG[locale] ?? "en-US";
}

/**
 * Infer spoken language from transcript so we can update the single client locale.
 * Arabic script → ur vs ar; Latin with FR/DE cues; otherwise English.
 */
export function detectLocaleFromSpeech(
  text: string,
  fallback: SpeechLocale = "en",
): SpeechLocale {
  const t = text.trim();
  if (!t) return fallback;

  if (/[\u0600-\u06FF]/.test(t)) {
    // Urdu-specific letters / common words
    if (/[ےھٹڈڑں]/.test(t) || /(?:^|\s)(ہے|ہیں|کیا|نہیں|ہوں|یہ|وہ)(?:\s|$)/.test(t)) {
      return "ur";
    }
    return "ar";
  }

  if (/[äöüÄÖÜß]/.test(t) || /\b(und|nicht|ich|wir|der|die|das|bitte|danke)\b/i.test(t)) {
    return "de";
  }

  if (
    /[àâçéèêëîïôùûüÿœæ]/i.test(t) ||
    /\b(je|vous|nous|bonjour|merci|s'il|est|pas|le|la|les)\b/i.test(t)
  ) {
    return "fr";
  }

  if (/[A-Za-z]/.test(t)) return "en";
  return fallback;
}

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export type VoiceListenHandle = {
  stop: () => void;
};

export function startVoiceListening(input: {
  locale: SpeechLocale;
  onPartial?: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd?: () => void;
}): VoiceListenHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    input.onError("Speech recognition is not supported in this browser.");
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = speechLangForLocale(input.locale);
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onresult = (event) => {
    let interim = "";
    let finalText = "";
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result?.[0]?.transcript ?? "";
      if (i === event.results.length - 1) {
        finalText = transcript;
      } else {
        interim += transcript;
      }
    }
    if (interim && input.onPartial) input.onPartial(interim);
    if (finalText) input.onFinal(finalText.trim());
  };

  recognition.onerror = (event) => {
    const code = event.error ?? "unknown";
    if (code === "not-allowed" || code === "service-not-allowed") {
      input.onError("Microphone permission denied.");
    } else if (code === "no-speech") {
      input.onError("No speech detected. Try again.");
    } else {
      input.onError(`Speech recognition error: ${code}`);
    }
  };

  recognition.onend = () => input.onEnd?.();

  try {
    recognition.start();
  } catch {
    input.onError("Could not start microphone capture.");
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        try {
          recognition.abort();
        } catch {
          /* ignore */
        }
      }
    },
  };
}

export function speakText(
  text: string,
  locale: SpeechLocale,
  opts?: { onEnd?: () => void; onStart?: () => void },
): void {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = speechLangForLocale(locale);
  const prefix = VOICE_PREFIX[locale] ?? "en";
  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
    voices.find((v) => v.lang.toLowerCase().includes(prefix)) ??
    null;
  if (preferred) utter.voice = preferred;
  utter.onstart = () => opts?.onStart?.();
  utter.onend = () => opts?.onEnd?.();
  utter.onerror = () => opts?.onEnd?.();
  window.speechSynthesis.speak(utter);
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.cancel();
}

export function pauseSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.pause();
}

export function resumeSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.resume();
}
