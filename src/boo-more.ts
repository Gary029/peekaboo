// Boo's answers to the questions that it could not answer before: my ultimate, where to put an ability, the first kill, no abilities left, and more.
import { abilityKind } from './ability-kinds.ts';
import { nice, type Card } from './cards.ts';
import type { MapData } from './data.ts';
import { ultOf, useOf, type Moment } from './ability-use.ts';
import { SMOKES, type Job } from './match-plan.ts';
import type { Orders } from './player-side.ts';
import type { WayIn } from './way-in.ts';

/** What the answers need. boo-answers.ts fills it in once. */
export type Known = {
  /** Where they planted, of all their rounds here. */ planted: string;
  d: MapData; map: string; mine: Job | undefined; jobs: Job[]; hits: { n: number; i: number; site: string | null; c: Card }[]; only: 0 | 1 | null; is: (r: RegExp) => boolean; tool: string | null; /** Both, when the question names two of my abilities. */ tools: string[]; ult: string | null; moment: Moment; sentinel: boolean; site: string | null;
  way: (i: number | undefined) => WayIn | undefined; come: NonNullable<Orders['foeWays']>['come'] | undefined; called: (i: number) => string; from: (s: string | null | undefined) => string | null; mates: (s: string) => string[]; openers: string[]; money: string | null; /** The exact spot, or the place that the plan gives to this ability. */ spots: string; twoSpots: number[];
  watches: Job | undefined; odds: (us: number, them: number) => string; best: string
};
const up = (s: string) => s && s[0].toUpperCase() + s.slice(1), list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
export const MORE = ['my_ult', 'tool_where', 'tool_choice', 'may_lurk', 'first_kill', 'no_tools', 'far_behind', 'pistol_won', 'their_opener', 'their_site', 'help_comes', 'we_plant', 'hardest_job', 'team_talk', 'is_fake', 'seen_setup'] as const;
export type More = typeof MORE[number];

