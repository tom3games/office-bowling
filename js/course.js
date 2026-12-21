// コース（オフィス）の配置。チキンレース: 有限のコースの奥に社長室。毎回同じ並び
// 返すのは「置く物の一覧」だけ。物理（core.js）と絵（view.js）が同じ一覧から作る
export const CHUNK = 24;
export const HALF_W = 8;      // オフィスの幅16m
export const NCHUNK = 4;      // 建物の絵の区画（-6m〜90m）
export const ROOM_Z = 58;     // 社長室の入口
export const ROOM_HW = 3;     // 社長室の半分の幅
export const DESK_Z = 66.5;   // 社長の机の中心
export const LINE_Z = 66.0;   // 社長の机の前の面（ここを越えたら激突）
export const BACK_Z = 69.2;   // 社長室の奥の壁

const person = (x, z, ry, role = 'staff', pose = 'stand') => ({ kind: 'person', x, z, ry, role, pose });

// 島型の机（2列×n台、向かい合わせ）
function island(out, cx, z0, n, chairs = true) {
  for (let k = 0; k < n; k++) {
    const z = z0 + k * 1.3;
    for (const side of [-1, 1]) {
      const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      out.push({ kind: 'desk', x: cx + side * 0.4, z, ry, dual: k % 2 === 0 });
      if (chairs) out.push({ kind: 'ochair', x: cx + side * 1.15, z: z + 0.1 * side, ry: ry + Math.PI + 0.3 * side });
    }
  }
}

export function buildCourse() {
  const out = [];
  // ---- 壁ぎわの飾り
  out.push({ kind: 'wboard', x: -7.4, z: 6, ry: Math.PI / 2 }, { kind: 'locker', x: -7.65, z: 24, ry: Math.PI / 2 }, { kind: 'locker', x: -7.65, z: 24.95, ry: Math.PI / 2 });
  out.push({ kind: 'plant', x: 7.3, z: 4, ry: 1 }, { kind: 'water', x: 7.45, z: 22, ry: -Math.PI / 2 }, { kind: 'plant', x: 7.3, z: 38, ry: 2 });
  out.push({ kind: 'extinguisher', x: -7.8, z: 33, ry: 0 }, { kind: 'trash', x: -6.8, z: 44, ry: 0 });

  // ---- A 入口（軽い物で少しずつ）: 左は段ボールの山、右はゴミ箱と植木、真ん中は空き
  out.push({ kind: 'box', x: -2.4, z: 10, ry: 0.2 }, { kind: 'box', x: -2.4, z: 10, y: 0.42, ry: 0.5 }, { kind: 'box', x: -2.9, z: 10.7, ry: -0.3 });
  out.push({ kind: 'trash', x: 2.2, z: 11.5, ry: 0 }, { kind: 'plant', x: 2.9, z: 12.4, ry: 0.5 });
  out.push(person(-4.6, 15.5, Math.PI / 2 + 0.3, 'staff', 'phone'));
  out.push({ kind: 'ochair', x: 4.3, z: 16, ry: 2.2 });
  out.push(person(1.9, 20, Math.PI, 'staff', 'stand'));
  out.push({ kind: 'box', x: -1.6, z: 21.5, ry: 0.4 });

  // ---- B 島の机と社員（中くらい）
  island(out, -5.0, 27, 3);
  island(out, 5.0, 29, 3);
  out.push(person(-2.1, 29.5, Math.PI + 0.4, 'staff', 'stand'));
  out.push(person(2.4, 34, Math.PI - 0.3, 'staff', 'phone'));
  out.push(person(-2.8, 38.5, Math.PI, 'bucho', 'stand'));
  out.push({ kind: 'wboard', x: 1.7, z: 40.5, ry: Math.PI });


  // ---- C 重い物（一気に止まる。当たりすぎると手前で止まる）
  out.push({ kind: 'copier', x: -3.0, z: 46.5, ry: Math.PI });
  out.push({ kind: 'locker', x: 3.2, z: 45.5, ry: Math.PI }, { kind: 'locker', x: 4.1, z: 45.5, ry: Math.PI });
  out.push(person(-1.3, 48.5, Math.PI, 'staff', 'attention'));
  out.push({ kind: 'water', x: 1.6, z: 51.5, ry: Math.PI });
  out.push({ kind: 'copier', x: 4.6, z: 52.5, ry: Math.PI });
  out.push({ kind: 'plant', x: -2.0, z: 54, ry: 1.4 });


  // ---- 社長室（入口の手前と中に、最後の微調整に使う軽い物）
  const fx = ROOM_HW + (HALF_W - ROOM_HW) / 2;
  out.push({ kind: 'rwallF', x: -fx, z: ROOM_Z, ry: 0 }, { kind: 'rwallF', x: fx, z: ROOM_Z, ry: 0 });
  out.push({ kind: 'rlintel', x: 0, z: ROOM_Z, ry: 0 });
  out.push({ kind: 'rwallS', x: -ROOM_HW - 0.1, z: (ROOM_Z + BACK_Z) / 2, ry: 0 }, { kind: 'rwallS', x: ROOM_HW + 0.1, z: (ROOM_Z + BACK_Z) / 2, ry: 0 });
  out.push({ kind: 'rwallB', x: 0, z: BACK_Z, ry: 0 });
  out.push({ kind: 'rug', x: 0, z: (ROOM_Z + LINE_Z) / 2, ry: 0 });
  out.push({ kind: 'trash', x: -1.5, z: 60.5, ry: 0 });
  out.push(person(1.6, 61.5, Math.PI + 0.5, 'staff', 'attention')); // 秘書
  out.push({ kind: 'box', x: -0.9, z: 63.2, ry: 0.3 });
  // 社長と机（ここに当たったら激突）
  out.push({ kind: 'edesk', x: 0, z: DESK_Z, ry: Math.PI, boss: true });
  out.push({ kind: 'ochair', x: 0, z: DESK_Z + 0.95, ry: Math.PI, boss: true });
  out.push({ kind: 'shacho', x: 0, z: DESK_Z + 0.8, ry: Math.PI, boss: true });
  out.push({ kind: 'plant', x: -2.1, z: LINE_Z + 0.35, ry: 0.3, boss: true }, { kind: 'plant', x: 2.1, z: LINE_Z + 0.35, ry: 2, boss: true });
  out.push({ kind: 'locker', x: -2.55, z: BACK_Z - 0.5, ry: Math.PI, boss: true }, { kind: 'locker', x: 2.55, z: BACK_Z - 0.5, ry: Math.PI, boss: true });
  return out;
}
