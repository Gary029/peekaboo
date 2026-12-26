// Boo's voice. It plays recordings made with Kokoro (an open voice model). Words nobody recorded, such as a coach's own call, use the device's voice.
import type { Said } from './callouts.ts';
import { clipsFor } from './spoken.ts';

const device = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined',
  recorded = () => typeof AudioContext !== 'undefined';
export const canSpeak = () => recorded() || device();

const BASE = import.meta.env.BASE_URL, GAP = 0.05, sounds = new Map<string, Promise<AudioBuffer>>();
let ids: Promise<Set<string>> | null = null, ctx: AudioContext | null = null, playing: AudioBufferSourceNode[] = [],
  /** When the last piece ends, on the clock of `ctx`. */ until = 0,
  /** Goes up when everything must stop, so that a slow download does not speak later. */ turn = 0,
  waiting = 0;

const known = () => (ids ??= fetch(`${BASE}voice/index.json`).then((r) => (r.ok ? r.json() : [])).then(
  (l: string[]) => new Set(l),
  () => new Set<string>()
));
function sound(id: string): Promise<AudioBuffer> {
  let s = sounds.get(id);
  if (!s) {
    s = fetch(`${BASE}voice/${id}.mp3`).then((r) => {
      if (!r.ok) throw new Error('no recording');
      return r.arrayBuffer();
    }).then((b) => ctx!.decodeAudioData(b));
    s.catch(() => sounds.delete(id));
    sounds.set(id, s);
  }
  return s;
}

function byDevice(text: string, loud: boolean) {
  if (!device()) return;
  if (loud) speechSynthesis.cancel(); else if (speechSynthesis.pending) return;
  const u = new SpeechSynthesisUtterance(text), voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  u.lang = 'en-US';
  // A voice on this device keeps the coach's words here.
  u.voice = voices.find((v) => v.localService && /natural|premium|enhanced|samantha|zira/i.test(v.name))
    ?? voices.find((v) => v.localService) ?? voices[0] ?? null;
  speechSynthesis.speak(u);
}

/** A late call is worse than none, so ordinary calls are dropped while another one waits. */
export function speak(all: Said[]) {
  if (!recorded()) return all.forEach((s) => byDevice(s.text, s.loud));
  ctx ??= new AudioContext();
  void ctx.resume();
  for (const s of all) {
    if (s.loud) hush(); else if (waiting > 0) continue;
    const mine = turn, busy = until > ctx.currentTime;
    if (busy) waiting++;
    void known().then(async (have) => {
      const clips = clipsFor(s.text, have);
      if (mine !== turn) return;
      if (!clips) return byDevice(s.text, s.loud);
      const parts = await Promise.all(clips.map(sound));
      if (mine !== turn) return;
      until = Math.max(until, ctx!.currentTime + 0.02);
      const begins = until;
      for (const b of parts) {
        const n = ctx!.createBufferSource();
        n.buffer = b;
        n.connect(ctx!.destination);
        n.start(until);
        n.onended = () => { playing = playing.filter((x) => x !== n); };
        playing.push(n);
        until += b.duration + GAP;
      }
      if (busy) setTimeout(() => { if (mine === turn) waiting--; }, 1000 * Math.max(0, begins - ctx!.currentTime));
    }).catch(() => { if (mine === turn) byDevice(s.text, s.loud); });
  }
}

export const hush = () => {
  turn++;
  waiting = 0;
  until = 0;
  playing.forEach((n) => n.stop());
  playing = [];
  if (device()) speechSynthesis.cancel();
};
