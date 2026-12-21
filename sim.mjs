// 遊び方ごとの結果を node で回す: node sim.mjs [回数] [名前…] / node sim.mjs trace 名前 [seed]
// bot: straight(何もしない) / weak(弱く出すだけ) / random(でたらめに曲がる・ブレーキも適当) /
//      expert(当てる物を選ぶ・反応0.15秒) / late(同じ考え方で反応0.5秒遅れ・見積もりに誤差)
import fs from 'fs';
globalThis.__RAPIER_WASM = fs.readFileSync(new URL('./vendor/rapier_wasm3d_bg.wasm', import.meta.url));
const R = (await import('./vendor/rapier.mjs')).default;
const { initPhysics, createGame, TUNE, STOP, PROPS } = await import('./js/core.js');
const { LINE_Z, ROOM_Z, ROOM_HW } = await import('./js/course.js');
await initPhysics(R);

const BOTS = {
  straight: { power: 1, dx: 0 },
  weak: { power: 0.13, dx: 0 },
  random: { power: 0.6, dx: 0, random: true },
  expert: { power: 0.6, dx: 0, plan: true, delay: 0.15, noise: 0.05, margin: 0.45 },
  late: { power: 0.6, dx: 0, plan: true, delay: 0.5, gain: 1.6, noise: 0.1, margin: 0.6, comp: 0.8, bcomp: 0.5 },
};

const stopOf = e => e.kind === 'person' ? (STOP[e.role] || STOP.staff) : (STOP[e.kind] ?? 0.5);
// 止めに使える物（コースの通り道にあって、まだ当たっていない物）
function targets(g) {
  const out = [];
  for (const e of g.ents.values()) {
    if (e.boss || e.hitChair || e.kind === 'chair' || e.kind === 'hero') continue;
    if (e.kind === 'person') { if (e.state !== 'stand') continue; }
    else if (!PROPS[e.kind] || PROPS[e.kind].fixed || !e.body || STOP[e.kind] == null || STOP[e.kind] < 0.3) continue;
    const p = e.body.translation();
    let r = 0.25; if (e.kind !== 'person') for (const c of PROPS[e.kind].cols) { const ex = c[0] === 'box' ? Math.max(Math.abs(c[4]) + c[1], c[3]) : c[0] === 'cyl' ? c[2] : c[1]; r = Math.max(r, ex); }
    out.push({ e, x: p.x, z: p.z, dv: stopOf(e), r });
  }
  return out;
}

