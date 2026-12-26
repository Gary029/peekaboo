// Shows Pe, Eka or Boo, drawn by mochi.js.
import { useEffect, useRef } from 'react';
import './three-global';
import './mochi.js';

export type Kind = 'pe' | 'eka' | 'boo';
type Handle = { set(value: number): void; play(): void; repaint(): void; label(text: string): void };
declare global { interface Window {Mochi: (canvas: HTMLCanvasElement, kind: Kind) => Handle;} }

/** pe: how often a habit repeats (20-95). eka: cards packed (0-3). boo: surprise score (0-5). */
export function Mascot({ kind, value, says, cheer }: { kind: Kind; value: number; says?: string; cheer: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<Handle | null>(null);
  useEffect(() => {
    try { handle.current ??= window.Mochi(canvas.current!, kind); } catch (e) {
      console.warn(
        '3D is not available',
        e
      );
    }
  }, [kind]);
  // The speech bubbles and cards are drawn as pictures, so redraw them once the fonts arrive.
  useEffect(() => {
    Promise.all([document.fonts.load('72px "Bagel Fat One"'), document.fonts.load('800 60px Figtree')])
      .then(() => handle.current?.repaint(), () => {});
  }, []);
  useEffect(() => { handle.current?.set(value); }, [value]);
  useEffect(() => { if (says) handle.current?.label(says); }, [says]);
  useEffect(() => { if (cheer) handle.current?.play(); }, [cheer]); // the little act when it is chosen
  return <canvas ref={canvas} aria-hidden="true" />;
}
