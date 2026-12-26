// The one main thing each ability does, for its effect on the 3D map. Sorted by hand; the newer agents were checked
// against valorant-api.com on 26 December 2026. Many abilities do two things, so this is a hint, not a rule. Add new ones here.
export const ABILITY_KINDS = ['smoke', 'flash', 'wall', 'trap', 'scout', 'burn'] as const;
export type AbilityKind = (typeof ABILITY_KINDS)[number] | 'other';
const OF: Record<(typeof ABILITY_KINDS)[number], string> = {
  smoke: 'sky-smoke nebula-dissipate ruse cyber-cage cove cloudburst dark-cover poison-cloud viper\'s-pit waveform',
  flash: 'flashpoint prowler dizzy storm-surge flash-drive paranoia curveball leer guiding-light blindside arc-rose',
  wall: 'barrier-mesh high-tide reckoning contingency fast-lane blaze barrier-orb toxic-screen',
  trap: 'trademark trapwire sonic-sensor alarmbot turret nanoswarm chokehold interceptor shear razorvine',
  scout: 'spycam neural-theft haunt nightfall trailblazer seekers recon-bolt owl-drone stealth-drone',
  burn: 'aftershock incendiary orbital-strike meddle mosh-pit thrash frag-ment hot-hands paint-shells boom-bot blast-pack showstopper shock-bolt hunter\'s-fury guided-salvo special-delivery armageddon snake-bite',
};
const byName = new Map(ABILITY_KINDS.flatMap((k) => OF[k].split(' ').map((a) => [a, k] as const)));
/** Everything else, such as moving, healing or slowing, and any ability this list does not know, is 'other'. */
export const abilityKind = (ability: string): AbilityKind => byName.get(ability) ?? 'other';
export const listed = [...byName.keys()];

/** A short name for each effect, and what it stands for. */
export const KIND_WORDS: Record<AbilityKind, [name: string, what: string]> = {
  smoke: ['Smoke', 'blocks the view'],
  flash: ['Flash', 'blinds or confuses'],
  wall: ['Wall', 'closes a way or a view'],
  trap: ['Trap', 'is placed and waits'],
  scout: ['Scan', 'looks for people'],
  burn: ['Damage', 'hurts people'],
  other: ['Other', 'moves, heals, slows or does something else'],
};