export function runBot(name, opt = {}) {
  const b = BOTS[name];
  const g = createGame();
  let rs = ((opt.seed || 0) * 2654435761 + 12345) >>> 0; const rand = () => { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const power = Math.max(0.13, Math.min(1, b.power + (opt.seed ? (rand() - 0.5) * 0.8 : 0)));
  const dx = b.dx + (opt.seed ? (rand() - 0.5) * 0.6 : 0);
  g.aim(dx, power);
  for (let i = 0; i < 30; i++) g.step();
  g.launch();
  const queue = [];
  let steps = 0, tgt = null, randLean = 0, randBrakeAt = 2 + rand() * 10, randBrakeLen = 0.2 + rand() * 1.2;
  const errK = 1 + (rand() - 0.5) * 2 * (b.noise || 0); // その人の見積もりのくせ（速さの感じ方）
  while (g.phase !== 'done' && steps < 60 * 120) {
    if (g.phase === 'run') {
      const v = g.chair.body.linvel(), h = Math.hypot(v.x, v.z), head = Math.atan2(v.x, v.z);
      // 反応が遅い分を先読みで補う（上手い人ほど補える）
      const look = (b.delay || 0) * (b.comp ?? 1), p0 = g.chair.body.translation();
      const f = { x: p0.x + v.x * look, z: p0.z + v.z * look };
      const d = g.gapNow() - h * look;
      if (b.random) {
        if (steps % 40 === 0) randLean = (rand() - 0.5) * 2;
        g.steer(randLean);
        const rt = g.t - g.runT;
        if (rt > randBrakeAt && rt < randBrakeAt + randBrakeLen) g.brake(true); else if (rt >= randBrakeAt + randBrakeLen) g.brake(false);
      }
      if (b.plan && steps % 3 === 0) {
        const a = TUNE.decel, B = g.brakeLeft, ab = a + TUNE.brakeDec;
        // 今ブレーキを踏んだら何mで止まるか
        const stopDist = v0 => v0 <= B ? v0 * v0 / (2 * ab) : (v0 * v0 - (v0 - B) ** 2) / (2 * ab) + (v0 - B) ** 2 / (2 * a);
        // 線までに落とせばよい速さ（ブレーキで止め切れる速さで線の手前に着く）
        const vAllow = Math.sqrt(2 * a * Math.max(0, d - b.margin) + (g.brakeUsed ? 0 : 0.8 * B * B));
        const need = h * errK - vAllow;
        // 狙う物を選ぶ（届く範囲で、止める力が要る分に一番近い物）
        let best = null, bs = 1e9;
        if (need > 0.25) {
          const all = targets(g);
          for (const c of all) {
            const dz = c.z - f.z; if (dz < 1.2 || dz > 16) continue;
            // 当たるとその先の物にも続けて当たる（机の島など）。まとめた止める力で考える
            c.dv = all.filter(o => o === c || (o.z >= c.z - 0.3 && o.z - c.z < 4 && Math.abs(o.x - c.x) < o.r + 0.7)).reduce((s2, o) => s2 + o.dv, 0);
            const t = dz / Math.max(1, h) - 0.2; const reach = 0.5 * 6 * Math.max(0, t) * Math.max(0, t) + 0.5;
            const px = f.x + Math.sin(head) * dz;
            if (Math.abs(c.x - px) > reach) continue;
            if (c.z > ROOM_Z - 0.5 && Math.abs(c.x) > ROOM_HW - 0.4) continue;
            if (c.z < ROOM_Z && f.z < ROOM_Z - 3 && Math.abs(c.x) > 6.5) continue;
            // 当たった後の速さが「線の手前まで届く・ブレーキで止め切れる」の間に入るか
            const vi = Math.sqrt(Math.max(0, (h * errK) ** 2 - 2 * a * dz)), post = vi - c.dv, dA = d - dz;
            const lo = Math.sqrt(2 * a * Math.max(0, dA - b.margin)), hi = Math.sqrt(lo * lo + 0.8 * B * B);
            if (post < lo) continue;
            // 途中にほかの物があると先にそれに当たる
            if (all.some(o => o !== c && o.z > f.z + 0.5 && o.z < c.z - 0.4 && Math.abs(o.x - (f.x + (c.x - f.x) * (o.z - f.z) / dz)) < o.r + 0.55)) continue;
            const s = (post > hi ? 5 + (post - hi) : Math.abs(post - (lo + hi) / 2) * 0.5) + dz * 0.02 + Math.abs(c.x - px) * 0.05;
            if (s < bs) { bs = s; best = c; }
          }
        }
        tgt = best;
        let want;
        if (tgt) want = Math.atan2(tgt.x - f.x, tgt.z - f.z);
        else {
          // 当てない: 通り道の物をよけつつ、社長室の入口（真ん中）へ
          const nearRoom = f.z > ROOM_Z - 16;
          let xt = nearRoom ? 0 : f.x, zt = Math.max(2, Math.min(8, LINE_Z - f.z));
          const ts = targets(g).filter(c => c.z - f.z > 0.2 && c.z - f.z < 12).sort((p, q) => p.z - q.z);
          for (const c of ts) {
            const dz = c.z - f.z, px = f.x + Math.tan(head) * dz, clr = c.r + 0.6;
            if (Math.abs(c.x - px) < clr || Math.abs(c.x - (f.x + (xt - f.x) * Math.min(1, dz / zt))) < clr) {
              const cand = [c.x - clr - 0.15, c.x + clr + 0.15].filter(x => Math.abs(x) < 7.2 && !(c.z > ROOM_Z - 2 && Math.abs(x) > ROOM_HW - 0.5) && !ts.some(o => o !== c && Math.abs(o.z - c.z) < 2.5 && Math.abs(o.x - x) < o.r + 0.6));
              cand.sort((p2, q2) => Math.abs(p2 - (nearRoom ? 0 : px)) - Math.abs(q2 - (nearRoom ? 0 : px)));
              if (cand.length) { xt = cand[0]; zt = Math.max(1.2, dz); }
              break;
            }
          }
          want = Math.atan2(xt - f.x, zt);
        }
        let dh = want - head; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
        const lean = Math.max(-1, Math.min(1, dh * (b.gain || 3)));
        // ブレーキ: 今の速さでは線を越える → 踏む。合ったら離す（1回だけ）
        // ブレーキ: 踏んだら線の手前（margin）で止まる所まで待って、踏んだら止まるまで離さない
        let brk = null;
        const ahead = targets(g).some(c => c.z - f.z > -0.3 && c.z - f.z < 4 && Math.abs(c.x - (f.x + Math.tan(head) * (c.z - f.z))) < c.r + 0.5);
        if (!g.brakeUsed && !g.braking && !tgt && !ahead && f.z > ROOM_Z - 14 && stopDist(h * errK) >= g.gapNow() - h * (b.delay || 0) * (b.bcomp ?? 1) - b.margin) brk = true;
        queue.push([g.t + (b.delay || 0), () => { g.steer(lean); if (brk === true) g.brake(true); if (brk === false) g.brake(false) }]);
      }
    }
    for (let k = queue.length - 1; k >= 0; k--) if (queue[k][0] <= g.t) { const f = queue[k][1]; queue.splice(k, 1); f(); }
    g.step(); steps++;
    for (const ev of g.events) {
      if (opt.trace && /hit|crash|settle|brake|bump/.test(ev.t)) console.log(g.t.toFixed(2), ev.t, ev.e ? ev.e.kind + (ev.e.role ? ':' + ev.e.role : '') : '', ev.dv != null ? `${ev.pre.toFixed(1)}->${ev.post.toFixed(1)}` : '', ev.on ?? '', 'z=' + g.chair.body.translation().z.toFixed(1), 'gap=' + g.gapNow().toFixed(2))
    }
    if (opt.trace && steps % 60 === 0) { const f = g.chair.body.translation(); console.log(g.t.toFixed(2), 'v=' + g.chairSpeed().toFixed(2), 'z=' + f.z.toFixed(1), 'x=' + f.x.toFixed(2), 'lean=' + g.lean.toFixed(2), 'tgt=' + (tgt ? tgt.e.kind + '@' + tgt.z.toFixed(1) : '-')) }
    g.events.length = 0;
  }
  const r = g.report();
  g.dispose();
  return { name, cm: r.cm, reason: r.reason, sec: r.stats.runSec, hits: r.stats.hits, total: r.total, launch: +(TUNE.vMin + (TUNE.vMax0 - TUNE.vMin) * power).toFixed(1) };
}

const args = process.argv.slice(2);
if (args[0] === 'trace') { console.log(runBot(args[1], { seed: +(args[2] || 0), trace: true })); process.exit(0) }
const N = /^\d+$/.test(args[0] || '') ? +args.shift() : 20;
const names = args.length ? args : Object.keys(BOTS);
export const out = [];
for (const n of names) {
  const rs = []; for (let i = 0; i < N; i++) rs.push(runBot(n, { seed: i + 1 }));
  const ok = rs.filter(r => r.reason === 'stop'), cms = ok.map(r => r.cm).sort((a, b) => a - b);
  const q = p => cms.length ? cms[Math.min(cms.length - 1, Math.floor(cms.length * p))] : '-';
  const within = c => rs.filter(r => r.reason === 'stop' && r.cm <= c).length;
  out.push({ n, N, crash: N - ok.length, med: q(0.5), w1: within(100), w3: within(300) });
  const sec = rs.map(r => r.sec).sort((a, b) => a - b);
  console.log(n.padEnd(9), `激突 ${N - ok.length}/${N}`, `| 止まった距離cm 最小/25%/中央/75%/最大 ${q(0)}/${q(0.25)}/${q(0.5)}/${q(0.75)}/${cms.length ? cms[cms.length - 1] : '-'}`, `| 1m以内 ${within(100)} 3m以内 ${within(300)}`, `| 秒 中央${sec[sec.length >> 1]}`, `| 当てた数 中央${rs.map(r => r.hits).sort((a, b) => a - b)[N >> 1]}`);
}
