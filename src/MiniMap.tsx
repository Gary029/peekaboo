// A small map with one spot of theirs and the way we go. The full map is one tap away.
import type { MapInfo } from './data.ts';

export function MiniMap({ g, place, to, way }: { g: MapInfo; /** Where their habit is. */ place?: number; /** Our way in, in squares. It takes the place of the arrow. */ way?: [number, number][]; /** "C Site", or null when we stay. */ to?: string | null }) {
  const them = place === undefined ? undefined : g.places[place], goal = to ? g.places.find((p) => p.name === to) : undefined;
  if (!them && !way) return null;
  const size = Math.max(g.cols, g.rows), r = size * 0.055, moves = !way && them && goal && goal !== them,
    dx = moves && them ? goal.col - them!.col : 0, dy = moves ? goal.row - them!.row : 0, far = Math.hypot(dx, dy) || 1,
    // The arrow bends, so it does not hide the letters between two sites.
    bend = size * 0.12, mx = (them?.col ?? 0) + dx / 2 - (dy / far) * bend, my = (them?.row ?? 0) + dy / 2 + (dx / far) * bend,
    ex = goal ? goal.col - ((goal.col - mx) / Math.hypot(goal.col - mx, goal.row - my || 1)) * r * 1.6 : 0,
    ey = goal ? goal.row - ((goal.row - my) / Math.hypot(goal.col - mx, goal.row - my || 1)) * r * 1.6 : 0,
    turn = Math.atan2(ey - my, ex - mx) * 180 / Math.PI;
  return <svg className="minimap" viewBox={`0 0 ${g.cols} ${g.rows}`} role="img"
    aria-label={`${g.name}: ${[them && `they are at ${them.name}`, (moves || way) && `we go to ${to}`].filter(Boolean).join(', ')}`}>
    {g.outline.map((c) => <rect key={c} x={c % g.cols} y={Math.floor(c / g.cols)} width={1.02} height={1.02} className="floor" />)}
    {g.places.filter((p) => p.kind === 'site').map((p) => <text key={p.name} x={p.col} y={p.row} fontSize={size * 0.1}>{p.name[0]}</text>)}
    {moves && <>
      <path d={`M${them!.col} ${them!.row} Q${mx} ${my} ${ex} ${ey}`} className="way" strokeWidth={size * 0.022} />
      <path d={`M0 0 L${-r * 1.5} ${-r * 0.8} L${-r * 1.5} ${r * 0.8} Z`} transform={`translate(${ex} ${ey}) rotate(${turn})`} className="point" />
      <circle cx={goal.col} cy={goal.row} r={r * 1.5} className="goal" strokeWidth={size * 0.018} />
    </>}
    {way && <Walk line={way} size={size} r={r} />}
    {them && <circle cx={them.col} cy={them.row} r={r} className="spot" strokeWidth={size * 0.015} />}
  </svg>;
}

/** The walk itself, with a point at the end. */
function Walk({ line, size, r }: { line: [number, number][]; size: number; r: number }) {
  const [a, b] = line.slice(-2), turn = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  return <>
    <polyline points={line.map((p) => p.join(',')).join(' ')} className="way" strokeWidth={size * 0.026} />
    <path d={`M${r * 1.2} 0 L${-r * 0.9} ${-r} L${-r * 0.9} ${r} Z`} transform={`translate(${b[0]} ${b[1]}) rotate(${turn})`} className="point" />
  </>;
}

export const MiniKey = ({ to, way, spot = true }: { to?: string | null; way?: boolean; spot?: boolean }) => <p className="minikey">
  {spot && <span><i className="spot" /> their spot</span>}{way ? <span><i className="walk" /> our way in</span> : to && <span><i className="goal" /> we go here</span>}</p>;
