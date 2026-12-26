// Listening with the speech recognition built into the browser. Where the browser can do it on this device, it does, and nothing is sent away.
type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  start(track?: MediaStreamTrack): void;
  stop(): void;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null
};
type Maker = { new(): Rec; available?: (o: object) => Promise<string>; install?: (o: object) => Promise<boolean> };
const maker = (): Maker | undefined => (globalThis as any).SpeechRecognition
  ?? (globalThis as any).webkitSpeechRecognition;
const LOCAL = { langs: ['en-US'], processLocally: true };
export const canListen = () => !!maker();

/** `here`: on this device. `pack`: possible after the browser downloads a language pack. `away`: the browser may send the sound to its maker. */
export async function whereHeard(): Promise<'here' | 'pack' | 'away'> {
  try {
    const s = await maker()?.available?.(LOCAL);
    return s === 'available' ? 'here' : s === 'downloadable' || s === 'downloading' ? 'pack' : 'away';
  } catch { return 'away'; }
}

export const getPack = async () => { try { return !!(await maker()?.install?.(LOCAL)); } catch { return false; } };
/** The sound of another browser tab needs a newer browser. Older ones would quietly use the microphone instead, so they are refused. */
export const canHearTab = () => {
  const M = maker();
  try {
    return !!M && 'processLocally' in (M as any).prototype && !!navigator.mediaDevices?.getDisplayMedia;
  } catch { return false; }
};

const WHY: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in the browser, or type instead.',
  'service-not-allowed': 'This browser does not allow listening here. Type instead.',
  network: 'The browser could not reach its speech service. Type instead.',
  'audio-capture': 'No microphone found. Type instead.',
  'language-not-supported': 'This browser has no English speech pack. Type instead.'
};

/** Keeps listening until the returned function is called. */
export function listen({ local, track, onSaid, onStop }: {
  local: boolean;
  track?: MediaStreamTrack;
  onSaid: (text: string) => void;
  onStop: (why: string) => void
}): () => void {
  const rec = new (maker()!)();
  let on = true, quick = 0, began = 0;
  const end = (why: string) => {
    if (!on) return;
    on = false;
    track?.stop();
    onStop(why);
  };
  rec.lang = 'en-US';
  rec.continuous = true;
  rec.interimResults = false;
  if (local) rec.processLocally = true;
  const start = () => {
    began = Date.now();
    try { if (track) rec.start(track); else rec.start(); } catch { end('Listening could not start. Type instead.'); }
  };
  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length;
      i++) if (e.results[i].isFinal) onSaid(e.results[i][0].transcript.trim());
  };
  rec.onerror = (e) => {
    if (e.error !== 'no-speech' && e.error !== 'aborted') end(WHY[e.error] ?? 'Listening stopped. Type instead.');
  };
  // Browsers stop after a silence, so start again. If it stops at once a few times, something is wrong.
  rec.onend = () => {
    if (!on) return;
    quick = Date.now() - began < 1000 ? quick + 1 : 0;
    if (quick > 3 || track?.readyState === 'ended') end('Listening stopped.'); else start();
  };
  track?.addEventListener('ended', () => {
    rec.stop();
    end('The tab stopped sharing its sound.');
  });
  start();
  return () => {
    on = false;
    track?.stop();
    rec.stop();
  };
}
