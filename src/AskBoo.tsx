// A question box for Boo on My page: type, read the answer in the same place. For the voice there is the training screen.
import { useEffect, useState, type FormEvent } from 'react';
import type { LiveData } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import type { MapData } from './data.ts';
import { hearPlayer, jobText, type Orders } from './player-side.ts';

const FIRST = ['Who trades me?', 'Which way do I go in?', 'They rush my site. What do I do?'], NEITHER = 'None of these';

export function AskBoo({ data, live, orders, spike, me }: {
  data: MapData;
  live: LiveData;
  orders: Orders;
  spike: SpikeData | null;
  me: string
}) {
  const [text, setText] = useState(''), [asked, setAsked] = useState(''), [say, setSay] = useState(''), [near, setNear] = useState<string[]>([]);
  // Another player, opponent or map: an old answer would be wrong.
  useEffect(() => { setAsked(''); setSay(''); setNear([]); }, [me, orders.team, orders.map]);
  const ask = (q: string) => {
    if (!q.trim()) return;
    if (q === NEITHER) { setNear([]); return setSay('Then I have no answer to that. Ask your coach, or say it with other words.'); }
    const a = hearPlayer(data, live, orders, q, me, spike), close = 'near' in a && a.near ? a.near : [];
    setAsked(q);
    setNear(close);
    setSay(a.kind === 'answer' ? a.say : a.kind === 'job' ? jobText(orders, me)
      : a.kind === 'none' ? close.length ? 'I am not sure what you mean. Is it one of these?' : 'I did not understand that. Ask me about your job, a call or what they do.'
        : 'I count your tries when you practise with me.');
  };
  return <div className="ask-boo">
    {/* The answer stands above the box, so a phone keyboard does not cover it. */}
    <div aria-live="polite">{say && <p className="boo-says"><span className="small">You: "{asked}"</span><br /><b>Boo:</b> {say}</p>}</div>
    <form className="say-it" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(text); setText(''); }}>
      <input aria-label="Ask Boo" value={text} maxLength={200} placeholder="Ask Boo: who trades me?" onChange={(e) => setText(e.target.value)} />
      <button className="go" disabled={!text.trim()}>Ask</button>
    </form>
    <div className="tokens" role="group" aria-label={near.length ? 'Did you mean' : 'Or tap a question'}>{(near.length ? [...near, NEITHER] : FIRST.filter((q) => !say || q !== asked)).map((q) =>
      <button key={q} type="button" className="wide" onClick={() => ask(q)}>{q}</button>)}</div>
  </div>;
}
