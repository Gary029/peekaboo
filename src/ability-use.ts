// A general idea for each ability in each moment of a round, for when the match plan names none. Our own ideas from what the
// ability does, not from match data: Boo always says "Our idea" before them.
import { abilityKind } from './ability-kinds.ts';

export type Moment = 'attack' | 'planted' | 'retake' | 'defend';
type Use = Partial<Record<Moment, string>>;
const KIND: Record<string, Use> = {
  smoke: { attack: 'put it on the place that sees our way in, just before the first player goes in', planted: 'keep one for the moment you hear the defuse', retake: 'close the place where they can watch you come in', defend: 'keep it until you know which way they come, then close that way' },
  flash: { attack: 'use it just before the first player goes in, and count down so everybody goes at once', planted: 'keep it for the moment you hear the defuse, then peek together', retake: 'use it just before you all go in, not before you have met', defend: 'use it when they come in together, then fall back or fight with a teammate' },
  wall: { attack: 'cover the side that we do not check, just when we go in', planted: 'use it to block the view of the players who come back', retake: 'cover the open part on your way to the spike', defend: 'close their way in when you see three or more' },
  trap: { attack: 'put it behind us, on the way that they can come round', planted: 'put it on the way they come back', retake: 'use what you have left near the spike, before somebody defuses', defend: 'put it on their way in, where you can still hear it from cover' },
  scout: { attack: 'use it just before we go in, so the first player knows where to look', planted: 'keep it for the moment when they come back', retake: 'use it first, before anybody goes in', defend: 'use it when you hear them, and say what you see' },
  burn: { attack: 'clear one close corner with it, so nobody has to look there', planted: 'keep it for the spike: use it when you hear the defuse', retake: 'clear the corner that you cannot check safely', defend: 'use it on their way in when they come together' },
};
const OF: Record<string, Use> = {
  'run-it-back': { attack: 'start it just before you go in first: you can look, and you come back if you die', planted: 'use it to look for the players who come back', retake: 'it is strong here: go in first with it, with the others close behind', defend: 'better keep it for a retake than for an early look' },
  'from-the-shadows': { attack: 'use it to look, or to stand behind them when the others go in, and only when the others are ready', planted: 'go behind the players who come back, but only while somebody watches the spike', retake: 'go to a safe place close to the others, not alone onto the site', defend: 'use it to get to the other site faster' },
  'shrouded-step': { attack: 'use it to get to a high or odd place after the first players are in, not to go in alone', planted: 'change your place with it after they have seen you', retake: 'do not go in with it alone: they can hear it', defend: 'stand where they do not expect you, and keep a second one to get out' },
  'dark-cover': { planted: 'keep one smoke for the spike: put it there when they come to defuse, or on their way in' },
  nightfall: { attack: 'use it just before we go in together, because it finds and weakens them', planted: 'keep it for when they come back', retake: 'it is strong here: use it when everybody is ready, then go in at once', defend: 'keep it for a retake' },
  seize: { attack: 'throw it at the corner where somebody holds, then go in at once', planted: 'keep it for the spike: throw it when you hear the defuse', retake: 'throw it at one corner near the spike, and clear the others together', defend: 'throw it into their way in when they come together' },
  haunt: { attack: 'throw it high and deep over the site just before we go in. If they break it, go anyway: they showed that somebody is there' },
  overdrive: { attack: 'use it to go in second, right behind the first player', planted: 'move and fight from new places, but stay close to one teammate', retake: 'it is strong here: go in fast from one side while the others come from another', defend: 'keep it for a retake or for a big push at your site' },
  'high-gear': { attack: 'run only when the flash or stun is out, and slide in at the end', planted: 'use it to change your place after they have seen you', retake: 'use it to meet the others quickly, then go in together', defend: 'use it to get to the other site when three or more are seen there' },
  'relay-bolt': { attack: 'aim it so that it bounces into the corner nearest to our way in, then go at once', planted: 'keep it for the spike, when you hear the defuse', retake: 'stun the corner near the spike just before you go in' },
  'fast-lane': { attack: 'after the smokes, and just before you run in between the walls' },
  'hot-hands': { attack: 'clear one close corner with it', planted: 'this is its best use: keep it to stop the defuse' },
  spycam: { attack: 'put it where it sees behind us, and look at it when it is quiet', planted: 'let it look at the spike or at their way back', defend: 'let it look at their way in, not at the site itself, so you know early' },
  'cyber-cage': { attack: 'keep it for after the plant, because our smokes come from another player', planted: 'put it near the spike and switch it on when you hear the defuse', defend: 'put it on their way in, near your wire' },
  'neural-theft': { attack: 'it needs a dead enemy: use it right after our first kill', planted: 'use it after a kill, to see from where they come back', retake: 'use it before you go in, if one of them is dead', defend: 'it needs a dead enemy: use it to see which site they go to' },
};
/** The ultimate of each agent we may meet, by the name players say. */
export const ULTS: [RegExp, string, string][] = [[/\brun ?it ?back\b/, 'run-it-back', 'phoenix'], [/\bfrom the shadows?\b/, 'from-the-shadows', 'omen'], [/\bnight ?fall\b/, 'nightfall', 'fade'],
  [/\bover ?drive\b/, 'overdrive', 'neon'], [/\bneural ?theft\b/, 'neural-theft', 'cypher'], [/\bvipers? ?pit\b/, 'viper\'s-pit', 'viper'], [/\block ?down\b/, 'lockdown', 'killjoy'], [/\bhunters? ?fury\b/, 'hunter\'s-fury', 'sova']];
export const ultOf = (agent: string | null | undefined) => ULTS.find((x) => x[2] === agent)?.[1] ?? null;
export const useOf = (ability: string, m: Moment): string | null => OF[ability]?.[m] ?? KIND[abilityKind(ability)]?.[m] ?? null;
