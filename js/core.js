// おっさん人間ボウリング: 物理と遊びの本体（DOM なし。ブラウザと node の検査で同じに動く）
import { Vector3, Quaternion } from '../vendor/three.core.min.js';
import { PARTS, NPART, P, J, S, makePose, fk, newParts, hingeAxis, TOTAL_MASS } from './skel.js';
import { buildChunk, CHUNK, HALF_W } from './course.js';

export const RULE_VERSION = 1;
export const TUNE = {
  dt: 1 / 60,
  vMin: 12, vMax0: 22, vTop: 28, maxAngle: 18 * Math.PI / 180,
  decel: 1.0, decelPer100: 0.2, decelCap: 3,  // 原文の仮設定は 1.6 / 0.25 / 4。初見で20〜40秒にするため弱めた
  boost: 0.65, boostPerSec: 3,
  steerAcc: 7.5, leanRate: 3.2,
  jumpV: 3.6, duckSec: 1.1,
  ejectFwd: 8, ejectUp: 3, ejectWindow: 1.2, lowSpeed: 3,
  topple: 0.9,           // 立っている人がこの速さ(m/s)で押されたら倒れ始める
  comboGap: 2.0, strikeSec: 2.0,  // 2026-12-21 1.5→2.0（本人「頑張っても伸びない」。ストライクの後0.05秒差で連鎖が切れていた）
  aimLean: 0.18, aimWin: 0.8, aimBoost: 5,   // 体を傾けて狙って当てた社員は大きく加速
  airDecel: 1.6,                             // 空中も減速（跳び続けると伸びる抜け道をふさぐ）
  chainGen: 5, chainK: 0.55,                 // 倒れた人が次を押す連鎖の代と強さ
  glassCrack: 2500, glassBreak: 9000,
  baseMass: 260,        // 椅子の土台（重いほど人を倒しても止まらない。ゲーム用の重さ）
};
export const VALUES = { staff: 100000, bucho: 500000, shacho: 3000000, strike: 1000000, perMeter: 10000 };
export const COMBO = [[50, 10], [20, 5], [10, 3], [5, 2], [3, 1.5], [0, 1]];
export const comboMult = n => n >= 60 ? 10 + Math.floor((n - 50) / 10) : COMBO.find(c => n >= c[0])[1];

// 当たりの組（上16bit 自分 / 下16bit 当たる相手）
const G = { WORLD: 1, CHAIR: 2, HERO: 4, PROXY: 8, RAG: 16, PROP: 32, GLASS: 64 };
const grp = (m, f) => (m << 16) | f;
const GRP = {
  world: grp(G.WORLD, 0xffff),
  chair: grp(G.CHAIR, G.WORLD | G.PROXY | G.RAG | G.PROP | G.GLASS),
  hero: grp(G.HERO, G.WORLD | G.PROXY | G.RAG | G.PROP | G.GLASS),
  proxy: grp(G.PROXY, G.WORLD | G.CHAIR | G.HERO | G.PROXY | G.RAG | G.PROP),
  rag: grp(G.RAG, G.WORLD | G.CHAIR | G.HERO | G.PROXY | G.PROP | G.GLASS),
  prop: grp(G.PROP, 0xffff),
  glass: grp(G.GLASS, G.CHAIR | G.HERO | G.RAG | G.PROP),
};

let R = null;
export async function initPhysics(RAPIER) { R = RAPIER; await R.init(); }

const UP = new Vector3(0, 1, 0);
const tmpV = new Vector3(), tmpQ = new Quaternion(), tmpV2 = new Vector3();
const qY = a => new Quaternion().setFromAxisAngle(UP, a);
const vec = o => new Vector3(o.x, o.y, o.z);
const quat = o => new Quaternion(o.x, o.y, o.z, o.w);
function tiltOf(q) { tmpV.set(0, 1, 0).applyQuaternion(q); return Math.acos(Math.max(-1, Math.min(1, tmpV.y))); }
// 線分 a→b の筒（Y軸の筒を向ける回転）
function capsuleFrom(a, b, r) {
  const d = b.clone().sub(a); const L = d.length();
  return { hh: Math.max(0.01, L / 2 - r), r, mid: a.clone().add(b).multiplyScalar(0.5), q: new Quaternion().setFromUnitVectors(UP, d.normalize()) };
}

