// Which kind of gun each name is, for the small 3D toy next to it. Add new guns here.
export const GUN_KINDS = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'heavy'] as const;
export type GunKind = (typeof GUN_KINDS)[number];
const OF: Record<GunKind, string> = {
  pistol: 'classic shorty frenzy ghost sheriff',
  smg: 'stinger spectre',
  shotgun: 'bucky judge',
  rifle: 'bulldog guardian phantom vandal',
  sniper: 'marshal outlaw operator',
  heavy: 'ares odin',
};
const byGun = new Map(GUN_KINDS.flatMap((k) => OF[k].split(' ').map((g) => [g, k] as const)));
/** Null for a gun this list does not know yet: then no toy is shown. */
export const kindOf = (gun: string): GunKind | null => byGun.get(gun) ?? null;
