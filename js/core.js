// おっさん社長室チキンレース: 物理と遊びの本体（DOM なし。ブラウザと node の検査で同じに動く）
// 椅子の横の速さは自前で決める（自然な減速・体重移動・足のブレーキ・当たった物ごとの止める力）。
// 当たった物は物理で飛ばす。壁だけは物理の跳ね返りに任せる
import { Vector3, Quaternion } from '../vendor/three.core.min.js';
import { PARTS, NPART, P, J, S, makePose, fk, newParts, hingeAxis, TOTAL_MASS } from './skel.js';
import { buildCourse, CHUNK, HALF_W, NCHUNK, LINE_Z } from './course.js?v=4';

export const RULE_VERSION = 2;
export const TUNE = {
  dt: 1 / 60,
  vMin: 10.5, vMax0: 12.5, maxAngle: 10 * Math.PI / 180,   // どれだけ弱く出しても、何にも当たらなければ社長に激突する
  decel: 0.35,                // よく滑る床（自然な減速 m/s²）
  steerAcc: 7.5, leanRate: 3.2,
  brakeDec: 3.0, brakeMax: 3.5,   // 足のブレーキ（1回だけ・押している間・合計 3.5 m/s まで）
  stopHold: 0.35,
  topple: 0.9,
  chainGen: 4, chainK: 0.5,
  baseMass: 260,
  crashSec: 3.2,
};
// 物ごとの止める力（当たると椅子の速さがこれだけ落ちる m/s）。重い物ほど大きい
export const STOP = {
  staff: 1.6, bucho: 2.2,
  box: 0.7, trash: 0.4, plant: 1.0, ochair: 0.9, extinguisher: 0.4, wboard: 1.4, water: 1.8,
  desk: 2.4, locker: 3.0, copier: 3.2, partition: 1.2, mtable: 3.0,
  monitor: 0.15, keyboard: 0.05, mug: 0.03, bottle: 0.03, phone: 0.05, pctower: 0.3,
};
export const VALUES = { staff: 100000, bucho: 500000, shacho: 3000000 };

// 当たりの組（上16bit 自分 / 下16bit 当たる相手）
const G = { WORLD: 1, CHAIR: 2, HERO: 4, PROXY: 8, RAG: 16, PROP: 32 };
const grp = (m, f) => (m << 16) | f;
const GRP = {
  world: grp(G.WORLD, 0xffff),
  chair: grp(G.CHAIR, G.WORLD | G.PROXY | G.RAG | G.PROP),
  hero: grp(G.HERO, G.WORLD | G.PROXY | G.RAG | G.PROP),
  proxy: grp(G.PROXY, G.WORLD | G.CHAIR | G.HERO | G.PROXY | G.RAG | G.PROP),
  boss: grp(G.PROXY, G.CHAIR | G.HERO | G.RAG),
  rag: grp(G.RAG, G.WORLD | G.CHAIR | G.HERO | G.PROXY | G.PROP),
  prop: grp(G.PROP, 0xffff),
};

let R = null;
export async function initPhysics(RAPIER) { R = RAPIER; await R.init(); }

const UP = new Vector3(0, 1, 0);
const tmpV = new Vector3(), tmpV2 = new Vector3();
const qY = a => new Quaternion().setFromAxisAngle(UP, a);
const vec = o => new Vector3(o.x, o.y, o.z);
const quat = o => new Quaternion(o.x, o.y, o.z, o.w);
function tiltOf(q) { tmpV.set(0, 1, 0).applyQuaternion(q); return Math.acos(Math.max(-1, Math.min(1, tmpV.y))); }
function capsuleFrom(a, b, r) {
  const d = b.clone().sub(a); const L = d.length();
  return { hh: Math.max(0.01, L / 2 - r), r, mid: a.clone().add(b).multiplyScalar(0.5), q: new Quaternion().setFromUnitVectors(UP, d.normalize()) };
}

