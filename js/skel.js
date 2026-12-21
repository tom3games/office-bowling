// 人の体の寸法（MakeHuman の骨の位置から。1.07倍して身長約1.7m）と、姿勢の計算（FK）
// 体は11の部位。休みの姿勢（Aポーズ・+Z向き）では各部位の回転は単位（ワールドにそろう）
import { Vector3, Quaternion } from '../vendor/three.core.min.js';

export const S = 1.07;
const v = (x, y, z) => new Vector3(x * S, y * S, z * S);

export const P = { pelvis: 0, chest: 1, head: 2, uaL: 3, faL: 4, uaR: 5, faR: 6, thL: 7, shL: 8, thR: 9, shR: 10 };
export const NPART = 11;

// 関節の位置（休み）
export const J = {
  waist: v(0, 0.975, -0.02), neck: v(0, 1.34, 0.0),
  shL: v(0.17, 1.239, 0), elL: v(0.321, 1.071, 0.009), wrL: v(0.436, 0.963, 0.169),
  shR: v(-0.17, 1.239, 0), elR: v(-0.321, 1.071, 0.009), wrR: v(-0.436, 0.963, 0.169),
  hipL: v(0.103, 0.812, -0.013), knL: v(0.141, 0.458, 0.016), anL: v(0.17, 0.064, 0), toL: v(0.173, 0.008, 0.113),
  hipR: v(-0.103, 0.812, -0.013), knR: v(-0.141, 0.458, 0.016), anR: v(-0.17, 0.064, 0), toR: v(-0.173, 0.008, 0.113),
};
const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);

// 部位: 親・つなぐ関節・中心・形（物理）・重さ（kg）
// 形: box [hx,hy,hz] / ball r / cap a,b,r（a-b の線分の太さ r の筒）
export const PARTS = [
  { name: 'pelvis', parent: -1, c: v(0, 0.87, -0.01), shape: { box: [0.165 * S, 0.11 * S, 0.125 * S] }, m: 5.0 },
  { name: 'chest', parent: 0, joint: 'waist', c: v(0, 1.15, -0.01), shape: { box: [0.19 * S, 0.18 * S, 0.135 * S] }, m: 7.0 },
  { name: 'head', parent: 1, joint: 'neck', c: v(0, 1.5, 0.035), shape: { ball: 0.115 * S }, m: 1.6 },
  { name: 'uaL', parent: 1, joint: 'shL', c: mid(J.shL, J.elL), shape: { cap: ['shL', 'elL', 0.055 * S] }, m: 0.9, hinge: null },
  { name: 'faL', parent: 3, joint: 'elL', c: mid(J.elL, J.wrL), shape: { cap: ['elL', 'wrL', 0.045 * S], hand: 'wrL' }, m: 0.8, hinge: 'arm' },
  { name: 'uaR', parent: 1, joint: 'shR', c: mid(J.shR, J.elR), shape: { cap: ['shR', 'elR', 0.055 * S] }, m: 0.9 },
  { name: 'faR', parent: 5, joint: 'elR', c: mid(J.elR, J.wrR), shape: { cap: ['elR', 'wrR', 0.045 * S], hand: 'wrR' }, m: 0.8, hinge: 'arm' },
  { name: 'thL', parent: 0, joint: 'hipL', c: mid(J.hipL, J.knL), shape: { cap: ['hipL', 'knL', 0.08 * S] }, m: 2.6 },
  { name: 'shL', parent: 7, joint: 'knL', c: mid(J.knL, J.anL), shape: { cap: ['knL', 'anL', 0.06 * S], foot: ['anL', 'toL'] }, m: 1.8, hinge: 'leg' },
  { name: 'thR', parent: 0, joint: 'hipR', c: mid(J.hipR, J.knR), shape: { cap: ['hipR', 'knR', 0.08 * S] }, m: 2.6 },
  { name: 'shR', parent: 9, joint: 'knR', c: mid(J.knR, J.anR), shape: { cap: ['knR', 'anR', 0.06 * S], foot: ['anR', 'toR'] }, m: 1.8, hinge: 'leg' },
];
export const TOTAL_MASS = PARTS.reduce((s, p) => s + p.m, 0);

// 肘の曲がる軸（腕の向き×前）
export function hingeAxis(part) {
  const p = PARTS[part];
  if (p.hinge === 'leg') return new Vector3(1, 0, 0);
  const a = p.name === 'faL' ? J.shL.clone().sub(J.elL).negate() : J.shR.clone().sub(J.elR).negate();
  return a.normalize().cross(new Vector3(0, 0, 1)).normalize();
}

