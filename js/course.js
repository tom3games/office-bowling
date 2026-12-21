// コース（オフィス）の配置。固定の種から全員同じ並びになる。区画は24mずつ
// 返すのは「置く物の一覧」だけ。物理（core.js）と絵（view.js）が同じ一覧から作る
export const CHUNK = 24;
export const HALF_W = 8;      // オフィスの幅16m
export const PIN_Z = 18;      // 最初の10人の先頭まで

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 区画の順番（1周12区画、2周目からは同じ型の別の並び）
export const ORDER = ['desks', 'crowd', 'split', 'glass', 'jump', 'pcrow', 'pins', 'duck', 'copiers', 'exec', 'narrow', 'desks'];

export function chunkKind(i) {
  if (i === 0) return 'start';
  if (i === 1) return 'pins';
  return ORDER[(i - 2) % ORDER.length];
}

// 島型の机（2列×n台、向かい合わせ）。cx は島の中心、z0 から奥へ
function island(out, r, cx, z0, n, opt = {}) {
  for (let k = 0; k < n; k++) {
    const z = z0 + k * 1.3;
    for (const side of [-1, 1]) {
      const x = cx + side * 0.4;
      const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2; // 机の前（座る側）が外
      out.push({ kind: 'desk', x, z, ry, dual: !!opt.dual });
      // 椅子は外側
      if (!opt.noChairs) out.push({ kind: 'ochair', x: cx + side * 1.15, z: z + (r() - 0.5) * 0.2, ry: ry + Math.PI + (r() - 0.5) * 0.6 });
    }
  }
  // 島の端に課長の机
  if (opt.head) out.push({ kind: 'desk', x: cx, z: z0 + n * 1.3 + 0.2, ry: Math.PI, dual: false });
}
const person = (x, z, ry, role = 'staff', pose = 'stand', group) => ({ kind: 'person', x, z, ry, role, pose, group });

function wallDecor(out, r, i) {
  // 内側の壁（x=-8）にロッカー・ホワイトボード・消火器・時計、窓側（x=+8）に観葉植物・ウォーターサーバー
  const z = 3 + r() * 6;
  if (i % 3 === 0) { out.push({ kind: 'locker', x: -7.65, z, ry: Math.PI / 2 }); out.push({ kind: 'locker', x: -7.65, z: z + 0.95, ry: Math.PI / 2 }); }
  else out.push({ kind: 'wboard', x: -7.4, z: z + 0.5, ry: Math.PI / 2 });
  out.push({ kind: 'extinguisher', x: -7.8, z: z + 4.2, ry: 0 });
  out.push({ kind: 'plant', x: 7.3, z: 2 + r() * 3, ry: r() * 6 });
  if (i % 2 === 0) out.push({ kind: 'water', x: 7.45, z: 13 + r() * 4, ry: -Math.PI / 2 });
  else out.push({ kind: 'plant', x: 7.3, z: 15 + r() * 4, ry: r() * 6 });
  out.push({ kind: 'trash', x: -6.9 + r() * 0.4, z: 18 + r() * 3, ry: 0 });
}

function pinsTriangle(out, z0, x0, group, headRole = 'staff') {
  // 1人・2人・3人・4人
  const sp = 0.92, dz = 0.86;
  for (let row = 0; row < 4; row++) for (let k = 0; k <= row; k++) {
    const x = x0 + (k - row / 2) * sp;
    out.push(person(x, z0 + row * dz, Math.PI, row === 0 ? headRole : 'staff', 'attention', group));
  }
}

