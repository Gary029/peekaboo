// What each ability cannot do: how long it lasts, whether it breaks, and when it comes back. A call answers that limit.
// Numbers: Riot's own wiki and patch notes, patch 13.11, read on 27 December 2026. Check them again after every big patch.
// When to go is our own idea: we found no public proof of what beats a set-up, so a coach must check it.

/** `break`: one shot or two end it, and `far` means that you see it from a distance: the others show only when you are close (3 to 8 metres). `wait`: it ends by itself. `hide`: it looks once, then needs time. `once`: it closes behind the first player, then it is gone. `hidden`: nobody sees it before its owner starts it. `walk`: it hears running. */
export type Counter = { how: 'break' | 'wait' | 'hide' | 'once' | 'walk' | 'hidden'; seconds?: number; far?: true };
const OF: Record<string, Counter> = {
  trademark: { how: 'break' }, trapwire: { how: 'break' }, alarmbot: { how: 'break' }, turret: { how: 'break', far: true },
  nanoswarm: { how: 'hidden', seconds: 5 }, spycam: { how: 'break' }, razorvine: { how: 'hidden', seconds: 6 },
  'toxic-screen': { how: 'wait', seconds: 12 }, 'poison-cloud': { how: 'wait', seconds: 12 }, 'dark-cover': { how: 'wait', seconds: 15 },
  nebula: { how: 'wait', seconds: 14 }, 'nebula-dissipate': { how: 'wait', seconds: 14 }, 'sky-smoke': { how: 'wait', seconds: 19 },
  ruse: { how: 'wait', seconds: 14 }, cove: { how: 'wait', seconds: 19 }, 'high-tide': { how: 'wait', seconds: 15 },
  'cyber-cage': { how: 'wait', seconds: 7 },
  'recon-bolt': { how: 'hide', seconds: 50 }, haunt: { how: 'hide', seconds: 50 },
  shear: { how: 'once', seconds: 6 }, 'sonic-sensor': { how: 'walk' }
};
/** Its owner can switch it on again after a while, so a stopwatch is not enough: go when it falls. */
const BACK = new Set(['toxic-screen', 'poison-cloud']);
/** Null for an ability we did not check. Then a call says only to look for it. */
export const counterOf = (ability: string): Counter | null => OF[ability] ?? null;

/** The start of our first attack: use up what they always do, then go to `to`. `at` is the place where it usually is. */
export function opening(ability: string, what: string, at: string, to: string): string[] {
  const c = counterOf(ability), go = `go to ${to}`;
  if (c?.how === 'wait') return ability === 'cyber-cage' ? [`Look at ${at} first. ${what} there? Wait ${c.seconds} seconds until it ends, then ${go} together.`]
    : [`Show two early, so they use ${what}. It lasts about ${c.seconds} seconds. When it ends, ${go} together${BACK.has(ability) ? ', at once: it can come back' : ''}.`];
  if (c?.how === 'hide') return [`Shoot the first ${what} or hide from it. They have no second one for about ${c.seconds} seconds: ${go} in that time.`];
  if (c?.how === 'hidden') return [`Look at ${at} first. You see ${what} only when it starts: then step out and wait ${c.seconds} seconds. Then ${go} together.`];
  const do_ = c?.how === 'break' ? c.far ? 'Shoot it from far away.' : 'Shoot it when it shows up close, while one of us covers.'
    : c?.how === 'once' ? 'Go in two at a time: it closes behind the first one. It comes only once.'
      : c?.how === 'walk' ? 'Walk past, because it hears running.' : 'Say it, and stay out of it.';
  return [`Look at ${at} first. ${what} there? ${do_} Then ${go} together.`];
}
/** Smokes end and scans need time, wherever we go. A trap matters only where it stands. */
export const anywhere = (ability: string) => ['wait', 'hide'].includes(counterOf(ability)?.how ?? '');
/** The same limit in one sentence, for a site we go to anyway. `away`: the habit is at another site. */
export function onTheWay(ability: string, what: string, away: string | null, alone?: { at: string; watcher: string }): string {
  const c = counterOf(ability);
  if (c?.how === 'wait' && away && alone) return `${what} usually stands alone. ${alone.watcher} watches ${alone.at} while the others go.`;
  if (c?.how === 'wait' && away) return `Do not wait for ${what}, unless it is on your way.`;
  if (c?.how === 'wait') return `Wait out ${what} first: about ${c.seconds} seconds.${BACK.has(ability) ? ' Go when it falls, because it can come back.' : ''}`;
  if (c?.how === 'hide' && away) return `${what} is usually at ${away}. See it? Shoot it or hide.`;
  if (c?.how === 'hide') return `Shoot ${what} or hide from it, then go in.`;
  if (away) return `${what} is usually at ${away}, not on this way.`;
  return `${what} is usually there: ${c?.how === 'break' ? 'shoot it before you go in.' : c?.how === 'once' ? 'go in two at a time, it closes behind the first one.'
    : c?.how === 'walk' ? 'walk, because it hears running.' : c?.how === 'hidden' ? 'you do not see it before it starts. Step out when it starts.' : 'look for it before you go in.'}`;
}
/** When they attack: what their habit gives us. */
export function holding(ability: string): string {
  const c = counterOf(ability);
  return c?.how === 'wait' ? `Fall back and wait about ${c.seconds} seconds, then look again. Do not change sites for it alone.`
    : c?.how === 'hide' ? `Shoot it or hide, then change your place. They have no second one for about ${c.seconds} seconds.`
      : c?.how === 'once' ? 'It closes behind the first one who walks through, so go through two at a time. Stay on your sites until you see three of them or the spike.'
      : c?.how === 'hidden' ? 'You do not see it before it starts, so step out when it starts. Stay on your sites until you see three of them or the spike.'
      : 'It watches that way, so do not go there alone. Stay on your sites until you see three of them or the spike.';
}