// 姿勢: 部位ごとの親に対する回転（Quaternion）
const qAx = (x, y, z, a) => new Quaternion().setFromAxisAngle(new Vector3(x, y, z).normalize(), a);
const I = () => new Quaternion();
function armDown(side, extra = 0) { return qAx(0, 0, 1, side * -(0.73 + extra)); }
function elbow(part, a) { return new Quaternion().setFromAxisAngle(hingeAxis(part), a); }

export function makePose(name, t = 0, w = 0) {
  const q = Array.from({ length: NPART }, I);
  if (name === 'stand') {
    const b = Math.sin(t * 1.7 + w) * 0.02;
    q[P.chest] = qAx(1, 0, 0, 0.03 + b);
    q[P.head] = qAx(0, 1, 0, Math.sin(t * 0.6 + w * 3) * 0.25);
    q[P.uaL] = armDown(1, 0.02); q[P.uaR] = armDown(-1, 0.02);
    q[P.faL] = elbow(P.faL, -0.35); q[P.faR] = elbow(P.faR, -0.35);
  } else if (name === 'attention') { // 気をつけ（ボウリングのピン）
    q[P.uaL] = armDown(1, 0.06); q[P.uaR] = armDown(-1, 0.06);
    q[P.faL] = elbow(P.faL, -0.6); q[P.faR] = elbow(P.faR, -0.6);
    q[P.head] = qAx(1, 0, 0, -0.04);
  } else if (name === 'phone') {
    q[P.uaL] = armDown(1, 0.02); q[P.faL] = elbow(P.faL, -0.35);
    q[P.uaR] = qAx(0, 0, 1, 0.1).multiply(qAx(1, 0, 0, -0.9)); q[P.faR] = elbow(P.faR, 1.5);
    q[P.head] = qAx(0, 0, 1, -0.12);
  } else if (name === 'sit' || name === 'duck' || name === 'charge') {
    const lean = name === 'duck' ? 0.95 : name === 'charge' ? -0.28 : -0.12;
    q[P.pelvis] = qAx(1, 0, 0, name === 'duck' ? 0.25 : -0.08);
    q[P.chest] = qAx(1, 0, 0, lean);
    q[P.head] = qAx(1, 0, 0, name === 'duck' ? -0.85 : 0.05);
    q[P.thL] = qAx(1, 0, 0, -1.5).multiply(qAx(0, 0, 1, 0.08)); q[P.thR] = qAx(1, 0, 0, -1.5).multiply(qAx(0, 0, 1, -0.08));
    q[P.shL] = qAx(1, 0, 0, 1.25); q[P.shR] = qAx(1, 0, 0, 1.25);
    // 肘掛けをつかむ
    q[P.uaL] = armDown(1, 0.05).premultiply(qAx(1, 0, 0, -0.35)); q[P.uaR] = armDown(-1, 0.05).premultiply(qAx(1, 0, 0, -0.35));
    q[P.faL] = elbow(P.faL, 0.45); q[P.faR] = elbow(P.faR, 0.45);
  } else if (name === 'dive') { // 飛び出す瞬間
    q[P.chest] = qAx(1, 0, 0, 0.5);
    q[P.uaL] = qAx(1, 0, 0, -2.6); q[P.uaR] = qAx(1, 0, 0, -2.6);
    q[P.faL] = elbow(P.faL, -0.5); q[P.faR] = elbow(P.faR, -0.5);
    q[P.thL] = qAx(1, 0, 0, -0.3); q[P.thR] = qAx(1, 0, 0, 0.2);
    q[P.shL] = qAx(1, 0, 0, 0.6); q[P.shR] = qAx(1, 0, 0, 0.3);
  }
  return q;
}

// FK: 根（腰）の位置・向きと姿勢から、11部位の世界の位置と回転を出す
// out: [{p:Vector3,q:Quaternion}] を使い回す
const _t = new Vector3();
export function fk(rootPos, rootQ, pose, out) {
  for (let i = 0; i < NPART; i++) {
    const pt = PARTS[i];
    const o = out[i];
    if (pt.parent < 0) {
      o.q.copy(rootQ).multiply(pose[i]);
      o.p.copy(rootPos);
      continue;
    }
    const par = out[pt.parent], pp = PARTS[pt.parent];
    o.q.copy(par.q).multiply(pose[i]);
    // 関節の世界位置
    _t.copy(J[pt.joint]).sub(pp.c).applyQuaternion(par.q).add(par.p);
    o.p.copy(pt.c).sub(J[pt.joint]).applyQuaternion(o.q).add(_t);
  }
  return out;
}
export const newParts = () => Array.from({ length: NPART }, () => ({ p: new Vector3(), q: new Quaternion() }));
