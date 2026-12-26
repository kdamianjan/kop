'use client';

import { safeGet, safeSet } from './storage';

/**
 * Small synthesized sound effects (no audio files). Created lazily after a user gesture,
 * because browsers block audio until the page has been clicked.
 */
const MUTE_KEY = 'kop-muted';
let ctx: AudioContext | null = null;
let muted = false;

// Sound is off until the player turns it on (the 🔊 button at the table).
if (typeof window !== 'undefined') {
  muted = safeGet(MUTE_KEY) !== '0';
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  safeSet(MUTE_KEY, value ? '1' : '0');
}

function audio(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0): void {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + when;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** A short filtered noise burst, like a card slapped on felt. */
function slap(dur: number, vol: number, freq: number, when = 0): void {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + when;
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const gain = c.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(t);
}

// Only a soft chime for a won trick and the fanfare at the end of the league. No clicks, no card sounds.
export const sfx = {
  card: () => undefined,
  deal: () => undefined,
  bid: () => undefined,
  emote: () => undefined,
  win: () => {
    tone(523, 0.3, 'sine', 0.05);
    tone(784, 0.4, 'sine', 0.05, 0.14);
  },
  fanfare: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'sine', 0.06, i * 0.16));
  },
};
void slap;
