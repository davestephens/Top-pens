// Nations, squads, kits, perks. Every player and brand here is invented.
const W = 0xf5f6f8, K = 0x14161c;
const kit = (base, second, trim, ink, shorts, socks, style, x = {}) => ({base, second, trim, ink, shorts, socks, style, shortsInk: ink === shorts ? base : ink, ...x});
export const TEAMS = [
  {id: 'eng', gk: 'Ashdown', name: 'England', code: 'ENG', rank: .72, kit: kit(W, 0xd5dbe6, 0x15224a, 0x15224a, 0x15224a, W, 'plain', {shortsInk: W}), alt: kit(0xb3162d, 0x8d0f22, W, W, W, 0xb3162d, 'fade', {shortsInk: 0xb3162d}), keeper: 'analyst', squad: ['Harlow', 'Whitmore', 'Adeyemi', 'Stokes', 'Penn']},
  {id: 'bra', gk: 'Marinho', name: 'Brazil', code: 'BRA', rank: .90, kit: kit(0xf6d320, 0xf6d320, 0x0a8a45, 0x0a8a45, 0x1c49b8, W, 'plain', {shortsInk: W}), alt: kit(0x1c49b8, 0x12327f, W, W, W, 0x1c49b8, 'graphic', {shortsInk: 0x1c49b8}), keeper: 'showman', squad: ['Teco', 'Valmir', 'Dudu Reis', 'Caetano', 'Neves']},
  {id: 'arg', gk: 'Paredes', name: 'Argentina', code: 'ARG', rank: .95, kit: kit(W, 0x7cc0ea, K, K, K, W, 'stripes', {shortsInk: W}), alt: kit(0x2b2a6b, 0x4b46a3, W, W, 0x2b2a6b, 0x2b2a6b, 'graphic'), keeper: 'legend', squad: ['Ferreyra', 'Quiroga', 'Bassi', 'Luján', 'Montiel']},
  {id: 'fra', gk: 'Delorme', name: 'France', code: 'FRA', rank: .92, kit: kit(0x1b2a63, 0x26398a, 0xd8b45a, W, W, 0xc8202f, 'band', {shortsInk: 0x1b2a63}), alt: kit(W, 0xdfe5f2, 0x1b2a63, 0x1b2a63, W, W, 'plain'), keeper: 'legend', squad: ['Moreau', 'Diabate', 'Lacombe', 'Sarr', 'Vasseur']},
  {id: 'ger', gk: 'Hartwig', name: 'Germany', code: 'GER', rank: .84, kit: kit(W, K, K, K, K, W, 'band', {shortsInk: W}), alt: kit(0x1f5a44, 0x174434, W, W, W, 0x1f5a44, 'graphic', {shortsInk: 0x1f5a44}), keeper: 'statue', squad: ['Brandt', 'Keller', 'Osei', 'Vogt', 'Lindner']},
  {id: 'esp', gk: 'Echeverri', name: 'Spain', code: 'ESP', rank: .86, kit: kit(0xc4142b, 0xa01023, 0xf3c22e, 0xf3c22e, 0x1a2750, 0x1a2750, 'graphic'), alt: kit(0xf2eecb, 0xe6df9f, 0xc4142b, 0xc4142b, 0xf2eecb, 0xf2eecb, 'fade'), keeper: 'showman', squad: ['Ibarra', 'Soler', 'Cazorla', 'Navas', 'Prieto']},
  {id: 'ita', gk: 'Galli', name: 'Italy', code: 'ITA', rank: .80, kit: kit(0x1c5fc4, 0x154a9b, W, W, W, 0x1c5fc4, 'plain', {shortsInk: 0x1c5fc4}), alt: kit(W, 0xe2e9f4, 0x1c5fc4, 0x1c5fc4, 0x1c5fc4, W, 'band', {shortsInk: W}), keeper: 'giant', squad: ['Marchetti', 'Rinaldi', 'Conte', 'De Luca', 'Bruni']},
  {id: 'por', gk: 'Vidigal', name: 'Portugal', code: 'POR', rank: .82, kit: kit(0xa5122a, 0x0c5b3a, 0xe8c04a, W, 0x0c5b3a, 0xa5122a, 'halves'), alt: kit(W, 0x7fd6cf, K, K, W, W, 'hoops'), keeper: 'gambler', squad: ['Tavares', 'Moutinho', 'Quaresma', 'Lobo', 'Faria']},
  {id: 'ned', gk: 'Hoekstra', name: 'Netherlands', code: 'NED', rank: .78, kit: kit(0xf36c21, 0xdb5714, K, K, W, 0xf36c21, 'graphic'), alt: kit(0x18244a, 0x2b4fae, 0xf36c21, 0xf36c21, 0x18244a, 0x18244a, 'fade'), keeper: 'giant', squad: ['De Wit', 'Van Rijn', 'Kuipers', 'Bakker', 'Seedorp']},
  {id: 'cro', gk: 'Jurić', name: 'Croatia', code: 'CRO', rank: .76, kit: kit(W, 0xd3202c, 0x1b3f94, 0x1b3f94, W, 0x1b3f94, 'hoops'), alt: kit(0x15233f, 0x223a68, 0xd3202c, W, 0x15233f, 0x15233f, 'graphic'), keeper: 'statue', squad: ['Kovač', 'Babić', 'Marić', 'Perić', 'Lovren']},
  {id: 'nga', gk: 'Adebayo', name: 'Nigeria', code: 'NGA', rank: .56, kit: kit(0x118a4a, 0x7fe3a3, W, W, 0x118a4a, W, 'graphic'), alt: kit(W, 0x118a4a, 0x118a4a, 0x118a4a, W, W, 'sash'), keeper: 'gambler', squad: ['Okoro', 'Bello', 'Eze', 'Danjuma', 'Obi']},
  {id: 'mar', gk: 'Ziani', name: 'Morocco', code: 'MAR', rank: .68, kit: kit(0xb01e2e, 0x0f6b40, 0x0f6b40, W, 0x0f6b40, 0xb01e2e, 'band'), alt: kit(W, 0xe9ece6, 0xb01e2e, 0xb01e2e, W, W, 'plain'), keeper: 'showman', squad: ['El Amrani', 'Benali', 'Tazi', 'Idrissi', 'Haddad']},
  {id: 'jpn', gk: 'Kurosawa', name: 'Japan', code: 'JPN', rank: .60, kit: kit(0x1f2f8f, 0x4c6be0, W, W, 0x1f2f8f, 0x1f2f8f, 'graphic'), alt: kit(W, 0xe44a5a, 0x1f2f8f, 0x1f2f8f, W, W, 'sash'), keeper: 'analyst', squad: ['Morita', 'Sakai', 'Hoshino', 'Ueda', 'Kamada']},
  {id: 'usa', gk: 'Whitaker', name: 'United States', code: 'USA', rank: .50, kit: kit(W, 0xc8283a, 0x1b2c5e, 0x1b2c5e, 0x1b2c5e, W, 'sash', {shortsInk: W}), alt: kit(0x1b2c5e, 0x2e4fa8, 0xc8283a, W, 0x1b2c5e, 0x1b2c5e, 'fade'), keeper: 'rookie', squad: ['Calloway', 'Reyes', 'Brooks', 'Hartman', 'Ellis']},
  {id: 'sco', gk: 'Lennox', name: 'Scotland', code: 'SCO', rank: .42, kit: kit(0x14234d, 0x1e3570, 0xf0d048, W, W, 0x14234d, 'graphic', {shortsInk: 0x14234d}), alt: kit(0xf2a7bd, 0xf7c6d5, 0x14234d, 0x14234d, 0x14234d, 0xf2a7bd, 'hoops', {shortsInk: W}), keeper: 'rookie', squad: ['McAllan', 'Dunbar', 'Fraser', 'Kerr', 'Rennie']},
  {id: 'wal', gk: 'Morgan', name: 'Wales', code: 'WAL', rank: .40, kit: kit(0xc9202d, 0xaa1825, 0x1d7a45, W, W, 0xc9202d, 'fade', {shortsInk: 0xc9202d}), alt: kit(0xf4ecd0, 0x1d7a45, 0x1d7a45, 0x1d7a45, 0x1d7a45, 0xf4ecd0, 'band', {shortsInk: 0xf4ecd0}), keeper: 'gambler', squad: ['Bevan', 'Pryce', 'Llewellyn', 'Gethin', 'Rees']}
];
export const team = id => TEAMS.find(t => t.id === id) ?? TEAMS[0];
const rgb = c => [c >> 16 & 255, c >> 8 & 255, c & 255], far = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
export const kitsFor = (a, b) => [a.kit, far(a.kit.base, b.kit.base) < 150 ? b.alt : b.kit];
// The colour a crowd would wear: the most vivid one on the shirt.
export const crowdColour = k => [k.base, k.second, k.trim].sort((a, b) => vivid(b) - vivid(a))[0];
const vivid = c => { const v = rgb(c); return Math.max(...v) - Math.min(...v); };
// Goalkeepers wear whatever stands out most from both shirts.
const GK = [[0xf2c21a, 0xd19a00, K], [0x17b57b, 0x0c7a52, 0x07261b], [0xff6a2b, 0xd14a10, K], [0x8f5be8, 0x6a36c4, 0x1c0f36], [0x37c8e6, 0x1b93b4, 0x0a2833]];
export function keeperKit(a, b, pick = 0) { const s = c => Math.min(far(c[0], a.base), far(c[0], b.base)), g = [...GK].sort((x, y) => s(y) - s(x))[pick]; return {base: g[0], second: g[1], trim: g[2], ink: g[2], shorts: g[2], shortsInk: g[0], socks: g[0], style: 'graphic', boots: W, gloves: W}; }

