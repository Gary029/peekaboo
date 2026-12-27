// The shape of public/results/ways.json.
/** `steps` are places on the map in the order players cross them, `line` the same walk in squares, ending on the site.
 * `n` counts players, `share` is their part of everybody who came to the site, `t` the middle second at which they reached it. */
export type Way = { steps: number[]; line: [col: number, row: number][]; n: number; share: number; t: number };
export type SiteWays = { rounds: number; ways: Way[]; split: { one: [rounds: number, won: number]; more: [rounds: number, won: number] } };
/** `come`: the last place before each site when they attack. `early`: rounds in which one of them stood at a place 5 to 20 seconds into their defence. */
export type FoeWays = { come: Record<string, { rounds: number; players: number; ways: [place: number, players: number][] }>; early: { rounds: number; places: [place: number, rounds: number][] } };
export type WaysFile = { about: string; /** "map|site" */ sites: Record<string, SiteWays>; /** "team|map" */ foes: Record<string, FoeWays> };
