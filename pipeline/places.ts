// Area names and their positions as the game itself names them (valorant-api.com/v1/maps, read 24 December 2026 for Lotus and Haven, 25 December for Split and Pearl).
// Positions are game coordinates [x, y], the same system the match data uses. They are single label points, not area borders.
export type Place = { name: string; kind: 'site' | 'spawn' | 'area'; x: number; y: number };
const read = (text: string): Place[] => text.trim().split('\n').map((line) => {
  const [name, x, y] = line.split('|').map((s) => s.trim());
  return {
    name,
    x: Number(x),
    y: Number(y),
    kind: / Site$/.test(name) ? 'site' : / spawn$/.test(name) ? 'spawn' : 'area'
  };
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

const SPLIT = read(`
A Back|7345|-7858
A Lobby|6814|-2458
A Main|6280|-4493
A Rafters|5435|-6258
A Ramps|4330|-4750
A Screens|5649|-8869
A Sewer|4863|-2367
A Site|6589|-6761
A Tower|4637|-6748
B Alley|-1158|-8066
B Back|-3107|-7417
B Link|-28|-2370
B Garage|-2191|-3848
B Rafters|-637|-6071
B Site|-2167|-6265
B Stairs|1061|-6761
B Tower|169|-5290
B Lobby|-1272|-1984
Mid Bottom|1923|-2899
Mid Mail|1155|-4809
Mid Top|2022|-4597
Mid Vent|3155|-5339
Attacker spawn|1902|60
Defender spawn|2142|-8965`);

// B Club is omitted because the source puts it at exactly the same point as Mid Shops.
const PEARL = read(`
B Hall|7496|-4954
Mid Doors|4701|597
Mid Connector|6047|1800
Defender Water|7808|1800
A Flowers|9264|2507
A Secret|10458|3832
A Dugout|7661|5854
A Site|6614|5570
Defender Records|8973|-1470
Mid Top|2075|725
B Tunnel|8973|-2155
B Tower|8533|-2851
A Main|6369|3825
A Restaurant|4430|2813
B Link|4503|-592
A Art|4562|3407
A Link|6055|3783
Mid Plaza|2750|-325
Mid Shops|800|-1450
B Ramp|1750|-3800
B Main|4050|-4375
B Site|5800|-2850
B Screen|6260|-5001
Attacker spawn|-550|-600
Defender spawn|11092|379`);

export const PLACES: Record<string, Place[]> = { lotus: LOTUS, haven: HAVEN, split: SPLIT, pearl: PEARL };
