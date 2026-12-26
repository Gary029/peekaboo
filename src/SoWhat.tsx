/** The answer first: what a coach should decide and what a player should do. The numbers come below it. */
export function SoWhat({ coach, player }: { coach: string; player?: string }) {
  return <dl className="sowhat">
    <div>
      <dt>Coach</dt>
      <dd>{coach}</dd>
    </div>
    {player && <div>
      <dt>Players</dt>
      <dd>{player}</dd>
    </div>}</dl>;
}
