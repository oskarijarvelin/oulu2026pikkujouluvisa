"use client";
// Isonäytön äänet: syntetisoidut efektit, melodiat äänikierrokselle,
// taustamusiikki ja kysymysten ääneen luku (speechSynthesis).

import type { MelodyDef } from "./types";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;

export function audioCtx() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.35;
    musicGain.connect(master);
  }
  return ctx;
}

export async function unlockAudio() {
  const c = audioCtx();
  if (c.state !== "running") await c.resume();
}

function tone(
  freq: number,
  start: number,
  dur: number,
  opts: { type?: OscillatorType; gain?: number; dest?: AudioNode; attack?: number } = {}
) {
  const c = audioCtx();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type || "sine";
  o.frequency.value = freq;
  const peak = opts.gain ?? 0.3;
  const a = opts.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + a);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(opts.dest || master!);
  o.start(start);
  o.stop(start + dur + 0.05);
  return o;
}

/** Kellomainen ääni (perustaajuus + epäharmoniset osasävelet) */
function bell(freq: number, start: number, dur = 1.2, gain = 0.18, dest?: AudioNode) {
  tone(freq, start, dur, { gain, dest });
  tone(freq * 2.01, start, dur * 0.6, { gain: gain * 0.4, dest });
  tone(freq * 3.02, start, dur * 0.3, { gain: gain * 0.2, dest });
}

function noiseBurst(start: number, dur: number, gain = 0.08, dest?: AudioNode) {
  const c = audioCtx();
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 6000;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(hp).connect(g).connect(dest || master!);
  src.start(start);
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteFreq(n: string): number | null {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n);
  if (!m) return null;
  let semis = NOTE_INDEX[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  const midi = 12 * (parseInt(m[3]) + 1) + semis;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export const sfx = {
  tick(urgent = false) {
    const t = audioCtx().currentTime;
    tone(urgent ? 1320 : 880, t, 0.08, { type: "square", gain: urgent ? 0.12 : 0.06 });
  },
  pop() {
    const t = audioCtx().currentTime;
    tone(660 + Math.random() * 400, t, 0.12, { type: "triangle", gain: 0.12 });
  },
  questionStart() {
    const t = audioCtx().currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(f, t + i * 0.08, 0.8, 0.14));
    noiseBurst(t, 0.4, 0.05);
  },
  timeUp() {
    const t = audioCtx().currentTime;
    tone(196, t, 1.2, { type: "sawtooth", gain: 0.12 });
    tone(207.65, t, 1.2, { type: "sawtooth", gain: 0.08 });
  },
  reveal() {
    const t = audioCtx().currentTime;
    noiseBurst(t, 0.25, 0.05);
    [392, 523.25, 659.25, 783.99].forEach((f) => bell(f, t + 0.15, 1.8, 0.12));
  },
  whoosh() {
    const t = audioCtx().currentTime;
    for (let i = 0; i < 6; i++) noiseBurst(t + i * 0.05, 0.2, 0.03);
    bell(1567.98, t + 0.3, 1, 0.08);
  },
  fanfare() {
    const t = audioCtx().currentTime;
    const seq: [number, number, number][] = [
      [523.25, 0, 0.18],
      [523.25, 0.2, 0.18],
      [523.25, 0.4, 0.18],
      [698.46, 0.6, 0.6],
      [880, 1.25, 0.3],
      [783.99, 1.6, 0.3],
      [1046.5, 1.95, 1.5],
    ];
    seq.forEach(([f, s, d]) => {
      tone(f, t + s, d, { type: "sawtooth", gain: 0.07 });
      tone(f / 2, t + s, d, { type: "triangle", gain: 0.12 });
    });
    for (let i = 0; i < 24; i++) noiseBurst(t + 2 + i * 0.06, 0.08, 0.04);
  },
  drumroll(sec = 2) {
    const t = audioCtx().currentTime;
    const c = audioCtx();
    const n = Math.floor(sec * 18);
    for (let i = 0; i < n; i++) {
      const len = Math.floor(c.sampleRate * 0.05);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 900;
      const g = c.createGain();
      g.gain.value = 0.15 + (0.25 * i) / n;
      src.connect(bp).connect(g).connect(master!);
      src.start(t + i / 18);
    }
  },
};

/** Soittaa melodian. Palauttaa pysäytysfunktion. */
export function playMelody(def: MelodyDef): () => void {
  const c = audioCtx();
  const out = c.createGain();
  out.gain.value = 1;
  out.connect(master!);
  const beat = 60 / (def.bpm || 110);
  let events = def.notes
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const [n, d] = tok.split(":");
      return { n, d: parseFloat(d || "1") };
    });
  if (def.reverse) events = events.slice().reverse();
  let t = c.currentTime + 0.1;
  for (const e of events) {
    const f = e.n === "-" ? null : noteFreq(e.n);
    const dur = e.d * beat;
    if (f) {
      if (def.wave) tone(f, t, Math.max(dur * 0.95, 0.12), { type: def.wave, gain: 0.12, dest: out });
      else bell(f, t, Math.max(dur * 1.4, 0.3), 0.2, out);
    }
    t += dur;
  }
  return () => {
    out.gain.setValueAtTime(0, c.currentTime);
    out.disconnect();
  };
}

