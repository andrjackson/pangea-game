import { useEffect, useRef } from 'react';
import type { PlayerView } from '@pangea/engine';

/**
 * Small synthesized sound effects (WebAudio, no audio files). Everything is quiet and short;
 * the Sound on/off toggle in the top bar silences all of it.
 */
export type SoundName = 'alert' | 'dice' | 'build' | 'upgrade' | 'knight' | 'raid' | 'fanfare' | 'gain' | 'loss';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// Browsers only allow sound after the page has been interacted with; unlock on first click.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => void audio(), { once: true });
}

function tone(a: AudioContext, freq: number, start: number, dur: number, vol: number, type: OscillatorType = 'sine', endFreq?: number) {
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(vol, start + Math.min(0.02, dur / 4));
  gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function noise(a: AudioContext, start: number, dur: number, vol: number, cutoff: number) {
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = cutoff;
  const gain = a.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(a.destination);
  src.start(start);
}

export function playSound(name: SoundName): void {
  // Test hook: browser tests set window.__pangeaSounds = [] to see which sounds played.
  (window as unknown as { __pangeaSounds?: string[] }).__pangeaSounds?.push(name);
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  switch (name) {
    case 'alert':
      tone(a, 660, t, 0.26, 0.16);
      tone(a, 880, t + 0.13, 0.28, 0.16);
      return;
    case 'dice':
      // a few wooden clicks, like dice tumbling
      [0, 0.07, 0.15, 0.21, 0.3].forEach((d, i) => noise(a, t + d, 0.045, 0.5 - i * 0.07, 1800 + i * 250));
      return;
    case 'build':
      tone(a, 190, t, 0.16, 0.22, 'triangle', 120);
      noise(a, t, 0.03, 0.25, 900);
      return;
    case 'upgrade':
      tone(a, 523, t, 0.22, 0.12);
      tone(a, 659, t + 0.09, 0.22, 0.12);
      tone(a, 784, t + 0.18, 0.32, 0.12);
      return;
    case 'knight':
      tone(a, 1320, t, 0.18, 0.07, 'triangle');
      tone(a, 1980, t, 0.12, 0.04, 'sine');
      return;
    case 'raid':
      // low horn
      tone(a, 110, t, 0.9, 0.12, 'sawtooth', 98);
      tone(a, 165, t + 0.05, 0.85, 0.05, 'sawtooth', 147);
      noise(a, t, 0.18, 0.4, 120);
      return;
    case 'fanfare':
      [523, 659, 784, 1047].forEach((f, i) => tone(a, f, t + 0.95 + i * 0.11, 0.3, 0.1, 'triangle'));
      return;
    case 'gain':
      tone(a, 988, t, 0.12, 0.06);
      tone(a, 1319, t + 0.06, 0.16, 0.05);
      return;
    case 'loss':
      tone(a, 440, t, 0.18, 0.09, 'triangle');
      tone(a, 330, t + 0.12, 0.26, 0.09, 'triangle');
      return;
  }
}

interface Snapshot {
  rolledKey: string;
  roads: number;
  settlements: number;
  cities: number;
  metros: number;
  walls: number;
  knightSig: string;
  raidSeq: number | null;
  productionSeq: number | null;
  noticeSeq: number;
}

function snapshot(view: PlayerView): Snapshot {
  const b = Object.values(view.buildings);
  return {
    rolledKey: view.rolled ? `${view.turn}` : '',
    roads: Object.keys(view.roads).length,
    settlements: b.filter((x) => x.kind === 'settlement').length,
    cities: b.filter((x) => x.kind === 'city').length,
    metros: b.filter((x) => x.metropolis).length,
    walls: b.filter((x) => x.wall).length,
    knightSig: Object.values(view.knights)
      .map((k) => `${k.owner}${k.level}${k.active ? 1 : 0}`)
      .sort()
      .join(),
    raidSeq: view.lastRaid?.seq ?? null,
    productionSeq: view.production?.seq ?? null,
    noticeSeq: Math.max(0, ...view.notices.map((n) => n.seq)),
  };
}

/** Plays a sound for each kind of change between updates (never on page load). */
export function useSoundEffects(view: PlayerView, muted: boolean): void {
  const prev = useRef<Snapshot | null>(null);
  useEffect(() => {
    const now = snapshot(view);
    const before = prev.current;
    prev.current = now;
    if (!before || muted) return;
    if (now.rolledKey && now.rolledKey !== before.rolledKey) playSound('dice');
    if (now.raidSeq !== null && now.raidSeq !== before.raidSeq) {
      playSound('raid');
      if (view.lastRaid?.outcome === 'defended') playSound('fanfare');
    }
    if (now.cities > before.cities || now.metros > before.metros) playSound('upgrade');
    else if (now.roads > before.roads || now.settlements > before.settlements || now.walls > before.walls) playSound('build');
    if (now.knightSig !== before.knightSig && now.knightSig.length >= before.knightSig.length) playSound('knight');
    if (now.productionSeq !== null && now.productionSeq !== before.productionSeq && view.production?.items.some((i) => i.player === view.me)) {
      setTimeout(() => playSound('gain'), 450);
    }
    if (now.noticeSeq > before.noticeSeq) playSound('loss');
  }, [view, muted]);
}