// 物の形・重さ・値段・壊れたとみなす条件
// cols: [type, size..., x,y,z]  type: box(hx,hy,hz) / cyl(hh,r) / ball(r)
const RW = 1.4;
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
  partition: { m: 14, cat: 'furn', v: 60000, tilt: 0.5, disp: 0.8, fr: 0.6, cols: [['box', 0.98, 0.65, 0.025, 0, 0.7, 0], ['box', 0.03, 0.02, 0.22, 0.85, 0.02, 0], ['box', 0.03, 0.02, 0.22, -0.85, 0.02, 0]] },
  mtable: { m: 90, cat: 'furn', v: 300000, tilt: 0.35, disp: 0.5, fr: 0.5, cols: [['box', 0.75, 0.03, 2.4, 0, 0.72, 0], ['box', 0.6, 0.34, 0.05, 0, 0.35, 1.9], ['box', 0.6, 0.34, 0.05, 0, 0.35, -1.9]] },
  edesk: { m: 120, cat: 'furn', v: 500000, tilt: 0.3, disp: 0.5, fr: 0.5, cols: [['box', 1.0, 0.03, 0.5, 0, 0.75, 0], ['box', 1.0, 0.36, 0.03, 0, 0.37, 0.46], ['box', 0.03, 0.36, 0.48, 0.97, 0.37, 0], ['box', 0.03, 0.36, 0.48, -0.97, 0.37, 0]] },
  // 社長室の壁（動かない）
  rwallF: { fixed: true, wall: true, cols: [['box', 2.5, RW, 0.1, 0, RW, 0]] },
  rwallS: { fixed: true, wall: true, cols: [['box', 0.1, RW, 5.6, 0, RW, 0]] },
  rwallB: { fixed: true, wall: true, cols: [['box', 8, RW, 0.1, 0, RW, 0]] },
  rlintel: { fixed: true, wall: true, cols: [['box', 3.2, 0.25, 0.1, 0, 2.55, 0]] },
  rug: { fixed: true, cols: [] },
};

