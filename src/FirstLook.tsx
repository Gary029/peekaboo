// Part of Know it: what we can still show when an opponent has no clear habit on this map.
import type { LiveData } from '../pipeline/live.ts';
import { nice, proof, type Habit } from './cards.ts';
import type { MapData } from './data.ts';
import { seenProof, seenSoFar } from './match-plan.ts';
import { elsewhere, isMany, manyDo } from './thin.ts';

const MAX = 3;
export function FirstLook({ data, live, team, map, onShow }: {
  data: MapData; live: LiveData; team: string; map: string; onShow: (h: Habit) => void
}) {
  const groups: [string, string, Habit[]][] = [
    ['Seen so far', 'In at least half of their rounds here. Too little to call it a habit.', seenSoFar(data, live, team, map)],
    ['The same players on other maps', 'Clear habits there. They may bring the same idea here.', elsewhere(data, team, map)],
    ['What players of their agents often do here', 'Not about this team. A place to start until we have seen more of them.', manyDo(data, team, map)]
  ];
  const full = groups.filter((g) => g[2].length);
  return <>{full.map(([title, text, list]) => <section key={title}><h3 className="part">{title}</h3><p>{text}</p>
    <ol className="habits first">{list.slice(0, MAX).map((h) => <li key={h.id}>
      <h4>{data.players[h.player] ?? h.player}: {nice(h.ability)} from {data.maps[h.map].places[h.place].name}{h.map !== map && ` on ${data.maps[h.map].name}`}</h4>
      <p>{h.side === 'attack' ? 'On attack.' : 'On defence.'} {h.id.startsWith('seen|') || isMany(h) ? seenProof(data, h) : proof(data, h)}</p>
      {h.map === map && !isMany(h) && <div className="actions"><button type="button" onClick={() => onShow(h)}>See it on the map</button></div>}
    </li>)}</ol></section>)}
    {!full.length && <p>We have no rounds of their players that fit this map. Choose another map, or add your own rounds.</p>}</>;
}
