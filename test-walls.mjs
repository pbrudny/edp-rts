// Rule checks for walls, gates, breaching, ages and the market (pure sim, no server). usage: node test-walls.mjs
import { createGame, step, command, passCost, canPlace, KINDS } from "./shared/sim.js";
let ok = true; const check = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); ok &&= !!cond; };
const run = (s, n) => { for (let i = 0; i < n; i++) step(s); };
const unit = (s, kind, owner, x, y) => { const e = { id: s.nextId++, kind, owner, x, y, hp: KINDS[kind].hp, order: null, path: null, cool: 0, carry: null, scan: 0, idle: 0 }; s.ents.set(e.id, e); return e; };
const all = (s, kind, owner) => [...s.ents.values()].filter((e) => e.kind === kind && (owner === undefined || e.owner === owner));

// --- walls ring + gate + breach
const s = createGame({ seed: 5, players: [{ name: "A" }, { name: "B" }] });
Object.assign(s.players[1].res, { food: 5000, wood: 5000, gold: 5000, stone: 5000 });
const tc = all(s, "tc", 1)[0], cx = tc.x + 1, cy = tc.y + 1, r = 6, vills = () => all(s, "villager", 1).map((e) => e.id);
const corners = [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]];
for (let i = 0; i < 4; i++) { const [a, b] = [corners[i], corners[(i + 1) % 4]]; command(s, 1, { t: "wall", ids: vills(), x: a[0], y: a[1], x2: b[0], y2: b[1] }); run(s, 1200); }
check(`wall ring built (${all(s, "wall").length} pieces)`, all(s, "wall").length >= 44 && all(s, "wall").every((w) => w.built >= 1));
command(s, 1, { t: "build", ids: vills(), kind: "gate", x: cx, y: cy - r }); run(s, 400);
const gate = all(s, "gate")[0];
check("gate replaces a wall piece", gate?.built >= 1 && gate.x === cx && gate.y === cy - r);
check("gate: open for owner, closed for enemy, breachable by enemy soldiers", passCost(s, cx, cy - r, 1) === 0 && passCost(s, cx, cy - r, 0) === Infinity && passCost(s, cx, cy - r, 0, true) > 0);
const v = s.ents.get(vills()[0]); command(s, 1, { t: "move", ids: [v.id], x: cx + 0.5, y: cy - r - 4 }); run(s, 300);
check("own villager walks out through the gate", v.y < cy - r);
const sw = []; for (let i = 0; i < 6; i++) sw.push(unit(s, "swordsman", 0, cx - r - 4 + (i % 2) + 0.5, cy + (i >> 1) + 0.5));
command(s, 0, { t: "target", ids: sw.map((e) => e.id), id: tc.id });
const w0 = all(s, "wall").length; let hit = false;
for (let n = 0; n < 1500 && !hit; n++) { step(s); hit = tc.hp < KINDS.tc.hp; }
check(`enemy swordsmen break through the wall (${w0 - all(s, "wall").length} broken) and reach the town centre`, hit && all(s, "wall").length < w0);
// --- ages and market
const g = createGame({ seed: 7, players: [{ name: "A" }, { name: "B", team: 0 }, { name: "C" }] });
const p = g.players[0]; Object.assign(p.res, { food: 3000, wood: 3000, gold: 3000, stone: 3000 });
const spot = (kind, cx, cy) => { for (let r = 3; r < 15; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (canPlace(g, kind, cx + i, cy + j) && canPlace(g, "house", cx + i - 1, cy + j - 1)) return { x: cx + i, y: cy + j }; };
const build = (kind) => { const at = spot(kind, gtc.x + 1, gtc.y + 1); command(g, 0, { t: "build", ids: gv(), kind, ...at }); };
const gv = () => all(g, "villager", 0).map((e) => e.id), gtc = all(g, "tc", 0)[0];
build("market");
check("market locked in Village Age", !all(g, "market").length);
command(g, 0, { t: "train", id: gtc.id, kind: "castle" }); run(g, 5);
check("Castle Age needs barracks + storehouse", !gtc.queue.includes("castle"));
build("barracks"); run(g, 700);
build("storehouse"); run(g, 500);
command(g, 0, { t: "train", id: gtc.id, kind: "castle" }); run(g, 520);
check("advanced to Castle Age", !!p.techs.castle);
build("market"); run(g, 900);
const mk = all(g, "market", 0)[0];
check("market built in Castle Age", mk?.built >= 1);
const gold0 = p.res.gold; command(g, 0, { t: "trade", id: mk.id, res: "wood", buy: true });
check("buy 100 wood for 100 gold, price rises", p.res.gold === gold0 - 100 && p.market.wood > 100);
const food0 = g.players[1].res.food; command(g, 0, { t: "tribute", id: mk.id, to: 1, res: "food" });
check("tribute to ally arrives minus 20%", g.players[1].res.food === food0 + 80);
const enemyFood = g.players[2].res.food; command(g, 0, { t: "tribute", id: mk.id, to: 2, res: "food" });
check("no tribute to enemies", g.players[2].res.food === enemyFood);
const bk = all(g, "barracks", 0)[0]; command(g, 0, { t: "train", id: bk.id, kind: "knight" }); run(g, 240);
check("knight trained in Castle Age", all(g, "knight", 0).length === 1);
// --- stone: deposits, mining, costs, research, market
let fair = true, middle = true;
for (const map of ["lakes", "plains", "forest", "river"]) for (const seed of [1, 2, 3]) for (const n of [2, 4]) {
  const m = createGame({ seed, map, players: Array.from({ length: n }, (_, i) => ({ name: "P" + i })) });
  const near = all(m, "tc").map((t) => Math.min(...all(m, "stone").map((d) => Math.hypot(d.x + 1 - (t.x + 1.5), d.y + 1 - (t.y + 1.5)))));
  if (!near.every((d) => d < 9 && Math.abs(d - near[0]) < 1e-9)) fair = false;
  if (all(m, "stone").length < n + 3) middle = false;
}
check("a stone deposit at the same distance from every start, on all four maps", fair);
check("a few more stone deposits in the middle", middle);
const q = createGame({ seed: 3, players: [{ name: "A" }, { name: "B" }] }), qp = q.players[0], qtc = all(q, "tc", 0)[0];
check("players start with 100 stone", qp.res.stone === 100);
const home = all(q, "stone").sort((a, b) => Math.hypot(a.x - qtc.x, a.y - qtc.y) - Math.hypot(b.x - qtc.x, b.y - qtc.y))[0];
const miners = all(q, "villager", 0).map((e) => e.id); command(q, 0, { t: "target", ids: miners, id: home.id }); run(q, 600);
check(`villagers mine stone and drop it at the town centre (${qp.res.stone - 100} stone)`, qp.res.stone > 150 && qp.stats.stone > 50 && home.amount < KINDS.stone.amount);
Object.assign(qp.res, { wood: 1000, stone: 0 });
command(q, 0, { t: "wall", ids: miners, x: qtc.x - 3, y: qtc.y + 6, x2: qtc.x + 3, y2: qtc.y + 6 });
check("walls cost stone: none placed without it", !all(q, "wall", 0).length);
qp.res.stone = 12; command(q, 0, { t: "wall", ids: miners, x: qtc.x - 3, y: qtc.y + 6, x2: qtc.x + 3, y2: qtc.y + 6 });
check("a wall piece costs 5 wood + 5 stone", all(q, "wall", 0).length === 2 && qp.res.stone === 2 && qp.res.wood === 990);
const st0 = p.res.stone, gp0 = p.res.gold; command(g, 0, { t: "trade", id: mk.id, res: "stone", buy: false });
check("market sells 100 stone for gold", p.res.stone === st0 - 100 && p.res.gold === gp0 + 75 && p.market.stone < 100);
const sh = all(g, "storehouse", 0)[0]; command(g, 0, { t: "train", id: sh.id, kind: "masonry" }); run(g, 210);
check("Stone mining researched at the storehouse", !!p.techs.masonry);
const ts0 = p.res.stone; build("tower");
check("a tower costs 100 stone", all(g, "tower", 0).length === 1 && p.res.stone === ts0 - 100);
// --- mill: food drop site + Horse collar
const m = createGame({ seed: 3, players: [{ name: "A" }, { name: "B" }] }), mp = m.players[0], mtc = all(m, "tc", 0)[0];
Object.assign(mp.res, { food: 1000, wood: 1000 });
const bush = all(m, "berries").sort((a, b) => Math.hypot(a.x - mtc.x, a.y - mtc.y) - Math.hypot(b.x - mtc.x, b.y - mtc.y))[0];
const mspot = (() => { for (let r = 1; r < 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = bush.x + i, y = bush.y + j; if (Math.hypot(x + 1 - mtc.x - 1.5, y + 1 - mtc.y - 1.5) > 5 && canPlace(m, "mill", x, y)) return { x, y }; } })();
const mv = all(m, "villager", 0).map((e) => e.id);
command(m, 0, { t: "build", ids: mv, kind: "mill", ...mspot }); run(m, 300);
const mill = all(m, "mill", 0)[0];
check("a villager can build a mill (100 wood)", mill?.built >= 1 && mp.res.wood === 900);
const v0 = m.ents.get(mv[0]); command(m, 0, { t: "target", ids: [v0.id], id: bush.id });
let dropped = null; const f0 = mp.res.food;
for (let n = 0; n < 600 && dropped === null; n++) { step(m); if (mp.res.food > f0) dropped = { mill: Math.hypot(v0.x - mill.x - 1, v0.y - mill.y - 1), tc: Math.hypot(v0.x - mtc.x - 1.5, v0.y - mtc.y - 1.5) }; }
check(`berry gatherer drops food at the nearby mill, not the town centre (${dropped?.mill.toFixed(1)} from the mill, ${dropped?.tc.toFixed(1)} from the TC)`, dropped && dropped.mill < dropped.tc);
const fspot = (() => { for (let r = 3; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (canPlace(m, "farm", mtc.x + i, mtc.y + j)) return { x: mtc.x + i, y: mtc.y + j }; })();
command(m, 0, { t: "build", ids: [mv[1]], kind: "farm", ...fspot });
const farm1 = all(m, "farm", 0)[0];
check("a farm starts with 300 food", farm1?.food === 300);
command(m, 0, { t: "train", id: mill.id, kind: "horsecollar" }); run(m, 260);
check("Horse collar researched at the mill", !!mp.techs.horsecollar);
check(`Horse collar: an existing farm gets +50% food (${farm1.food.toFixed(0)})`, farm1.food > 400 && farm1.food <= 450);
const fspot2 = (() => { for (let r = 3; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (canPlace(m, "farm", mtc.x + i, mtc.y + j)) return { x: mtc.x + i, y: mtc.y + j }; })();
command(m, 0, { t: "build", ids: [mv[2]], kind: "farm", ...fspot2 });
check("Horse collar: a new farm holds 450 food", all(m, "farm", 0).at(-1)?.food === 450);
process.exit(ok ? 0 : 1);
