// One small 3D figure next to some text.
import { useEffect, useRef } from 'react';
import { hideToy, playToy, showToy, type ToyKind } from './toys.ts';

/** A small 3D figure next to words that already say the same, so screen readers skip it. It moves once when it first
 * comes into view and when the pointer reaches its card, then rests. Without 3D nothing is shown. */
export function Toy({ kind, small }: { kind: ToyKind; small?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      card = canvas.closest('li') ?? canvas,
      still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let ready = false;
    const play = () => { if (ready && !still) playToy(kind); };
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io.disconnect();
      try {
        showToy(canvas, kind);
        ready = true;
        play();
      } catch (err) {
        console.warn('3D is not available', err);
        canvas.hidden = true;
      }
    });
    io.observe(canvas);
    card.addEventListener('pointerenter', play);
    return () => {
      io.disconnect();
      hideToy(canvas, kind);
      card.removeEventListener('pointerenter', play);
    };
  }, [kind]);
  return <canvas ref={ref} className={small ? 'toy small-toy' : 'toy'} aria-hidden="true" />;
}
