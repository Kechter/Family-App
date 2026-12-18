export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code-Beispiel ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[\.\.\.\]/g, ' Lücke ')
    .replace(/[•→]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakText(
  rawText: string,
  options: { rate?: number; lang?: string; onEnd?: () => void } = {},
): boolean {
  if (!isSpeechSupported()) return false;
  const cleaned = cleanTextForSpeech(rawText);
  if (!cleaned) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    const targetLang = options.lang ?? 'de-DE';
    utterance.lang = targetLang;
    utterance.rate = options.rate ?? 1.05;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase().startsWith('de') && /google|natural|anna|markus|katja|stefan/i.test(v.name)) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('de'));
    if (preferred) {
      utterance.voice = preferred;
    }

    if (options.onEnd) {
      utterance.onend = options.onEnd;
      utterance.onerror = options.onEnd;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
