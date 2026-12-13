import type { Locale } from './i18n'

interface SpeechRec {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function recognitionConstructor(): (new () => SpeechRec) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRec
    webkitSpeechRecognition?: new () => SpeechRec
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isSpeechInputSupported(): boolean {
  return typeof window !== 'undefined' && recognitionConstructor() !== null
}

export function speechLocaleCode(locale: Locale): string {
  if (locale === 'ta') return 'ta-IN'
  if (locale === 'hi') return 'hi-IN'
  return 'en-IN'
}

export function createSpeechRecognizer(
  locale: Locale,
  onTranscript: (text: string) => void,
  onEnd: () => void,
): SpeechRec | null {
  const Ctor = recognitionConstructor()
  if (!Ctor) return null
  const rec = new Ctor()
  rec.lang = speechLocaleCode(locale)
  rec.interimResults = false
  rec.maxAlternatives = 1
  rec.onresult = (ev) => {
    const first = ev.results?.[0]?.[0]?.transcript
    if (first) onTranscript(first)
  }
  rec.onerror = () => onEnd()
  rec.onend = () => onEnd()
  return rec
}

export function speakText(text: string, locale: Locale, onDone?: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(text)
  utter.lang = speechLocaleCode(locale)
  utter.rate = 0.96
  if (onDone) {
    utter.onend = onDone
    utter.onerror = onDone
  }
  window.speechSynthesis.speak(utter)
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
}
