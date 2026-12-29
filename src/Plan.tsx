// Screen: Practise it, where a plan is changed, saved and printed.
import { lastLine } from './last-match.ts';
import { lossSay, type LookBackFile } from './look-back-logic.ts';
import { starSay, type PlayerFile } from './player-logic.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { watchText, type MatchUp } from './Boo';
import { draft, findHabits, nice, proof, type Card, type CardKind, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualData, type WatchData } from './data.ts';
import { findUsual, usualProof, usualTitle } from './usual.ts';
import { hasServer, list, LocalOnly, open, remove, save, type Plan, type Saved } from './plans.ts';
import { castOf, inCast, onlyOn } from './match-plan.ts';
import { laterText } from './later.ts';
import { only } from './plan-copy.ts';
import { chatText, drillSteps, watchCsv, type Sheet } from './exports.ts';
import { saveFile } from './save-file.ts';
import { lostPistolSay, pistolLines, pistolWins } from './pistol-logic.ts';
import type { PistolData } from '../pipeline/pistol.ts';
import type { LiveData } from '../pipeline/live.ts';
import type { SurprisesData } from '../pipeline/surprise-types.ts';
import { surpriseEvidence } from './surprise-text.ts';
import { Answers } from './Answers.tsx';
import { checkText, type AnswersCheck, type AnswersData } from './answers.ts';
import {
  againstUs,
  callFor,
  callForPerson,
  PLAIN,
  CALLS,
  joinDo,
  jobsFor,
  lastTime,
  ourFive,
  aloneProof,
  pickCalls,
  seenProof,
  siteText,
  seenSoFar,
  SMOKES,
  inMost,
  titleWords,
  weAttack,
  splitDo,
  joinLead,
  splitLead,
  timing
} from './match-plan.ts';
import { Call, Jobs, LastTime } from './MatchPlan.tsx';
import { fewRounds, holdOf,
  jobDrift, sureness, WE } from './match-plan.ts';
import { SpotList, SpotPicker } from './Spots.tsx';
import { packCards, spotCard, spotsOf, spotText } from './spots.ts';
import { careful, coversFor, isWayCard, NO_WAY, onWay, siteOfCall, smokeIdea, wayCard, wayOf, wayProof, waysTo, wayText } from './way-in.ts';
import type { WaysFile } from '../pipeline/ways-types.ts';
import { PracticePlanView } from './PracticePlan.tsx';
import { MiniKey, MiniMap } from './MiniMap.tsx';
import { RoundsBehind } from './Rounds.tsx';
import { mapOrder, practicePlan } from './practice-plan.ts';
import type { Orders } from './player-side.ts';
import { siteIn, siteOfPlace } from './sites.ts';
import { siteShort, siteWhy } from './site-choice.ts';
import { manyDo } from './thin.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { moveText } from './live-logic.ts';

const NOTES = 600, HOURS = 'peekaboo.hours';
const blank = (kind: CardKind): Card => ({ kind, title: '', detail: '', habit: '' });
/** The same places on screen every time: three calls, one habit of ours, one extra drill. Jobs are kept only when the coach changed them. */
const HIDE = CALLS, EXTRA = CALLS + 1;
const slots = (cards: Card[]): Card[] => {
  const calls = cards.filter((c) => c.kind === 'stop');
  return [
    ...Array.from({ length: CALLS }, (_, i) => calls[i] ?? blank('stop')),
    cards.find((c) => c.kind === 'hide') ?? blank('hide'),
    cards.find((c) => c.kind === 'rehearse') ?? blank('rehearse'),
    ...cards.filter((c) => c.kind === 'job' || c.kind === 'spot')
  ];
};
export type Check = {
  tests: number;
  before: number;
  next: number;
  others: number;
  spread: [before: number, next: number, habits: number][]
};

const DRAFTS = 'peekaboo.drafts', BACK = 'Your words from last time are back. They are not saved yet: press Save plan to keep them.';
type Draft = { plan: Plan; saved: Saved | null };
/** Plans with words that nobody saved yet, one for each opponent and map. */
function keptDrafts(): Record<string, Draft> {
  try {
    const all = JSON.parse(localStorage.getItem(DRAFTS) ?? '{}') as Record<string, Draft>;
    return Object.fromEntries(Object.entries(all).filter(([, x]) => Array.isArray(x?.plan?.cards) && typeof x.plan.map === 'string'));
  } catch { return {}; }
}
/** The saved plan that was open last for each match, so a reload shows it again and not our first idea. */
const OPEN = 'peekaboo.open';
function openedLast(key: string, all: Saved[]): Saved | undefined {
  try { const id = (JSON.parse(localStorage.getItem(OPEN) ?? '{}') as Record<string, string>)[key]; return all.find((s) => s.id === id); } catch { return undefined; }
}
function rememberOpen(key: string, id: string | null) {
  try { const all = JSON.parse(localStorage.getItem(OPEN) ?? '{}') as Record<string, string>; if (id) all[key] = id; else delete all[key]; localStorage.setItem(OPEN, JSON.stringify(all)); } catch { /* only this visit */ }
}
function keepDraft(key: string, draft: Draft | null) {
  const all = keptDrafts();
  if (!draft && !all[key]) return;
  if (draft) all[key] = draft; else delete all[key];
  try { localStorage.setItem(DRAFTS, JSON.stringify(all)); } catch { /* only this visit */ }
}

