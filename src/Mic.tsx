// The microphone button and text box for Boo in training.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { canListen, listen, whereHeard } from './voice-in.ts';

/** Talk or type to Boo in training. The microphone is only opened by the button and closes when the screen does. */
export function Mic({ on, hint, onSaid }: { on: boolean; hint: string; onSaid: (text: string) => void }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(''), [here, setHere] = useState(false), [text, setText] = useState(
    ''), stop = useRef<(() => void) | null>(null), asking = useRef(0), said = useRef(onSaid);
  said.current = onSaid;
  const close = () => {
    asking.current++;
    stop.current?.();
    stop.current = null;
    setOpen(false);
  };
  useEffect(() => { if (!on) close(); }, [on]);
  useEffect(() => () => { asking.current++; stop.current?.(); }, []);
  const toggle = async () => {
    if (open) return close();
    setNote('');
    // Asked only now: this question alone can close the test browsers that AI agents use.
    const mine = ++asking.current, local = await whereHeard() === 'here';
    if (mine !== asking.current) return; // closed, or pressed again, while the browser was answering
    setHere(local);
    stop.current = listen({
      local, onSaid: (t) => said.current(t), onStop: (why) => {
        stop.current = null;
        setOpen(false);
        setNote(why);
      }
    });
    setOpen(true);
  };
  return <div className="mic">
    <form className="say-it" onSubmit={(e: FormEvent) => {
      e.preventDefault();
      if (text.trim()) onSaid(text);
      setText('');
    }}>
      {canListen() && <button type="button" className={open ? 'go on' : 'go'} aria-pressed={open} onClick={() => void toggle()}>{open
        ? 'Stop listening'
        : 'Talk to Boo'}</button>}
      <input aria-label="Tell Boo in training"
        value={text}
        maxLength={200}
        placeholder={hint}
        onChange={(e) => setText(e.target.value)} />
      <button className="go" disabled={!text.trim()}>Tell Boo</button>
    </form>
    <p className="small" role="status">{note || (!canListen() ? 'This browser cannot listen, so type or tap.' : here
      ? 'Your voice stays on this device.'
      : 'Your browser may send the sound to its maker, such as Google or Apple, to turn it into words. Peekaboo does not keep it.')}</p>
  </div>;
}
