/**
 * Original, synthesized sound effects (WebAudio, no asset files, no license concerns) and
 * browser speech synthesis. Speech only uses voices the device actually has; if none matches
 * the language, callers show the text caption instead. No paid voice API, no microphone.
 */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export type Sfx = "click" | "release" | "hit" | "out" | "win" | "lose";

export function playSfx(kind: Sfx, volume: number): void {
  const a = ac();
  if (!a || volume <= 0) return;
  const now = a.currentTime;
  const tone = (freq: number, start: number, dur: number, type: OscillatorType, gain: number, endFreq?: number) => {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now + start);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, now + start + dur);
    g.gain.setValueAtTime(0.0001, now + start);
    g.gain.exponentialRampToValueAtTime(gain * volume, now + start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    o.connect(g).connect(a.destination);
    o.start(now + start);
    o.stop(now + start + dur + 0.02);
  };
  switch (kind) {
    case "click": tone(520, 0, 0.06, "triangle", 0.15); break;
    case "release": tone(220, 0, 0.18, "sine", 0.3, 90); break;
    case "hit": tone(1400, 0, 0.07, "square", 0.12, 900); break;
    case "out": tone(880, 0, 0.1, "triangle", 0.25); tone(1320, 0.08, 0.14, "triangle", 0.22); break;
    case "win": [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.18, "triangle", 0.25)); break;
    case "lose": tone(330, 0, 0.25, "sawtooth", 0.15, 180); break;
  }
}

export function speechSupported(): boolean {
  return typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";
}

/** Find a real installed voice for a BCP-47 locale (exact, then same base language). */
export function findVoice(locale: string): SpeechSynthesisVoice | undefined {
  if (!speechSupported()) return undefined;
  const voices = speechSynthesis.getVoices();
  const base = locale.split("-")[0].toLowerCase();
  return (
    voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ??
    voices.find((v) => v.lang.toLowerCase().split(/[-_]/)[0] === base)
  );
}

/** Speak when a matching voice exists. Returns false when no voice is available (show the caption instead). */
export function speak(text: string, locale: string, rate: number, volume: number): boolean {
  if (!speechSupported()) return false;
  const voice = findVoice(locale);
  if (!voice) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = rate;
  u.volume = volume;
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeech(): void {
  if (speechSupported()) speechSynthesis.cancel();
}