/** Eka: the match plan, the practice plan, saved plans and pages to print. */
export function PlanView({
  pistol,
  live,
  out,
  data,
  watch,
  usual,
  surprises,
  check,
  answers,
  answersCheck,
  lookBack,
  match,
  onMatch,
  add,
  onShow,
  onPacked,
  onTrain,
  onOrders,
  onPages,
  onPractiseCall,
  standing,
  spike,
  money,
  ways
}: {
  ways: WaysFile | null;
  standing: PlayerFile | null;
  spike: SpikeData | null;
  money: string | null;
  onPages: () => void;
  /** Opens the practice round with this call. */ onPractiseCall: (call: number) => void;
  pistol: PistolData | null;
  live: LiveData;
  out: Set<string>;
  onTrain: () => void;
  onOrders: (o: Orders) => void;
  data: MapData;
  watch: WatchData | null;
  usual: UsualData;
  surprises: SurprisesData;
  check: Check | null;
  answers: AnswersData | null;
  answersCheck: AnswersCheck | null;
  lookBack: LookBackFile | null;
  match: MatchUp;
  onMatch: (m: MatchUp) => void;
  add: { card: Card; count: number } | null;
  onShow: (h: Habit) => void;
  onPacked: (n: number) => void;
}) {
  const maps = useMemo(() => Object.keys(data.maps).filter((m) => !m.includes('-before-')), [data]);
  const teams = useMemo(() => Object.keys(data.teams).filter((t) => t !== CLOUD9_GC).sort((
    a,
    b
  ) => data.teams[a].localeCompare(data.teams[b])), [data]);
  const fresh = (team: string, map: string): Plan => {
    const ours = findHabits(data, CLOUD9_GC, map).sort((a, b) => b.gap - a.gap)[0];
    return {
      title: `${data.teams[team]} on ${data.maps[map].name}`,
      opponent: data.teams[team],
      map,
      notes: '',
      cards: slots([
        ...pickCalls(data, usual, live, team, map, ourFive(data, live, map), lookBack?.last),
        ...(ours ? [draft(data, 'hide', ours)] : [])
      ])
    };
  };
  // Words that are not saved yet stay in this browser, so a reload does not lose them. An opened link comes first.
  const [kept] = useState(() => (new URLSearchParams(location.search).has('plan') ? undefined : keptDrafts()[`${match.team}|${match.map}`]));
  const [reopened] = useState(() => (kept || new URLSearchParams(location.search).has('plan') ? undefined : openedLast(`${match.team}|${match.map}`, list())));
  const [plan, setPlan] = useState<Plan>(() => kept?.plan ?? (reopened ? { ...only(reopened), cards: slots(reopened.cards) } : fresh(match.team, match.map))), [saved, setSaved] = useState<Saved | null>(kept?.saved ?? reopened ?? null);
  const [mine, setMine] = useState<Saved[]>(list), [say, setSay] = useState(kept ? BACK : reopened ? `Your saved plan is open: ${reopened.title}.` : ''), [busy, setBusy] = useState(false), [sure, setSure] = useState(
    false);
  const [hours, setHoursOnly] = useState(() => {
    try {
      return Number(localStorage.getItem(HOURS)) || 2;
    } catch { return 2; }
  }), setHours = (h: number) => {
    setHoursOnly(h);
    try { localStorage.setItem(HOURS, String(h)); } catch { /* only this visit */ }
  };
  // The plan opens as something to read. Only the calls and the jobs are open. A wide screen has room for all jobs.
  const [editing, setEditing] = useState(false), [wide] = useState(() => matchMedia('(min-width: 761px)').matches);
  const [sheet, setSheet] = useState<Sheet>('coach'), print = (s: Sheet) => {
    flushSync(() => setSheet(s));
    window.print();
  };
  const drafts = useRef(new Map<string, { plan: Plan; saved: Saved | null }>());
  const team = teams.find((t) => data.teams[t] === plan.opponent) ?? '', { map } = plan;
  const five = useMemo(() => ourFive(data, live, map), [data, live, map]);
  const theirs = useMemo(() => findHabits(data, team, map).sort((a, b) => b.gap - a.gap), [data, team, map]),
    ours = useMemo(() => findHabits(data, CLOUD9_GC, map).sort((a, b) => b.gap - a.gap), [data, map]);
  const soFar = useMemo(
    () => [...seenSoFar(data, live, team, map), ...manyDo(data, team, map)].filter((h) => !theirs.some((x) => x.player === h.player && x.agent
      === h.agent && x.side === h.side && x.ability === h.ability && x.place === h.place)),
    [data, live, team, map, theirs]
  );
  const people = usual[`${team}|${map}`]?.people ?? [];
  const calls = plan.cards.slice(0, CALLS), packed = calls.filter((c) => c.title.trim()).length;
  useEffect(() => onPacked(packed), [packed]);

  const show = (s: Saved) => {
    // Always the same slots on screen, whatever was saved.
    const { id: _, key: __, version: ___, unsent: ____, ...p } = s;
    setPlan({ ...p, cards: slots(p.cards) });
    setSaved(s);
    setSure(false);
    history.replaceState(null, '', s.id.startsWith('local-') ? location.pathname + location.hash : `?plan=${s.id}`);
    const t = teams.find((x) => data.teams[x] === p.opponent);
    if (t) rememberOpen(`${t}|${p.map}`, s.id);
    if (t && maps.includes(p.map)) onMatch({ team: t, map: p.map });
  };
  const run = async (job: () => Promise<string>) => {
    setBusy(true);
    setSure(false);
    try { setSay(await job()); } catch (e) { setSay(e instanceof Error ? `${e.message}.` : 'That did not work.'); }
    setMine(list());
    setBusy(false);
  };
  const load = (id: string) => run(async () => {
    const { plan: s, kept } = await open(id);
    show(s);
    const draft = Object.values(keptDrafts()).find((x) => x.saved?.id === s.id && x.saved.version === s.version);
    if (draft) { setPlan(draft.plan); return BACK; }
    if (s.unsent) return 'Plan opened, with changes that are only in this browser. Save again to send them.';
    if (kept) return `Someone changed this plan after you did. This is their version. Yours is under Saved plans as "${kept.title}".`;
    return s.key || s.id.startsWith('local-')
      ? 'Plan opened.'
      : 'Someone else made this plan. Saving makes your own copy.';
  });
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('plan');
    if (id) load(id);
  }, []);

  const move = (t: string, m: string) => {
    drafts.current.set(`${team}|${map}`, { plan, saved });
    const back = openedLast(`${t}|${m}`, list()), next = drafts.current.get(`${t}|${m}`) ?? keptDrafts()[`${t}|${m}`] ?? (back ? { plan: { ...only(back), cards: slots(back.cards) }, saved: back } : { plan: fresh(t, m), saved: null });
    setPlan(next.plan);
    setSaved(next.saved);
    setSay('');
    setSure(false);
    history.replaceState(
      null,
      '',
      next.saved && !next.saved.id.startsWith('local-') ? `?plan=${next.saved.id}` : location.pathname + location.hash
    );
  };
  // Boo, Pe and Eka share one opponent and map. An opened plan sets it; choosing another one moves the plan.
  useEffect(() => { if (match.team !== team || match.map !== map) move(match.team, match.map); }, [match]);
  useEffect(() => {
    if (add) {
      setPlan((p) => {
        const free = p.cards.slice(0, CALLS).findIndex((c) => !c.title.trim()),
          at = add.card.kind === 'hide' ? HIDE : add.card.kind === 'rehearse' ? EXTRA : free < 0 ? CALLS - 1 : free;
        // Spots belong to the words of their call.
        return { ...p, cards: p.cards.map((c, i) => (i === at ? add.card : c)).filter((c) => !c.habit.startsWith(`spot|${at}|`) && !isWayCard(c, at)) };
      });
      setSay(add.card.kind === 'rehearse'
        ? 'Added to the practice plan as an extra drill.'
        : 'Added to the match plan.');
    }
  }, [add]);
  const edit = (i: number, change: Partial<Card>) => {
    setSay('');
    setPlan((p) => ({ ...p, cards: p.cards.map((c, k) => (k === i ? { ...c, ...change } : c)) }));
  };
  const where = data.maps[map]?.name ?? map, title = plan.title.trim() || `${plan.opponent} on ${where}`;
  const store = () => run(async () => {
    const send = { ...plan, title, cards: packCards(plan.cards) };
    try {
      show(await save(send, saved));
      return 'Plan saved.';
    } catch (e) {
      if (!(e instanceof LocalOnly)) throw e;
      show(e.saved);
      return hasServer
        ? 'The plan server is not answering, so the plan is saved in this browser only.'
        : 'Plan saved in this browser.';
    }
  });
  const [again, setAgain] = useState(false);
  useEffect(() => setAgain(false), [plan]);
  const startNew = () => {
    // Only this plan: words written for other opponents stay.
    drafts.current.delete(`${team}|${map}`);
    keepDraft(`${team}|${map}`, null);
    rememberOpen(`${team}|${map}`, null);
    setAgain(false);
    setPlan(fresh(match.team, match.map));
    setSaved(null);
    setSay('New plan started.');
    setSure(false);
    history.replaceState(null, '', location.pathname + location.hash);
  };
  const habitOf = (c: Card) => (c.kind === 'hide' ? ours : [...theirs, ...soFar]).find((x) => x.id === c.habit);
  const seenIn = (c: Card) => habitOf(c) ?? (c.habit.startsWith('usual|') ? findUsual(usual, c.habit) : null);
  const evidence = (c: Card) => {
    const h = habitOf(c);
    if (h) {
      const last = lookBack?.last[h.id];
      return /^(?:seen|many)\|/.test(h.id) ? seenProof(data, h) : `${proof(data, h)}${last ? ` ${lastLine(last)}` : ''}`;
    }
    const r = c.habit.startsWith('round|') && watch?.lists[`${team}|${map}`]?.find((x) => x.id === c.habit);
    if (r) return `Seen against ${r.foe}, round ${r.round}. This place: ${watchText(data, map, r).before}`;
    const s = surpriseEvidence(surprises, team, map, c.habit);
    if (s) return s;
    const u = c.habit.startsWith('usual|') && findUsual(usual, c.habit);
    if (u) return `${usualProof(u)}${u.last ? ` ${lastLine(u.last)}` : ''}`;
    if (c.habit.startsWith(PLAIN)) return weAttack(c.title) ? theirs.some((h) => h.side === 'defend') ? 'Their clear habits on defence are in the other call or in the lines above, so this one only chooses our site.' : 'Nothing they do on defence stands out for this call, so it only chooses our site.'
      : 'Nothing they do on attack stands out for this call.';
    return c.habit ? 'This habit is no longer in the latest results.' : '';
  };
  /** Why the first attack starts at its site. */
  const siteReason = (i: number, why: typeof siteShort = siteWhy) => { const c = calls[i], h = habitOf(c), site = siteOfCall(c);
    return site && calls.findIndex((x) => siteOfCall(x)) === i ? why(data, live, map, site, h ? siteOfPlace(data, map, h.place) : null, team) : ''; };
  const extra = (c: Card) => {
    const h = c.kind === 'stop' && habitOf(c);
    const facts = c.kind === 'stop' && c.title.trim() ? siteText(live, map, c) : '';
    return h ? [aloneProof(data, live, h), facts, timing(live, h), SMOKES.has(h.ability) && 'The place is where they stood, not where the smoke landed.', !h.id.startsWith('many|') && againstUs(live, h)].filter(Boolean).join(' ') : facts;
  };
  const wayIns = useMemo(() => calls.map((_, i) => wayOf(data, ways, map, calls, plan.cards, i)), [data, ways, map, plan.cards]);
  // One line-up for the whole plan: nothing about a player on another agent than the one in a call.
  const cast = useMemo(() => castOf(calls), [plan.cards]), fit = useMemo(() => people.filter((x) => inCast(cast, x)), [people, cast]);
  // Said once for the plan, for the players who also used another agent here.
  const lineUp = [...cast].filter(([p, agent]) => onlyOn(data, `${team}|${map}|${(['attack', 'defend'] as const).find((sd) => data.playerRounds[`${team}|${map}|${sd}|${p}|${agent}`]) ?? 'defend'}`, p, agent)).map(([p, agent]) => `${data.players[p] ?? p} on ${nice(agent)}`),
    andList = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
  const covers = useMemo(() => coversFor(data, ways, fit, team, map, wayIns, calls, five), [data, ways, fit, team, map, wayIns, plan.cards, five]);
  const short = calls.map((c, i) => (wayIns[i] ? careful(data, live, ways, fit, team, map, wayIns[i]!, c.detail, covers[i], wayIns.find((w, k) => w && k !== i), true, cast) : ''));
  const ideas = calls.map((c, i) => (wayIns[i] ? smokeIdea(data, ways, fit, team, map, wayIns[i]!, c, five, covers[i]) : null));
  const auto = useMemo(() => jobsFor(data, live, team, map, calls, five, wayIns.map((w) => w?.from ?? null), covers), [data, live, team, map, plan.cards, five, wayIns, covers]);
  const jobs = auto.map((j) => {
    const own = plan.cards.find((c) => c.kind === 'job' && c.habit === `job|${j.player}`);
    return { ...j, post: (own && holdOf(own.detail)) ?? j.post, text: own ? own.detail : j.text, edited: !!own, drift: own ? jobDrift(own.detail, j.name, calls, five) : '' };
  });
  // What comes later in a round, for the few opponents with such a habit: near our site when we attack, anywhere when we defend.
  const later = calls.map((c) => (c.title.trim() ? laterText(data, live, team, map, weAttack(c.title) ? 'defend' : 'attack', weAttack(c.title) ? siteIn(splitDo(c.detail)[0]) : null, cast) : ''));
  const dangers = calls.map((c, i) => (wayIns[i] ? careful(data, live, ways, fit, team, map, wayIns[i]!, c.detail, covers[i], wayIns.find((w, k) => w && k !== i), false, cast) : ''));
  // Boo reads the same calls and jobs to our players, with the coach's own words.
  const orders = JSON.stringify({ team, map, calls, jobs, spots: spotsOf(data, map, plan.cards), ways: wayIns.filter((w) => w !== null),
    onWays: calls.map((_, i) => (wayIns[i] ? onWay(data, live, ways, team, map, wayIns[i]!) : '')), careful: dangers, later, covers, foeWays: ways?.foes[`${team}|${map}`] ?? null, proofs: calls.map(evidence), people, sites: usual[`${team}|${map}`]?.sites, money,
    star: standing ? starSay(data, team, standing) : '', lossSay: lossSay(lookBack?.entries[`${team}|${map}`], live.meetings[team], map, data.maps[map]?.name ?? map),
    pistol: pistol && data.maps[map] ? pistolLines(data, pistol, team, map) : [], pistolWins: pistol ? pistolWins(pistol, team) : undefined, lostPistol: pistol ? lostPistolSay(pistol) : undefined });
  useEffect(() => onOrders(JSON.parse(orders) as Orders), [orders]);
  const setJob = (player: string, text: string | null) => {
    setSay('');
    setPlan((p) => {
      const rest = p.cards.filter((c) => c.habit !== `job|${player}`);
      return {
        ...p,
        cards: text === null ? rest : [
          ...rest,
          { kind: 'job', title: `Job for ${data.players[player] ?? player}`, detail: text, habit: `job|${player}` }
        ]
      };
    });
  };
  const spots = spotsOf(data, map, plan.cards), spotsAt = (i: number) => spots.filter((s) => s.call === i);
  const setSpots = (i: number, change: (cards: Card[]) => Card[]) => {
    setSay('');
    setPlan((p) => { const at = (c: Card) => c.kind === 'spot' && c.habit.startsWith(`spot|${i}|`);
      return { ...p, cards: [...p.cards.filter((c) => !at(c)), ...change(p.cards.filter(at))] }; });
  };
  const setWay = (i: number, card: Card | null) => {
    setSay('');
    setPlan((p) => ({ ...p, cards: [...p.cards.filter((c) => !isWayCard(c, i)), ...(card ? [card] : [])] }));
  };
  const wayPicker = (i: number) => {
    const site = siteOfCall(calls[i]), all = site ? waysTo(data, ways, map, site) : [];
    return site && all.length > 0 && <label>Way in<select value={wayIns[i]?.place ?? NO_WAY}
      onChange={(e) => setWay(i, wayCard(data, map, i, site, e.target.value === NO_WAY ? null : Number(e.target.value)))}>
      {all.map((w) => <option key={w.place} value={w.place}>{w.names.join(', ')} ({pct(w.share)} of attackers)</option>)}
      <option value={NO_WAY}>Name no way</option></select></label>;
  };
  const last = useMemo(() => lastTime(live, team, map), [live, team, map]),
    order = useMemo(() => mapOrder(data, live, team, out, map), [data, live, team, out, map]);
  const known = (['attack', 'defend'] as const).reduce((n, s) => n + (data.rounds[`${team}|${map}|${s}`]?.[0] ?? 0), 0);
  const pistolNotes = pistol && data.maps[map] ? pistolLines(data, pistol, team, map) : [],
    pct = (v: number) => `${Math.round(v * 100)}%`,
    rounds = watch?.lists[`${team}|${map}`]?.length ?? 0;
  const packedCards = (cards: Card[]) => JSON.stringify(cards.filter((c) => c.title.trim()).map((c) => [
    c.kind,
    c.title,
    c.detail,
    c.habit
  ]));
  const changed = !!saved && (plan.title !== saved.title || plan.notes !== saved.notes || packedCards(plan.cards)
    !== packedCards(slots(saved.cards)));
  const first = useMemo(() => fresh(match.team, match.map), [match]), unsaved = saved ? changed : plan.title !== first.title || plan.notes !== first.notes || packedCards(plan.cards) !== packedCards(first.cards);
  useEffect(() => { if (match.team === team && match.map === map) keepDraft(`${team}|${map}`, unsaved ? { plan, saved } : null); }, [plan, saved, unsaved, match]);
  const filled = calls.map((c, i) => ({ ...c, label: `Call ${i + 1}` })).filter((c) => c.title.trim()),
    more = [
      { ...plan.cards[HIDE], label: 'Ours to change' },
      { ...plan.cards[EXTRA], label: 'Extra drill' }
    ].filter((c) => c.title.trim());
  const spotLine = (c: Card) => { const l = c.kind === 'stop' ? spotsAt(calls.findIndex((x) => x.title === c.title && x.habit === c.habit && x.detail === c.detail)) : [];
    return l.length ? `\nSpots: ${l.map((s) => spotText(s, true)).join('; ')}.` : ''; };
  const wayLine = (c: Card) => { const i = c.kind === 'stop' ? calls.findIndex((x) => x.title === c.title && x.habit === c.habit && x.detail === c.detail) : -1, w = wayIns[i];
    return w ? `Way in: ${wayText(w)}.${dangers[i] && ` Careful: ${short[i]}`}` : ''; };
  // Discord takes 2,000 characters in one message, so the counts are left out when they do not fit.
  const DISCORD = 2000, chatWith = (proof: boolean) => chatText(
    title,
    [...filled, ...more].map((c) => ({ ...c, detail: `${c.detail}${wayLine(c) && `\n${wayLine(c)}`}${spotLine(c)}`, proof: proof ? evidence(c) : '' })),
    [jobs.map((j) => `${j.name}: ${j.text}`).join('\n'), plan.notes].filter((x) => x.trim()).join('\n\n'),
    saved && !changed && !saved.id.startsWith('local-') ? location.href : undefined
  );
  const chat = () => { const whole = chatWith(true), text = whole.length > DISCORD ? chatWith(false) : whole; return navigator.clipboard.writeText(text).then(
    () => setSay(text.length > DISCORD ? 'Copied. It is longer than one Discord message (2,000 characters), so paste it in two parts.'
      : text !== whole ? 'Copied without the counts, so that it fits in one Discord message.' : 'Copied. Paste it in Discord or any chat.'),
    () => setSay('This browser did not allow copying.')
  ); };
  const [old, setOld] = useState<{ i: number; card: Card; spots: Card[]; way: Card | null } | null>(null);
  useEffect(() => setOld(null), [team, map]);
  const choose = (i: number, id: string) => {
    // Another habit writes new words, so the old call can come back with one click.
    setOld(calls[i].title.trim() ? { i, card: calls[i], spots: plan.cards.filter((c) => c.habit.startsWith(`spot|${i}|`)), way: plan.cards.find((c) => isWayCard(c, i)) ?? null } : null);
    setSpots(i, () => []);
    setWay(i, null);
    const h = [...theirs, ...soFar].find((x) => x.id === id),
      p = people.find((x) => id === `p${people.indexOf(x)}`),
      busyNow = new Set<string>(),
      // Another call may already go to a site, and two calls should not go to the same one.
      sites = (when: (k: number) => boolean) => new Set(calls.flatMap((c, k) => (!when(k) || !c.title.trim() || !weAttack(c.title) ? [] : siteIn(splitDo(c.detail)[0]) ?? []))),
      around = { live, usual, used: sites((k) => k < i), later: sites((k) => k > i) },
      // A leader the coach chose stays.
      led = splitLead(five, splitDo(calls[i].detail)[0])[0],
      keep = (c: Card): Card => { const [we, no] = splitDo(c.detail); return led ? { ...c, detail: joinDo(joinLead(led, splitLead(five, we)[1]), no) } : c; };
    edit(i, h ? keep(callFor(data, h, five, busyNow, around)) : p ? keep(callForPerson(data, team, map, p, five, busyNow, around)) : blank('stop'));
  };
  const chosen = (c: Card) => (habitOf(c) ? c.habit : (() => {
    const u = findUsual(usual, c.habit),
      i = u ? people.indexOf(u) : -1;
    return i < 0 ? '' : `p${i}`;
  })());
  const label = (h: Habit) => `${titleWords(draft(data, 'stop', h).title)} (${h.side === 'attack' ? 'attack' : 'defence'})`;
  const often = (c: Card) => { const h = habitOf(c); return !!h && inMost(h); };
  const hide = plan.cards[HIDE], drill = plan.cards[EXTRA], schedule = practicePlan(hours, order, map, filled, often, (['attack', 'defend'] as const).some((s) => (live.moves[`${team}|${map}|${s}`]?.length ?? 0) > 0));

  return (
    <>
      <section id="plan" className="plan" aria-labelledby="plan-title">
        <div className="plan-top"><h2 id="plan-title">Match plan</h2>
          <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Change the plan'}</button></div>
        <p>{plan.opponent} on {where}: at most three calls, and one job for each player.{editing && ' Peekaboo wrote the first version from the counts. Change any word.'}</p>
        {!editing && filled.length > 0 && <div className="in-short">
          {known === 0 && <p><b>We have no rounds of {plan.opponent} on {where}.</b> These calls are a first idea from what all teams do here. Check them against a recording before you use them.</p>}
          <ol>{calls.map((c, i) => { if (!c.title.trim()) return null;
            const [lead, rest] = splitLead(five, splitDo(c.detail)[0]), site = weAttack(c.title) ? siteIn(rest) : null, first = rest.trim().match(/^.*?[.!?](?= |$)|^.+/s)?.[0] ?? '';
            return <li key={i}><b>Call {i + 1}, {site ?? 'defence'}:</b> {!c.habit.startsWith(PLAIN) && <span className="wide-only"><span className="sign">{titleWords(c.title)}</span>{' → '}</span>}{first}{lead && ` ${lead.name} leads.`} {(wayIns[i] || !weAttack(c.title)) && <button type="button" className="link" onClick={() => onPractiseCall(i)}>Practise call {i + 1}</button>}</li>; })}</ol>
          {known > 0 && calls.some((c) => c.title.trim() && !c.habit.startsWith(PLAIN)) && <p className="small wide-only">The order of the sites comes from all teams on this map. What is about {plan.opponent} is the sign in each call, the warnings on the way in, and who each of us watches.</p>}
          {unsaved && <div className="actions"><button type="button" className="main" disabled={busy} onClick={store}>Save my changes</button><span className="small">Your changes are only in this browser until you save.</span></div>}
        </div>}
        <LastTime data={data} last={last} map={map} name={plan.opponent} rounds={known} />
        <h3 className="part">{filled.length ? 'What they do, and what we do' : 'Your calls'}</h3>
        {!filled.length && known > 0 && <p>Nothing stood out in their {known} rounds here. Write your own call, or add
          one from Pe or Boo.</p>}
        {lineUp.length > 0 && <p className="small lineup"><b>This plan expects {andList(lineUp)}.</b> These players also used another agent here. If they pick it, the call about them does not apply.</p>}
        <div className="cards">
          {calls.map((c, i) => {
            const h = habitOf(c), w = wayIns[i];
            if (!editing && !c.title.trim()) return null;
            return <Call key={i} n={i + 1} editing={editing}
              map={h || w ? (to) => <div className="mini"><MiniMap g={data.maps[map]} place={h?.place} to={h?.side === 'attack' ? null : to} way={w?.line} /><MiniKey to={h?.side === 'attack' ? null : to} way={!!w} spot={!!h} /></div> : undefined}
              way={<>{editing ? wayPicker(i) : w && <p className="way-in"><b>Way in:</b> {w.names.join(', ')}.</p>}{dangers[i] && <p className="danger"><b>Careful:</b> {editing ? dangers[i] : short[i]}</p>}{later[i] && <p className="small later"><b>Later in the round:</b> {later[i]}</p>}{ideas[i] && splitDo(c.detail)[0].length + ideas[i]!.length < WE && <p className="idea"><b>For the Operator:</b> {ideas[i]} <button type="button" className="link"
                onClick={() => { const [we, no] = splitDo(c.detail); edit(i, { detail: joinDo(`${we} ${ideas[i]}`.trim(), no) }); }}>Add it to call {i + 1}</button></p>}</>} why={siteReason(i, siteShort)} whyMore={siteReason(i)} careful={short[i]} wayMore={w ? `${wayProof(w)} ${dangers[i] ? dangers[i] : onWay(data, live, ways, team, map, w)}` : ''} home={h ? siteOfPlace(data, map, h.place) : null}
              before={i === 1 && weAttack(c.title) && weAttack(calls[0].title) && c.title.trim() ? siteIn(splitDo(calls[0].detail)[0]) : null} five={five} card={c} seen={seenIn(c)} proof={evidence(c)} more={extra(c)}
              says={c.habit.startsWith(PLAIN) ? 'Our plan' : weAttack(c.title) ? 'Watch for' : h && inMost(h) ? 'We expect' : 'If we see'} onChange={(x) => edit(i, x)}
              spots={editing ? c.title.trim() && <SpotPicker data={data} map={map} card={c} five={five} spots={spotsAt(i)} site={weAttack(c.title) ? siteIn(splitDo(c.detail)[0]) : null}
                onAdd={(s) => setSpots(i, (l) => [...l, spotCard(data, map, { ...s, call: i })])} onRemove={(k) => setSpots(i, (l) => l.filter((_, n) => n !== k))} />
                : spotsAt(i).length > 0 && <SpotList g={data.maps[map]} spots={spotsAt(i)} who />}
              pick={theirs.length + soFar.length + people.length > 0 && <label>From the counts<select value={chosen(c)}
                onChange={(e) => choose(i, e.target.value)}>
                <option value="">{c.habit.startsWith('round|') || c.habit.startsWith('time|') || c.habit.startsWith(
                  'gun|') ? 'From Boo' : 'Write my own'}</option>
                {theirs.length > 0 && <optgroup label="Clear habits">{theirs.map((x) => <option key={x.id}
                  value={x.id}>{label(x)}</option>)}</optgroup>}
                {people.length > 0 && <optgroup label="What players do more than others">{people.map((x, k) => <option key={k}
                  value={`p${k}`}>{usualTitle(data, x)}</option>)}</optgroup>}
                {soFar.length > 0 && <optgroup label="Seen so far, not proven">{soFar.map((x) => <option key={x.id}
                  value={x.id}>{label(x)}</option>)}</optgroup>}
              </select></label>}>
              {h && <button type="button" className="link" onClick={() => onShow(h)}>See it on the map</button>}
              {h && !/^(?:seen|many)\|/.test(h.id) && <RoundsBehind data={data} habit={h} />}
              {h && answers && !/^(?:seen|many)\|/.test(h.id) && <details>
                <summary>What other teams did against it</summary>
                <Answers data={data}
                  results={answers}
                  habit={h}
                  detail={splitDo(c.detail)[0]}
                  onAdd={(we) => edit(i, { detail: joinDo(we, splitDo(c.detail)[1]) })} /></details>}
            </Call>;
          })}
        </div>
        {old && <p className="small" role="status">Call {old.i + 1} has new words. <button type="button" className="link"
          onClick={() => { edit(old.i, old.card); setSpots(old.i, () => old.spots); setWay(old.i, old.way); setOld(null); }}>Bring the old call back</button></p>}
        <Jobs jobs={jobs} editing={editing} open={wide} onChange={setJob} onReset={(p) => setJob(p, null)} />
        <div className="actions next"><button type="button" onClick={onPages}>Next: open a player's page</button></div>
        {!editing && plan.notes.trim() && <p className="pre"><b>Notes:</b> {plan.notes}</p>}
        {!editing && hide.title.trim() && <details className="fold"><summary>Ours to change: {hide.title}</summary>
          <p>{hide.detail}</p>{evidence(hide) && <p className="proofline">{evidence(hide)}</p>}</details>}
        {editing && (hide.title.trim() || ours.length > 0) && <fieldset className="card hide">
          <legend>Ours to change</legend>
          {ours.length > 0 && <label>What others can read about us<select value={habitOf(hide) ? hide.habit : ''}
            onChange={(e) => {
              const h = ours.find((x) => x.id === e.target.value);
              edit(HIDE, h ? draft(data, 'hide', h) : blank('hide'));
            }}>
            <option value="">Nothing</option>
            {ours.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}</select></label>}
          {evidence(hide) && <p className="proofline">{evidence(hide)}</p>}
          {hide.title.trim() && <label>What we decide<textarea rows={2}
            value={hide.detail}
            maxLength={280}
            onChange={(e) => edit(HIDE, { detail: e.target.value })} /></label>}
        </fieldset>}
        {editing && <label className="notes">Notes<textarea rows={3}
          value={plan.notes}
          maxLength={NOTES}
          onChange={(e) => {
            setSay('');
            setPlan({ ...plan, notes: e.target.value });
          }} /></label>}
        <details className="fold"><summary>How sure is this?</summary><p className="small">The counts are real. What we do about them is our suggestion, not a tested answer.{check
          && ` Habits fade: ${check.tests} habits picked this way came up in ${pct(check.before)} of rounds before and ${pct(
            check.next)} in the next match (other teams: ${pct(check.others)}).`} {answers
          && checkText(answersCheck)}</p></details>

        <details className="fold"><summary>Practice plan: {hours} {hours === 1 ? 'hour' : 'hours'}</summary>
        <PracticePlanView hours={hours}
          most={often}
          onHours={setHours}
          maps={order}
          map={map}
          calls={filled}
          canTrain={(m) => (['attack', 'defend'] as const).some((s) => (live.moves[`${team}|${m}|${s}`]?.length ?? 0) > 0)}
          onTrain={(m) => {
            onMatch({ team, map: m });
            onTrain();
          }}
          onPlan={(m) => {
            onMatch({ team, map: m });
            document.getElementById('plan')?.scrollIntoView();
          }} />
        {!editing && drill.title.trim() && <div><h4>Extra drill: {drill.title}</h4><p className="pre">{drill.detail}</p></div>}
        {editing && drill.title.trim() && <fieldset className="card rehearse">
          <legend>Extra drill</legend>
          <label>Drill<input value={drill.title}
            maxLength={80}
            onChange={(e) => edit(EXTRA, { title: e.target.value })} /></label>
          <label>How<textarea rows={4}
            value={drill.detail}
            maxLength={600}
            onChange={(e) => edit(EXTRA, { detail: e.target.value })} /></label>
          <button type="button" className="link" onClick={() => edit(EXTRA, blank('rehearse'))}>Remove the drill
          </button>
        </fieldset>}
        </details>

        {editing && <div className="filters"><label className="wide">Plan name<input value={plan.title}
          maxLength={80}
          onChange={(e) => {
            setSay('');
            setPlan({ ...plan, title: e.target.value });
          }} /></label></div>}
        <div className="actions">
          <button type="button" className="main" disabled={busy} onClick={store}>{saved && !saved.key
          && !saved.id.startsWith('local-') ? 'Save my copy' : 'Save plan'}</button>
          <button type="button" disabled={busy} onClick={() => {
            // Words that are not saved are gone after this, so ask once.
            if (again || !unsaved) return startNew();
            setAgain(true);
            setSay(`This removes your changes for ${title}. Press again to do it, or save the plan first.`);
          }}>{again ? 'Yes, start again' : 'New plan'}</button>
          {saved && !saved.id.startsWith('local-') && <button type="button"
            onClick={() => changed
              ? setSay('Save the plan first. The link still opens the old words.')
              : navigator.clipboard.writeText(location.href).then(
                () => setSay('Link copied. Anyone with it can read the plan.'),
                () => setSay('Copy the address from the top of the browser.')
              )}>Copy link</button>}
          {saved && (saved.key || saved.id.startsWith('local-')) && <button type="button"
            disabled={busy}
            onClick={() => (sure ? run(async () => {
              await remove(saved);
              startNew();
              return 'Plan deleted.';
            }) : setSure(true))}>{sure ? 'Yes, delete it' : 'Delete'}</button>}
        </div>
        <p className="say" role="status">{say}</p>
        <details className="fold"><summary>Take it to the team: print, Discord, spreadsheet</summary>
        <ul className="take">
          <li>
            <button type="button" onClick={() => print('coach')}>Coach page</button>
            <span>Last time, the calls and the pistol rounds on one page.</span></li>
          <li>
            <button type="button" onClick={() => print('players')}>Player jobs</button>
            <span>One job for each player, to cut out.</span></li>
          <li>
            <button type="button" onClick={() => print('drill')}>Practice sheet</button>
            <span>The practice plan with boxes to tick.</span></li>
          <li>
            <button type="button" onClick={chat}>Copy for Discord</button>
            <span>The calls and the jobs as a message.</span></li>
          {rounds > 0 && watch && <li>
            <button type="button"
              onClick={() => saveFile(`peekaboo-rounds-${plan.opponent}-${where}.csv`.replaceAll(
                ' ',
                '-'
              ).toLowerCase(), watchCsv(data, watch, team, map), 'text/csv')}>Rounds to watch
            </button>
            <span>{rounds} of Boo's rounds with date, round and second, for a spreadsheet.</span></li>}
        </ul>
        <p className="small">VALORANT cannot load plans or bots from another app, so these are for people to read. Study
          them before the match: many events do not let players use notes while they play.</p></details>
        {mine.length > 0 && <div className="saved"><span>Saved plans:</span>{mine.map((p) => <button key={p.id}
          type="button"
          disabled={busy}
          aria-pressed={saved?.id === p.id}
          onClick={() => load(p.id)}>{p.title}</button>)}</div>}
      </section>

      {createPortal(<article className="brief" aria-hidden="true">
        <h1>{title}</h1><p>Cloud9 GC against {plan.opponent}, {where}. Printed {new Date().toLocaleDateString(
        'en-GB',
        { day: 'numeric', month: 'long', year: 'numeric' }
      )}.</p>
        {sheet === 'players' && jobs.map((j) => <section key={j.player}><h2>{j.name}{j.agent
          ? `, ${j.agent[0].toUpperCase()}${j.agent.slice(1)}`
          : ''}</h2><p className="pre">{j.text}</p>{spots.some((s) => s.player === j.player) && <p>{calls.flatMap((_, i) => spotsAt(i).filter((s) => s.player === j.player)).map((s) => `Call ${s.call + 1}: ${spotText(s)}.`).join(' ')}</p>}{j.tell && <p className="proofline">{j.tell}</p>}</section>)}
        {sheet === 'drill' && <>{schedule.map((h) => <section key={h.hour}><h2>Hour {h.hour}</h2>{h.blocks.map((b, i) =>
          <p key={i}>☐ <b>{b.minutes} min: {b.what}.</b> {b.how} Done when: {b.done}</p>)}</section>)}
          {drill.title.trim() && <section><h2>Extra drill: {drill.title}</h2><p>{drill.detail}</p></section>}
          <h2>Set up the custom game</h2>
          <ol>{drillSteps(where).map((s) => <li key={s}>{s}</li>)}</ol>
        </>}
        {sheet === 'coach' && <>
          {known < 60 && <p><b>{fewRounds(known)}</b></p>}
          {last.here[0] && <p><b>Last time on {where}: {last.here[0].us}-{last.here[0].them}.</b> {last.did.length > 0
            && `Against us: ${last.did.map((x) => `${moveText(data, map, x)} ${x.vs[0]}/${x.vs[1]}`).join('; ')}.`}</p>}
          {filled.map((c) => {
            const [we, no] = splitDo(c.detail), sure = sureness(c.habit, seenIn(c)), why = siteReason(calls.findIndex((x) => x.title === c.title && x.detail === c.detail), siteShort);
            return <section key={c.label}><h2>{c.label}: {c.title}</h2>{sure && <p><b>{sure.text}.</b></p>}<p>{we} {wayLine(c)}</p>{why && <p>Why this site first: {why}</p>}{spotLine(c) && <p>{spotLine(c)}</p>}{no && <p><b>If not:</b> {no}
            </p>}{evidence(c) && <p className="proofline">{evidence(c)} {/* With spots or a danger line the page is full: the other numbers stay in the app. */ !spots.length && !wayLine(c).includes('Careful: ') && extra(c).replace(/ But at that second .*? site is better\./, '')}</p>}</section>;
          })}
          {hide.title.trim() && <section><h2>Ours to change: {hide.title}</h2><p>{hide.detail}</p></section>}
          {pistolNotes.length > 0 && <><h2>Pistol rounds</h2>
            <ul>{pistolNotes.map((l) => <li key={l}>{l}</li>)}</ul>
          </>}
          {plan.notes.trim() && <><h2>Notes</h2><p className="pre">{plan.notes}</p></>}
        </>}
        <footer>Past habits, not predictions. The answers are suggestions. Match data by GRID. Not endorsed by Riot
          Games. Made with Peekaboo.
        </footer>
      </article>, document.body)}
    </>
  );
}
