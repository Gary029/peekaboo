import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { watchText, type MatchUp } from './Boo';
import { draft, findHabits, proof, type Card, type CardKind, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualData, type WatchData } from './data.ts';
import { findUsual, usualProof, usualTitle } from './usual.ts';
import { hasServer, list, LocalOnly, open, remove, save, type Plan, type Saved } from './plans.ts';

const KINDS: { kind: CardKind; label: string }[] = [{ kind: 'stop', label: 'Stop' }, { kind: 'hide', label: 'Hide' }, { kind: 'rehearse', label: 'Rehearse' }];
const DETAIL = 300, NOTES = 600;
const blank = (kind: CardKind): Card => ({ kind, title: '', detail: '', habit: '' });
export type Check = { tests: number; before: number; next: number; others: number };

/** Eka: three practice cards, saved plans and a page to print. */
export function PlanView({ data, watch, usual, check, match, onMatch, add, onShow, onPacked }: {
  data: MapData; watch: WatchData | null; usual: UsualData; check: Check | null; match: MatchUp; onMatch: (m: MatchUp) => void; add: { card: Card; count: number } | null; onShow: (h: Habit) => void; onPacked: (n: number) => void;
}) {
  const maps = useMemo(() => Object.keys(data.maps).filter((m) => !m.includes('-before-')), [data]);
  const teams = useMemo(() => Object.keys(data.teams).filter((t) => t !== CLOUD9_GC).sort((a, b) => data.teams[a].localeCompare(data.teams[b])), [data]);
  const choices = (kind: CardKind, team: string, map: string) => findHabits(data, kind === 'hide' ? CLOUD9_GC : team, map);
  const fresh = (team: string, map: string): Plan => {
    const theirs = choices('stop', team, map), ours = choices('hide', team, map);
    const second = theirs.find((h) => h.player !== theirs[0].player || h.ability !== theirs[0].ability) ?? theirs[0];
    const pick = { stop: theirs[0], hide: ours[0], rehearse: second };
    return { title: `${data.teams[team]} on ${data.maps[map].name}`, opponent: data.teams[team], map, notes: '', cards: KINDS.map(({ kind }) => (pick[kind] ? draft(data, kind, pick[kind]) : blank(kind))) };
  };
  const [plan, setPlan] = useState<Plan>(() => fresh(match.team, match.map)), [saved, setSaved] = useState<Saved | null>(null);
  const [mine, setMine] = useState<Saved[]>(list), [say, setSay] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  const drafts = useRef(new Map<string, { plan: Plan; saved: Saved | null }>());
  const team = teams.find((t) => data.teams[t] === plan.opponent) ?? '', { map } = plan;
  const found = useMemo(() => ({ stop: choices('stop', team, map), hide: choices('hide', team, map) }), [data, team, map]);
  const options = (kind: CardKind) => (kind === 'hide' ? found.hide : found.stop);
  const packed = plan.cards.filter((c) => c.title.trim()).length;
  useEffect(() => onPacked(packed), [packed]);

  const show = (s: Saved) => {
    // Always three slots on screen, whatever was saved.
    const { id: _, key: __, version: ___, ...p } = s;
    setPlan({ ...p, cards: KINDS.map(({ kind }) => p.cards.find((c) => c.kind === kind) ?? blank(kind)) }); setSaved(s); setSure(false);
    history.replaceState(null, '', s.id.startsWith('local-') ? location.pathname : `?plan=${s.id}`);
    const t = teams.find((x) => data.teams[x] === p.opponent); if (t && maps.includes(p.map)) onMatch({ team: t, map: p.map });
  };
  const run = async (job: () => Promise<string>) => { setBusy(true); setSure(false); try { setSay(await job()); } catch (e) { setSay(e instanceof Error ? `${e.message}.` : 'That did not work.'); } setMine(list()); setBusy(false); };
  const load = (id: string) => run(async () => { const s = await open(id); show(s); return s.key || s.id.startsWith('local-') ? 'Plan opened.' : 'Someone else made this plan. Saving makes your own copy.'; });
  useEffect(() => { const id = new URLSearchParams(location.search).get('plan'); if (id) load(id); }, []);

  const move = (t: string, m: string) => {
    drafts.current.set(`${team}|${map}`, { plan, saved });
    const next = drafts.current.get(`${t}|${m}`) ?? { plan: fresh(t, m), saved: null };
    setPlan(next.plan); setSaved(next.saved); setSay(''); setSure(false);
    history.replaceState(null, '', next.saved && !next.saved.id.startsWith('local-') ? `?plan=${next.saved.id}` : location.pathname);
  };
  // Boo, Pe and Eka share one opponent and map. An opened plan sets it; choosing another one moves the plan.
  useEffect(() => { if (match.team !== team || match.map !== map) move(match.team, match.map); }, [match]);
  useEffect(() => { if (add) { setPlan((p) => ({ ...p, cards: p.cards.map((c) => (c.kind === add.card.kind ? add.card : c)) })); setSay('Card added.'); } }, [add]);
  const edit = (kind: CardKind, change: Partial<Card>) => { setSay(''); setPlan({ ...plan, cards: plan.cards.map((c) => (c.kind === kind ? { ...c, ...change } : c)) }); };
  const store = () => run(async () => {
    const send = { ...plan, title: plan.title.trim() || `${plan.opponent} on ${data.maps[map]?.name ?? map}`, cards: plan.cards.filter((c) => c.title.trim()) };
    try { show(await save(send, saved)); return 'Plan saved.'; }
    catch (e) { if (!(e instanceof LocalOnly)) throw e; show(e.saved); return hasServer ? 'The plan server is not answering, so the plan is saved in this browser only.' : 'Plan saved in this browser.'; }
  });
  const startNew = () => { drafts.current.clear(); setPlan(fresh(match.team, match.map)); setSaved(null); setSay('New plan started.'); setSure(false); history.replaceState(null, '', location.pathname); };
  const evidence = (c: Card) => { const h = options(c.kind).find((x) => x.id === c.habit); const r = c.habit.startsWith('round|') && watch?.lists[`${team}|${map}`]?.find((x) => x.id === c.habit);
    if (r) return `Seen against ${r.foe}, round ${r.round}. This place: ${watchText(data, map, r).before}`;
    const u = c.habit.startsWith('usual|') && findUsual(usual, c.habit); if (u) return usualProof(u);
    return h ? proof(data, h) : c.habit ? 'This habit is no longer in the latest results.' : ''; };
  // Three lines for the players' page: the clearest habits, whoever they belong to.
  const know = [...(usual[`${team}|${map}`]?.people ?? []).map((p) => ({ gap: p.gap, title: usualTitle(data, p), text: usualProof(p) })), ...found.stop.map((h) => ({ gap: h.gap, title: draft(data, 'stop', h).title, text: proof(data, h) }))].sort((a, b) => b.gap - a.gap).slice(0, 3);
  const where = data.maps[map]?.name ?? map;
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <>
      <section id="plan" className="plan" aria-labelledby="plan-title">
        <h2 id="plan-title">Practise it</h2>
        <p>Three cards for the next practice. Peekaboo fills in the clearest habits, and you change the words.</p>
        <div className="filters">
          <label className="wide">Plan name<input value={plan.title} maxLength={80} onChange={(e) => { setSay(''); setPlan({ ...plan, title: e.target.value }); }} /></label>
        </div>

        <div className="cards">
          {KINDS.map(({ kind, label }) => {
            const c = plan.cards.find((x) => x.kind === kind)!, list = options(kind), h = list.find((x) => x.id === c.habit);
            return <fieldset key={kind} className={`card ${kind}`}>
              <legend>{label}</legend>
              {list.length > 0
                ? <label>Habit<select value={h ? c.habit : ''} onChange={(e) => { const x = list.find((y) => y.id === e.target.value); setSay(''); setPlan({ ...plan, cards: plan.cards.map((y) => (y.kind === kind ? (x ? draft(data, kind, x) : blank(kind)) : y)) }); }}>
                  <option value="">{c.habit.startsWith('round|') ? 'From Boo' : c.habit.startsWith('usual|') ? 'From Pe' : 'Write my own'}</option>
                  {list.map((x) => <option key={x.id} value={x.id}>{draft(data, 'stop', x).title} ({x.side === 'attack' ? 'attack' : 'defence'})</option>)}
                </select></label>
                : <p className="none">No clear habit found for {kind === 'hide' ? 'Cloud9 GC' : plan.opponent} on {where}. That can mean too few rounds, new players, or that they play like everyone else. You can write your own card.</p>}
              <label>Card<input value={c.title} maxLength={80} onChange={(e) => edit(kind, { title: e.target.value })} /></label>
              {evidence(c) && <p className="proofline">{evidence(c)}</p>}
              {h && <button type="button" className="link" onClick={() => onShow(h)}>See it on the map</button>}
              <label>What to try<textarea rows={4} value={c.detail} maxLength={DETAIL} onChange={(e) => edit(kind, { detail: e.target.value })} /></label>
            </fieldset>;
          })}
        </div>
        <label className="notes">Notes<textarea rows={3} value={plan.notes} maxLength={NOTES} onChange={(e) => { setSay(''); setPlan({ ...plan, notes: e.target.value }); }} /></label>
        {check && <p className="small">Habits fade, so treat a card as something to check. We looked at {check.tests} habits picked this way and counted them in the player's next match: {pct(check.before)} of rounds before, {pct(check.next)} next time, and {pct(check.others)} for other teams.</p>}

        <div className="actions">
          <button type="button" className="main" disabled={busy} onClick={store}>{saved && !saved.key && !saved.id.startsWith('local-') ? 'Save my copy' : 'Save plan'}</button>
          <button type="button" onClick={() => window.print()}>Print one page</button>
          <button type="button" disabled={busy} onClick={startNew}>New plan</button>
          {saved && !saved.id.startsWith('local-') && <button type="button" onClick={() => navigator.clipboard.writeText(location.href).then(() => setSay('Link copied. Anyone with it can read the plan.'), () => setSay('Copy the address from the top of the browser.'))}>Copy link</button>}
          {saved && (saved.key || saved.id.startsWith('local-')) && <button type="button" disabled={busy} onClick={() => (sure ? run(async () => { await remove(saved); startNew(); return 'Plan deleted.'; }) : setSure(true))}>{sure ? 'Yes, delete it' : 'Delete'}</button>}
        </div>
        <p className="say" role="status">{say}</p>
        {mine.length > 0 && <div className="saved"><span>Saved plans:</span>{mine.map((p) => <button key={p.id} type="button" disabled={busy} aria-pressed={saved?.id === p.id} onClick={() => load(p.id)}>{p.title}</button>)}</div>}
      </section>

      {createPortal(<article className="brief" aria-hidden="true">
        <h1>{plan.title || `${plan.opponent} on ${where}`}</h1>
        <p>Cloud9 GC against {plan.opponent}, {where}. Printed {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
        {KINDS.map(({ kind, label }) => { const c = plan.cards.find((x) => x.kind === kind)!; return c.title.trim() && <section key={kind} className={kind}><h2>{label}: {c.title}</h2><p>{c.detail}</p>{evidence(c) && <p className="proofline">{evidence(c)}</p>}</section>; })}
        {know.length > 0 && <><h2>What they usually do</h2><ul>{know.map((k) => <li key={k.title}><b>{k.title}.</b> {k.text}</li>)}</ul></>}
        {plan.notes.trim() && <><h2>Notes</h2><p className="pre">{plan.notes}</p></>}
        <footer>Past habits, not predictions. Match data by GRID. Not endorsed by Riot Games. Made with Peekaboo.</footer>
      </article>, document.body)}
    </>
  );
}