export function createGame(opt = {}) {
  if (!R) throw new Error('initPhysics first');
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = TUNE.dt;
  const eq = new R.EventQueue(true);
  const g = {
    world, t: 0, steps: 0, phase: 'aim', ents: new Map(), byCol: new Map(), nextId: 1,
    events: [], score: { boss: 0, staff: 0, pc: 0, furn: 0, other: 0 }, total: 0,
    stats: { maxSpeed: 0, fallen: 0, broken: 0, hits: 0, runSec: 0 },
    aimPower: 0, aimDx: 0, lean: 0, leanTarget: 0,
    braking: false, brakeUsed: false, brakeLeft: TUNE.brakeMax,
    ejected: false, stopT: -1, settleT: 0, frozen: false, heroParts: newParts(), heroPose: 'sit',
    endReason: '', gap: null, crashT: -1, physUntil: -1, lastScoreT: 0,
  };
  g.ev = (o) => { g.events.push(o); };
  const walls = new Set();

  // 床と壁
  const fixedBody = world.createRigidBody(R.RigidBodyDesc.fixed());
  world.createCollider(R.ColliderDesc.cuboid(HALF_W + 2, 0.5, 90).setTranslation(0, -0.5, 80).setFriction(0.7).setCollisionGroups(GRP.world), fixedBody);
  for (const s of [-1, 1]) walls.add(world.createCollider(R.ColliderDesc.cuboid(0.3, 2, 90).setTranslation(s * (HALF_W + 0.3), 2, 80).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitution(0.2).setCollisionGroups(GRP.world), fixedBody).handle);
  walls.add(world.createCollider(R.ColliderDesc.cuboid(HALF_W, 2, 0.3).setTranslation(0, 2, -6.3).setCollisionGroups(GRP.world), fixedBody).handle);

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
  g.chair = chair;
  const chairEnt = { id: g.nextId++, kind: 'chair', body: chairBody };
  g.ents.set(chairEnt.id, chairEnt);
  for (const c of [chair.base, chair.seat, chair.back, ...chair.hero]) g.byCol.set(c.handle, chairEnt);
  g.heroEnt = { id: g.nextId++, kind: 'hero', role: 'hero', state: 'seat', parts: g.heroParts, bodies: null };
  g.ents.set(g.heroEnt.id, g.heroEnt);
  // 椅子と主人公の一番前（足の先・膝・土台の縁）
  const FRONT_PTS = [[0.18, 0.3, 0.6], [-0.18, 0.3, 0.6], [0.2, 0.55, 0.55], [-0.2, 0.55, 0.55], [0.23, 0.88, -0.31], [-0.23, 0.88, -0.31]];
  for (let k = 0; k < 8; k++) FRONT_PTS.push([Math.sin(k / 8 * Math.PI * 2) * 0.34, 0.05, Math.cos(k / 8 * Math.PI * 2) * 0.34]);
  g.frontZ = () => {
    const q = quat(chairBody.rotation()), t = chairBody.translation();
    let mz = -1e9;
    FRONT_PTS.forEach((p, i) => { if (g.ejected && i < 4) return; tmpV.set(p[0], p[1], p[2]).applyQuaternion(q); mz = Math.max(mz, tmpV.z + t.z); });
    return mz;
  };
  // 点: 足の先から社長の机までの距離。机の幅（±1.0）の外を通れば横の距離も入る。線を越えても机に触れていなければ有効
  g.gapNow = () => {
    const dz = Math.max(0, LINE_Z - g.frontZ(), g.frontZ() - (LINE_Z + 1.0));
    const dx = Math.max(0, Math.abs(chairBody.translation().x) - 1.0 - 0.3);
    return Math.hypot(dz, dx);
  };

  // ---------- 置く物 ----------
  const scene = { ents: [] };
  function addCols(body, def, group) {
    const cols = [];
    for (const c of def.cols) {
      let d;
      if (c[0] === 'box') d = R.ColliderDesc.cuboid(c[1], c[2], c[3]).setTranslation(c[4], c[5], c[6]);
      else if (c[0] === 'cyl') d = R.ColliderDesc.cylinder(c[1], c[2]).setTranslation(c[3], c[4], c[5]);
      else d = R.ColliderDesc.ball(c[1]).setTranslation(c[2], c[3], c[4]);
      d.setFriction(def.wall ? 0 : (def.fr ?? 0.5)).setRestitution(def.wall ? 0.2 : 0.15).setCollisionGroups(group);
      cols.push(world.createCollider(d, body));
    }
    return cols;
  }
  function spawnProp(kind, pos, ry, extra = {}) {
    const def = PROPS[kind];
    const q = qY(ry);
    const desc = def.fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic().setLinearDamping(0.05).setAngularDamping(0.3).setSleeping(true);
    desc.setTranslation(pos.x, pos.y, pos.z).setRotation(q);
    const body = world.createRigidBody(desc);
    const cols = addCols(body, def, GRP.prop);
    if (!def.fixed) { const per = def.m / cols.length; for (const c of cols) c.setMass(per); }
    if (def.wall) for (const c of cols) walls.add(c.handle);
    const e = { id: g.nextId++, kind, body, cols, p0: pos.clone(), ry, broken: false, ...extra };
    g.ents.set(e.id, e);
    for (const c of cols) g.byCol.set(c.handle, e);
    scene.ents.push(e);
    g.ev({ t: 'spawn', e });
    return e;
  }
  function spawnDesk(it) {
    const pos = new Vector3(it.x, 0, it.z), q = qY(it.ry);
    spawnProp('desk', pos, it.ry);
    const on = (lx, ly, lz) => new Vector3(lx, ly, lz).applyQuaternion(q).add(pos);
    const mons = it.dual ? [-0.29, 0.29] : [0];
    for (const mx of mons) spawnProp('monitor', on(mx, 0.745, -0.17), it.ry + (it.dual ? -mx * 0.35 : 0));
    spawnProp('keyboard', on(0, 0.745, 0.1), it.ry);
    const h = (Math.abs(it.x * 13.7 + it.z * 7.1) * 1000) % 1;
    if (h < 0.5) spawnProp('mug', on(0.42, 0.745, 0.12), 0); else spawnProp('bottle', on(0.45, 0.745, 0.05), 0);
    if (h > 0.35 && h < 0.8) spawnProp('phone', on(-0.45, 0.745, -0.1), it.ry);
  }

  // ---------- 人 ----------
  const PROXY_Y = 0.78 * S;
  function spawnPerson(it) {
    const boss = it.kind === 'shacho';
    const role = boss ? 'shacho' : it.role;
    // 社長は座っている（動かない体。激突した時だけラグドールにする）
    const desc = boss ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic().lockRotations().setLinearDamping(0.6).setSleeping(true);
    const body = world.createRigidBody(desc.setTranslation(it.x, boss ? 0.95 : PROXY_Y, it.z));
    const shape = boss ? R.ColliderDesc.capsule(0.32, 0.25) : R.ColliderDesc.capsule(0.5 * S, 0.23);
    const col = world.createCollider(shape.setMass(TOTAL_MASS).setFriction(0.5).setRestitution(0.1).setCollisionGroups(boss ? GRP.boss : GRP.proxy).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), body);
    const e = { id: g.nextId++, kind: 'person', role, pose: boss ? 'sit' : it.pose, ry: it.ry, body, cols: [col], p0: new Vector3(it.x, 0, it.z), state: 'stand', parts: newParts(), wob: (it.x * 3.1 + it.z) % 6.28, hitT: -9, hitBy: null, fallen: false, stagger: 0, boss, sitY: boss ? 0.6 : null };
    g.ents.set(e.id, e); g.byCol.set(col.handle, e); scene.ents.push(e);
    poseStanding(e);
    g.ev({ t: 'spawn', e });
    if (boss) g.shacho = e;
    return e;
  }
  const _rootQ = new Quaternion(), _rootP = new Vector3();
  function poseStanding(e) {
    const tr = e.body.translation();
    _rootQ.setFromAxisAngle(UP, e.ry);
    if (e.sitY != null) _rootP.set(tr.x, e.sitY, tr.z);
    else _rootP.set(tr.x, tr.y - PROXY_Y + PARTS[0].c.y, tr.z);
    fk(_rootP, _rootQ, makePose(e.pose, g.t, e.wob), e.parts);
  }

  const JOINT_LIM = {
    chest: [[-0.45, 1.2], [-0.5, 0.5], [-0.4, 0.4]],
    head: [[-0.7, 0.8], [-1.1, 1.1], [-0.5, 0.5]],
    thL: [[-2.0, 0.6], [-0.6, 0.6], [-0.35, 1.0]],
    thR: [[-2.0, 0.6], [-0.6, 0.6], [-1.0, 0.35]],
  };
  function makeRagdoll(parts, vels, group, spin) {
    const bodies = [];
    for (let i = 0; i < NPART; i++) {
      const pt = PARTS[i], o = parts[i], v = vels[i];
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(o.p.x, o.p.y, o.p.z).setRotation({ x: o.q.x, y: o.q.y, z: o.q.z, w: o.q.w })
        .setLinvel(v.x, v.y, v.z).setAngularDamping(1.5).setLinearDamping(0.08).setCcdEnabled(i <= 2));
      if (spin && i <= 1) b.setAngvel(spin, true);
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
        jd.limitsEnabled = true; jd.limits = pt.hinge === 'leg' ? [-0.05, 2.5] : [-0.7, 1.7];
      } else jd = R.JointData.spherical(a1, a2);
      const jt = world.createImpulseJoint(jd, bodies[pt.parent], bodies[i], true);
      jt.setContactsEnabled(false);
      if (!pt.hinge) {
        const k = pt.name === 'head' ? 6 : pt.name === 'chest' ? 30 : pt.name.startsWith('th') ? 6 : 1.5;
        for (const ax of [R.JointAxis.AngX, R.JointAxis.AngY, R.JointAxis.AngZ]) jt.rawSet.jointConfigureMotorPosition(jt.handle, ax, 0, k, k * 0.25);
        const L = JOINT_LIM[pt.name];
        if (L) { const axes = [R.JointAxis.AngX, R.JointAxis.AngY, R.JointAxis.AngZ]; for (let k2 = 0; k2 < 3; k2++) jt.rawSet.jointSetLimits(jt.handle, axes[k2], L[k2][0], L[k2][1]); }
      }
    }
    return bodies;
  }
  function readRagdoll(bodies, parts) {
    for (let i = 0; i < NPART; i++) { const t = bodies[i].translation(), r = bodies[i].rotation(); parts[i].p.set(t.x, t.y, t.z); parts[i].q.set(r.x, r.y, r.z, r.w); }
  }
  // 立っている人を倒す（ラグドールへ）。kick があればその速さで飛ばす
  function toppleProxy(e, kick, spin) {
    if (e.state !== 'stand') return;
    const lv = kick || e.body.linvel(); const vP = new Vector3(lv.x, 0, lv.z);
    poseStanding(e);
    const hitY = e.hitY ?? 0.9;
    const vels = e.parts.map((o) => {
      const w = Math.max(0.35, Math.min(1.35, 1.35 - 1.1 * Math.abs(o.p.y - hitY)));
      return vP.clone().multiplyScalar(w).add(new Vector3(0, (kick ? kick.y : 0) + 0.25, 0));
    });
    e.bodies = makeRagdoll(e.parts, vels, GRP.rag, spin);
    for (const c of e.cols) g.byCol.delete(c.handle);
    world.removeRigidBody(e.body);
    e.body = null; e.cols = [];
    for (const b of e.bodies) for (let k = 0; k < b.numColliders(); k++) g.byCol.set(b.collider(k).handle, e);
    e.state = 'rag'; e.ragT = g.t;
    g.ev({ t: 'topple', e, speed: vP.length(), pos: vec(e.parts[1].p) });
  }

  // ---------- コース ----------
  for (let i = 0; i < NCHUNK; i++) g.ev({ t: 'chunk', i, kind: 'office', base: -6 + i * CHUNK });
  for (const it of buildCourse()) {
    if (it.kind === 'person' || it.kind === 'shacho') spawnPerson(it);
    else if (it.kind === 'desk') spawnDesk(it);
    else if (it.kind === 'edesk') {
      const pos = new Vector3(it.x, 0, it.z);
      g.bossDesk = spawnProp('edesk', pos, it.ry, { boss: true });
      const q = qY(it.ry); const on = (lx, ly, lz) => new Vector3(lx, ly, lz).applyQuaternion(q).add(pos);
      spawnProp('monitor', on(0.4, 0.78, 0.1), it.ry + Math.PI, { boss: true }); spawnProp('phone', on(-0.5, 0.78, 0), it.ry, { boss: true }); spawnProp('mug', on(-0.2, 0.78, -0.15), 0, { boss: true });
    } else if (PROPS[it.kind]) spawnProp(it.kind, new Vector3(it.x, it.y || 0, it.z), it.ry || 0, it.boss ? { boss: true } : {});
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
    addScore(e.role === 'shacho' ? 'boss' : 'staff', VALUES[e.role] || VALUES.staff, e, e.role);
    g.ev({ t: 'fall', e, pos: vec(e.parts[1].p) });
  }
  function propBroken(e) {
    e.broken = true; g.stats.broken++;
    const def = PROPS[e.kind];
    addScore(def.cat, def.v, e, e.kind);
    g.ev({ t: 'break', e, pos: entPos(e) });
  }

  // 当たった物を飛ばす（横と上へ。椅子の通り道から外れるように）
  function kickAway(e, dir, pre, post) {
    const c = chairBody.translation();
    const ep = entPos(e) || vec(c);
    const side = new Vector3(dir.z, 0, -dir.x); // 進む向きの左
    let s = Math.sign((ep.x - c.x) * side.x + (ep.z - c.z) * side.z) || (e.id % 2 ? 1 : -1);
    const m = e.kind === 'person' ? 70 : (PROPS[e.kind] && PROPS[e.kind].m) || 10;
    const k = Math.max(0.25, Math.min(1.2, 1.3 - m / 110));
    const fwd = post + (pre - post) * 0.55 + 0.6;
    const v = dir.clone().multiplyScalar(fwd).add(side.multiplyScalar(s * (1.3 + 2.6 * k)));
    v.y = 0.6 + 2.4 * k;
    if (e.kind === 'person') {
      if (e.state === 'stand') { e.hitY = 0.75; toppleProxy(e, v, { x: dir.z * 4, y: s * 2, z: -dir.x * 4 }); }
      return;
    }
    if (e.body && !PROPS[e.kind].fixed) {
      e.body.wakeUp(); e.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      e.body.setAngvel({ x: dir.z * 3 * k, y: s * 4 * k, z: -dir.x * 3 * k }, true);
    }
  }

  // ---------- 激突 ----------
  function crash(by) {
    if (g.phase !== 'run') return;
    const v = chairBody.linvel(), sp = Math.hypot(v.x, v.z);
    g.phase = 'crash'; g.crashT = g.t; g.endReason = 'crash'; g.gap = null; g.braking = false;
    const dir = sp > 0.1 ? new Vector3(v.x / sp, 0, v.z / sp) : new Vector3(0, 0, 1);
    // 社長は椅子ごと後ろへひっくり返る
    const sh = g.shacho;
    if (sh && sh.state === 'stand') {
      const back = Math.max(2.2, sp * 0.7);
      sh.hitY = 1.1;
      toppleProxy(sh, new Vector3(dir.x * back, 1.2 + sp * 0.15, back), { x: 5 + sp * 0.4, y: 0, z: 0 });
    }
    for (const e of scene.ents) {
      if (!e.boss || !e.body || e.kind === 'person' || PROPS[e.kind].fixed) continue;
      if (e.kind === 'ochair') { e.body.wakeUp(); e.body.setLinvel({ x: dir.x * 2, y: 1.2, z: Math.max(2.5, sp * 0.6) }, true); e.body.setAngvel({ x: 6, y: 1, z: 0 }, true); }
      else if (e.kind === 'edesk' && sp > 1.5) { e.body.wakeUp(); e.body.setLinvel({ x: dir.x, y: 0.4, z: sp * 0.35 }, true); e.body.setAngvel({ x: 0.8, y: 0, z: 0 }, true); }
      else if (e.kind !== 'locker' && e.kind !== 'plant') { e.body.wakeUp(); e.body.setLinvel({ x: (Math.random() - 0.5) * 2, y: 2 + sp * 0.2, z: 1 + sp * 0.3 }, true); }
    }
    // 速く当たったら主人公は机を越えて飛んでいく
    if (sp > 2) launchHero(dir.clone().multiplyScalar(sp * 0.35).add(new Vector3(0, 2.2 + sp * 0.15, 0)));
    g.ev({ t: 'crash', by, speed: sp, pos: vec(chairBody.translation()) });
  }
  function launchHero(add) {
    if (g.ejected) return;
    const cv = vec(chairBody.linvel());
    const parts = g.heroParts;
    seatedParts(parts, 'dive');
    const vels = parts.map(() => cv.clone().add(add));
    g.heroEnt.bodies = makeRagdoll(parts, vels, GRP.hero);
    for (const b of g.heroEnt.bodies) for (let k = 0; k < b.numColliders(); k++) g.byCol.set(b.collider(k).handle, g.heroEnt);
    for (const c of chair.hero) { g.byCol.delete(c.handle); world.removeCollider(c, true); }
    chair.hero = [];
    g.heroEnt.state = 'rag'; g.ejected = true;
    g.ev({ t: 'eject', pos: vec(chairBody.translation()) });
  }

  // ---------- 操作 ----------
  g.aim = (fx, fy) => {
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
  // 足のブレーキ: 押している間だけ効く。1回離したらもう使えない
  g.canBrake = () => g.phase === 'run' && !g.brakeUsed;
  g.brake = (on) => {
    if (on) { if (!g.canBrake() || g.braking) return false; g.braking = true; g.ev({ t: 'brake', on: true }); return true; }
    if (g.braking) { g.braking = false; g.brakeUsed = true; g.ev({ t: 'brake', on: false }); }
    return true;
  };

  const _sp = new Vector3(), _sq = new Quaternion(), _lq = new Quaternion(), _ax = new Vector3();
  function seatedParts(parts, pose) {
    const cq = quat(chairBody.rotation()), ct = vec(chairBody.translation());
    _sq.copy(cq);
    _sp.set(0, 0.6, -0.1).applyQuaternion(cq).add(ct);
    const pq = makePose(pose, g.t, 0);
    if (g.phase !== 'aim') {
      const fwdLean = Math.max(-0.35, Math.min(0.45, -(g.accS || 0) * 0.035));
      const side = Math.max(-0.35, Math.min(0.35, (g.yawS || 0) * 0.22));
      const lift = Math.min(0.35, g.chairSpeed() * 0.02);
      pq[P.chest].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), fwdLean)).premultiply(_lq.setFromAxisAngle(_ax.set(0, 0, 1), side));
      pq[P.head].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), -fwdLean * 0.6));
      if (g.braking) {
        // 足を前へ突き出して床を踏む（かかとで止める）
        pq[P.thL].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), 0.55)); pq[P.thR].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), 0.5));
        pq[P.shL] = _lq.setFromAxisAngle(_ax.set(1, 0, 0), 0.25).clone(); pq[P.shR] = _lq.setFromAxisAngle(_ax.set(1, 0, 0), 0.3).clone();
        pq[P.chest].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), -0.25));
      } else { pq[P.thL].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), -lift)); pq[P.thR].premultiply(_lq.setFromAxisAngle(_ax.set(1, 0, 0), -lift * 0.8)); }
    }
    fk(_sp, _sq, pq, parts);
    return parts;
  }
  function grounded() { const t = chairBody.translation(), v = chairBody.linvel(); return t.y < 0.06 && Math.abs(v.y) < 1.2; }
  g.grounded = grounded;
  g.speed = () => { const v = (g.ejected && g.heroEnt.bodies) ? g.heroEnt.bodies[0].linvel() : chairBody.linvel(); return Math.hypot(v.x, v.z); };
  g.chairSpeed = () => { const v = chairBody.linvel(); return Math.hypot(v.x, v.z); };
  g.focus = () => (g.ejected && g.heroEnt.bodies && g.phase !== 'crash') ? vec(g.heroEnt.bodies[0].translation()) : vec(chairBody.translation());

  // ---------- 1ステップ ----------
  const vExp = new Vector3();
  g.step = () => {
    const dt = TUNE.dt;
    if (g.phase === 'aim') {
      seatedParts(g.heroParts, g.heroPose);
      for (const e of g.ents.values()) if (e.kind === 'person' && e.state === 'stand') poseStanding(e);
      g.t += dt; g.steps++;
      world.step(eq); eq.drainCollisionEvents(() => { }); eq.drainContactForceEvents(() => { });
      chairBody.setTranslation({ x: 0, y: 0, z: 0 }, true); chairBody.setLinvel({ x: 0, y: 0, z: 0 }, true); chairBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      chairBody.setRotation(qY(g.aimDx * TUNE.maxAngle), true);
      return;
    }
    const running = g.phase === 'run';
    if (running) {
      g.lean += Math.max(-TUNE.leanRate * dt, Math.min(TUNE.leanRate * dt, g.leanTarget - g.lean));
      const v = chairBody.linvel(); const h = Math.hypot(v.x, v.z);
      let dec = TUNE.decel;
      if (g.braking) { const b = Math.min(TUNE.brakeDec * dt, g.brakeLeft); g.brakeLeft -= b; dec += b / dt; if (g.brakeLeft <= 1e-6) g.brake(false); }
      const nh = Math.max(0, h - dec * dt);
      if (h > 1e-4) {
        // 体重移動で進む向きを曲げる（速いほど曲がりにくい・宙では曲がらない）
        const turn = grounded() ? -(TUNE.steerAcc * g.lean) / Math.max(3, h) * dt : 0;
        const c = Math.cos(turn), s = Math.sin(turn);
        vExp.set((v.x * c - v.z * s) * nh / h, 0, (v.x * s + v.z * c) * nh / h);
      } else vExp.set(0, 0, 0);
      chairBody.setLinvel({ x: vExp.x, y: v.y, z: vExp.z }, true);
      // 椅子の向きを進む向きへ（ゆっくり）・起き上がり
      const q = quat(chairBody.rotation());
      const tilt = tiltOf(q);
      const av = chairBody.angvel();
      const fwd = new Vector3(0, 0, 1).applyQuaternion(q);
      const yaw = Math.atan2(fwd.x, fwd.z);
      const want = nh > 1 ? Math.atan2(vExp.x, vExp.z) : yaw;
      let dy = want - yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      let ax = av.x, az = av.z, ay = av.y + (dy * 3 - av.y) * Math.min(1, dt * 2.5);
      if (tilt < 1.2 && tilt > 0.001) {
        tmpV.set(0, 1, 0).applyQuaternion(q); tmpV2.crossVectors(tmpV, UP).normalize().multiplyScalar(tilt);
        ax += (tmpV2.x * 32 - ax * 7) * dt; az += (tmpV2.z * 32 - az * 7) * dt;
        const am = Math.hypot(ax, az); if (am > 5) { ax *= 5 / am; az *= 5 / am; }
      }
      chairBody.setAngvel({ x: ax, y: ay, z: az }, true);
      g.heroPose = 'sit';
    }

    else if (g.phase === 'crash' || g.phase === 'settle') {
      // 止まった後・激突の後は椅子もふつうに止まっていく
      const v = chairBody.linvel(), f = Math.max(0, 1 - 2.5 * dt);
      if (grounded()) chairBody.setLinvel({ x: v.x * f, y: v.y, z: v.z * f }, true);
    }

    world.step(eq);
    g.t += dt; g.steps++;

    // 当たった相手
    const chainPush = [], hits = []; let wallHit = false, bossHit = null;
    eq.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = g.byCol.get(h1), b = g.byCol.get(h2);
      if (a && a.kind === 'chair' && !b) { if (walls.has(h2)) wallHit = true; return; }
      if (b && b.kind === 'chair' && !a) { if (walls.has(h1)) wallHit = true; return; }
      if (!a || !b) return;
      for (const [p, o] of [[a, b], [b, a]]) {
        if (p.kind === 'chair') {
          if (o.boss) bossHit = bossHit || o;
          else if (PROPS[o.kind] && PROPS[o.kind].fixed) { if (PROPS[o.kind].wall) wallHit = true; }
          else if (!o.hitChair && (o.kind === 'person' || PROPS[o.kind])) { o.hitChair = true; hits.push(o); }
        }
        if (p.kind === 'person' && p.state === 'stand' && !p.boss) {
          p.hitT = g.t; p.hitBy = o.kind === 'chair' ? 'chair' : 'other';
          const ob = o.body || (o.bodies && o.bodies[1]);
          p.hitY = ob ? ob.translation().y : 0.9;
          if (o.kind !== 'chair' && ob && p.body && (o.gen ?? 0) < TUNE.chainGen) {
            const ov = ob.linvel(), sp = Math.hypot(ov.x, ov.z);
            if (sp > 3.0) { chainPush.push([p, ov.x * TUNE.chainK, ov.z * TUNE.chainK]); p.gen = (o.gen ?? 0) + 1; }
          }
        }
      }
    });
    eq.drainContactForceEvents(() => { });
    for (const [p, vx, vz] of chainPush) {
      if (p.state !== 'stand' || !p.body) continue;
      const lv = p.body.linvel(), h = Math.hypot(vx, vz), k = Math.max(1, (TUNE.topple + 0.3) / h);
      p.body.setLinvel({ x: lv.x + vx * k, y: lv.y, z: lv.z + vz * k }, true);
    }

    if (running) {
      if (bossHit) crash(bossHit);
      else {
        // 椅子の横の速さ: 壁に当たった直後だけ物理に任せ、それ以外は自前の値に戻す
        if (wallHit) { g.physUntil = g.t + 0.08; g.ev({ t: 'bump', e: null, speed: vExp.length() }); }
        const pv = chairBody.linvel();
        const base = g.t < g.physUntil ? new Vector3(pv.x, 0, pv.z) : vExp.clone();
        let sp = base.length();
        const dir = sp > 1e-4 ? base.clone().divideScalar(sp) : new Vector3(0, 0, 1);
        for (const o of hits) {
          const dv = o.kind === 'person' ? (STOP[o.role] || STOP.staff) : (STOP[o.kind] ?? 0.5);
          const pre = sp; sp = Math.max(0, sp - dv);
          g.stats.hits++;
          kickAway(o, dir, pre, sp);
          g.ev({ t: 'hit', e: o, dv, pre, post: sp, pos: entPos(o) || vec(chairBody.translation()) });
        }
        chairBody.setLinvel({ x: dir.x * sp, y: pv.y, z: dir.z * sp }, true);
      }
    }

    // 人: 押されたら倒れる・倒れたか判定。物: 壊れたか判定
    for (const e of g.ents.values()) {
      if (e.kind === 'person' || e.kind === 'hero') {
        if (e.state === 'stand') {
          if (!e.boss && !e.body.isSleeping()) {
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
            if (pel < PARTS[0].c.y * 0.5 || tl > 55 * Math.PI / 180 || (e.boss && g.t - e.ragT > 0.6)) personFell(e);
          }
        }
        if (e.kind === 'hero' && e.state === 'seat') seatedParts(e.parts, g.heroPose);
      } else if (e.body && !e.broken && e.kind !== 'chair' && PROPS[e.kind] && !PROPS[e.kind].fixed) {
        if (e.body.isSleeping()) continue;
        const def = PROPS[e.kind];
        const t = e.body.translation(), tl = tiltOf(quat(e.body.rotation()));
        const disp = Math.hypot(t.x - e.p0.x, t.z - e.p0.z);
        if ((def.tilt && tl > def.tilt) || (def.disp && disp > def.disp) || (def.drop && t.y < e.p0.y - def.drop)) propBroken(e);
        if (e.kind === 'mug' && tl > 1.2 && !e.spilt) { e.spilt = true; g.ev({ t: 'spill', pos: vec(t) }); }
      }
    }

    { const h = g.chairSpeed(), a = (h - (g.prevH ?? h)) / dt; g.prevH = h; g.accS = (g.accS || 0) + (a - (g.accS || 0)) * Math.min(1, dt * 6); g.yawS = (g.yawS || 0) + (chairBody.angvel().y - (g.yawS || 0)) * Math.min(1, dt * 5); }
    if (g.phase === 'run') g.stats.maxSpeed = Math.max(g.stats.maxSpeed, g.chairSpeed());

    // 終わりの判定
    if (g.phase === 'run') {
      const cs = g.chairSpeed();
      if (cs < 0.02 && grounded()) { if (g.stopT < 0) g.stopT = g.t; } else g.stopT = -1;
      if ((g.stopT >= 0 && g.t - g.stopT > TUNE.stopHold) || g.t - g.runT > 90) {
        g.braking = false;
        g.gap = Math.max(0, g.gapNow());
        g.stats.runSec = +(g.t - g.runT).toFixed(1);
        toSettle('stop');
      }
    } else if (g.phase === 'crash') {
      if (g.t - g.crashT > TUNE.crashSec) { g.stats.runSec = +(g.crashT - g.runT).toFixed(1); toSettle('crash'); }
    } else if (g.phase === 'settle') {
      if (g.t - g.settleT >= (g.endReason === 'crash' ? 0.2 : 1.6)) finish();
    }
  };
  function toSettle(reason) { g.phase = 'settle'; g.settleT = g.t; g.endReason = reason; g.ev({ t: 'settle', reason, gap: g.gap }); }
  function finish() { g.frozen = true; g.phase = 'done'; g.ev({ t: 'done' }); }
  g.cm = () => g.gap == null ? null : Math.round(g.gap * 100);
  g.report = () => ({ total: g.total, score: { ...g.score }, stats: { ...g.stats, maxSpeed: +g.stats.maxSpeed.toFixed(1) }, reason: g.endReason, cm: g.cm(), brakeUsed: g.brakeUsed || g.braking });
  g.dispose = () => { world.free(); eq.free(); };
  g.seatedParts = seatedParts;
  return g;
}
