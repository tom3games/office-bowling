// オフィスの物の見た目（コードで組む）。形・材質は種類ごとに1回だけ作って使い回す
import * as THREE from 'three';

const M = {}; // 材質
const geoCache = new Map();
const G = (key, f) => { if (!geoCache.has(key)) geoCache.set(key, f()); return geoCache.get(key); };
const box = (w, h, d) => G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const rbox = (w, h, d, r = 0.01) => G(`rb${w},${h},${d},${r}`, () => roundedBox(w, h, d, r));
const cyl = (rt, rb, h, n = 16) => G(`c${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n));
const sph = (r, n = 12) => G(`s${r},${n}`, () => new THREE.SphereGeometry(r, n, Math.max(6, n * 0.66 | 0)));

function roundedBox(w, h, d, r) {
  // 角を少し丸めた箱（ベベル）: 箱の頂点を内側の箱へ寄せて法線をなめらかに
  const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
  const p = g.attributes.position, hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-hw, Math.min(hw, v.x)), Math.max(-hh, Math.min(hh, v.y)), Math.max(-hd, Math.min(hd, v.z)));
    const n = v.clone().sub(c); if (n.lengthSq() > 0) n.normalize().multiplyScalar(r);
    p.setXYZ(i, c.x + n.x, c.y + n.y, c.z + n.z);
  }
  g.computeVertexNormals(); return g;
}

function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); }
  return t;
}
function rnd(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }

export function initMaterials(renderer) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  // タイルカーペット（50cm 角・市松に目の向きを変える）
  const carpet = canvasTex(512, 512, (x, w, h) => {
    const r = rnd(7);
    for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) {
      const base = 92 + ((tx + ty) % 2) * 8 + r() * 6;
      x.fillStyle = `rgb(${base - 18},${base - 10},${base})`; x.fillRect(tx * 128, ty * 128, 128, 128);
      // 繊維の筋
      for (let k = 0; k < 900; k++) {
        const px = tx * 128 + r() * 128, py = ty * 128 + r() * 128, l = 2 + r() * 4, s = (r() - 0.5) * 40;
        x.strokeStyle = `rgba(${s > 0 ? 255 : 0},${s > 0 ? 255 : 0},${s > 0 ? 255 : 0},${Math.abs(s) / 400})`;
        x.beginPath(); if ((tx + ty) % 2) { x.moveTo(px, py); x.lineTo(px + l, py); } else { x.moveTo(px, py); x.lineTo(px, py + l); } x.stroke();
      }
      x.strokeStyle = 'rgba(20,24,32,.35)'; x.lineWidth = 2; x.strokeRect(tx * 128 + 1, ty * 128 + 1, 126, 126);
    }
  }, { repeat: [8, 12] });
  M.carpet = std({ map: carpet, roughness: 0.95, metalness: 0 });
  M.ceiling = std({ map: canvasTex(256, 256, (x) => { x.fillStyle = '#e9e8e3'; x.fillRect(0, 0, 256, 256); const r = rnd(3); for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(120,115,105,${r() * 0.18})`; x.fillRect(r() * 256, r() * 256, 1.5, 1.5); } x.strokeStyle = '#b9b7b0'; x.lineWidth = 3; x.strokeRect(0, 0, 256, 256); }, { repeat: [27, 40] }), roughness: 0.9 });
  M.wall = std({ color: 0xe6e3dc, roughness: 0.85 });
  M.base = std({ color: 0x4a4d52, roughness: 0.6 });
  M.lightPanel = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 1.6, roughness: 0.4 });
  M.alu = std({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.32 });
  M.darkMetal = std({ color: 0x2b2d31, metalness: 0.7, roughness: 0.4 });
  M.chrome = std({ color: 0xd8dade, metalness: 1, roughness: 0.15 });
  M.deskTop = std({ map: canvasTex(256, 128, (x) => { x.fillStyle = '#d9d4c8'; x.fillRect(0, 0, 256, 128); const r = rnd(11); for (let i = 0; i < 1600; i++) { x.fillStyle = `rgba(140,130,110,${r() * 0.12})`; x.fillRect(r() * 256, r() * 128, 2, 1); } }), roughness: 0.55 });
  M.deskEdge = std({ color: 0x6b6f75, roughness: 0.5, metalness: 0.2 });
  M.deskPanel = std({ color: 0x8d9298, roughness: 0.6, metalness: 0.3 });
  M.plasticBlack = std({ color: 0x18191b, roughness: 0.35, metalness: 0.1 });
  M.plasticGray = std({ color: 0x5c6066, roughness: 0.5 });
  M.plasticWhite = std({ color: 0xe8e8e4, roughness: 0.45 });
  M.screen = new THREE.MeshStandardMaterial({ map: screenTex(), emissive: 0xffffff, emissiveMap: screenTex(), emissiveIntensity: 0.85, roughness: 0.2, metalness: 0 });
  M.screenOff = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.08, metalness: 0.3, map: crackTex('#050607', 'rgba(200,220,230,.7)') });
  M.fabricChair = std({ color: 0x2c3038, roughness: 0.95 });
  M.mesh = std({ color: 0x1d1f23, roughness: 0.9 });
  M.copier = std({ color: 0xe4e4df, roughness: 0.45 });
  M.copierDark = std({ color: 0x3a3d42, roughness: 0.4 });
  M.locker = std({ color: 0xbfc3c4, roughness: 0.4, metalness: 0.55 });
  M.potWhite = std({ color: 0xf1efe9, roughness: 0.5 });
  M.leaf = std({ color: 0x3f6b2c, roughness: 0.75, side: THREE.DoubleSide });
  M.soil = std({ color: 0x3d2b1f, roughness: 1 });
  M.waterBlue = new THREE.MeshStandardMaterial({ color: 0x9fd2f0, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.55 });
  M.wbBoard = std({ map: canvasTex(512, 320, (x, w, h) => {
    x.fillStyle = '#f7f8f6'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(30,60,160,.75)'; x.lineWidth = 3; x.font = 'bold 34px sans-serif'; x.fillStyle = 'rgba(30,60,160,.8)';
    x.fillText('今期目標', 30, 56); x.beginPath(); x.moveTo(30, 66); x.lineTo(190, 66); x.stroke();
    x.font = '26px sans-serif'; x.fillText('売上 前年比 120%', 50, 110); x.fillText('ゼロ災害', 50, 150);
    x.strokeStyle = 'rgba(200,40,40,.8)'; x.beginPath(); x.moveTo(300, 250); x.lineTo(360, 180); x.lineTo(420, 200); x.lineTo(480, 90); x.stroke();
    x.strokeStyle = 'rgba(30,30,30,.6)'; x.beginPath(); x.moveTo(290, 260); x.lineTo(490, 260); x.moveTo(290, 260); x.lineTo(290, 80); x.stroke();
  }), roughness: 0.25 });
  M.cardboard = std({ map: canvasTex(128, 128, (x) => { x.fillStyle = '#b98d5a'; x.fillRect(0, 0, 128, 128); x.fillStyle = 'rgba(80,50,20,.25)'; x.fillRect(0, 58, 128, 12); const r = rnd(5); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(60,40,10,${r() * 0.1})`; x.fillRect(r() * 128, r() * 128, 3, 1); } x.fillStyle = 'rgba(40,30,20,.5)'; x.font = 'bold 18px sans-serif'; x.fillText('A4 コピー用紙', 8, 30); }), roughness: 0.9 });
  M.crate = std({ color: 0x2f5e9e, roughness: 0.6 });
  M.hazard = std({ map: canvasTex(256, 32, (x) => { x.fillStyle = '#f2c200'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#1a1a1a'; for (let i = -2; i < 12; i++) { x.beginPath(); x.moveTo(i * 32, 32); x.lineTo(i * 32 + 16, 32); x.lineTo(i * 32 + 32, 0); x.lineTo(i * 32 + 16, 0); x.fill(); } }, { repeat: [6, 1] }), roughness: 0.6 });
  M.duct = std({ color: 0xc9ccd0, metalness: 0.75, roughness: 0.35 });
  M.red = std({ color: 0xc0262b, roughness: 0.35, metalness: 0.1 });
  M.partition = std({ map: canvasTex(128, 128, (x) => { x.fillStyle = '#7f8a8f'; x.fillRect(0, 0, 128, 128); const r = rnd(9); for (let i = 0; i < 2000; i++) { x.fillStyle = `rgba(255,255,255,${r() * 0.07})`; x.fillRect(r() * 128, r() * 128, 1, 1); } }), roughness: 0.95 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0xcfe6e8, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.6 });
  M.glassCrack = new THREE.MeshStandardMaterial({ color: 0xe6f2f2, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.5, depthWrite: false, map: crackTex(null, 'rgba(255,255,255,.95)') });
  M.wood = std({ color: 0x6b4a2f, roughness: 0.45 });
  M.mug = std({ color: 0xf4f1ea, roughness: 0.3 });
  M.coffee = std({ color: 0x2a160b, roughness: 0.15 });
  M.pet = new THREE.MeshStandardMaterial({ color: 0xcfe9f5, roughness: 0.05, transparent: true, opacity: 0.6 });
  M.petLabel = std({ color: 0x2f7f3d, roughness: 0.6 });
  M.paper = std({ color: 0xf7f7f2, roughness: 0.9, side: THREE.DoubleSide });
  M.file = std({ color: 0x2b5aa8, roughness: 0.6 });
  M.extRed = std({ color: 0xb71c1c, roughness: 0.3, metalness: 0.2 });
  M.signBoard = std({ color: 0xf5f5f0, roughness: 0.5 });
  M.windowFrame = std({ color: 0x8e9399, metalness: 0.8, roughness: 0.35 });
  M.pillar = std({ color: 0xdedbd3, roughness: 0.8 });
  M.vent = std({ color: 0xd2d2cf, roughness: 0.6 });
  M.clockFace = std({ map: canvasTex(128, 128, (x) => { x.fillStyle = '#fafafa'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.strokeStyle = '#222'; x.lineWidth = 4; x.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; x.lineWidth = i % 3 ? 2 : 4; x.beginPath(); x.moveTo(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50); x.lineTo(64 + Math.sin(a) * 58, 64 - Math.cos(a) * 58); x.stroke(); } x.lineWidth = 5; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + 30, 64 + 8); x.stroke(); x.lineWidth = 3; x.beginPath(); x.moveTo(64, 64); x.lineTo(60, 18); x.stroke(); }), roughness: 0.3 });
  M.phoneBody = std({ color: 0x2a2c30, roughness: 0.4 });
  M.keyTop = std({ map: canvasTex(256, 64, (x) => { x.fillStyle = '#26282c'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#44474d'; for (let r = 0; r < 4; r++) for (let c = 0; c < 18; c++) x.fillRect(4 + c * 14 + (r % 2) * 4, 4 + r * 15, 11, 11); }), roughness: 0.5 });
  M.cityGlass = std({ color: 0x9fb4c4, metalness: 0.2, roughness: 0.1 });
  M.gold = std({ color: 0xd4a640, metalness: 1, roughness: 0.25 });
  M.badgeBlue = std({ color: 0x2b5797, roughness: 0.5 });
  M.cardWhite = std({ color: 0xf5f5f5, roughness: 0.4 });
  M.navy = std({ color: 0x1b2a4e, roughness: 0.6, side: THREE.DoubleSide });
  M.belt = std({ color: 0x15120f, roughness: 0.35 });
  M.wheel = std({ color: 0x111111, roughness: 0.5 });
  return M;
}
export const mats = () => M;

function screenTex() {
  if (screenTex.t) return screenTex.t;
  screenTex.t = canvasTex(256, 160, (x, w, h) => {
    x.fillStyle = '#f2f4f7'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1f6f43'; x.fillRect(0, 0, w, 14);
    x.strokeStyle = '#c9ced6'; x.lineWidth = 1;
    for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(0, 20 + i * 9); x.lineTo(w, 20 + i * 9); x.stroke(); }
    for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(i * 30, 14); x.lineTo(i * 30, h); x.stroke(); }
    x.fillStyle = '#3a3f47'; const r = rnd(2);
    for (let i = 0; i < 70; i++) x.fillRect(4 + Math.floor(r() * 8) * 30, 22 + Math.floor(r() * 15) * 9, 8 + r() * 16, 4);
    x.fillStyle = '#3d7ad6'; x.fillRect(150, 70, 14, 60); x.fillRect(170, 90, 14, 40); x.fillRect(190, 50, 14, 80); x.fillRect(210, 100, 14, 30);
  });
  return screenTex.t;
}
function crackTex(bg, line) {
  return canvasTex(256, 256, (x, w, h) => {
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
    const r = rnd(bg ? 21 : 33); x.strokeStyle = line; x.lineWidth = 1.5;
    const cx = w * (0.35 + r() * 0.3), cy = h * (0.35 + r() * 0.3);
    for (let i = 0; i < 16; i++) { let px = cx, py = cy, a = i / 16 * Math.PI * 2 + r() * 0.3; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 0.5; px += Math.cos(a) * (10 + r() * 18); py += Math.sin(a) * (10 + r() * 18); x.lineTo(px, py); } x.stroke(); }
    for (let k = 1; k < 4; k++) { x.beginPath(); for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2, rr = k * 22 + r() * 8; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.stroke(); }
  });
}

const mesh = (g, m, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o; };

// ------- 物ごとの組み立て（原点は物理の体の原点と同じ。床が y=0） -------
const BUILD = {
  desk() {
    const g = new THREE.Group();
    g.add(mesh(rbox(1.2, 0.03, 0.7, 0.008), M.deskTop, 0, 0.725, 0));
    g.add(mesh(box(1.2, 0.012, 0.7), M.deskEdge, 0, 0.705, 0, false));
    for (const s of [-1, 1]) {
      g.add(mesh(box(0.035, 0.7, 0.62), M.deskPanel, s * 0.57, 0.355, 0));
      g.add(mesh(box(0.06, 0.02, 0.64), M.darkMetal, s * 0.57, 0.01, 0, false));
    }
    g.add(mesh(box(1.1, 0.36, 0.015), M.deskPanel, 0, 0.5, -0.32));
    // 書類とファイル
    const f = mesh(box(0.06, 0.26, 0.2), M.file, -0.5, 0.87, -0.24); f.rotation.z = 0.08; g.add(f);
    g.add(mesh(box(0.05, 0.26, 0.2), M.plasticWhite, -0.44, 0.87, -0.24));
    const p = mesh(box(0.21, 0.02, 0.297), M.paper, 0.26, 0.75, 0.08); p.rotation.y = 0.2; g.add(p);
    // 足元の袖机
    g.add(mesh(rbox(0.4, 0.55, 0.55, 0.01), M.plasticGray, -0.34, 0.3, -0.02));
    for (let k = 0; k < 3; k++) g.add(mesh(box(0.2, 0.012, 0.01), M.alu, -0.34, 0.2 + k * 0.17, 0.26, false));
    return g;
  },
  monitor() {
    const g = new THREE.Group();
    g.add(mesh(rbox(0.22, 0.016, 0.17, 0.006), M.plasticBlack, 0, 0.008, 0));
    g.add(mesh(box(0.04, 0.2, 0.025), M.plasticBlack, 0, 0.12, -0.03));
    g.add(mesh(rbox(0.56, 0.34, 0.035, 0.006), M.plasticBlack, 0, 0.31, 0));
    const s = mesh(G('scr', () => new THREE.PlaneGeometry(0.53, 0.31)), M.screen, 0, 0.31, 0.0185, false); s.name = 'screen'; g.add(s);
    return g;
  },
  keyboard() { const g = new THREE.Group(); g.add(mesh(rbox(0.42, 0.022, 0.14, 0.006), M.plasticBlack, 0, 0.011, 0)); const t = mesh(G('kt', () => new THREE.PlaneGeometry(0.4, 0.12)), M.keyTop, 0, 0.0225, 0, false); t.rotation.x = -Math.PI / 2; g.add(t); const m = mesh(rbox(0.06, 0.03, 0.1, 0.012), M.plasticBlack, 0.3, 0.015, 0.02); g.add(m); return g; },
  mug() { const g = new THREE.Group(); g.add(mesh(cyl(0.042, 0.038, 0.1, 14), M.mug, 0, 0.05, 0)); const c = mesh(cyl(0.037, 0.037, 0.005, 14), M.coffee, 0, 0.09, 0, false); g.add(c); const h = mesh(G('mh', () => new THREE.TorusGeometry(0.025, 0.006, 6, 10, Math.PI)), M.mug, 0.042, 0.05, 0); h.rotation.z = -Math.PI / 2; g.add(h); return g; },
  bottle() { const g = new THREE.Group(); g.add(mesh(cyl(0.033, 0.035, 0.18, 12), M.pet, 0, 0.09, 0, false)); g.add(mesh(cyl(0.036, 0.036, 0.06, 12), M.petLabel, 0, 0.09, 0)); g.add(mesh(cyl(0.015, 0.015, 0.03, 8), M.plasticWhite, 0, 0.195, 0)); return g; },
  phone() { const g = new THREE.Group(); g.add(mesh(rbox(0.2, 0.06, 0.2, 0.01), M.phoneBody, 0, 0.03, 0)); const h = mesh(rbox(0.21, 0.04, 0.05, 0.015), M.phoneBody, 0, 0.075, -0.06); g.add(h); g.add(mesh(box(0.1, 0.005, 0.07), M.plasticGray, 0.02, 0.062, 0.04, false)); return g; },
  pctower() { const g = new THREE.Group(); g.add(mesh(rbox(0.19, 0.44, 0.46, 0.008), M.plasticBlack, 0, 0.22, 0)); g.add(mesh(box(0.004, 0.36, 0.38), M.darkMetal, 0.096, 0.22, 0, false)); const led = mesh(box(0.15, 0.006, 0.004), new THREE.MeshBasicMaterial({ color: 0x55c8ff }), 0, 0.42, 0.231, false); g.add(led); return g; },
  ochair() { return officeChair(M.fabricChair); },
  copier() {
    const g = new THREE.Group();
    g.add(mesh(rbox(0.66, 0.78, 0.6, 0.02), M.copier, 0, 0.39, 0));
    g.add(mesh(rbox(0.66, 0.3, 0.6, 0.02), M.copier, 0, 0.93, -0.02));
    g.add(mesh(box(0.6, 0.02, 0.5), M.copierDark, 0, 1.09, -0.02));
    g.add(mesh(rbox(0.22, 0.06, 0.14, 0.01), M.copierDark, 0.18, 1.0, 0.31));
    for (let k = 0; k < 3; k++) g.add(mesh(box(0.6, 0.006, 0.01), M.copierDark, 0, 0.16 + k * 0.2, 0.301, false));
    g.add(mesh(box(0.3, 0.04, 0.22), M.paper, -0.12, 0.8, 0.35));
    return g;
  },
  plant() {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.2, 0.16, 0.4, 18), M.potWhite, 0, 0.2, 0));
    g.add(mesh(cyl(0.18, 0.18, 0.02, 18), M.soil, 0, 0.39, 0, false));
    g.add(mesh(cyl(0.02, 0.025, 0.7, 6), M.wood, 0, 0.72, 0));
    const lg = G('leaf', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.09, 0.12, 0, 0.32); s.quadraticCurveTo(-0.09, 0.12, 0, 0); return new THREE.ShapeGeometry(s, 4); });
    const r = rnd(41);
    for (let i = 0; i < 26; i++) {
      const l = new THREE.Mesh(lg, M.leaf); const a = r() * Math.PI * 2, h = 0.55 + r() * 0.65;
      l.position.set(Math.cos(a) * 0.05, h, Math.sin(a) * 0.05); l.rotation.set(-0.9 - r() * 0.6, a, (r() - 0.5) * 0.5, 'YXZ'); l.castShadow = true; g.add(l);
    }
    return g;
  },
  water() {
    const g = new THREE.Group();
    g.add(mesh(rbox(0.32, 1.0, 0.34, 0.02), M.plasticWhite, 0, 0.5, 0));
    g.add(mesh(box(0.2, 0.18, 0.02), M.plasticGray, 0, 0.72, 0.17));
    g.add(mesh(cyl(0.01, 0.01, 0.04, 6), M.red, -0.05, 0.75, 0.19));
    g.add(mesh(cyl(0.01, 0.01, 0.04, 6), M.badgeBlue, 0.05, 0.75, 0.19));
    g.add(mesh(cyl(0.14, 0.14, 0.34, 16), M.waterBlue, 0, 1.17, 0, false));
    return g;
  },
  wboard() {
    const g = new THREE.Group();
    g.add(mesh(box(1.8, 1.1, 0.03), M.alu, 0, 1.3, 0));
    const b = mesh(G('wbp', () => new THREE.PlaneGeometry(1.74, 1.04)), M.wbBoard, 0, 1.3, 0.017, false); g.add(b);
    const b2 = b.clone(); b2.rotation.y = Math.PI; b2.position.z = -0.017; g.add(b2);
    for (const s of [-1, 1]) { g.add(mesh(box(0.04, 1.0, 0.04), M.alu, s * 0.86, 0.5, 0)); g.add(mesh(box(0.05, 0.03, 0.5), M.alu, s * 0.86, 0.04, 0)); }
    g.add(mesh(box(1.6, 0.03, 0.06), M.alu, 0, 0.74, 0.03));
    return g;
  },
  locker() {
    const g = new THREE.Group();
    g.add(mesh(rbox(0.9, 1.8, 0.5, 0.01), M.locker, 0, 0.9, 0));
    for (const s of [-1, 1]) { g.add(mesh(box(0.42, 1.72, 0.004), M.locker, s * 0.222, 0.9, 0.251, false)); g.add(mesh(box(0.02, 0.12, 0.02), M.darkMetal, s * 0.05, 0.95, 0.26, false)); for (let k = 0; k < 6; k++) g.add(mesh(box(0.3, 0.008, 0.003), M.darkMetal, s * 0.222, 1.55 + k * 0.03, 0.254, false)); }
    return g;
  },
  extinguisher() { const g = new THREE.Group(); g.add(mesh(cyl(0.08, 0.08, 0.42, 14), M.extRed, 0, 0.21, 0)); g.add(mesh(sph(0.08), M.extRed, 0, 0.42, 0)); g.add(mesh(box(0.06, 0.06, 0.05), M.darkMetal, 0, 0.5, 0)); const h = mesh(cyl(0.012, 0.012, 0.35, 6), M.plasticBlack, 0.08, 0.32, 0); h.rotation.z = 0.2; g.add(h); return g; },
  trash() { const g = new THREE.Group(); g.add(mesh(cyl(0.15, 0.12, 0.32, 16, true), M.plasticGray, 0, 0.16, 0)); const p = mesh(sph(0.06, 6), M.paper, 0.02, 0.3, 0.02); g.add(p); return g; },
  box() { const g = new THREE.Group(); g.add(mesh(box(0.5, 0.4, 0.4), M.cardboard, 0, 0.21, 0)); return g; },
  crate() { const g = new THREE.Group(); g.add(mesh(rbox(0.62, 0.44, 0.44, 0.02), M.crate, 0, 0.22, 0)); g.add(mesh(box(0.63, 0.06, 0.45), M.hazard, 0, 0.36, 0, false)); return g; },
  beam() {
    const g = new THREE.Group();
    g.add(mesh(box(15.2, 0.18, 0.3), M.duct, 0, 1.31, 0));
    g.add(mesh(box(15.2, 0.05, 0.31), M.hazard, 0, 1.24, 0, false));
    for (let k = -7; k <= 7; k++) g.add(mesh(box(0.02, 0.2, 0.32), M.darkMetal, k, 1.31, 0, false));
    return g;
  },
  stand() { const g = new THREE.Group(); g.add(mesh(box(0.12, 1.24, 0.6), M.hazard, 0, 0.62, 0)); return g; },
  sign() {
    const g = new THREE.Group();
    g.add(mesh(box(0.6, 1.1, 0.04), M.signBoard, 0, 0.6, 0));
    g.add(mesh(box(0.5, 0.04, 0.4), M.plasticGray, 0, 0.02, 0));
    return g;
  },
  partition() {
    const g = new THREE.Group();
    g.add(mesh(box(1.96, 1.3, 0.05), M.partition, 0, 0.7, 0));
    g.add(mesh(box(1.98, 0.04, 0.06), M.alu, 0, 1.36, 0));
    for (const s of [-1, 1]) { g.add(mesh(box(0.04, 1.32, 0.06), M.alu, s * 0.98, 0.7, 0)); g.add(mesh(box(0.06, 0.04, 0.44), M.alu, s * 0.85, 0.02, 0)); }
    return g;
  },
  mtable() {
    const g = new THREE.Group();
    g.add(mesh(rbox(1.5, 0.05, 4.8, 0.02), M.wood, 0, 0.73, 0));
    for (const s of [-1, 1]) g.add(mesh(box(1.2, 0.68, 0.08), M.darkMetal, 0, 0.35, s * 1.9));
    for (let k = 0; k < 4; k++) { const p = mesh(box(0.21, 0.01, 0.297), M.paper, (k % 2 ? 0.4 : -0.4), 0.76, -1.5 + k); p.rotation.y = k; g.add(p); }
    return g;
  },
  // 社長室: 木の腰板＋白い壁、赤い絨毯
  rwallF() { return bossWall(5.0, 0.2); },
  rwallS() { return bossWall(0.2, 11.2); },
  rwallB() { const g = bossWall(16, 0.2); const pic = mesh(box(1.4, 0.9, 0.04), M.gold, 0, 1.75, -0.12, false); g.add(pic); const cv = mesh(box(1.26, 0.76, 0.02), M.wbBoard, 0, 1.75, -0.14, false); cv.material = bossMat('portrait', 0x3a4f3a); g.add(cv); return g; },
  rlintel() { const g = new THREE.Group(); g.add(mesh(box(6.4, 0.5, 0.2), bossMat('panel', 0x6b4a2e), 0, 2.55, 0)); return g; },
  rug() {
    const g = new THREE.Group();
    const r = mesh(box(4.6, 0.006, 7.2), bossMat('rug', 0x8e1f24), 0, 0.003, 0, false); g.add(r);
    const b = mesh(box(4.9, 0.004, 7.5), bossMat('rugEdge', 0xc9a227), 0, 0.002, 0, false); g.add(b);
    return g;
  },
  edesk() {
    const g = new THREE.Group();
    g.add(mesh(rbox(2.0, 0.06, 1.0, 0.02), M.wood, 0, 0.75, 0));
    g.add(mesh(box(2.0, 0.72, 0.05), M.wood, 0, 0.37, 0.46));
    for (const s of [-1, 1]) g.add(mesh(box(0.05, 0.72, 0.96), M.wood, s * 0.97, 0.37, 0));
    g.add(mesh(box(0.3, 0.06, 0.06), M.gold, 0.6, 0.81, 0.3));
    return g;
  },
};

// 事務椅子（主人公の椅子もこれ。5本脚・キャスター・ガス柱・座面・背もたれ・肘掛け・レバー）
export function officeChair(fabric, o = {}) {
  const g = new THREE.Group();
  const star = new THREE.Group(); star.name = 'star'; g.add(star);
  const casters = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const leg = mesh(box(0.05, 0.035, 0.3), M.chrome, Math.sin(a) * 0.15, 0.09, Math.cos(a) * 0.15); leg.rotation.y = a; leg.rotation.x = 0.08; star.add(leg);
    const cw = new THREE.Group(); cw.position.set(Math.sin(a) * 0.29, 0.045, Math.cos(a) * 0.29); star.add(cw);
    cw.add(mesh(box(0.03, 0.05, 0.04), M.plasticBlack, 0, 0.03, -0.015));
    const wheel = new THREE.Group(); wheel.position.set(0, 0, 0.02); cw.add(wheel);
    for (const s of [-1, 1]) { const w = mesh(cyl(0.03, 0.03, 0.018, 12), M.wheel, s * 0.012, 0, 0); w.rotation.z = Math.PI / 2; wheel.add(w); }
    casters.push({ swivel: cw, wheel });
  }
  g.userData.casters = casters;
  g.add(mesh(cyl(0.025, 0.025, 0.28, 10), M.chrome, 0, 0.24, 0));
  g.add(mesh(cyl(0.035, 0.035, 0.12, 10), M.plasticBlack, 0, 0.16, 0));
  const top = new THREE.Group(); top.name = 'top'; g.add(top);
  top.add(mesh(box(0.22, 0.04, 0.22), M.plasticBlack, 0, 0.4, 0));
  const lever = mesh(box(0.14, 0.012, 0.02), M.plasticBlack, 0.12, 0.39, 0.06); lever.rotation.y = -0.4; top.add(lever);
  top.add(mesh(rbox(0.5, 0.09, 0.48, 0.035), fabric, 0, 0.47, 0.01));
  top.add(mesh(box(0.06, 0.32, 0.03), M.plasticBlack, 0, 0.6, -0.25));
  const back = mesh(rbox(0.46, 0.56, 0.07, 0.03), o.mesh ? M.mesh : fabric, 0, 0.88, -0.28); back.rotation.x = -0.1; top.add(back);
  for (const s of [-1, 1]) {
    top.add(mesh(box(0.03, 0.2, 0.04), M.plasticBlack, s * 0.25, 0.6, -0.02));
    top.add(mesh(rbox(0.07, 0.03, 0.26, 0.012), M.plasticBlack, s * 0.25, 0.71, 0.02));
  }
  return g;
}

const BM = {};
function bossMat(k, c) { return BM[k] || (BM[k] = new THREE.MeshStandardMaterial({ color: c, roughness: k === 'rug' ? 0.95 : 0.55 })); }
// 社長室の壁（幅 w・奥行 d・高さ 2.8）。下 1m は木の腰板
function bossWall(w, d) {
  const g = new THREE.Group();
  g.add(mesh(box(w, 1.8, d), M.wall, 0, 1.9, 0));
  g.add(mesh(box(w + 0.02, 1.0, d + 0.02), bossMat('panel', 0x6b4a2e), 0, 0.5, 0));
  g.add(mesh(box(w + 0.03, 0.05, d + 0.03), bossMat('trim', 0x3d2a1a), 0, 1.02, 0, false));
  return g;
}
export function buildProp(kind) {
  const f = BUILD[kind];
  return f ? f() : new THREE.Group();
}

// 窓の外の街（昼の都会）
export function cityTexture() {
  return canvasTex(2048, 512, (x, w, h) => {
    const sky = x.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#7fa6cf'); sky.addColorStop(0.6, '#c9d8e6'); sky.addColorStop(1, '#e8ece9');
    x.fillStyle = sky; x.fillRect(0, 0, w, h);
    const r = rnd(77);
    for (let layer = 0; layer < 3; layer++) {
      const tone = [190, 150, 110][layer], top = [0.45, 0.3, 0.18][layer];
      let px = 0;
      while (px < w) {
        const bw = 40 + r() * 120, bh = h * (top + r() * (0.55 - top * 0.6)) * (layer === 2 ? 1.1 : 1);
        const c = tone + (r() - 0.5) * 30;
        x.fillStyle = `rgb(${c - 8},${c},${c + 10})`; x.fillRect(px, h - bh, bw, bh);
        // 窓
        x.fillStyle = `rgba(${220 - layer * 30},${230 - layer * 25},${240},${0.25 + layer * 0.12})`;
        for (let wy = h - bh + 8; wy < h - 6; wy += 10 + layer * 3) for (let wx = px + 5; wx < px + bw - 6; wx += 8 + layer * 2) if (r() > 0.15) x.fillRect(wx, wy, 4 + layer, 5 + layer);
        px += bw + r() * 12;
      }
    }
    const haze = x.createLinearGradient(0, h * 0.4, 0, h); haze.addColorStop(0, 'rgba(230,236,240,0)'); haze.addColorStop(1, 'rgba(230,236,240,.35)'); x.fillStyle = haze; x.fillRect(0, 0, w, h);
  });
}
