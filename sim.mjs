// 遊び方ごとの結果を node で回す: node sim.mjs [名前…]
// bot: idle(発射だけ) / straight(真っすぐ最大) / weak(弱い) / steer(人を狙って曲がる) / human(人の速さで狙う＋ジャンプ・かがむ・最後の一撃)
import fs from 'fs';
globalThis.__RAPIER_WASM = fs.readFileSync(new URL('./vendor/rapier_wasm3d_bg.wasm', import.meta.url));
const R = (await import('./vendor/rapier.mjs')).default;
const { initPhysics, createGame } = await import('./js/core.js');
await initPhysics(R);

const BOTS = {
  idle: { power: 0.13, dx: 0 },
  weak: { power: 0.4, dx: 0 },
  straight: { power: 1, dx: 0 },
  steer: { power: 1, dx: 0, steer: true, delay: 0 },
  human: { power: 0.95, dx: 0.04, steer: true, delay: 0.5, jumpDuck: true, eject: true, miss: 0.25 },
  expert: { power: 1, dx: 0, steer: true, delay: 0.15, jumpDuck: true, eject: true, miss: 0 },
  hop: { power: 1, dx: 0, hop: true },
  tap: { power: 1, dx: 0, eject: true },
};

function aheadTarget(g) {
  // 前 4〜18m にいる立っている人のうち一番近い人の向き
  const f = g.focus(); let best = null, bd = 1e9;
  for (const e of g.ents.values()) {
    if (e.kind !== 'person' || e.state !== 'stand') continue;
    const p = e.body.translation(); const dz = p.z - f.z;
    if (dz < 2 || dz > 18) continue;
    const w = e.role === 'shacho' ? 0.3 : e.role === 'bucho' ? 0.6 : 1;
    const d = (dz + Math.abs(p.x - f.x) * 1.5) * w;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function hazardAhead(g, kind, near = 5) {
  const f = g.focus();
  for (const e of g.ents.values()) if (e.kind === kind && e.body) { const dz = e.body.translation().z - f.z; if (dz > 0.5 && dz < near) return true; }
  return false;
}

export function runBot(name, seedOpt = {}) {
  const b = BOTS[name];
  const g = createGame();
  let rs = 777 + (seedOpt.seed || 0) * 131; const r0 = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
  g.aim(b.dx + (seedOpt.seed ? (r0() - 0.5) * 0.08 : 0), b.power);
  let tipped = false;
  for (let i = 0; i < 30; i++) g.step();
  g.launch();
  const queue = []; // 遅れて効く操作
  let steps = 0; const t0 = performance.now();
  let rnd = 12345 + (seedOpt.seed || 0); const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
  while (g.phase !== 'done' && steps < 60 * 200) {
    if (b.steer && g.phase === 'run') {
      const tg = aheadTarget(g); const f = g.focus();
      let want = 0;
      if (tg) { const v = g.chair.body.linvel(); const head = Math.atan2(v.x, v.z); const to = Math.atan2(tg.x - f.x, tg.z - f.z); want = Math.max(-1, Math.min(1, (to - head) * 3)); }
      if (b.miss && rand() < 0.02) want = (rand() - 0.5) * 2;
      queue.push([g.t + (b.delay || 0), () => g.steer(want)]);
    }
    if (b.jumpDuck && g.phase === 'run') {
      if (hazardAhead(g, 'crate', 3.2)) queue.push([g.t + (b.delay || 0) * 0.5, () => g.jump()]);
      if (hazardAhead(g, 'beam', 3.0)) queue.push([g.t + (b.delay || 0) * 0.5, () => g.duck()]);
    }
    if (b.hop && g.phase === 'run' && steps % 45 === 0) g.jump()
    if (b.eject && g.phase === 'run' && g.chairSpeed() < 2.5 && g.chairSpeed() > 0.5) g.eject();
    for (let k = queue.length - 1; k >= 0; k--) if (queue[k][0] <= g.t) { queue[k][1](); queue.splice(k, 1); }
    g.step(); steps++;
    for (const ev of g.events) {
      if (ev.t === 'tipover') tipped = true;
      if (seedOpt.trace && /bump|tipover|eject|glass|settle|strike/.test(ev.t)) console.log(g.t.toFixed(2), ev.t, ev.e ? ev.e.kind : '', ev.speed ? ev.speed.toFixed(1) : '', 'v=' + g.chairSpeed().toFixed(1))
    }
    if (seedOpt.trace && steps % 30 === 0) { const f = g.focus(); console.log(g.t.toFixed(2), 'v=' + g.chairSpeed().toFixed(1), 'z=' + f.z.toFixed(1), 'x=' + f.x.toFixed(1), 'lean=' + g.lean.toFixed(2)) }
    g.events.length = 0;
  }
  const ms = performance.now() - t0;
  const r = g.report();
  g.dispose();
  return { name, total: r.total, sec: +(steps / 60).toFixed(1), ms: Math.round(ms), ...r.stats, reason: r.reason + (tipped ? '/tip' : ''), score: r.score };
}

const args = process.argv.slice(2);
if (args[0] === 'trace') { runBot(args[1], { seed: +(args[2] || 0), trace: true }); process.exit(0) }
const N = /^\d+$/.test(args[0] || '') ? +args.shift() : 1;
const names = args.length ? args : Object.keys(BOTS);
for (const n of names) {
  const rs = [];
  for (let i = 0; i < N; i++) rs.push(runBot(n, { seed: N > 1 ? i + 1 : 0 }));
  if (N === 1) { const r = rs[0]; console.log(JSON.stringify({ ...r, score: undefined }), JSON.stringify(r.score)); continue; }
  const f = k => { const a = rs.map(r => r[k]).sort((x, y) => x - y); return `${a[0]}/${a[a.length >> 1]}/${a[a.length - 1]}` };
  const reasons = {}; for (const r of rs) reasons[r.reason] = (reasons[r.reason] || 0) + 1;
  console.log(n.padEnd(8), 'sec', f('sec'), '| total(M)', f('total').split('/').map(v => (v / 1e6).toFixed(1)).join('/'), '| dist', f('dist'), '| fallen', f('fallen'), '| strike', rs.filter(r => r.strikes).length + '/' + N, '|', JSON.stringify(reasons));
}