export function buildChunk(i) {
  const r = rng(0x0FF1CE + i * 7919);
  const out = [];
  const kind = chunkKind(i);
  const lap = i < 2 ? 0 : Math.floor((i - 2) / ORDER.length);
  const flip = (lap % 2) ? -1 : 1;  // 2周目は左右を入れ替える
  const X = x => x * flip;
  wallDecor(out, r, i);
  switch (kind) {
    case 'start':
      island(out, r, X(-5.2), 2, 3, { head: false });
      island(out, r, X(5.2), 2, 3, {});
      out.push(person(X(5.9), 9.5, -Math.PI / 2 + 0.3, 'staff', 'phone'));
      out.push({ kind: 'box', x: X(-2.6), z: 12, ry: 0.2 }, { kind: 'box', x: X(-2.6), z: 12, y: 0.42, ry: 0.5 });
      break;
    case 'pins':
      pinsTriangle(out, i === 1 ? 0 : 8, i === 1 ? 0 : X(-0.6 + r() * 1.2), 'pins' + i, i === 1 ? 'staff' : 'bucho');
      island(out, r, X(-5.6), 6, 2, {});
      island(out, r, X(5.6), 12, 2, {});
      if (i !== 1) out.push(person(X(-2.5), 17, Math.PI, 'staff', 'stand'), person(X(2.4), 19, Math.PI + 0.4, 'staff', 'phone'));
      break;
    case 'desks':
      island(out, r, X(-4.0), 4, 2, { head: true });
      island(out, r, X(4.0), 13, 2, { head: true });
      for (let k = 0; k < 5; k++) out.push(person(X(-1.8 + r() * 3.6), 3 + k * 4 + r() * 2, Math.PI + (r() - 0.5) * 1.5, 'staff', r() < 0.3 ? 'phone' : 'stand'));
      out.push(person(X(-4.0), 7.9, Math.PI, 'staff', 'stand'));
      break;
    case 'crowd': // 朝礼
      out.push(person(X(0), 17.5, Math.PI, 'bucho', 'stand'));
      out.push({ kind: 'wboard', x: X(0), z: 19.2, ry: Math.PI });
      for (let row = 0; row < 3; row++) for (let k = 0; k < 5; k++)
        out.push(person(X(-2.6 + k * 1.3 + (r() - 0.5) * 0.25), 8 + row * 1.25 + (r() - 0.5) * 0.2, (r() - 0.5) * 0.3, 'staff', 'attention'));
      island(out, r, X(-6.2), 5, 2, { noChairs: true });
      island(out, r, X(6.2), 14, 2, { noChairs: true });
      break;
    case 'split': // 左右の分かれ道。左は人、右は高い PC と部長
      for (let k = 0; k < 18; k++) out.push({ kind: 'locker', x: 0, z: 3.5 + k * 0.94, ry: (k % 2) ? Math.PI / 2 : -Math.PI / 2 });
      for (let k = 0; k < 6; k++) out.push(person(X(-3.2 + (k % 3) * 1.0 + r() * 0.3), 7 + Math.floor(k / 3) * 7 + r(), Math.PI + (r() - 0.5), 'staff', r() < 0.4 ? 'phone' : 'stand'));
      island(out, r, X(4.3), 6, 3, { dual: true, noChairs: false });
      out.push(person(X(2.4), 18.5, Math.PI, 'bucho', 'stand'));
      break;
    case 'glass': // ガラスの会議室
      out.push({ kind: 'groom', x: X(0), z: 6, w: 7, d: 10 });
      out.push({ kind: 'mtable', x: X(0), z: 11.5, ry: 0 });
      for (let k = 0; k < 3; k++) {
        out.push(person(X(-1.25), 9.6 + k * 1.5, Math.PI / 2, 'staff', 'stand'));
        out.push(person(X(1.25), 9.6 + k * 1.5, -Math.PI / 2, 'staff', 'stand'));
      }
      out.push(person(X(0), 15, Math.PI, 'bucho', 'stand'));
      out.push({ kind: 'plant', x: X(-5.5), z: 8, ry: 1 }, { kind: 'plant', x: X(5.5), z: 14, ry: 2 });
      out.push(person(X(-6.0), 12, Math.PI / 2, 'staff', 'phone'));
      break;
    case 'jump': // 床の荷物を飛び越える
      for (let k = 0; k < 24; k++) out.push({ kind: 'crate', x: -7.6 + k * 0.66, z: 11, ry: 0 });
      out.push({ kind: 'sign', x: X(-2), z: 6, ry: Math.PI, text: 'jump' });
      for (let k = 0; k < 5; k++) out.push(person(X(-2.4 + k * 1.2), 16 + (k % 2) * 1.4, Math.PI, 'staff', 'attention'));
      break;
    case 'pcrow': // 高いパソコンの列
      for (let k = 0; k < 6; k++) {
        out.push({ kind: 'desk', x: X(-2.0), z: 4 + k * 1.35, ry: Math.PI / 2, dual: true, pc: true });
        out.push({ kind: 'desk', x: X(2.0), z: 4 + k * 1.35, ry: -Math.PI / 2, dual: true, pc: true });
      }
      out.push(person(X(0.2), 9, Math.PI, 'staff', 'stand'), person(X(-0.4), 14, Math.PI + 0.5, 'staff', 'phone'));
      out.push(person(X(-5.5), 10, Math.PI / 2, 'staff', 'stand'), person(X(5.5), 6, -Math.PI / 2, 'staff', 'stand'));
      break;
    case 'duck': // 低いダクト（かがんで通る）
      out.push({ kind: 'beam', x: 0, z: 10, ry: 0 });
      out.push({ kind: 'sign', x: X(2), z: 5.5, ry: Math.PI, text: 'duck' });
      for (let k = 0; k < 4; k++) out.push(person(X(-1.8 + k * 1.2), 14 + (k % 2), Math.PI, 'staff', 'stand'));
      island(out, r, X(-5.6), 15, 2, {});
      break;
    case 'copiers': // 複合機の列と順番待ち
      for (let k = 0; k < 3; k++) out.push({ kind: 'copier', x: X(-1.6 + k * 1.6), z: 18, ry: Math.PI });
      for (let k = 0; k < 5; k++) out.push(person(X(0 + (r() - 0.5) * 0.3), 9 + k * 1.05, Math.PI, 'staff', k === 2 ? 'phone' : 'stand'));
      for (let k = 0; k < 4; k++) out.push({ kind: 'box', x: X(-3.2), z: 10 + k * 0.6, ry: r(), y: 0 }, { kind: 'box', x: X(-3.2), z: 10 + k * 0.6, ry: r(), y: 0.42 });
      island(out, r, X(5.4), 5, 2, {});
      break;
    case 'exec': // 部長たちと奥の社長
      for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; out.push(person(X(Math.sin(a) * 0.9 - 1.5), 8 + Math.cos(a) * 0.9, a + Math.PI, 'bucho', 'stand')); }
      out.push({ kind: 'edesk', x: X(1.2), z: 21, ry: Math.PI });
      out.push(person(X(1.2), 20.2, Math.PI, 'shacho', 'stand'));
      out.push({ kind: 'plant', x: X(-0.6), z: 21.5, ry: 0 }, { kind: 'plant', x: X(3.0), z: 21.5, ry: 2 });
      out.push(person(X(3.0), 16, Math.PI, 'staff', 'stand'));
      island(out, r, X(-5.4), 13, 2, {});
      break;
    case 'narrow': // パーテーションの細い通路
      for (let k = 0; k < 8; k++) {
        out.push({ kind: 'partition', x: X(-1.7), z: 3 + k * 2.0, ry: Math.PI / 2 });
        out.push({ kind: 'partition', x: X(1.7), z: 3 + k * 2.0, ry: Math.PI / 2 });
      }
      for (let k = 0; k < 3; k++) out.push(person(X((r() - 0.5) * 1.6), 7 + k * 4, Math.PI, 'staff', 'stand'));
      out.push({ kind: 'box', x: X(0.6), z: 11, ry: 0.3 }, { kind: 'box', x: X(-0.5), z: 16, ry: 0.1 });
      island(out, r, X(-5.0), 6, 2, { noChairs: true }); island(out, r, X(5.0), 12, 2, { noChairs: true });
      break;
  }
  // 区画の外へはみ出す物を中へ
  for (const o of out) { if (o.x != null) o.x = Math.max(-HALF_W + 0.4, Math.min(HALF_W - 0.4, o.x)); }
  return { kind, items: out };
}
