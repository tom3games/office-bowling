// コース（オフィス）の配置。チキンレース: 有限のコースの奥に社長室。毎回同じ並び
// 返すのは「置く物の一覧」だけ。物理（core.js）と絵（view.js）が同じ一覧から作る
export const CHUNK = 24;
export const HALF_W = 8;      // オフィスの幅16m
export const NCHUNK = 6;      // 建物の絵の区画（-6m〜138m）
export const ROOM_Z = 122;     // 社長室の入口
export const ROOM_HW = 3;     // 社長室の半分の幅
export const DESK_Z = 130.5;   // 社長の机の中心
export const LINE_Z = 130.0;  // 社長の机の前の面（床の黄黒テープ。越えても机に触れなければ激突しない）
export const BACK_Z = 133.2;   // 社長室の奥の壁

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
  const P = o => out.push(o);
  // ---- 壁ぎわの飾り（コース全体）
  P({ kind: 'wboard', x: -7.4, z: 6, ry: Math.PI / 2 }); P({ kind: 'locker', x: -7.65, z: 24, ry: Math.PI / 2 }); P({ kind: 'locker', x: -7.65, z: 24.95, ry: Math.PI / 2 });
  P({ kind: 'plant', x: 7.3, z: 4, ry: 1 }); P({ kind: 'water', x: 7.45, z: 22, ry: -Math.PI / 2 }); P({ kind: 'plant', x: 7.3, z: 38, ry: 2 });
  P({ kind: 'extinguisher', x: -7.8, z: 33, ry: 0 }); P({ kind: 'trash', x: -6.8, z: 44, ry: 0 });
  P({ kind: 'locker', x: 7.65, z: 60, ry: -Math.PI / 2 }); P({ kind: 'wboard', x: -7.4, z: 70, ry: Math.PI / 2 }); P({ kind: 'plant', x: 7.3, z: 78, ry: 0.4 });
  P({ kind: 'extinguisher', x: 7.8, z: 90, ry: 0 }); P({ kind: 'locker', x: -7.65, z: 100, ry: Math.PI / 2 }); P({ kind: 'plant', x: -7.3, z: 112, ry: 1.1 });

  // ---- A 入口（軽い物で少しずつ）: 左は段ボールの山、右はゴミ箱と植木、真ん中は空き
  P({ kind: 'box', x: -2.4, z: 10, ry: 0.2 }); P({ kind: 'box', x: -2.4, z: 10, y: 0.42, ry: 0.5 }); P({ kind: 'box', x: -2.9, z: 10.7, ry: -0.3 });
  P({ kind: 'trash', x: 2.2, z: 11.5, ry: 0 }); P({ kind: 'plant', x: 2.9, z: 12.4, ry: 0.5 });
  P(person(-4.6, 15.5, Math.PI / 2 + 0.3, 'staff', 'phone'));
  P({ kind: 'ochair', x: 4.3, z: 16, ry: 2.2 });
  P(person(1.9, 20, Math.PI, 'staff', 'stand'));
  P({ kind: 'box', x: -1.6, z: 21.5, ry: 0.4 });

  // ---- B 島の机と社員（中くらい。島は左右に2つずつ）
  island(out, -5.0, 27, 3);
  island(out, 5.0, 29, 3);
  P(person(-2.1, 29.5, Math.PI + 0.4, 'staff', 'stand'));
  P(person(2.4, 34, Math.PI - 0.3, 'staff', 'phone'));
  P(person(-2.8, 38.5, Math.PI, 'bucho', 'stand'));
  P({ kind: 'wboard', x: 1.7, z: 40.5, ry: Math.PI });
  island(out, -5.0, 44, 3);
  island(out, 5.0, 47, 2);
  P(person(-1.4, 45, Math.PI, 'staff', 'phone'));
  P({ kind: 'box', x: -1.9, z: 50.5, ry: 0.2 }); P({ kind: 'ochair', x: 2.4, z: 52, ry: 0.8 });

  // ---- C 会議室前の廊下（パーティションと立ち話。真ん中は空き）
  P({ kind: 'partition', x: -3.6, z: 58, ry: Math.PI / 2 }); P({ kind: 'partition', x: -3.6, z: 60, ry: Math.PI / 2 });
  P({ kind: 'partition', x: 3.8, z: 62, ry: Math.PI / 2 });
  P(person(-5.4, 63, Math.PI / 2, 'staff', 'phone')); P(person(-4.5, 64, -Math.PI / 2 + 0.2, 'staff', 'stand'));
  P(person(1.9, 66.5, Math.PI, 'staff', 'stand'));
  P({ kind: 'water', x: -1.7, z: 70, ry: Math.PI }); P({ kind: 'trash', x: 2.4, z: 71, ry: 0 });
  P({ kind: 'box', x: 4.8, z: 74, ry: 0.5 }); P({ kind: 'box', x: 4.8, z: 74, y: 0.42, ry: 0.1 }); P({ kind: 'box', x: 5.4, z: 74.7, ry: 0.9 });
  P(person(-1.2, 76, Math.PI, 'staff', 'attention'));
  P({ kind: 'plant', x: -4.2, z: 78, ry: 2.2 }); P({ kind: 'ochair', x: 1.9, z: 80, ry: 1.5 });
  P(person(3.6, 82, Math.PI + 0.3, 'staff', 'phone'));

  // ---- D 部長席とコピー機の罠（重い物。当たりすぎると手前で止まる）
  island(out, -5.0, 86, 2);
  P(person(-2.2, 90, Math.PI, 'bucho', 'stand'));
  P({ kind: 'copier', x: 1.7, z: 94, ry: Math.PI });
  P({ kind: 'copier', x: -3.2, z: 98, ry: Math.PI });
  P({ kind: 'locker', x: 3.4, z: 96.5, ry: Math.PI }); P({ kind: 'locker', x: 4.3, z: 96.5, ry: Math.PI });
  island(out, 5.0, 101, 2);
  P(person(-1.8, 103.5, Math.PI, 'staff', 'attention'));
  P({ kind: 'water', x: 1.8, z: 106, ry: Math.PI });
  P({ kind: 'copier', x: -4.6, z: 108, ry: Math.PI });
  P({ kind: 'plant', x: -1.8, z: 110, ry: 1.4 }); P({ kind: 'partition', x: 3.4, z: 111, ry: Math.PI / 2 });
  P(person(1.3, 114, Math.PI, 'bucho', 'stand'));
  P({ kind: 'box', x: -3.4, z: 116, ry: 0.4 }); P({ kind: 'trash', x: 3.9, z: 117, ry: 0 });

  // ---- 社長室（入口の手前と中に、最後の微調整に使う軽い物）
  const fx = ROOM_HW + (HALF_W - ROOM_HW) / 2;
  P({ kind: 'rwallF', x: -fx, z: ROOM_Z, ry: 0 }); P({ kind: 'rwallF', x: fx, z: ROOM_Z, ry: 0 });
  P({ kind: 'rlintel', x: 0, z: ROOM_Z, ry: 0 });
  P({ kind: 'rwallS', x: -ROOM_HW - 0.1, z: (ROOM_Z + BACK_Z) / 2, ry: 0 }); P({ kind: 'rwallS', x: ROOM_HW + 0.1, z: (ROOM_Z + BACK_Z) / 2, ry: 0 });
  P({ kind: 'rwallB', x: 0, z: BACK_Z, ry: 0 });
  P({ kind: 'rug', x: 0, z: (ROOM_Z + LINE_Z) / 2, ry: 0 });
  P({ kind: 'trash', x: -1.5, z: ROOM_Z + 2.5, ry: 0 });
  P(person(1.6, ROOM_Z + 3.5, Math.PI + 0.5, 'staff', 'attention')); // 秘書
  P({ kind: 'box', x: -0.9, z: ROOM_Z + 5.2, ry: 0.3 });
  // 社長と机（ここに触れたら激突。植木と棚は壁ぎわの飾りで、ぶつかっても減速するだけ）
  P({ kind: 'edesk', x: 0, z: DESK_Z, ry: Math.PI, boss: true });
  P({ kind: 'ochair', x: 0, z: DESK_Z + 0.95, ry: Math.PI, boss: true });
  P({ kind: 'shacho', x: 0, z: DESK_Z + 0.8, ry: Math.PI, boss: true });
  P({ kind: 'plant', x: -2.1, z: LINE_Z + 0.35, ry: 0.3 }); P({ kind: 'plant', x: 2.1, z: LINE_Z + 0.35, ry: 2 });
  P({ kind: 'locker', x: -2.55, z: BACK_Z - 0.5, ry: Math.PI }); P({ kind: 'locker', x: 2.55, z: BACK_Z - 0.5, ry: Math.PI });
  return out;
}
