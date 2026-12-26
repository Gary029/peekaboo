// Reads text aloud with the voice in the browser.
import type { Said } from './callouts.ts';

export const canSpeak = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

/** Speaks with the voice built into the browser. A late call is worse than none, so ordinary calls are dropped while another is being read. */
export function speak(all: Said[]) {
  for (const s of all) {
    if (s.loud) speechSynthesis.cancel(); else if (speechSynthesis.pending) continue;
    const u = new SpeechSynthesisUtterance(s.text), voices = speechSynthesis.getVoices();
    u.lang = 'en-US';
    u.voice =
      voices.find((v) => v.lang.startsWith('en') && v.localService) ?? voices.find((v) => v.lang.startsWith('en'))
      ?? null;
    u.rate = 1.2;
    u.pitch = { foe: 0.9, us: 1.2, meet: 1, boo: 1.7 }[s.who];
    speechSynthesis.speak(u);
  }
}

export const hush = () => { if (canSpeak()) speechSynthesis.cancel(); };