// What each of your five takers brings.
export const ROLES = [
  {id: 'captain', name: 'Captain', note: 'Half the nerves', body: 'f1', num: 10, end: 'slide', clip: 'kick_drive', mods: {calm: .5}},
  {id: 'sniper', name: 'Sniper', note: 'Truer to your aim', body: 'f3', num: 7, end: 'plane', clip: 'kick_place', mods: {steady: 1.5}},
  {id: 'hammer', name: 'Hammer', note: 'Hits it 12% harder', body: 'f2', num: 9, end: 'leap', clip: 'kick_power', mods: {pace: 1.12}},
  {id: 'maestro', name: 'Maestro', note: 'Longer slow motion', body: 'f3', num: 8, end: 'slide', clip: 'kick_place', mods: {focus: 1.3}},
  {id: 'kid', name: 'The Kid', note: 'Fearless, a bit wild', body: 'f2', num: 11, end: 'leap', clip: 'kick_drive', mods: {pace: 1.08, steady: .85, calm: .2}}
];

export const PERKS = [
  {id: 'ice', name: 'Ice veins', note: 'Slow motion lasts 30% longer', mods: {focus: 1.3}},
  {id: 'eye', name: 'Sniper’s eye', note: 'Shots land 35% closer to where you aim', mods: {steady: 1.35}},
  {id: 'thunder', name: 'Thunderboots', note: 'Every shot travels 10% faster', mods: {pace: 1.1}},
  {id: 'gloves', name: 'Sticky gloves', note: 'Your keeper reaches further mid-dive', mods: {gloves: .16}},
  {id: 'spring', name: 'Coiled spring', note: 'Your keeper dives 12% faster', mods: {spring: 1.12}},
  {id: 'read', name: 'Sixth sense', note: 'See which way the taker is really going, most of the time', mods: {sense: .7}},
  {id: 'nerve', name: 'Crowd favourite', note: 'Pressure affects you half as much', mods: {calm: .5}},
  {id: 'retake', name: 'Off his line!', note: 'One missed penalty per match is retaken', mods: {retake: 1}}
];
// Combine modifiers: multipliers multiply, bonuses add.
export function combine(...list) { const m = {focus: 1, steady: 1, pace: 1, calm: 1, spring: 1, gloves: .32, sense: 0, retake: 0}; for (const o of list) for (const [k, v] of Object.entries(o || {})) if (['gloves', 'retake'].includes(k)) m[k] += v; else if (k === 'sense') m[k] = Math.max(m[k], v); else m[k] *= v; return m; }
