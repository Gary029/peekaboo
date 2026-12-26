/** A starting idea from few rounds, never a verdict. */
export function advice(won: number, rounds: number): { word: 'Keep it' | 'Disguise it' | 'Change it'; why: string } {
  const rate = rounds ? won / rounds : 0;
  if (rate >= 0.55) return {
    word: 'Keep it',
    why: 'It is easy to see, but these rounds have gone well. Have a second version ready.'
  };
  if (rate > 0.45) return {
    word: 'Disguise it',
    why: 'These rounds went about even. Start the same way, then move one piece.'
  };
  return { word: 'Change it', why: 'Opponents can see it, and these rounds have gone badly. Try another place.' };
}