/** Finding them comes before hiding and blinding. */
const ORDER = ['scout', 'smoke', 'wall', 'burn', 'flash', 'trap'];
/** Where an ability goes, for one call of ours and for our site on defence. No exact corner: only the coach can choose that. */
function where(k: Known, a: string): string {
  const kind = abilityKind(a), call = k.hits.find((x) => x.site === k.site) ?? k.hits[0], w = k.way(call?.i), post = k.site && k.only === 1 ? k.site : k.mine?.post ?? null, from = k.from(post), out: string[] = [];
  const early = kind === 'trap' || (kind === 'scout' && k.sentinel);
  // A sentinel's traps and camera are for our site, unless the question is about attack.
  if (k.only !== 1 && call?.site && !(early && k.only === null && post)) out.push(`On attack, call ${call.n}: ${kind === 'trap' ? `behind us${w ? ` at ${w.names[0]}` : ''}, so nobody comes round` : kind === 'wall' ? `along the way in${w ? ` from ${w.from}` : ''} to ${call.site}, on the side that we do not check`
    : `${kind === 'scout' ? 'over' : 'into'} ${call.site}${w ? `, as you come from ${w.from}` : ''}, before the first player goes in`}.`);
  if (k.only !== 0 && post) out.push(`On defence, at ${post}: ${from ? `on ${from}, where most of them come in` : 'on their way in'}.`);
  return out.join(' ');
}
export function answerMore(topic: More, k: Known): string {
  const { mine, hits, only, is } = k, [first, second] = hits, me = mine?.name;
  switch (topic) {
    case 'my_ult': {
      const u = k.ult ?? ultOf(mine?.agent), low = is(/\b(?:save|eco|broke|money)\b/) && is(/\bround|\beco\b/), close = is(/\b(?:\d+ ?(?:-|:|v|to)? ?\d+|match point|overtime|close|last round|half)\b/), info = is(/\binfo\b|\blook\b|\bscout/),
        both = is(/\bretak/) && is(/\battack|\btake\b|\bentry|\bgo in|\bcall\b|\bexecute/), m: Moment = both ? 'attack' : k.moment;
      const when = u ? useOf(u, m) : 'use it in a round where we play a call, just before we go in, or for a retake';
      return `The plan has nothing about ${u ? nice(u) : 'ultimates'}. Our idea: ${both ? `do not keep it for a retake that may not come. On attack, ${when}` : when ?? 'use it when we go in together'}.${low ? ' It costs no money, so a save round is fine, but only when we all go together.' : ''}${
        close ? ' At a close score, do not keep it long: use it in the first round where it helps a call.' : ''}${info ? ' Only for information is a waste, unless we go at once after it.' : ''} Say it before the round, so two of us do not use one at once.`;
    }
    case 'tool_where': {
      const a = k.tool;
      if (!a) return `Which ability? Say its name. ${k.spots}`;
      if (k.spots) return k.spots;
      const two = k.twoSpots.map(k.called), helps = two.length > 1 ? two.find((x) => [...hits.map((h) => k.way(h.i)?.from), k.from(mine?.post)].includes(x)) : undefined;
      return `${helps ? `${helps}, because ${k.from(mine?.post) === helps && only !== 0 ? 'most of them come in there' : 'that is our way in'}. ` : ''}${where(k, a)} The plan names no exact corner for your ${nice(a)}: try it in a custom game and agree it with your coach.`;
    }
    case 'tool_choice': {
      const a = k.tool, kind = a ? abilityKind(a) : '';
      const order = [...k.tools].sort((x, y) => ORDER.indexOf(abilityKind(x)) - ORDER.indexOf(abilityKind(y)));
      if (order.length > 1) return `The plan does not say. Our idea: ${nice(order[0])} first, because it ${abilityKind(order[0]) === 'scout' ? 'shows who is there' : 'makes room'}. Then ${nice(order[1])}, and go in at once.`;
      if (a && !SMOKES.has(a) && is(/\bsmok\w*/) && is(/\bbefore\b|\bafter\b|\bfirst\b/)) return `The plan does not say. Our idea: after. Smokes first, so nobody sees us come. Then your ${nice(a)}, just before the first player goes in.`;
      if (!a) return 'The plan does not say. Our idea: use what finds or blinds them first, and keep one ability for after the plant.';
      const heal = is(/\bheal\w*|\bmyself\b|\bhp\b|\bfor me\b/), clear = useOf(a, 'attack'), late = useOf(a, 'planted');
      return `The plan does not say. Our idea for ${nice(a)}: ${heal && kind === 'burn' ? 'first for the team, to clear a corner or to stop the defuse. Heal with it only when you are safe and nobody needs it' : `${clear ?? 'use it when we go in'}. After the plant, ${late ?? 'keep it for the defuse'}`}.`;
    }
    case 'may_lurk': return `Not in this plan: we go in together, so everybody can be traded. ${k.watches ? `${k.watches === mine ? 'You watch' : `${k.watches.name} watches`} our back on attack, close to the group.` : ''} If you want to try it, ask your coach first and test it in practice.`;
    case 'first_kill': return `Do not run on alone. ${only === 1 ? `Go back to cover at ${mine?.post ?? 'your site'}, because they must come to you now.` : 'Wait a moment for the others, then go in together before they can move.'} Say who is dead and where. ${k.odds(5, 4)}`;
    case 'no_tools': return `Our idea without abilities: ${only === 1 ? `do not take the first fight. Stay behind cover at ${mine?.post ?? 'your site'}, listen, and wait for a teammate` : 'let somebody who still has a flash or a smoke go first, and go in right behind to trade'}. Fight in pairs, up close. Next round, keep one ability for the end.`;
    case 'far_behind': return `Do not throw the whole plan away. Change one thing: ${first && second ? `start with ${second.site} and keep ${first.site} as the switch` : 'start at the other site'}. Keep the jobs the same, so nobody has to think more. Then take one round at a time. When to use a timeout is your coach's call.`;
    case 'pistol_won': return `${is(/\bbuy|\bspectre|\bkeep|\bgun|\brifle|\bvandal|\bphantom|\bspend/) ? 'The plan does not say what to buy: ask your coach. ' : ''}The plan has nothing special for that round. Our idea: keep your distance, because they often have weak guns, and stay together so they cannot take a good one. ${k.money ?? ''}`;
    case 'their_opener': return `${k.openers.length ? k.openers.join(' ') : 'Nobody of theirs stands out for the first kill here.'}${is(/\bbest\b|\bdangerous\b|\bstrong\w*\b|\bstar\b|\bcarr/) ? ' For kills and deaths, open Know it and look for "Top player".' : ''}`;
    case 'their_site': {
      const l = Object.entries(k.come ?? {}).map(([s, x]) => ({ s, n: x.rounds })).sort((a, b) => b.n - a.n), all = l.reduce((a, x) => a + x.n, 0);
      return all < 20 ? `We have too few of their attacks here with the five of today.${/^They/.test(k.planted) ? ` ${k.planted} Older line-ups can be in that count.` : ''}` : `With three or more of them, they went into ${list(l.map((x) => `${x.s} in ${x.n} rounds`))}. ${is(/\bnext\b|\bnow\b|\btoday\b|\bfirst round\b/) ? 'I cannot know the next round.' : is(/\blos[et]|\bafter\b|\bpistol\b/) ? 'We do not count how that changes after a round.' : 'It can change, so wait until somebody sees three.'}`;
    }
    case 'help_comes': {
      const s = k.site ?? mine?.post, l = s ? k.mates(s) : [], rest = k.jobs.filter((j) => j !== mine && j.post !== s).map((j) => j.name);
      return !s ? 'The plan gives you no site yet. Ask your coach.' : `${l.length ? `${list(l)} ${l.length > 1 ? 'are' : 'is'} at ${s} with you, so ${l.length > 1 ? 'they help' : `${l[0]} helps`} first.` : `Nobody is at ${s} with you.`} ${list(rest)} come when somebody sees three or more there.${is(/\bhow (?:long|fast|quick|soon)\b|\btime\b|\bseconds?\b/) ? ' How many seconds that takes, we did not measure: time it once in a custom game.' : ''} Until then stay behind cover, and do not fight alone.`;
    }
    case 'we_plant': {
      const call = hits.find((x) => x.site === k.site) ?? first, w = k.way(call?.i);
      return `The plan names no ${is(/\bwho\b/) ? 'player' : 'spot'} for our plant.${call?.site ? ` Our idea for ${call.site}: ${is(/\bwho\b/) ? 'somebody from the middle of the group plants, not the first one in. The others cover' : `plant where you can still see the spike from ${w ? w.from : 'our way in'}, so we can hold it from outside`}.` : ''} Agree it before the round.`;
    }
    case 'hardest_job': {
      const lone = k.jobs.filter((j) => j.post && k.jobs.filter((x) => x.post === j.post).length === 1), most = [...k.jobs].sort((a, b) => (b.first?.length ?? 0) - (a.first?.length ?? 0))[0], j = lone[0] ?? most, name = j === mine ? 'you' : j?.name;
      return !j ? 'The plan has no jobs yet.' : `Our idea: ${name}. ${lone[0] ? `${up(name!)} ${j === mine ? 'hold' : 'holds'} ${j.post} alone on defence. Help with an early call, and come together as soon as somebody sees three there` : `${up(name!)} ${j === mine ? 'go' : 'goes'} in first on attack. Help by staying close enough to trade`}.${most?.first?.length && most !== j ? ` On attack it is ${most === mine ? 'you' : most.name}, who goes in first.` : ''}`;
    }
    case 'team_talk': return `Say this. "We know them: ${k.best || 'we have watched their rounds'}. ${first?.site ? `We start at ${first.site}.${second?.site ? ` If it is full, we go to ${second.site}, early and together.` : ''} ` : ''}On defence we stay until we see three. Go in together, trade, and talk. We only need our own jobs."`;
    case 'is_fake': return `We do not count fakes, so I cannot say how often they do it. Our idea: abilities alone can be a fake. Three players or the spike are real.${mine?.post ? ` Until somebody sees that, stay at ${mine.post}.` : ' Until somebody sees that, stay.'}`;
    case 'seen_setup': return `Yes, change it. Our idea: have two places for ${k.tool ? `your ${nice(k.tool)}` : 'it'} and change after they have seen or broken one, not in a fixed order.${me && mine?.tell.includes('They can read') ? ` ${mine.tell.split('. ')[0]}.` : ''}`;
  }
}