// ---------- Äänitiedostot ----------

let fileAudio: HTMLAudioElement | null = null;
export function playFile(src: string) {
  stopFile();
  fileAudio = new Audio(src);
  fileAudio.play().catch((e) => console.warn("Äänitiedostoa ei voitu soittaa", src, e));
}
export function stopFile() {
  if (fileAudio) {
    fileAudio.pause();
    fileAudio = null;
  }
}

// ---------- Taustamusiikki ----------
// Jos public/audio/aula.mp3 tai public/audio/miettiminen.mp3 on olemassa, soitetaan se.
// Muuten aulassa soi syntetisoitu kulkuskello-luuppi.

let musicEl: HTMLAudioElement | null = null;
let musicTimer: ReturnType<typeof setInterval> | null = null;
let musicMuted = false;
let currentTrack: string | null = null;

export function setMusicMuted(m: boolean) {
  musicMuted = m;
  if (m) stopMusic();
}
export function isMusicMuted() {
  return musicMuted;
}

export function stopMusic() {
  currentTrack = null;
  if (musicEl) {
    const el = musicEl;
    musicEl = null;
    const fade = setInterval(() => {
      el.volume = Math.max(0, el.volume - 0.05);
      if (el.volume <= 0.01) {
        el.pause();
        clearInterval(fade);
      }
    }, 50);
  }
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];

function synthLoop(kind: "aula" | "miettiminen") {
  const c = audioCtx();
  const beat = kind === "aula" ? 0.42 : 0.5;
  let step = 0;
  const schedule = () => {
    const t = c.currentTime + 0.05;
    for (let i = 0; i < 8; i++) {
      const s = step + i;
      const tt = t + i * beat;
      // kulkuset
      noiseBurst(tt, 0.06, s % 2 ? 0.015 : 0.03, musicGain!);
      if (kind === "aula") {
        if (s % 2 === 0) {
          const f = PENTA[Math.floor(Math.random() * PENTA.length)];
          bell(f, tt, 1.4, 0.07, musicGain!);
        }
        if (s % 8 === 0) tone([130.81, 110, 146.83, 98][(s / 8) % 4], tt, beat * 7, { gain: 0.08, dest: musicGain!, attack: 0.2 });
      } else {
        if (s % 4 === 0) tone([220, 196, 174.61, 196][(s / 4) % 4], tt, beat * 3.5, { type: "triangle", gain: 0.06, dest: musicGain!, attack: 0.1 });
      }
    }
    step += 8;
  };
  schedule();
  musicTimer = setInterval(schedule, beat * 8 * 1000);
}

const fileExists: Record<string, boolean> = {};

export async function playMusic(kind: "aula" | "miettiminen") {
  if (musicMuted || currentTrack === kind) return;
  stopMusic();
  currentTrack = kind;
  const src = `/audio/${kind}.mp3`;
  try {
    if (!(src in fileExists)) fileExists[src] = (await fetch(src, { method: "HEAD" })).ok;
    if (currentTrack !== kind) return;
    if (fileExists[src]) {
      musicEl = new Audio(src);
      musicEl.loop = true;
      musicEl.volume = 0.4;
      await musicEl.play();
      return;
    }
  } catch {
    /* ei tiedostoa */
  }
  if (currentTrack === kind) synthLoop(kind);
}

// ---------- Puhe ----------

let speechOn = true;
export function setSpeech(on: boolean) {
  speechOn = on;
  if (!on) window.speechSynthesis?.cancel();
}
export function isSpeechOn() {
  return speechOn;
}

export function speak(text: string) {
  if (!speechOn || typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "fi-FI";
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith("fi"));
  if (voice) u.voice = voice;
  u.rate = 1.0;
  window.speechSynthesis.speak(u);
}
