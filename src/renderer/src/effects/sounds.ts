import type { Sound } from './effects';

/**
 * The bar's sounds, made on the spot with Web Audio: no sound files ship with the app. They play
 * only when the user switched sounds on.
 */

let context: AudioContext | null = null;

export function playSound(sound: Sound): void {
  try {
    context ??= new AudioContext();
    const ctx = context;
    const at = ctx.currentTime;
    switch (sound) {
      case 'clink':
        tone(ctx, at, 2_600, 0.18, 'triangle', 0.25);
        tone(ctx, at + 0.04, 3_900, 0.12, 'sine', 0.12);
        return;
      case 'gulp':
        sweep(ctx, at, 420, 140, 0.22, 0.3);
        return;
      case 'can-crack':
        noise(ctx, at, 0.07, 0.45, 3_000);
        noise(ctx, at + 0.06, 0.35, 0.18, 1_200);
        return;
      case 'burp':
        sweep(ctx, at, 110, 70, 0.6, 0.35, 'sawtooth');
        return;
    }
  } catch {
    // No audio device: the bar stays quiet.
  }
}

function tone(
  ctx: AudioContext,
  at: number,
  frequency: number,
  seconds: number,
  type: OscillatorType,
  volume: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + seconds);
}

function sweep(
  ctx: AudioContext,
  at: number,
  from: number,
  to: number,
  seconds: number,
  volume: number,
  type: OscillatorType = 'sine',
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + seconds);
}

function noise(ctx: AudioContext, at: number, seconds: number, volume: number, cutoff: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'highpass';
  filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(at);
}
