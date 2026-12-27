// Times and prices of the game itself, each one read on Riot's own wiki on 27 December 2026 (wiki.playvalorant.com:
// Spike, Competitive, Credits, Shields, Vandal, Phantom, Operator, Orbs). The first line that fits the question is the answer.
const FACTS: [RegExp, string][] = [
  [/\bhalf\b.*\bdefus|\bdefus\w*.*\bhalf\b/, 'A defuse takes 7 seconds. After 3.5 seconds the first half is saved, so they can stop and finish later.'],
  [/\bdefus/, 'A defuse takes 7 seconds. After 3.5 seconds half of it is saved. The spike explodes 45 seconds after the plant.'],
  [/\bexplo|\bblow|\bdetonat|\bafter (?:the |we |they )?plant|\bspike timer|\bspike.*\b(?:last|long)\b/, 'The spike explodes 45 seconds after the plant. A defuse takes 7 seconds.'],
  [/\bplant/, 'A plant takes 4 seconds. After it, the spike explodes in 45 seconds.'],
  [/\bbuy (?:phase|time)|\btime to buy/, 'You have 30 seconds to buy.'],
  [/\bround\b.*\b(?:last|long|seconds|time)\b|\b(?:long|seconds|time)\b.*\bround\b/, 'A round lasts 100 seconds. After a plant the clock goes to 45 seconds.'],
  [/\bovertime\b|\bhow many rounds\b|\bto win the (?:map|game)\b|\b13\b/, 'The first team with 13 rounds wins the map. At 12 to 12 there is overtime, and you must win by two.'],
  [/\bphantom\b.*\bvandal\b|\bvandal\b.*\bphantom\b|\brifles?\b/, 'The Vandal and the Phantom both cost 2,900.'],
  [/\bvandal\b/, 'The Vandal costs 2,900.'], [/\bphantom\b/, 'The Phantom costs 2,900.'], [/\bop\b/, 'The Operator costs 4,700.'],
  [/\bshields?\b|\barmou?r\b/, 'Light armor costs 400, heavy armor 1,000 and the regen shield 650.'],
  [/\borbs?\b|\bultimate points?\b|\bult points?\b/, 'One orb gives one point for your ultimate. Kills, deaths, a plant and a defuse give points too.'],
  [/\bsurviv|\bstay alive\b|\bsav(?:e|ing)\b/, 'Attackers who live through a lost round without a plant get only 1,000. So do defenders who live after the spike explodes.'],
  [/\bkill\b/, 'A kill gives 200 credits.'],
  [/\blos(?:s|e|ing)\b|\blost\b/, 'A lost round gives 1,900 credits, the second in a row 2,400, and from the third on 2,900.'],
  [/\bwin\b|\bwon\b/, 'A won round gives 3,000 credits, a kill 200 and a plant 300.'],
  [/\bmax\w*\b|\bmost credits\b/, 'You can hold at most 9,000 credits.'], [/\bstart\w*\b|\bfirst round\b|\bpistol\b/, 'Each half starts with 800 credits.']
];
export const gameFact = (t: string): string => FACTS.find(([r]) => r.test(t))?.[1]
  ?? 'I know the main times and prices: plant 4 seconds, defuse 7, spike 45, round 100. Ask for one of them.';
