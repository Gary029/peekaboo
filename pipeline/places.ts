// Area names and their positions for Lotus and Haven, as the game itself names them (valorant-api.com/v1/maps, read 24 December 2026).
// Positions are game coordinates [x, y], the same system the match data uses. They are single label points, not area borders.
export type Place = { name: string; kind: 'site' | 'spawn' | 'area'; x: number; y: number };
const read = (text: string): Place[] => text.trim().split('\n').map((line) => {
  const [name, x, y] = line.split('|').map((s) => s.trim());
  return { name, x: Number(x), y: Number(y), kind: / Site$/.test(name) ? 'site' : / spawn$/.test(name) ? 'spawn' : 'area' };
});

const LOTUS = read(`
A Top|9260|5046
A Drop|9516|6093
A Site|7736|5557
A Hut|7917|5557
A Tree|6150|5557
A Door|5609|5204
A Main|5288|4160
A Rubble|4401|4918
A Root|4401|3294
A Lobby|2686|2927
C Lobby|1404|-1577
B Pillars|3565|668
B Main|4877|-48
C Door|4819|-1753
B Site|6368|668
A Link|6011|2088
B Upper|7683|1517
C Waterfall|6720|-1994
C Link|7504|-1378
A Stairs|8258|3861
C Mound|3864|-1577
C Main|5311|-3148
C Bend|5658|-5281
C Site|6677|-4266
C Hall|7902|-4266
C Gravel|8937|-1752
Defender spawn|9687|1698
Attacker spawn|1401|777`);

// Players say "A Short" and "Garage" for what the game calls "A Sewer" and "C Garage".
const HAVEN = read(`
A Garden|3100|-4684
A Link|4244|-10716
A Lobby|3439|-6260
A Long|6210|-6901
A Short (Sewer)|3453|-7916
A Site|6309|-9226
A Tower|6721|-10473
B Back|1966|-10665
B Site|1885|-9231
C Link|-88|-10004
C Lobby|-1642|-5720
C Long|-3357|-5991
Garage|180|-8000
C Window|-10|-8993
C Site|-2378|-9011
C Cubby|-2120|-6562
Mid Doors|151|-6263
Mid Courtyard|1822|-6713
Mid Window|1950|-5568
Attacker spawn|1742|-2643
Defender spawn|2946|-12715`);

export const PLACES: Record<string, Place[]> = { lotus: LOTUS, haven: HAVEN };
