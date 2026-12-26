// Two small bars: this player against others.
const pct = (v: number) => Math.round(100 * v);
/** How often one player does something, above how often others do it. */
export const Bars = ({ us, them = 'Others', share, usual }: {
  us: string;
  them?: string;
  share: number;
  usual: number
}) => (
  <div className="bars" aria-hidden="true">
    <div><span style={{ width: `${pct(share)}%` }} /><i>{us} {pct(share)}%</i></div>
    <div className="them"><span style={{ width: `${pct(usual)}%` }} /><i>{them} {pct(usual)}%</i></div>
  </div>);
