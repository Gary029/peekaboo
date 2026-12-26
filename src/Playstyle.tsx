import { mixText, typeAnswer, typeOf, TYPES, type TypeMix } from './agent-types.ts';
import { nice } from './cards.ts';
import { Toy } from './Toy.tsx';
import { CREW } from './toys.ts';
import type { MapData } from './data.ts';
import { factOf, labelsOf, PLAYER_LABELS, TEAM_LABELS, type Label, type StyleCheck, type StyleFile } from './style-labels.ts';

const pct = (v: number) => `${Math.round(100 * v)}%`;
type Found = ReturnType<typeof labelsOf>;
const Tags = ({ found, ours }: { found: Found; ours: boolean }) => !found ? <p className="none">Not enough data.</p>
  : !found.length ? <p>No clear playstyle. Close to the average.</p>
    : <>{found.map((f) => <div key={f.label.name}><p><b className="tag">{f.label.name}</b></p><p className="small">{factOf(f)}</p>{!ours && <p>{f.label.answer}</p>}</div>)}</>;

/** The agents this player has on this map, most rounds first. */
function agentsOf(d: MapData, team: string, map: string, player: string): string[] {
  const n = new Map<string, number>();
  for (const side of ['attack', 'defend']) for (const [k, [rounds]] of Object.entries(d.playerRounds)) { const [t, m, s, p, a] = k.split('|'); if (t === team && m === map && s === side && p === player && a) n.set(a, (n.get(a) ?? 0) + rounds); }
  return [...n].sort((a, b) => b[1] - a[1]).map(([a]) => a);
}

/** What kind of team and players these are, before the single habits. */
export function Playstyle({ data, team, map, file, check, types, ours }: { data: MapData; team: string; map: string; file: StyleFile; check: StyleCheck | null; types: TypeMix | undefined; ours: boolean }) {
  const name = data.teams[team], five = data.lineup[team] ?? [], of = (list: Parameters<typeof labelsOf>[0], labels: Label[]) => labelsOf(list, labels), mix = types?.mixes[0], say = types && !ours ? typeAnswer(types, name) : null;
  if (!file.teams[team]) return null; // a team from the coach's own notes
  return <>
    <h3 className="part">Playstyle</h3>
    <ul className="styles">
      <li className="team"><h4>{name}</h4><Tags found={of(file.teams[team], TEAM_LABELS)} ours={ours} />
        {mix && <ul className="crew">{TYPES.map((t, i) => mix[0][i] > 0 && <li key={t}><Toy kind={t} /><b>{mix[0][i]} {t}{mix[0][i] > 1 ? 's' : ''}</b><span>{CREW[t]}</span></li>)}</ul>}
        {mix && types && <p>Usual mix on {data.maps[map].name}: <b>{mixText(mix[0])}</b> <span className="small">({mix[1]} of {types.matches} {types.matches === 1 ? 'match' : 'matches'})</span></p>}
        {say && <p>{say}</p>}</li>
      {five.map((p) => { const agents = agentsOf(data, team, map, p), type = agents[0] && typeOf(agents[0]); return (
        <li key={p}>{type && <Toy kind={type} />}<h4>{data.players[p] ?? p}</h4>{agents[0] && <p className="small">{type && <b className={`type ${type}`}>{type}</b>} {agents.slice(0, 2).map(nice).join(', ')} on {data.maps[map].name}</p>}<Tags found={of(file.players[p], PLAYER_LABELS)} ours={ours} /></li>); })}
    </ul>
    <p className="small">Bonk, Peep, Puff and Dome are our own characters, one for each agent type. They are not VALORANT agents. Labels are from all four maps, next to others on the same agent, map and side. Operator use is next to all players.{check && check.players.labels > 0 && ` This is a tendency, not a promise. We tested ${check.players.labels} player labels on later matches: ${pct(check.players.sameSide)} still leaned the same way, but only ${pct(check.players.sameLabel)} were strong enough for the same label again (by chance: about ${pct(check.players.anyone)}). Team labels were too few to test well.`}</p>
  </>;
}