// 物の形・重さ・値段・壊れたとみなす条件
// cols: [type, size..., x,y,z]  type: box(hx,hy,hz) / cyl(hh,r) / ball(r)
export const PROPS = {
  desk: { m: 45, cat: 'furn', v: 150000, tilt: 0.45, disp: 0.7, fr: 0.5, cols: [['box', 0.6, 0.02, 0.35, 0, 0.72, 0], ['box', 0.02, 0.35, 0.33, 0.57, 0.36, 0], ['box', 0.02, 0.35, 0.33, -0.57, 0.36, 0], ['box', 0.55, 0.18, 0.01, 0, 0.5, -0.32]] },
  monitor: { m: 5, cat: 'pc', v: 200000, tilt: 0.9, drop: 0.3, fr: 0.6, cols: [['box', 0.1, 0.01, 0.08, 0, 0.01, 0], ['box', 0.02, 0.11, 0.02, 0, 0.12, -0.03], ['box', 0.27, 0.165, 0.02, 0, 0.31, 0]] },
  keyboard: { m: 0.9, cat: 'other', v: 8000, disp: 0.5, tilt: 1.0, fr: 0.6, cols: [['box', 0.21, 0.012, 0.07, 0, 0.012, 0]] },
  mug: { m: 0.35, cat: 'other', v: 3000, tilt: 1.1, fr: 0.5, cols: [['cyl', 0.05, 0.042, 0, 0.05, 0]] },
  bottle: { m: 0.5, cat: 'other', v: 2000, tilt: 1.1, fr: 0.5, cols: [['cyl', 0.1, 0.035, 0, 0.1, 0]] },
  phone: { m: 1, cat: 'other', v: 20000, disp: 0.4, tilt: 1.0, fr: 0.6, cols: [['box', 0.1, 0.04, 0.1, 0, 0.04, 0]] },
  pctower: { m: 9, cat: 'pc', v: 250000, tilt: 0.7, disp: 0.5, fr: 0.6, cols: [['box', 0.095, 0.22, 0.23, 0, 0.22, 0]] },
  ochair: { m: 14, cat: 'furn', v: 50000, tilt: 0.9, disp: 2.0, fr: 0.04, cols: [['cyl', 0.03, 0.3, 0, 0.06, 0], ['box', 0.24, 0.05, 0.24, 0, 0.47, 0], ['box', 0.22, 0.25, 0.03, 0, 0.85, -0.24]] },
  copier: { m: 140, cat: 'other', v: 900000, tilt: 0.2, disp: 0.35, fr: 0.6, cols: [['box', 0.33, 0.55, 0.3, 0, 0.55, 0]] },
  plant: { m: 12, cat: 'other', v: 30000, tilt: 0.7, fr: 0.6, cols: [['cyl', 0.2, 0.19, 0, 0.2, 0], ['ball', 0.33, 0, 0.85, 0]] },
  water: { m: 25, cat: 'other', v: 80000, tilt: 0.45, disp: 0.6, fr: 0.6, cols: [['box', 0.16, 0.5, 0.17, 0, 0.5, 0], ['cyl', 0.16, 0.14, 0, 1.16, 0]] },
  wboard: { m: 16, cat: 'furn', v: 120000, tilt: 0.6, disp: 1.0, fr: 0.5, cols: [['box', 0.9, 0.55, 0.025, 0, 1.3, 0], ['box', 0.03, 0.5, 0.25, 0.86, 0.5, 0], ['box', 0.03, 0.5, 0.25, -0.86, 0.5, 0]] },
  locker: { m: 70, cat: 'furn', v: 150000, tilt: 0.26, disp: 0.4, fr: 0.6, cols: [['box', 0.45, 0.9, 0.25, 0, 0.9, 0]] },
  extinguisher: { m: 6, cat: 'other', v: 20000, tilt: 0.8, fr: 0.6, cols: [['cyl', 0.25, 0.08, 0, 0.25, 0]] },
  trash: { m: 2, cat: 'other', v: 5000, tilt: 0.8, fr: 0.5, cols: [['cyl', 0.16, 0.14, 0, 0.16, 0]] },
  box: { m: 4, cat: 'other', v: 10000, disp: 0.6, tilt: 0.8, fr: 0.7, cols: [['box', 0.25, 0.2, 0.2, 0, 0.21, 0]] },
  crate: { m: 28, cat: 'other', v: 15000, disp: 0.5, tilt: 0.6, fr: 0.7, cols: [['box', 0.31, 0.22, 0.22, 0, 0.22, 0]] },
  beam: { m: 90, cat: 'other', v: 100000, disp: 0.5, tilt: 0.5, fr: 0.5, cols: [['box', 7.6, 0.09, 0.15, 0, 1.31, 0]] },
  sign: { m: 3, cat: 'other', v: 5000, tilt: 0.7, fr: 0.6, cols: [['box', 0.3, 0.55, 0.02, 0, 0.6, 0], ['box', 0.25, 0.02, 0.2, 0, 0.02, 0]] },
  partition: { m: 14, cat: 'furn', v: 60000, tilt: 0.5, disp: 0.8, fr: 0.6, cols: [['box', 0.98, 0.65, 0.025, 0, 0.7, 0], ['box', 0.03, 0.02, 0.22, 0.85, 0.02, 0], ['box', 0.03, 0.02, 0.22, -0.85, 0.02, 0]] },
  mtable: { m: 90, cat: 'furn', v: 300000, tilt: 0.35, disp: 0.5, fr: 0.5, cols: [['box', 0.75, 0.03, 2.4, 0, 0.72, 0], ['box', 0.6, 0.34, 0.05, 0, 0.35, 1.9], ['box', 0.6, 0.34, 0.05, 0, 0.35, -1.9]] },
  edesk: { m: 120, cat: 'furn', v: 500000, tilt: 0.3, disp: 0.5, fr: 0.5, cols: [['box', 1.0, 0.03, 0.5, 0, 0.75, 0], ['box', 1.0, 0.36, 0.03, 0, 0.37, 0.46], ['box', 0.03, 0.36, 0.48, 0.97, 0.37, 0], ['box', 0.03, 0.36, 0.48, -0.97, 0.37, 0]] },
  stand: { fixed: true, cols: [['box', 0.06, 0.62, 0.3, 0, 0.62, 0]] },
};
const ROLE_VALUE = { staff: VALUES.staff, bucho: VALUES.bucho, shacho: VALUES.shacho };

