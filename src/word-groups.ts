// Words that mean nearly the same to Boo, so a question in new words still lands on its topic.
const GROUPS: Record<string, string> = {
  who: 'who which whos',
  plant: 'plant plants planted planting planter',
  go: 'go going run running push pushing hit hitting rush rushing attack attacking execute exec take taking '
    + ' enter entry entering',
  hold: 'hold holds holding anchor anchors play plays playing sit sits stay stays guard defend defends defending '
    + ' stand watch watches cover',
  plan: 'play plan strategy strat gameplan call calls',
  job: 'job role task tasks part duty duties assignment responsibility responsibilities supposed meant',
  trade: 'trade trades trading refrag revenge backup',
  die: 'die dies died dead killed kill lose lost down gone',
  save: 'save saving eco broke money buy buys credits economy cash force poor full half',
  many: 'full stacked stack crowded packed empty open weak free',
  fail: 'fail fails failed failing wrong work works worked',
  usual: 'usually normally always often most habit habits tendency tendencies pattern patterns favourite typical',
  fast: 'fast slow quick speed early late long seconds time timing when',
  help: 'help tips advice',
  sure: 'sure know trust proof source evidence data numbers stats confident',
  first: 'first start begin opening',
  flank: 'flank flanks flanking lurk lurks lurking behind sneak fake fakes faking bait',
  op: 'op scope scoped',
  win: 'win winning beat chances odds chance',
  nerv: 'nervous scared stressed anxious worried tilted sad afraid tired',
  move: 'rotate rotates rotating leave swap switch move change',
  retake: 'retake retakes retaking defuse defusing',
};
export const groupsOf = new Map<string, string[]>();
for (const [g, l] of Object.entries(GROUPS)) for (const w of l.split(' ')) groupsOf.set(w, [...groupsOf.get(w) ?? [], g]);
