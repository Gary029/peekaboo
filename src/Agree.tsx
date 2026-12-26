// Chart: do habits come back in the next match?
import type { Check } from './Plan';

/** Do habits come back? Each bubble is a group of habits: how often before, against how often in the next match. */
export function Agree({ check }: { check: Check }) {
  const W = 460,
    L = 56,
    T = 14,
    S = 380,
    at = (v: number) => L + v * S,
    up = (v: number) => T + (1 - v) * S,
    max = Math.max(...check.spread.map((b) => b[2])),
    pct = (v: number) => `${Math.round(100 * v)}%`;
  return <figure className="chart agree">
    <figcaption>Do ability habits come back in the next match?</figcaption>
    <svg viewBox={`0 0 ${W} ${T + S + 52}`}
      role="img"
      aria-label={`${check.tests} habits. Seen in ${pct(check.before)} of rounds before, ${pct(check.next)} in the next match, and ${pct(
        check.others)} for other teams.`}>
      {[0, 0.5, 1].map((v) => <g key={v}>
        <line x1={at(v)} x2={at(v)} y1={T} y2={T + S} className="grid" />
        <line x1={L} x2={L + S} y1={up(v)} y2={up(v)} className="grid" />
        <text x={at(v)} y={T + S + 20} className="axis">{pct(v)}</text>
        <text x={L - 24} y={up(v) + 4} className="axis">{pct(v)}</text>
      </g>)}
      <line x1={at(0)} y1={up(0)} x2={at(1)} y2={up(1)} className="same" />
      {check.spread.map(([x, y, n]) => <circle key={`${x}-${y}`}
        cx={at((x + 0.5) / 10)}
        cy={up((y + 0.5) / 10)}
        r={2 + 16 * Math.sqrt(n / max)}
        className="dot"><title>{`${n} habits: ${x * 10} to ${x * 10 + 10}% before, ${y * 10} to ${y * 10
      + 10}% next`}</title></circle>)}
      <text x={L + S / 2} y={T + S + 44} className="axis">Share of rounds before</text>
      <text x={L + 6} y={T + 16} className="axis start">Next match</text>
    </svg>
    <p className="small">{check.tests.toLocaleString('en-GB')} habits of all teams. Bigger bubble: more habits. On the
      dashed line they came back exactly as often. Below it, less. On
      average {pct(check.before)} before, {pct(check.next)} next time, and {pct(check.others)} for other teams.</p>
  </figure>;
}