export function createGame(opt = {}) {
  if (!R) throw new Error('initPhysics first');
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = TUNE.dt;
  const eq = new R.EventQueue(true);
  const g = {
    world, t: 0, steps: 0, phase: 'aim', ents: new Map(), byCol: new Map(), chunks: new Map(), nextId: 1,
    events: [], score: { staff: 0, pc: 0, furn: 0, glass: 0, other: 0, strike: 0, dist: 0 }, total: 0,
    stats: { maxSpeed: 0, dist: 0, maxCombo: 0, fallen: 0, strikes: 0, broken: 0, bosses: 0 },
    combo: { n: 0, lastT: -99 }, groups: new Map(), lastScoreT: 0,
    aimPower: 0, aimDx: 0, lean: 0, leanTarget: 0, duckT: 0, jumpCd: 0, boostLog: [],
    ejected: false, ejectT: 0, stopT: -1, settleT: 0, frozen: false, heroParts: newParts(), heroPose: 'sit',
    endReason: '', distStart: 0, slowLog: [],
  };
  g.ev = (o) => { g.events.push(o); };

  // 床と壁（長い1枚）
  const fixedBody = world.createRigidBody(R.RigidBodyDesc.fixed());
  world.createCollider(R.ColliderDesc.cuboid(HALF_W + 2, 0.5, 6000).setTranslation(0, -0.5, 5900).setFriction(0.7).setCollisionGroups(GRP.world), fixedBody);
  for (const s of [-1, 1]) world.createCollider(R.ColliderDesc.cuboid(0.3, 2, 6000).setTranslation(s * (HALF_W + 0.3), 2, 5900).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitution(0.2).setCollisionGroups(GRP.world), fixedBody);
  world.createCollider(R.ColliderDesc.cuboid(HALF_W, 2, 0.3).setTranslation(0, 2, -6.3).setCollisionGroups(GRP.world), fixedBody);

  // ---------- 椅子と主人公 ----------
  const chairBody = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 0.0, 0).setAngularDamping(1.2).setLinearDamping(0).setCcdEnabled(true).setCanSleep(false));
  const mk = (desc, m) => world.createCollider(desc.setMass(m).setCollisionGroups(GRP.chair).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), chairBody);
  const chair = {
    body: chairBody,
    base: mk(R.ColliderDesc.cylinder(0.05, 0.34).setTranslation(0, 0.05, 0).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitution(0.05), TUNE.baseMass),
    seat: mk(R.ColliderDesc.cuboid(0.25, 0.05, 0.24).setTranslation(0, 0.5, 0).setFriction(0.4), 10),
    back: mk(R.ColliderDesc.cuboid(0.23, 0.28, 0.035).setTranslation(0, 0.88, -0.27).setFriction(0.4), 5),
  };
  chair.hero = [
    mk(R.ColliderDesc.capsule(0.2, 0.2).setTranslation(0, 0.95, -0.05).setFriction(0.4).setRestitution(0.1), 50),
    mk(R.ColliderDesc.ball(0.12).setTranslation(0, 1.38, -0.02).setFriction(0.4), 6),
    mk(R.ColliderDesc.cuboid(0.2, 0.09, 0.26).setTranslation(0, 0.55, 0.28).setFriction(0.4), 15),
    mk(R.ColliderDesc.cuboid(0.18, 0.2, 0.06).setTranslation(0, 0.3, 0.52).setFriction(0.4), 8),
  ];
  const HERO_POS = { torso: [[0, 0.95, -0.05], [0, 0.74, 0.14]], head: [[0, 1.38, -0.02], [0, 1.02, 0.34]] };
  g.chair = chair;
  const chairEnt = { id: g.nextId++, kind: 'chair', body: chairBody };
  g.ents.set(chairEnt.id, chairEnt);
  for (const c of [chair.base, chair.seat, chair.back, ...chair.hero]) g.byCol.set(c.handle, chairEnt);
  g.heroEnt = { id: g.nextId++, kind: 'hero', role: 'hero', state: 'seat', parts: g.heroParts, bodies: null };
  g.ents.set(g.heroEnt.id, g.heroEnt);

  // ---------- 置く物 ----------
  function addCols(body, def, group, events) {
    const cols = [];
    for (const c of def.cols) {
      let d;
      if (c[0] === 'box') d = R.ColliderDesc.cuboid(c[1], c[2], c[3]).setTranslation(c[4], c[5], c[6]);
      else if (c[0] === 'cyl') d = R.ColliderDesc.cylinder(c[1], c[2]).setTranslation(c[3], c[4], c[5]);
      else d = R.ColliderDesc.ball(c[1]).setTranslation(c[2], c[3], c[4]);
      d.setFriction(def.fr ?? 0.5).setRestitution(0.15).setCollisionGroups(group);
      if (events) d.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
      cols.push(world.createCollider(d, body));
    }
    // 重さは合計で合わせる
    return cols;
  }
  function spawnProp(kind, pos, ry, chunk, extra = {}) {
    const def = PROPS[kind];
    const q = qY(ry);
    const desc = def.fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic().setLinearDamping(0.05).setAngularDamping(0.3).setSleeping(true);
    desc.setTranslation(pos.x, pos.y, pos.z).setRotation(q);
    const body = world.createRigidBody(desc);
    const cols = addCols(body, def, GRP.prop, false);
    if (!def.fixed) { const per = def.m / cols.length; for (const c of cols) c.setMass(per); }
    const e = { id: g.nextId++, kind, body, cols, chunk, p0: pos.clone(), broken: false, ...extra };
    g.ents.set(e.id, e);
    for (const c of cols) g.byCol.set(c.handle, e);
    chunk.ents.push(e);
    g.ev({ t: 'spawn', e });
    return e;
  }
  function spawnDesk(it, base, chunk) {
    const pos = new Vector3(it.x, 0, base + it.z), q = qY(it.ry);
    const desk = spawnProp('desk', pos, it.ry, chunk);
    const on = (lx, ly, lz) => new Vector3(lx, ly, lz).applyQuaternion(q).add(pos);
    // 机の上（奥が -z）
    const mons = it.dual ? [-0.29, 0.29] : [0];
    for (const mx of mons) spawnProp('monitor', on(mx, 0.745, -0.17), it.ry + (it.dual ? -mx * 0.35 : 0), chunk);
    spawnProp('keyboard', on(0, 0.745, 0.1), it.ry, chunk);
    const h = (Math.abs(it.x * 13.7 + it.z * 7.1) * 1000) % 1;
    if (h < 0.5) spawnProp('mug', on(0.42, 0.745, 0.12), 0, chunk); else spawnProp('bottle', on(0.45, 0.745, 0.05), 0, chunk);
    if (h > 0.35 && h < 0.8) spawnProp('phone', on(-0.45, 0.745, -0.1), it.ry, chunk);
    if (it.pc) spawnProp('pctower', on(0.36, 0.0, -0.12), it.ry, chunk);
    return desk;
  }
  function spawnGlassRoom(it, base, chunk) {
    const x0 = it.x, z0 = base + it.z, w = it.w, d = it.d, H = 1.3;
    const panels = [];
    const nF = 4, pw = w / nF;
    for (let k = 0; k < nF; k++) panels.push({ x: x0 - w / 2 + pw * (k + 0.5), z: z0, hx: pw / 2 - 0.02, hz: 0.015 });
    for (let k = 0; k < nF; k++) panels.push({ x: x0 - w / 2 + pw * (k + 0.5), z: z0 + d, hx: pw / 2 - 0.02, hz: 0.015 });
    const nS = 4, pd = d / nS;
    for (const s of [-1, 1]) for (let k = 0; k < nS; k++) panels.push({ x: x0 + s * w / 2, z: z0 + pd * (k + 0.5), hx: 0.015, hz: pd / 2 - 0.02 });
    for (const pnl of panels) {
      const body = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(pnl.x, H, pnl.z));
      const col = world.createCollider(R.ColliderDesc.cuboid(pnl.hx, H - 0.02, pnl.hz).setCollisionGroups(GRP.glass)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(TUNE.glassCrack).setFriction(0.2), body);
      const e = { id: g.nextId++, kind: 'glass', body, cols: [col], chunk, p0: new Vector3(pnl.x, H, pnl.z), hx: pnl.hx, hy: H - 0.02, hz: pnl.hz, cracked: 0, broken: false };
      g.ents.set(e.id, e); g.byCol.set(col.handle, e); chunk.ents.push(e); g.ev({ t: 'spawn', e });
    }
    g.ev({ t: 'room', x: x0, z: z0, w, d, chunk: chunk.i });
  }

  // ---------- 人 ----------
  const PROXY_Y = 0.78 * S;
  function spawnPerson(it, base, chunk) {
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(it.x, PROXY_Y, base + it.z).lockRotations().setLinearDamping(0.6).setSleeping(true));
    const col = world.createCollider(R.ColliderDesc.capsule(0.5 * S, 0.23).setMass(TOTAL_MASS).setFriction(0.5).setRestitution(0.1).setCollisionGroups(GRP.proxy).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), body);
    const e = { id: g.nextId++, kind: 'person', role: it.role, pose: it.pose, ry: it.ry, group: it.group, body, cols: [col], chunk, p0: new Vector3(it.x, 0, base + it.z), state: 'stand', parts: newParts(), wob: (it.x * 3.1 + it.z) % 6.28, hitT: -9, hitBy: null, fallen: false, stagger: 0 };
    g.ents.set(e.id, e); g.byCol.set(col.handle, e); chunk.ents.push(e);
    if (it.group) { if (!g.groups.has(it.group)) g.groups.set(it.group, { n: 0, fallen: 0, firstT: -1, done: false }); g.groups.get(it.group).n++; }
    poseStanding(e);
    g.ev({ t: 'spawn', e });
    return e;
  }
  const _rootQ = new Quaternion(), _rootP = new Vector3();
  function poseStanding(e) {
    const tr = e.body.translation();
    _rootQ.setFromAxisAngle(UP, e.ry);
    _rootP.set(tr.x, tr.y - PROXY_Y + PARTS[0].c.y, tr.z);
    fk(_rootP, _rootQ, makePose(e.pose, g.t, e.wob), e.parts);
    // 体の中心を部位の休み位置に合わせる（FK は腰の中心が根）
  }

  // 11部位のラグドールを作る（parts の位置・回転から）
  const JOINT_LIM = {
    chest: [[-0.45, 1.2], [-0.5, 0.5], [-0.4, 0.4]],
    head: [[-0.7, 0.8], [-1.1, 1.1], [-0.5, 0.5]],
    thL: [[-2.0, 0.6], [-0.6, 0.6], [-0.35, 1.0]],
    thR: [[-2.0, 0.6], [-0.6, 0.6], [-1.0, 0.35]],
  };
  function makeRagdoll(parts, vels, group) {
    const bodies = [];
    for (let i = 0; i < NPART; i++) {
      const pt = PARTS[i], o = parts[i], v = vels[i];
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(o.p.x, o.p.y, o.p.z).setRotation({ x: o.q.x, y: o.q.y, z: o.q.z, w: o.q.w })
        .setLinvel(v.x, v.y, v.z).setAngularDamping(1.5).setLinearDamping(0.08).setCcdEnabled(i <= 2));
      const sh = pt.shape; const descs = [];
      if (sh.box) descs.push(R.ColliderDesc.cuboid(...sh.box));
      if (sh.ball) descs.push(R.ColliderDesc.ball(sh.ball));
      if (sh.cap) {
        const c = capsuleFrom(J[sh.cap[0]], J[sh.cap[1]], sh.cap[2]);
        descs.push(R.ColliderDesc.capsule(c.hh, c.r).setTranslation(c.mid.x - pt.c.x, c.mid.y - pt.c.y, c.mid.z - pt.c.z).setRotation(c.q));
      }
      if (sh.hand) { const w = J[sh.hand]; descs.push(R.ColliderDesc.ball(0.05).setTranslation(w.x - pt.c.x, w.y - pt.c.y, w.z - pt.c.z)); }
      if (sh.foot) { const a = J[sh.foot[0]], t = J[sh.foot[1]]; descs.push(R.ColliderDesc.cuboid(0.05, 0.035, 0.12).setTranslation((a.x + t.x) / 2 - pt.c.x, 0.04 - pt.c.y, (a.z + t.z) / 2 + 0.02 - pt.c.z)); }
      const per = pt.m / descs.length;
      for (const d of descs) world.createCollider(d.setMass(per).setFriction(0.6).setRestitution(0.05).setCollisionGroups(group).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), b);
      bodies.push(b);
    }
    for (let i = 1; i < NPART; i++) {
      const pt = PARTS[i], pp = PARTS[pt.parent], jp = J[pt.joint];
      const a1 = { x: jp.x - pp.c.x, y: jp.y - pp.c.y, z: jp.z - pp.c.z }, a2 = { x: jp.x - pt.c.x, y: jp.y - pt.c.y, z: jp.z - pt.c.z };
      let jd;
      if (pt.hinge) {
        const ax = hingeAxis(i);
        jd = R.JointData.revolute(a1, a2, { x: ax.x, y: ax.y, z: ax.z });
        // 肘は元の形で約50°曲がっているので、まっすぐ側へ -0.7 まで
        jd.limitsEnabled = true; jd.limits = pt.hinge === 'leg' ? [-0.05, 2.5] : [-0.7, 1.7];
      } else jd = R.JointData.spherical(a1, a2);
      const jt = world.createImpulseJoint(jd, bodies[pt.parent], bodies[i], true);
      jt.setContactsEnabled(false);
      if (!pt.hinge) {
        const k = pt.name === 'head' ? 6 : pt.name === 'chest' ? 30 : pt.name.startsWith('th') ? 6 : 1.5;
        for (const ax of [R.JointAxis.AngX, R.JointAxis.AngY, R.JointAxis.AngZ]) jt.rawSet.jointConfigureMotorPosition(jt.handle, ax, 0, k, k * 0.25);
        // 背骨・首・股関節が人の範囲を超えて曲がらないように（+X で前へ倒れる、+Z で左へ開く）
        const L = JOINT_LIM[pt.name];
        if (L) { const axes = [R.JointAxis.AngX, R.JointAxis.AngY, R.JointAxis.AngZ]; for (let k2 = 0; k2 < 3; k2++) jt.rawSet.jointSetLimits(jt.handle, axes[k2], L[k2][0], L[k2][1]); }
      }
    }
    return bodies;
  }
  function readRagdoll(bodies, parts) {
    for (let i = 0; i < NPART; i++) { const t = bodies[i].translation(), r = bodies[i].rotation(); parts[i].p.set(t.x, t.y, t.z); parts[i].q.set(r.x, r.y, r.z, r.w); }
  }

  // 立っている人を倒す（ラグドールへ）
  function toppleProxy(e) {
    if (e.state !== 'stand') return;
    const lv = e.body.linvel(); const vP = new Vector3(lv.x, 0, lv.z);
    poseStanding(e);
    const hitY = e.hitY ?? 0.9;
    const vels = e.parts.map((o) => {
      const w = Math.max(0.35, Math.min(1.35, 1.35 - 1.1 * Math.abs(o.p.y - hitY)));
      return vP.clone().multiplyScalar(w).add(new Vector3(0, 0.25 + 0.15 * vP.length() * 0.1, 0));
    });
    e.bodies = makeRagdoll(e.parts, vels, GRP.rag);
    for (const c of e.cols) g.byCol.delete(c.handle);
    world.removeRigidBody(e.body);
    e.body = null; e.cols = [];
    for (const b of e.bodies) for (let k = 0; k < b.numColliders(); k++) g.byCol.set(b.collider(k).handle, e);
    e.state = 'rag'; e.ragT = g.t;
    g.ev({ t: 'topple', e, speed: vP.length(), pos: vec(e.parts[1].p) });
  }

  // ---------- 区画 ----------
  function spawnChunk(i) {
    const base = -6 + i * CHUNK;
    const { kind, items } = buildChunk(i);
    const chunk = { i, kind, base, ents: [] };
    g.chunks.set(i, chunk);
    for (const it of items) {
      if (it.kind === 'person') spawnPerson(it, base, chunk);
      else if (it.kind === 'desk') spawnDesk(it, base, chunk);
      else if (it.kind === 'groom') spawnGlassRoom(it, base, chunk);
      else if (it.kind === 'beam') {
        spawnProp('stand', new Vector3(-7.7, 0, base + it.z), 0, chunk); spawnProp('stand', new Vector3(7.7, 0, base + it.z), 0, chunk);
        spawnProp('beam', new Vector3(0, 0.02, base + it.z), 0, chunk);
      } else if (it.kind === 'sign') spawnProp('sign', new Vector3(it.x, 0, base + it.z), it.ry, chunk, { text: it.text });
      else if (it.kind === 'edesk') {
        spawnProp('edesk', new Vector3(it.x, 0, base + it.z), it.ry, chunk);
        const q = qY(it.ry); const on = (lx, ly, lz) => new Vector3(lx, ly, lz).applyQuaternion(q).add(new Vector3(it.x, 0, base + it.z));
        spawnProp('monitor', on(0.4, 0.78, 0.1), it.ry + Math.PI, chunk); spawnProp('phone', on(-0.5, 0.78, 0), it.ry, chunk); spawnProp('mug', on(-0.2, 0.78, -0.15), 0, chunk);
      } else if (PROPS[it.kind]) spawnProp(it.kind, new Vector3(it.x, it.y || 0, base + it.z), it.ry || 0, chunk);
    }
    g.ev({ t: 'chunk', i, kind, base });
  }
  function despawnChunk(i) {
    const chunk = g.chunks.get(i);
    for (const e of chunk.ents) removeEnt(e);
    g.chunks.delete(i);
    g.ev({ t: 'unchunk', i });
  }
  function removeEnt(e) {
    if (e.body) { for (const c of e.cols || []) g.byCol.delete(c.handle); world.removeRigidBody(e.body); e.body = null; }
    if (e.bodies) { for (const b of e.bodies) { for (let k = 0; k < b.numColliders(); k++) g.byCol.delete(b.collider(k).handle); world.removeRigidBody(b); } e.bodies = null; }
    g.ents.delete(e.id);
    g.ev({ t: 'despawn', e });
  }
  function ensureChunks(z) {
    const lo = Math.max(0, Math.floor((z + 6 - 30) / CHUNK)), hi = Math.floor((z + 6 + 66) / CHUNK);
    for (let i = lo; i <= hi; i++) if (!g.chunks.has(i)) spawnChunk(i);
    for (const i of [...g.chunks.keys()]) if (i < lo) despawnChunk(i);
  }

  // ---------- 点数 ----------
  function addScore(cat, amount, e, label) {
    if (g.frozen) return 0;
    amount = Math.round(amount);
    g.score[cat] += amount; g.total += amount; g.lastScoreT = g.t;
    g.ev({ t: 'score', cat, amount, e, label, pos: e ? entPos(e) : null });
    return amount;
  }
  function entPos(e) {
    if (e.parts && e.state !== 'stand') return vec(e.parts[1].p);
    if (e.body) return vec(e.body.translation());
    if (e.parts) return vec(e.parts[1].p);
    return null;
  }
  function personFell(e) {
    e.fallen = true; g.stats.fallen++;
    if (e.role !== 'staff') g.stats.bosses++;
    if (g.t - g.combo.lastT <= TUNE.comboGap) g.combo.n++; else g.combo.n = 1;
    g.combo.lastT = g.t;
    g.stats.maxCombo = Math.max(g.stats.maxCombo, g.combo.n);
    const mult = comboMult(g.combo.n);
    addScore('staff', ROLE_VALUE[e.role] * mult, e, e.role);
    g.ev({ t: 'fall', e, combo: g.combo.n, mult, pos: vec(e.parts[1].p) });
    // 椅子が直接倒した人は加速
    if (e.hitBy === 'chair' && g.t - e.hitT < 0.8 && !g.ejected) { if (g.t - (g.leanT ?? -99) < TUNE.aimWin) kick(TUNE.aimBoost, 'aim'); else boostChair(); }
    if (!g.ejected && e.role === 'bucho') kick(5, 'bucho');
    if (!g.ejected && e.role === 'shacho') kick(TUNE.vTop, 'shacho');
    if (e.group) {
      const gr = g.groups.get(e.group);
      if (gr && !gr.done) {
        if (gr.firstT < 0) gr.firstT = g.t;
        gr.fallen++;
        if (gr.fallen >= gr.n) {
          gr.done = true;
          if (g.t - gr.firstT <= TUNE.strikeSec) { g.stats.strikes++; addScore('strike', VALUES.strike, e, 'strike'); g.ev({ t: 'strike', pos: vec(e.parts[1].p) }); if (!g.ejected) kick(4, 'strike'); }
        }
      }
    }
  }
  function boostChair() {
    g.boostLog = g.boostLog.filter(t => g.t - t[0] < 1);
    const used = g.boostLog.reduce((s, t) => s + t[1], 0);
    const add = Math.min(TUNE.boost, TUNE.boostPerSec - used);
    if (add <= 0) return;
    const v = chairBody.linvel(); const h = Math.hypot(v.x, v.z);
    if (h < 0.5) return;
    const nh = Math.min(TUNE.vTop, h + add);
    chairBody.setLinvel({ x: v.x * nh / h, y: v.y, z: v.z * nh / h }, true);
    g.boostLog.push([g.t, nh - h]);
    g.ev({ t: 'boost', add: nh - h });
  }
  // 狙って得た加速（1秒あたりの上限とは別。速さの上限 vTop は守る）
  function kick(add, why) {
    if (g.phase !== 'run') return;
    const v = chairBody.linvel(); const h = Math.hypot(v.x, v.z);
    if (h < 0.5) return;
    const nh = Math.min(TUNE.vTop, h + add);
    if (nh <= h) return;
    chairBody.setLinvel({ x: v.x * nh / h, y: v.y, z: v.z * nh / h }, true);
    g.stats.kicks = (g.stats.kicks || 0) + 1;
    g.ev({ t: 'boost', add: nh - h, why });
  }
  function propBroken(e) {
    e.broken = true; g.stats.broken++;
    const def = PROPS[e.kind];
    // 5万円以上の物を壊している間は連鎖が切れない
    if (def.v >= 50000 && g.t - g.combo.lastT <= TUNE.comboGap) g.combo.lastT = g.t;
    addScore(def.cat, def.v, e, e.kind);
    g.ev({ t: 'break', e, pos: entPos(e) });
    if (e.kind === 'copier' && !g.ejected) kick(8, 'copier');
  }
  function breakGlass(e, force) {
    if (e.broken) return;
    e.broken = true; g.stats.broken++;
    addScore('glass', 300000, e, 'glass');
    g.ev({ t: 'glass', e, pos: e.p0.clone(), force });
    g.byCol.delete(e.cols[0].handle);
    world.removeRigidBody(e.body); e.body = null; e.cols = [];
  }

  // ---------- 操作 ----------
  g.aim = (fx, fy) => { // fx: 左右 -1..1、fy: 引いた量 0..1
    if (g.phase !== 'aim') return;
    g.aimDx = Math.max(-1, Math.min(1, fx)); g.aimPower = Math.max(0, Math.min(1, fy));
    g.heroPose = g.aimPower > 0.15 ? 'charge' : 'sit';
  };
  g.launch = () => {
    if (g.phase !== 'aim' || g.aimPower < 0.12) return false;
    const v = TUNE.vMin + (TUNE.vMax0 - TUNE.vMin) * g.aimPower;
    const a = g.aimDx * TUNE.maxAngle;
    chairBody.setLinvel({ x: Math.sin(a) * v, y: 0, z: Math.cos(a) * v }, true);
    chairBody.setRotation(qY(a), true);
    g.phase = 'run'; g.runT = g.t; g.heroPose = 'sit';
    g.launchV = v; g.launchA = a;
    g.ev({ t: 'launch', v });
    return true;
  };
  g.steer = (x) => { g.leanTarget = Math.max(-1, Math.min(1, x)); };
  // ジャンプ: 浮いている瞬間に押しても 0.3 秒は覚えておき、着地したら跳ぶ
  function doJump() { const v = chairBody.linvel(); chairBody.setLinvel({ x: v.x, y: TUNE.jumpV, z: v.z }, true); g.jumpCd = 0.6; g.jumpBuf = 0; g.ev({ t: 'jump' }); }
  g.jump = () => {
    if (g.phase !== 'run' || g.ejected) return false;
    if (g.jumpCd <= 0 && grounded()) { doJump(); return true; }
    g.jumpBuf = 0.3; return true;
  };
  g.duck = () => { if (g.phase !== 'run' || g.ejected) return false; g.duckT = TUNE.duckSec; g.ev({ t: 'duck' }); return true; };
  g.canEject = () => !g.ejected && (g.phase === 'run');
  g.eject = (auto = false) => {
    if (!g.canEject()) return false;
    const cq = quat(chairBody.rotation()), ct = vec(chairBody.translation()), cv = vec(chairBody.linvel());
    const fwd = new Vector3(0, 0, 1).applyQuaternion(cq); fwd.y = 0; fwd.normalize();
    const parts = g.heroParts;
    seatedParts(parts, 'dive');
    const add = auto ? new Vector3() : fwd.clone().multiplyScalar(TUNE.ejectFwd).add(new Vector3(0, TUNE.ejectUp, 0));
    const vels = parts.map(() => cv.clone().add(add));
    g.heroEnt.bodies = makeRagdoll(parts, vels, GRP.hero);
    for (const b of g.heroEnt.bodies) for (let k = 0; k < b.numColliders(); k++) g.byCol.set(b.collider(k).handle, g.heroEnt);
    for (const c of chair.hero) { g.byCol.delete(c.handle); world.removeCollider(c, true); }
    chair.hero = [];
    // 椅子への反動（主人公の重さ分）
    if (!auto) { const k = (TOTAL_MASS / 75) * 0.9; chairBody.setLinvel({ x: cv.x - add.x * k * 0.35, y: cv.y, z: cv.z - add.z * k * 0.35 }, true); chairBody.applyTorqueImpulse({ x: -8, y: 0, z: 0 }, true); }
    g.heroEnt.state = 'rag';
    g.ejected = true; g.ejectT = g.t; g.phase = 'fly';
    g.ev({ t: 'eject', auto, pos: ct });
    return true;
  };
  g.airSpin = (dx, dy) => { // 空中で体を少し回す
    if (g.phase !== 'fly' || !g.heroEnt.bodies) return;
    const b = g.heroEnt.bodies[P.chest];
    b.applyTorqueImpulse({ x: dy * 0.8, y: 0, z: -dx * 0.8 }, true);
  };

  // 座っている主人公の11部位（椅子に合わせる）
  const _sp = new Vector3(), _sq = new Quaternion(), _lq = new Quaternion(), _ax = new Vector3();
  function seatedParts(parts, pose) {
    const cq = quat(chairBody.rotation()), ct = vec(chairBody.translation());
    _sq.copy(cq);
    _sp.set(0, 0.6, -0.1).applyQuaternion(cq).add(ct);
    const pq = makePose(pose, g.t, 0);
    if (g.phase !== 'aim') {
      // 加速で上体が後ろ・減速で前、カーブで外側へ振られる、速いほど足が浮く
      const fwdLean = Math.max(-0.35, Math.min(0.45, -(g.accS || 0) * 0.035));
      const side = Math.max(-0.35, Math.min(0.35, (g.yawS || 0) * 0.22));
      const lift = Math.min(0.35, g.chairSpeed() * 0.016);
      pq[P.chest].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), fwdLean)).premultiply(_lq.setFromAxisAngle(_ax.set(0, 0, 1), side));
      pq[P.head].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), -fwdLean * 0.6));
      pq[P.thL].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), -lift)); pq[P.thR].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), -lift * 0.8));
    }
    fk(_sp, _sq, pq, parts);
    // 体の傾き（体重移動）: 左右に倒す
    return parts;
  }
  function grounded() { const t = chairBody.translation(), v = chairBody.linvel(); return t.y < 0.06 && Math.abs(v.y) < 1.2; }
  g.grounded = grounded;
  g.speed = () => { const v = (g.ejected && g.heroEnt.bodies) ? g.heroEnt.bodies[0].linvel() : chairBody.linvel(); return Math.hypot(v.x, v.z); };
  g.chairSpeed = () => { const v = chairBody.linvel(); return Math.hypot(v.x, v.z); };
  g.focus = () => (g.ejected && g.heroEnt.bodies) ? vec(g.heroEnt.bodies[0].translation()) : vec(chairBody.translation());

  // ---------- 1ステップ ----------
  const _pre = new Vector3();
  g.step = () => {
    const dt = TUNE.dt;
    const focusZ = g.focus().z;
    ensureChunks(focusZ);
    if (g.phase === 'aim') {
      seatedParts(g.heroParts, g.heroPose);
      for (const e of g.ents.values()) if (e.kind === 'person' && e.state === 'stand') poseStanding(e);
      g.t += dt; g.steps++;
      world.step(eq); eq.drainCollisionEvents(() => { }); eq.drainContactForceEvents(() => { });
      // 椅子は発射まで動かさない
      chairBody.setTranslation({ x: 0, y: 0, z: 0 }, true); chairBody.setLinvel({ x: 0, y: 0, z: 0 }, true); chairBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      chairBody.setRotation(qY(g.aimDx * TUNE.maxAngle), true);
      return;
    }
    // 主人公の体重移動と操作
    if (!g.ejected && g.phase === 'run') {
      g.lean += Math.max(-TUNE.leanRate * dt, Math.min(TUNE.leanRate * dt, g.leanTarget - g.lean));
      if (Math.abs(g.lean) > TUNE.aimLean) g.leanT = g.t;
      const v = chairBody.linvel(); const h = Math.hypot(v.x, v.z);
      if (!grounded() && h > 0.3) {
        const dist = Math.max(0, chairBody.translation().z);
        const dec = Math.min(TUNE.decelCap, TUNE.decel + TUNE.decelPer100 * Math.floor(dist / 100)) * TUNE.airDecel;
        const nh = Math.max(0, h - dec * dt);
        chairBody.setLinvel({ x: v.x * nh / h, y: v.y, z: v.z * nh / h }, true);
      }
      if (grounded() && h > 0.3) {
        // 自然な減速（転がり抵抗）。衝突での減速は物理に任せる
        const dist = Math.max(0, chairBody.translation().z);
        const dec = Math.min(TUNE.decelCap, TUNE.decel + TUNE.decelPer100 * Math.floor(dist / 100));
        let nh = Math.max(0, h - dec * dt);
        // 体重移動で進む向きを曲げる（速いほど曲がりにくい）
        const turn = -(TUNE.steerAcc * g.lean) / Math.max(3, h) * dt;
        const c = Math.cos(turn), s = Math.sin(turn);
        const nx = (v.x * c - v.z * s) * nh / h, nz = (v.x * s + v.z * c) * nh / h;
        chairBody.setLinvel({ x: nx, y: v.y, z: nz }, true);
      }
      // 椅子の向きを進む向きへ（ゆっくり）・起き上がり
      const q = quat(chairBody.rotation());
      const tilt = tiltOf(q);
      const av = chairBody.angvel();
      const fwd = new Vector3(0, 0, 1).applyQuaternion(q);
      const yaw = Math.atan2(fwd.x, fwd.z);
      const vv = chairBody.linvel();
      const want = Math.hypot(vv.x, vv.z) > 1 ? Math.atan2(vv.x, vv.z) : yaw;
      let dy = want - yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      let ax = av.x, az = av.z, ay = av.y + (dy * 3 - av.y) * Math.min(1, dt * 2.5);
      // 起き上がり: 人や机にぶつかった勢いで簡単に横転しないよう強めに戻す（原文「椅子がすぐ横転してゲームにならなくなることは避ける」）
      if (tilt < 1.2 && tilt > 0.001) {
        tmpV.set(0, 1, 0).applyQuaternion(q); tmpV2.crossVectors(tmpV, UP).normalize().multiplyScalar(tilt);
        ax += (tmpV2.x * 32 - ax * 7) * dt; az += (tmpV2.z * 32 - az * 7) * dt;
        const am = Math.hypot(ax, az); if (am > 5) { ax *= 5 / am; az *= 5 / am; }
      }
      chairBody.setAngvel({ x: ax, y: ay, z: az }, true);
      // 本当に倒れた時だけ（傾き 75°以上が 0.3 秒続く）
      g.tipT = tilt > 1.3 ? (g.tipT || 0) + dt : 0;
      if (g.tipT > 0.3) { g.eject(true); g.ev({ t: 'tipover' }); }
      if (g.jumpBuf > 0) { g.jumpBuf -= dt; if (g.jumpCd <= 0 && grounded()) doJump(); }
      // かがむ
      if (g.duckT > 0) g.duckT -= dt;
      const dk = g.duckT > 0 ? 1 : 0;
      if (chair.hero.length) {
        const pt = HERO_POS.torso[dk], ph = HERO_POS.head[dk];
        chair.hero[0].setTranslationWrtParent({ x: pt[0], y: pt[1], z: pt[2] });
        chair.hero[1].setTranslationWrtParent({ x: ph[0], y: ph[1], z: ph[2] });
      }
      g.heroPose = dk ? 'duck' : 'sit';
    }
    if (g.jumpCd > 0) g.jumpCd -= dt;
    _pre.copy(vec(chairBody.linvel()));

    world.step(eq);
    g.t += dt; g.steps++;

    // 当たった相手の記録
    const chainPush = [];
    eq.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = g.byCol.get(h1), b = g.byCol.get(h2);
      if (!a || !b) return;
      for (const [p, o] of [[a, b], [b, a]]) {
        if (p.kind === 'person' && p.state === 'stand') {
          p.hitT = g.t; p.hitBy = o.kind === 'chair' ? 'chair' : o.kind === 'hero' ? 'hero' : 'other';
          const ob = o.body || (o.bodies && o.bodies[1]);
          p.hitY = ob ? ob.translation().y : 0.9;
          if (o.kind === 'chair') p.hitY = 0.75;
          // 倒れてくる人・飛んでくる物に当たったら、その勢いで押される（ボウリングのピンの連鎖）
          // 連鎖は3代まで（倒した人→その人が倒した人→…）。ゆっくり止まった椅子で人の山が全部倒れないように
          if (o.kind !== 'chair' && ob && p.body && (o.gen ?? 0) < TUNE.chainGen) {
            const ov = ob.linvel(), sp = Math.hypot(ov.x, ov.z);
            if (sp > 3.0) { chainPush.push([p, ov.x * TUNE.chainK, ov.z * TUNE.chainK]); p.gen = (o.gen ?? 0) + 1; }
          }
        }
      }
      if ((a.kind === 'chair' || b.kind === 'chair')) {
        const o = a.kind === 'chair' ? b : a;
        if (o.kind !== 'person') g.ev({ t: 'bump', e: o, speed: _pre.length() });
      }
    });
    for (const [p, vx, vz] of chainPush) {
      if (p.state !== 'stand' || !p.body) continue;
      const lv = p.body.linvel(), h = Math.hypot(vx, vz), k = Math.max(1, (TUNE.topple + 0.3) / h);
      p.body.setLinvel({ x: lv.x + vx * k, y: lv.y, z: lv.z + vz * k }, true);
    }
    eq.drainContactForceEvents(ev => {
      for (const h of [ev.collider1(), ev.collider2()]) {
        const e = g.byCol.get(h);
        if (!e || e.kind !== 'glass' || e.broken) continue;
        const f = ev.totalForceMagnitude();
        const other = g.byCol.get(h === ev.collider1() ? ev.collider2() : ev.collider1());
        if (f > TUNE.glassBreak || (e.cracked && f > TUNE.glassBreak * 0.5)) {
          breakGlass(e, f);
          // ガラスは割れて抜ける: 椅子の速さはぶつかる前の 85% に戻す（物理の止まりと二重にしない）
          if (other && other.kind === 'chair') chairBody.setLinvel({ x: _pre.x * 0.95, y: _pre.y, z: _pre.z * 0.95 }, true);
        } else if (f > TUNE.glassCrack && e.cracked < 2) { e.cracked++; g.ev({ t: 'crack', e, f }); }
      }
    });

    // 人: 押されたら倒れる・倒れたか判定
    for (const e of g.ents.values()) {
      if (e.kind === 'person' || e.kind === 'hero') {
        if (e.state === 'stand') {
          if (!e.body.isSleeping()) {
            const lv = e.body.linvel(); const sp = Math.hypot(lv.x, lv.z);
            if (sp > TUNE.topple) toppleProxy(e);
            else if (sp > 0.25) { e.stagger = Math.min(1, e.stagger + dt * 4); }
          }
          if (e.state === 'stand') { e.stagger = Math.max(0, e.stagger - dt * 1.5); poseStanding(e); }
        }
        if (e.state === 'rag' && e.bodies) {
          readRagdoll(e.bodies, e.parts);
          if (e.kind === 'person' && !e.fallen) {
            const pel = e.parts[0].p.y, tl = tiltOf(e.parts[1].q);
            if (pel < PARTS[0].c.y * 0.5 || tl > 55 * Math.PI / 180) personFell(e);
          }
        }
        if (e.kind === 'hero' && e.state === 'seat') seatedParts(e.parts, g.heroPose);
      } else if (e.body && !e.broken && e.kind !== 'chair' && e.kind !== 'glass' && PROPS[e.kind] && !PROPS[e.kind].fixed) {
        if (e.body.isSleeping()) continue;
        const def = PROPS[e.kind];
        const t = e.body.translation(), tl = tiltOf(quat(e.body.rotation()));
        const disp = Math.hypot(t.x - e.p0.x, t.z - e.p0.z);
        if ((def.tilt && tl > def.tilt) || (def.disp && disp > def.disp) || (def.drop && t.y < e.p0.y - def.drop)) propBroken(e);
        if (e.kind === 'mug' && tl > 1.2 && !e.spilt) { e.spilt = true; g.ev({ t: 'spill', pos: vec(t) }); }
      }
    }

    // 体の揺れ用: 椅子の加速度と曲がる速さ（なめらかに）
    { const h = g.chairSpeed(), a = (h - (g.prevH ?? h)) / dt; g.prevH = h; g.accS = (g.accS || 0) + (a - (g.accS || 0)) * Math.min(1, dt * 6); g.yawS = (g.yawS || 0) + (chairBody.angvel().y - (g.yawS || 0)) * Math.min(1, dt * 5); }
    // 記録
    const sp = g.speed();
    g.stats.maxSpeed = Math.max(g.stats.maxSpeed, sp);
    const fz = g.focus().z;
    g.stats.dist = Math.max(g.stats.dist, fz);

    // 終わりの判定
    if (g.phase === 'run') {
      const cs = g.chairSpeed();
      if (cs < 0.3 && (grounded() || g.t - g.runT > 4)) { if (g.stopT < 0) g.stopT = g.t; } else g.stopT = -1;
      if (g.stopT >= 0 && g.t - g.stopT > TUNE.ejectWindow) toSettle('stop');
      if (g.t - g.runT > 150) toSettle('time');
    } else if (g.phase === 'fly') {
      const b = g.heroEnt.bodies[0]; const lv = b.linvel();
      if (Math.hypot(lv.x, lv.y, lv.z) < 0.3) { if (g.stopT < 0 || g.stopT < g.ejectT) g.stopT = g.t; } else g.stopT = -1;
      if ((g.stopT >= g.ejectT && g.t - g.stopT > 0.6) || g.t - g.ejectT > 7) toSettle('hero');
      if (b.translation().y < -3) toSettle('out');
    } else if (g.phase === 'settle') {
      if ((g.t - g.lastScoreT >= 1.0 && g.t - g.settleT >= 1.0) || g.t - g.settleT >= 3.0) finish();
    }
  };
  function toSettle(reason) { g.phase = 'settle'; g.settleT = g.t; g.endReason = reason; g.ev({ t: 'settle', reason }); }
  function finish() {
    const d = Math.max(0, Math.floor(g.stats.dist));
    // 距離の点は先へ行くほど1mが高い（0〜100m 1万円、100〜200m 2万円、200m〜は100mごとに+1万円）
    let ds = 0; for (let m = 0; m < d; m += 100) ds += Math.min(100, d - m) * VALUES.perMeter * (1 + Math.floor(m / 100));
    addScore('dist', ds, null, 'dist');
    g.frozen = true; g.phase = 'done';
    g.ev({ t: 'done' });
  }
  g.lowSpeedHint = () => g.phase === 'run' && !g.ejected && g.chairSpeed() < TUNE.lowSpeed;
  g.report = () => ({ total: g.total, score: { ...g.score }, stats: { ...g.stats, maxSpeed: +g.stats.maxSpeed.toFixed(1), dist: Math.floor(g.stats.dist) }, reason: g.endReason });
  g.dispose = () => { world.free(); eq.free(); };
  g.seatedParts = seatedParts;
  ensureChunks(0);
  return g;
}
