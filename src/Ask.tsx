// Part of the practice round: questions to the AI chat.
import { useEffect, useState, type FormEvent } from 'react';
import type { Spec } from './round.ts';
import { Loading } from './Loading.tsx';

const URL = `${import.meta.env.BASE_URL}api/ask`,
  IDEAS = ['What happened in this round?', 'Who will we usually meet first?', 'What could we try against this?'];

/** Questions about the round on screen. Hidden when the server has no chat. `own` rounds never leave the browser, so the chat stops for them. */
export function Ask({ active, spec, own }: { active: boolean; spec: Spec; own: boolean }) {
  const [on, setOn] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState<{
    q: string;
    a: string;
    round: number
  }[]>([]), [wrong, setWrong] = useState('');
  useEffect(
    () => {
      if (active) fetch(URL).then((r) => (r.ok ? r.json() : null)).then((s) => setOn(!!s?.on), () => setOn(false));
    },
    [active]
  );
  if (!on) return null;
  const ask = async (q: string) => {
    if (busy || !q.trim()) return;
    setBusy(true);
    setWrong('');
    try {
      const r = await fetch(
        URL,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ question: q, round: spec })
        }
      ), b = await r.json().catch(() => ({}));
      if (r.ok) {
        setSaid((s) => [...s, { q, a: b.answer, round: spec.seed }].slice(-6));
        setText('');
      } else setWrong(b.error ?? 'The chat is not available right now.');
    } catch { setWrong('No connection. Try again.'); }
    setBusy(false);
  };
  return <div className="ask">
    <h3>Ask about this round</h3>
    {own ? <p>The chat is off while your own rounds are loaded, because they never leave this browser.</p> : <>
      <div className="said" aria-live="polite">{said.map((s, i) => <div key={i}>
        <p className="q">{s.q}{' '}<span>(round {s.round})</span></p><p>{s.a}</p></div>)}{busy &&
        <p><Loading line text="Thinking…" /></p>}</div>
      <div className="tokens">{IDEAS.map((q) => <button key={q}
        type="button"
        className="wide"
        disabled={busy}
        onClick={() => void ask(q)}>{q}</button>)}</div>
      <form onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void ask(text);
      }}><input aria-label="Your question"
        value={text}
        maxLength={300}
        placeholder="Your question"
        onChange={(e) => setText(e.target.value)} />
        <button className="go" disabled={busy || !text.trim()}>Ask</button>
      </form>
      {wrong && <p role="alert">{wrong}</p>}
      <p className="small">Answers come from an AI (Claude) reading this round. It can be wrong, so check it against the
        list above. Don't type anything private.</p>
      <details className="how">
        <summary>How does this AI work?</summary>
        <dl>
          <div>
            <dt>What it reads</dt>
            <dd>Your question, this round, and the counts from 100 more rounds like it. Nothing else.</dd>
          </div>
          <div>
            <dt>What it may not do</dt>
            <dd>It is told to use only those numbers, to say when the answer is not there, and never to say who will
              win.
            </dd>
          </div>
        </dl>
      </details>
    </>}
  </div>;
}
