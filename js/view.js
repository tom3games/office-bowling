// 画面: core の状態を読んで描くだけ（物理の結果は書き換えない）
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { PARTS, NPART, S } from './skel.js';
import { CHUNK, HALF_W, LINE_Z, ROOM_HW } from './course.js?v=4';
import { initMaterials, buildProp, officeChair, cityTexture } from './models.js?v=2';

const CEIL = 2.8;
const DRIVE = [ // 部位 → その部位で動かす骨（休みの姿勢の世界行列からのずれを保つ）
  ['pelvis', 0], ['spine_02', 1], ['head', 2], ['upperarm_l', 3], ['lowerarm_l', 4], ['upperarm_r', 5], ['lowerarm_r', 6],
  ['thigh_l', 7], ['calf_l', 8], ['thigh_r', 9], ['calf_r', 10],
];

export function createView(canvas, game, assets, opt = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const touch = matchMedia('(pointer: coarse)').matches;
  let pr = Math.min(devicePixelRatio || 1, touch ? 1.5 : 1.75);
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe4e8);
  scene.fog = new THREE.Fog(0xdfe3e6, 34, 88);
  const M = initMaterials(renderer);
  // 反射の元（部屋の光）
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene(), 0.04).texture; scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(60, 1, 0.08, 110);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6a6a70, 1.25); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3e0, 1.6); // 窓（+x）からの光
  sun.castShadow = true; const sz = touch ? 1024 : 2048; sun.shadow.mapSize.set(sz, sz);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xdbe6ff, 0.35); fill.position.set(-4, 6, -3); scene.add(fill);

  // ---------- オフィスの建物（区画ごと） ----------
  const cityTex = cityTexture();
  const cityMat = new THREE.MeshBasicMaterial({ map: cityTex, fog: false });
  const chunkMeshes = new Map();
  const floorGeo = new THREE.PlaneGeometry(HALF_W * 2, CHUNK); floorGeo.rotateX(-Math.PI / 2);
  const ceilGeo = new THREE.PlaneGeometry(HALF_W * 2, CHUNK); ceilGeo.rotateX(Math.PI / 2);
  const wallGeo = new THREE.PlaneGeometry(CHUNK, CEIL);
  const panelGeo = new THREE.BoxGeometry(0.6, 0.03, 1.2);
  const ventGeo = new THREE.BoxGeometry(0.6, 0.02, 0.6);
  function buildChunkShell(i, base) {
    const g = new THREE.Group(); g.position.z = base + CHUNK / 2;
    const f = new THREE.Mesh(floorGeo, M.carpet); f.receiveShadow = true; g.add(f);
    // タイルの柄を区画ごとにずらさない（リピートの位置を世界でそろえる）
    const c = new THREE.Mesh(ceilGeo, M.ceiling); c.position.y = CEIL; g.add(c);
    // 天井の照明（蛍光灯パネル）と空調の吹き出し口
    for (let z = -CHUNK / 2 + 1.2; z < CHUNK / 2; z += 2.4) for (const x of [-5.4, -1.8, 1.8, 5.4]) {
      const p = new THREE.Mesh(panelGeo, M.lightPanel); p.position.set(x, CEIL - 0.015, z); g.add(p);
    }
    for (let z = -CHUNK / 2 + 2.4; z < CHUNK / 2; z += 4.8) { const v = new THREE.Mesh(ventGeo, M.vent); v.position.set(0, CEIL - 0.01, z); g.add(v); }
    // 内側の壁（x=-8）
    const w = new THREE.Mesh(wallGeo, M.wall); w.rotation.y = Math.PI / 2; w.position.set(-HALF_W, CEIL / 2, 0); w.receiveShadow = true; g.add(w);
    const bb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, CHUNK), M.base); bb.position.set(-HALF_W + 0.01, 0.05, 0); g.add(bb);
    // 壁掛け時計
    if (i % 2 === 0) { const ck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 24), M.clockFace); ck.rotation.z = Math.PI / 2; ck.rotation.x = Math.PI / 2; ck.position.set(-HALF_W + 0.03, 2.1, -4); ck.rotateY(0); g.add(ck); const face = ck; face.rotation.set(0, Math.PI / 2, 0); face.rotateX(Math.PI / 2); }
    // 窓側（x=+8）: ガラスのカーテンウォールと外の街
    const mull = new THREE.BoxGeometry(0.06, CEIL, 0.06);
    for (let z = -CHUNK / 2; z < CHUNK / 2; z += 1.5) { const m = new THREE.Mesh(mull, M.windowFrame); m.position.set(HALF_W, CEIL / 2, z); g.add(m); }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, CHUNK), M.wall); sill.position.set(HALF_W - 0.1, 0.25, 0); g.add(sill);
    const tr = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, CHUNK), M.windowFrame); tr.position.set(HALF_W, 0.5, 0); g.add(tr);
    const city = new THREE.Mesh(new THREE.PlaneGeometry(CHUNK * 1.6, 14), cityMat); city.rotation.y = -Math.PI / 2; city.position.set(HALF_W + 26, 1.5, 0);
    cityTex.wrapS = THREE.RepeatWrapping; g.add(city);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(CHUNK, CEIL - 0.5), M.glass); gl.rotation.y = -Math.PI / 2; gl.position.set(HALF_W + 0.02, 0.5 + (CEIL - 0.5) / 2, 0); g.add(gl);
    // 柱（12m おき）
    for (const z of [-CHUNK / 2 + 6, 6]) for (const x of [-HALF_W + 0.35, HALF_W - 0.35]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, CEIL, 0.7), M.pillar); p.position.set(x, CEIL / 2, z); p.castShadow = true; p.receiveShadow = true; g.add(p); }
    scene.add(g); chunkMeshes.set(i, g);
  }

  // ---------- 人の絵 ----------
  const restInfo = new Map(); // model名 → {offsets: Matrix4[], boneNames}
  function prepModel(name) {
    const src = assets.models[name];
    src.scene.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const m = o.material;
        if (m) { const hairy = /eyebrow|short|hair|eyelash/i.test(m.name); m.transparent = hairy; m.alphaTest = hairy ? 0.4 : 0; m.depthWrite = true; if (!hairy) m.transparent = false; if (/low-poly/.test(m.name)) { m.transparent = false; } }
      }
    });
  }
  function personMaterialVariant(root, role, model, idx) {
    // スーツの色で役職が分かるように（部長は茶、社長は銀、社員は紺・灰・黒）
    // 社員の3人に1人は上着を脱いだワイシャツ姿
    const shirt = role === 'staff' && idx % 3 === 0;
    const tint = role === 'shacho' ? 0xffffff : role === 'bucho' ? 0xe0b48c : shirt ? 0xffffff : [0xb8c8f0, 0xe2e2e2, 0x9a9ca4, 0xc4d0e8][idx % 4];
    root.traverse(o => {
      if (o.isMesh && /suit/i.test(o.material.name)) {
        const k = `${role}-${tint}-${model}-${shirt}`;
        if (!assets.matCache[k]) {
          const m = o.material.clone();
          if ((role === 'hero' || shirt) && assets.heroSuitTex) { m.map = assets.heroSuitTex; m.color.set(0xffffff); }
          else if (role === 'shacho') { m.color.set(0xdedede); }
          else m.color.set(tint);
          assets.matCache[k] = m;
        }
        o.material = assets.matCache[k];
      }
      if (o.isMesh && /shoe/i.test(o.material.name) && role === 'hero') {
        const k = 'shoe-hero'; if (!assets.matCache[k]) { const m = o.material.clone(); m.color.set(0x2a2522); m.roughness = 0.35; assets.matCache[k] = m; } o.material = assets.matCache[k];
      }
      if (o.isMesh && /short01|short02|short04/i.test(o.material.name) && role === 'shacho') {
        const k = 'hair-shacho'; if (!assets.matCache[k]) { const m = o.material.clone(); m.color.set(0xd8d8d8); assets.matCache[k] = m; } o.material = assets.matCache[k];
      }
    });
  }
  function makePerson(e) {
    const model = e.role === 'hero' ? 'hero' : (e.role === 'bucho' || e.role === 'shacho') ? 'boss' : 'staff';
    const src = assets.models[model];
    const root = skClone(src.scene);
    root.scale.setScalar(S);
    personMaterialVariant(root, e.role, model, e.id);
    const bones = {}; root.traverse(o => { if (o.isBone) bones[o.name] = o; });
    if (!restInfo.has(model)) {
      root.position.set(0, 0, 0); root.quaternion.identity(); root.updateMatrixWorld(true);
      const off = DRIVE.map(([bn, pi]) => { const c = PARTS[pi].c; return new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z).multiply(bones[bn].matrixWorld); });
      restInfo.set(model, off);
    }
    // 小物: 社員証（社長は金）、主人公はネクタイの帯
    const card = new THREE.Group();
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.006, 4, 16, Math.PI), e.role === 'shacho' ? M.gold : M.badgeBlue); strap.rotation.z = Math.PI; strap.position.y = 0.02; card.add(strap);
    const cm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 0.004), e.role === 'shacho' ? M.gold : M.cardWhite); cm.position.set(0, -0.1, 0.01); card.add(cm);
    scene.add(card);
    let tie = null, belt = null;
    if (e.role === 'hero') {
      belt = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.016, 6, 24), M.belt); belt.rotation.x = Math.PI / 2; belt.scale.set(1.05, 0.82, 1);
      const bk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.012), M.chrome); bk.position.set(0, 0.135, 0); bk.rotation.x = -Math.PI / 2; belt.add(bk);
      const bg = new THREE.Group(); bg.add(belt); belt = bg; scene.add(belt);
      const tg = new THREE.PlaneGeometry(0.07, 0.42, 1, 6); tg.translate(0, -0.21, 0);
      tie = new THREE.Mesh(tg, M.navy); tie.castShadow = true; scene.add(tie);
      tie.userData.base = tg.attributes.position.array.slice();
    }
    scene.add(root);
    return { root, bones, model, card, tie, belt, sway: 0 };
  }
  const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
  function posePerson(v, parts, extra = {}) {
    const off = restInfo.get(v.model);
    for (let k = 0; k < DRIVE.length; k++) {
      const [bn, pi] = DRIVE[k], b = v.bones[bn], o = parts[pi];
      _w.compose(o.p, o.q, _s).multiply(off[k]);
      b.parent.updateWorldMatrix(true, false);
      _inv.copy(b.parent.matrixWorld).invert();
      _m.multiplyMatrices(_inv, _w);
      _m.decompose(b.position, b.quaternion, b.scale);
      b.updateMatrixWorld(true);
    }
    if (v.belt) { const pv = parts[0]; _p.set(0, 0.075 * S, 0.01).applyQuaternion(pv.q).add(pv.p); v.belt.position.copy(_p); v.belt.quaternion.copy(pv.q); }
    // 社員証: 胸の前
    const ch = parts[1];
    _p.set(0, 0.1 * S, 0.15 * S).applyQuaternion(ch.q).add(ch.p);
    v.card.position.copy(_p); v.card.quaternion.copy(ch.q);
    v.card.rotateX(Math.min(0.9, extra.wind || 0) * 0.8);
    if (v.tie) {
      _p.set(0, 0.17 * S, 0.14 * S).applyQuaternion(ch.q).add(ch.p);
      v.tie.position.copy(_p); v.tie.quaternion.copy(ch.q);
      // 風でネクタイが後ろへなびく（先ほど強く・ゆらぐ）
      const pos = v.tie.geometry.attributes.position, b0 = v.tie.userData.base, w = Math.min(1, (extra.wind || 0));
      for (let i = 0; i < pos.count; i++) {
        const y = b0[i * 3 + 1], f = -y / 0.42;
        const flap = Math.sin(extra.t * 18 + f * 5) * 0.03 * w * f;
        pos.setXYZ(i, b0[i * 3] + flap, y * (1 - w * f * 0.45), b0[i * 3 + 2] + (w * f * f * 0.38));
      }
      pos.needsUpdate = true;
      v.tie.rotation.x += 0; // 向きは胸に合わせる
    }
  }

  // ---------- 物の絵 ----------
  const views = new Map();
  let heroChair = null;
  function addEnt(e) {
    if (e.kind === 'person' || e.kind === 'hero') { views.set(e.id, { type: 'person', ...makePerson(e) }); return; }
    if (e.kind === 'chair') return;
    if (e.kind === 'glass') {
      const g = new THREE.Group();
      const pane = new THREE.Mesh(new THREE.BoxGeometry(e.hx * 2, e.hy * 2, e.hz * 2), M.glass); g.add(pane);
      const frameT = new THREE.Mesh(new THREE.BoxGeometry(e.hx * 2 + 0.04, 0.05, e.hz * 2 + 0.04), M.windowFrame); frameT.position.y = e.hy; g.add(frameT);
      const frameB = frameT.clone(); frameB.position.y = -e.hy; g.add(frameB);
      g.position.copy(e.p0); scene.add(g);
      views.set(e.id, { type: 'glass', root: g, pane });
      return;
    }
    const g = buildProp(e.kind);
    if (e.kind === 'sign') addSignFace(g, e.text);
    if (e.kind === 'rlintel') addPlate(g);
    scene.add(g);
    views.set(e.id, { type: 'prop', root: g, screen: g.getObjectByName('screen') });
    syncProp(e, views.get(e.id));
  }
  function addSignFace(g, text) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 220; const x = c.getContext('2d');
    x.fillStyle = '#f5f5f0'; x.fillRect(0, 0, 128, 220);
    x.fillStyle = '#f2c200'; x.beginPath(); x.moveTo(64, 14); x.lineTo(120, 108); x.lineTo(8, 108); x.closePath(); x.fill();
    x.strokeStyle = '#1a1a1a'; x.lineWidth = 6; x.stroke();
    x.fillStyle = '#1a1a1a'; x.lineWidth = 8; x.lineCap = 'round';
    if (text === 'jump') { x.beginPath(); x.moveTo(64, 96); x.lineTo(64, 44); x.moveTo(44, 64); x.lineTo(64, 44); x.lineTo(84, 64); x.stroke(); x.fillRect(30, 150, 68, 26); }
    else { x.beginPath(); x.moveTo(64, 44); x.lineTo(64, 96); x.moveTo(44, 76); x.lineTo(64, 96); x.lineTo(84, 76); x.stroke(); x.fillRect(14, 140, 100, 14); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.96), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
    f.position.set(0, 0.6, 0.021); g.add(f);
  }
  // 社長室の入口の札（金の文字）
  function addPlate(g) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#2a1c10'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#c9a227'; x.lineWidth = 6; x.strokeRect(8, 8, 496, 112);
    x.fillStyle = '#e8c860'; x.font = '900 72px "Hiragino Mincho ProN","Yu Mincho",serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText((assets.labels && assets.labels.room) || '社長室', 256, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.2 }));
    f.position.set(0, 2.55, -0.105); f.rotation.y = Math.PI; g.add(f);
  }
  function syncProp(e, v) {
    if (!e.body) return;
    const t = e.body.translation(), r = e.body.rotation();
    v.root.position.set(t.x, t.y, t.z); v.root.quaternion.set(r.x, r.y, r.z, r.w);
  }
  function removeEnt(e) {
    const v = views.get(e.id); if (!v) return;
    scene.remove(v.root); if (v.card) scene.remove(v.card); if (v.tie) scene.remove(v.tie); if (v.belt) scene.remove(v.belt);
    views.delete(e.id);
  }

  // 主人公の椅子
  heroChair = officeChair(M.mesh, { mesh: true });
  heroChair.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(heroChair);
  const casterState = { yaw: 0, roll: 0 };

  // ---------- 粒（紙・ガラス・コーヒー・ほこり） ----------
  const fx = createParticles(scene, M);

  // ---------- 予測の線（発射前） ----------
  const aimLine = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85, depthWrite: false }));
  aimLine.rotation.x = -Math.PI / 2; aimLine.position.y = 0.02; scene.add(aimLine);
  const aimHead = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 3), aimLine.material); aimHead.rotation.x = Math.PI / 2; scene.add(aimHead);

  // ---------- 社長の机の前の線と、止まった所からの距離の線 ----------
  const tapeC = document.createElement('canvas'); tapeC.width = 64; tapeC.height = 8; { const x = tapeC.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f2c200' : '#1d2430'; x.fillRect(i * 8, 0, 8, 8); } }
  const tapeT = new THREE.CanvasTexture(tapeC); tapeT.wrapS = THREE.RepeatWrapping; tapeT.repeat.set(ROOM_HW * 2 / 0.5, 1); tapeT.colorSpace = THREE.SRGBColorSpace;
  const stopLine = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HW * 2, 0.08), new THREE.MeshBasicMaterial({ map: tapeT })); stopLine.rotation.x = -Math.PI / 2; stopLine.position.set(0, 0.012, LINE_Z - 0.04); scene.add(stopLine);
  const measure = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 1), new THREE.MeshBasicMaterial({ color: 0xe0362f })); measure.rotation.x = -Math.PI / 2; measure.visible = false; scene.add(measure);

  // ---------- カメラ ----------
  const cam = { pos: new THREE.Vector3(0, 2.4, -4.6), look: new THREE.Vector3(0, 0.9, 6), fov: 60, shake: 0, mode: 'aim', endT: 0, heading: 0 };
  camera.position.copy(cam.pos);

  let lastT = 0;
  const api = { renderer, scene, camera, fx, views };
  api.onEvent = (ev) => {
    switch (ev.t) {
      case 'chunk': buildChunkShell(ev.i, ev.base); break;
      case 'unchunk': { const g = chunkMeshes.get(ev.i); if (g) { scene.remove(g); chunkMeshes.delete(ev.i); } break; }
      case 'spawn': addEnt(ev.e); break;
      case 'despawn': removeEnt(ev.e); break;
      case 'glass': { const v = views.get(ev.e.id); if (v) { scene.remove(v.root); views.delete(ev.e.id); } fx.burst('glass', ev.pos, 70, 3.5, ev.e); cam.shake = Math.max(cam.shake, 0.35); break; }
      case 'crack': { const v = views.get(ev.e.id); if (v) v.pane.material = M.glassCrack; break; }
      case 'break': {
        const v = views.get(ev.e.id);
        if (v && v.screen) v.screen.material = M.screenOff;
        if (ev.e.kind === 'desk' || ev.e.kind === 'copier' || ev.e.kind === 'mtable' || ev.e.kind === 'edesk') fx.burst('paper', ev.pos, ev.e.kind === 'copier' ? 40 : 22, 2.2);
        if (ev.e.kind === 'water') fx.burst('water', ev.pos.clone().setY(1.0), 60, 2.5);
        if (ev.e.kind === 'plant') fx.burst('soil', ev.pos.clone().setY(0.4), 20, 1.4);
        break;
      }
      case 'spill': fx.burst('coffee', ev.pos, 26, 1.2); break;
      case 'topple': cam.shake = Math.max(cam.shake, Math.min(0.25, ev.speed * 0.02)); fx.burst('dust', ev.pos.clone().setY(0.2), 6, 0.6); break;
      case 'strike': cam.shake = 0.5; break;
      case 'eject': cam.shake = 0.3; break;
      case 'hit': cam.shake = Math.max(cam.shake, Math.min(0.45, 0.08 + ev.dv * 0.09)); if (ev.pos) fx.burst(ev.e.kind === 'box' ? 'paper' : 'dust', ev.pos.clone().setY(0.4), 6 + Math.round(ev.dv * 4), 1.2); break;
      case 'crash': cam.shake = 0.8; fx.burst('paper', new THREE.Vector3(0, 0.95, LINE_Z + 0.5), 14, 2.2); break;
      case 'bump': if (ev.speed > 3) cam.shake = Math.max(cam.shake, Math.min(0.3, ev.speed * 0.015)); if (ev.e && (ev.e.kind === 'desk')) fx.burst('paper', ev.e.body ? vecOf(ev.e.body.translation()).setY(0.9) : null, 8, 1.6); break;
    }
  };

  api.render = (dtReal, simDt) => {
    const t = game.t;
    // 物
    for (const e of game.ents.values()) {
      const v = views.get(e.id); if (!v) continue;
      if (v.type === 'prop') { if (e.body && !e.body.isSleeping()) syncProp(e, v); }
      else if (v.type === 'person') {
        const near = Math.abs(e.parts[0].p.z - camera.position.z) < 60;
        v.root.visible = near; v.card.visible = near; if (v.tie) v.tie.visible = near;
        if (!near) continue;
        posePerson(v, e.parts, e.kind === 'hero' ? { wind: game.ejected ? game.speed() / 14 : game.chairSpeed() / 14, t } : { wind: 0, t });
      }
    }
    // 主人公の椅子
    const cb = game.chair.body, ct = cb.translation(), cr = cb.rotation(), lv = cb.linvel();
    heroChair.position.set(ct.x, ct.y, ct.z); heroChair.quaternion.set(cr.x, cr.y, cr.z, cr.w);
    const hs = Math.hypot(lv.x, lv.z);
    // キャスター: 進む向きへ首を振り、速さで回る
    if (hs > 0.2) {
      const yawWorld = Math.atan2(lv.x, lv.z);
      const chairYaw = new THREE.Euler().setFromQuaternion(heroChair.quaternion, 'YXZ').y;
      let rel = yawWorld - chairYaw; while (rel > Math.PI) rel -= 2 * Math.PI; while (rel < -Math.PI) rel += 2 * Math.PI;
      casterState.yaw += (rel - casterState.yaw) * Math.min(1, dtReal * 10);
    }
    casterState.roll += hs * simDt / 0.03;
    for (const c of heroChair.userData.casters) { c.swivel.rotation.y = casterState.yaw - heroChair.getObjectByName('star').rotation.y; c.wheel.rotation.x = casterState.roll; }
    // 座面の回転（体重移動で少し）
    heroChair.getObjectByName('top').rotation.y = -game.lean * 0.15;
    // 発射前の矢印
    const aiming = game.phase === 'aim' && game.aimPower > 0.05;
    aimLine.visible = aimHead.visible = aiming;
    if (aiming) {
      const a = game.aimDx * 18 * Math.PI / 180, L = 1.5 + game.aimPower * 5;
      aimLine.scale.y = L; aimLine.position.set(Math.sin(a) * (0.6 + L / 2), 0.03, Math.cos(a) * (0.6 + L / 2)); aimLine.rotation.z = -a;
      aimHead.position.set(Math.sin(a) * (0.7 + L), 0.06, Math.cos(a) * (0.7 + L)); aimHead.rotation.set(Math.PI / 2, 0, -a);
      aimLine.material.color.setHSL(0.13 - game.aimPower * 0.13, 0.9, 0.55);
    }
    // ブレーキ中は足元から煙
    if (game.braking && game.chairSpeed() > 0.3 && Math.random() < 0.5) { const fq = heroChair.quaternion; fx.burst('dust', new THREE.Vector3(0, 0.05, 0.62).applyQuaternion(fq).add(heroChair.position), 2, 0.5); }
    // 止まったら、足の先から机の前の線まで赤い線
    const showM = game.gap != null && game.phase !== 'run' && game.gap < 12;
    measure.visible = showM;
    if (showM) { const fz = game.frontZ(), L = Math.max(0.01, LINE_Z - fz); measure.scale.y = L; measure.position.set(ct.x, 0.015, fz + L / 2); }
    fx.update(simDt, camera.position);
    updateCamera(dtReal);
    // 影は主人公の周りだけ
    const f = game.focus();
    sun.target.position.set(f.x, 0, f.z + 4); sun.position.set(f.x + 9, 14, f.z + 1);
    sun.target.updateMatrixWorld();
    renderer.render(scene, camera);
  };

  function updateCamera(dt) {
    if (api.camHold) { camera.position.copy(api.camHold.pos); camera.fov = api.camHold.fov || 50; camera.updateProjectionMatrix(); camera.lookAt(api.camHold.look); return; }
    const f = game.focus();
    const lv = game.ejected && game.heroEnt.bodies ? game.heroEnt.bodies[0].linvel() : game.chair.body.linvel();
    const sp = Math.hypot(lv.x, lv.z);
    if (sp > 1.5) { const h = Math.atan2(lv.x, lv.z); let d = h - cam.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; cam.heading += d * Math.min(1, dt * 2.2); }
    if (game.phase === 'aim') cam.heading = game.aimDx * 18 * Math.PI / 180 * 0.5;
    const hx = Math.sin(cam.heading), hz = Math.cos(cam.heading);
    let back = 4.6, up = 2.35, ahead = 7, fov = 60 + Math.min(14, sp * 0.55);
    let want, look;
    const ended = game.phase === 'done' || game.phase === 'settle' || game.phase === 'crash';
    if (ended && game.endReason !== 'crash' && game.phase !== 'crash' && LINE_Z - f.z < 14) {
      // 止まった: 横から、主人公と社長の机の間が見えるように
      // 止まった: 斜め後ろの上から、主人公・距離の線・社長が一度に入るように
      const span = Math.max(0.3, LINE_Z - f.z), sx = f.x > 0.3 ? -1 : 1;
      // 結果の紙が下に重なるので、見せたい物は画面の上半分に来るよう下を向けて撮る
      const past = f.z > LINE_Z - 0.3 ? 1 : 0; // 線を越えて机の横で止まった時は引いて撮る
      want = new THREE.Vector3(f.x + sx * (1.2 + span * 0.25 + past * 1.0), 2.6 + past * 1.0, f.z - 2.2 - span * 0.35 - past * 2.6);
      look = new THREE.Vector3(f.x * 0.4, -1.1, (f.z + LINE_Z) / 2 - 0.6); fov = 62;
    } else if (ended && (game.endReason === 'crash' || game.phase === 'crash')) {
      // 激突: 斜め後ろの高い所から机と社長
      const bz = Math.max(f.z, LINE_Z - 1);
      want = new THREE.Vector3(f.x * 0.5 - 2.0, 2.55, bz - 4.8); look = new THREE.Vector3(0, 0.7, bz + 1.2); fov = 58;
    } else {
      want = new THREE.Vector3(f.x - hx * back, Math.min(CEIL - 0.25, up), f.z - hz * back);
      look = new THREE.Vector3(f.x + hx * ahead, 0.7, f.z + hz * ahead);
    }
    want.x = Math.max(-HALF_W + 0.4, Math.min(HALF_W - 0.4, want.x));
    const k = Math.min(1, dt * (game.phase === 'aim' ? 6 : ended ? 2.2 : 5));
    cam.pos.lerp(want, k); cam.look.lerp(look, Math.min(1, dt * 7));
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
    camera.fov = cam.fov; camera.updateProjectionMatrix();
    camera.position.copy(cam.pos);
    if (cam.shake > 0) { const s = cam.shake * 0.12; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; cam.shake = Math.max(0, cam.shake - dt * 1.6); }
    camera.lookAt(cam.look);
  }
  api.resize = (w, h) => { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  api.setPixelRatio = (p) => { pr = p; renderer.setPixelRatio(p); };
  api.pixelRatio = () => pr;
  api.reset = () => {
    for (const [id, v] of views) { scene.remove(v.root); if (v.card) scene.remove(v.card); if (v.tie) scene.remove(v.tie); if (v.belt) scene.remove(v.belt); }
    views.clear();
    for (const g of chunkMeshes.values()) scene.remove(g);
    chunkMeshes.clear(); fx.clear();
    cam.pos.set(0, 2.4, -4.6); cam.look.set(0, 0.9, 6); cam.heading = 0; cam.shake = 0;
  };
  api.bindGame = (g) => { api.reset(); game = g; addEnt(game.heroEnt); };
  for (const k of ['hero', 'staff', 'boss']) prepModel(k);
  addEnt(game.heroEnt);
  api.screenOf = (v3) => { const p = v3.clone().project(camera); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, z: p.z }; };
  return api;
}
const vecOf = o => new THREE.Vector3(o.x, o.y, o.z);

function envScene() {
  const sc = new THREE.Scene();
  const geo = new THREE.BoxGeometry();
  const room = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x8c8e90, side: THREE.BackSide })); room.scale.set(20, 6, 30); room.position.y = 2; sc.add(room);
  const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let z = -12; z <= 12; z += 4) for (const x of [-4, 0, 4]) { const l = new THREE.Mesh(geo, lm); l.scale.set(1, 0.05, 2); l.position.set(x, 4.9, z); sc.add(l); }
  const win = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xd8e8ff })); win.scale.set(0.1, 4, 28); win.position.set(9.9, 2.5, 0); sc.add(win);
  return sc;
}

// 粒: 種類ごとに1つの InstancedMesh
function createParticles(scene, M) {
  const types = {
    paper: { geo: new THREE.PlaneGeometry(0.21, 0.297), mat: M.paper, max: 160, drag: 2.6, g: 3.2, flutter: 1 },
    glass: { geo: new THREE.TetrahedronGeometry(0.035), mat: new THREE.MeshStandardMaterial({ color: 0xd8f0f2, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.7 }), max: 260, drag: 0.4, g: 9.8, bounce: 0.25 },
    coffee: { geo: new THREE.SphereGeometry(0.018, 5, 4), mat: M.coffee, max: 120, drag: 0.6, g: 9.8, stick: true },
    water: { geo: new THREE.SphereGeometry(0.025, 5, 4), mat: M.waterBlue, max: 160, drag: 0.6, g: 9.8, stick: true },
    soil: { geo: new THREE.SphereGeometry(0.02, 4, 3), mat: M.soil, max: 80, drag: 0.5, g: 9.8, stick: true },
    dust: { geo: new THREE.SphereGeometry(0.04, 5, 4), mat: new THREE.MeshBasicMaterial({ color: 0xbfb9ae, transparent: true, opacity: 0.18, depthWrite: false }), max: 60, drag: 3, g: -0.3 },
  };
  const D = new THREE.Object3D();
  for (const k in types) {
    const t = types[k];
    t.mesh = new THREE.InstancedMesh(t.geo, t.mat, t.max); t.mesh.count = 0; t.mesh.frustumCulled = false; t.mesh.castShadow = k === 'paper';
    t.p = []; scene.add(t.mesh);
  }
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return {
    burst(kind, pos, n, sp, e) {
      if (!pos) return; const t = types[kind];
      for (let i = 0; i < n; i++) {
        if (t.p.length >= t.max) t.p.shift();
        const a = rnd() * Math.PI * 2, u = rnd();
        let x = pos.x, y = pos.y, z = pos.z;
        if (kind === 'glass' && e) { x += (rnd() - 0.5) * e.hx * 2; y += (rnd() - 0.5) * e.hy * 2; z += (rnd() - 0.5) * e.hz * 2; }
        t.p.push({ x, y, z, vx: Math.cos(a) * sp * (0.3 + u), vy: sp * (0.4 + rnd()), vz: Math.sin(a) * sp * (0.3 + u) + (kind === 'glass' ? sp * 0.5 : 0), rx: rnd() * 6, ry: rnd() * 6, rz: rnd() * 6, wr: (rnd() - 0.5) * 8, life: kind === 'dust' ? 1.2 : 30, rest: false, ph: rnd() * 6 });
      }
    },
    update(dt, cp) {
      for (const k in types) {
        const t = types[k]; let n = 0;
        for (let i = t.p.length - 1; i >= 0; i--) {
          const q = t.p[i];
          q.life -= dt; if (q.life <= 0) { t.p.splice(i, 1); continue; }
          if (!q.rest) {
            const dr = Math.exp(-t.drag * dt);
            q.vx *= dr; q.vz *= dr; q.vy = q.vy * (t.flutter ? dr : 1) - t.g * dt;
            if (t.flutter) { q.vx += Math.sin(q.ph + q.life * 3) * dt * 1.5; q.rx += q.wr * dt; q.rz += q.wr * 0.7 * dt; }
            else { q.rx += q.wr * dt; }
            q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
            if (q.y < 0.005) { q.y = 0.005; if (t.bounce && Math.abs(q.vy) > 0.6) { q.vy = -q.vy * t.bounce; q.vx *= 0.5; q.vz *= 0.5; } else { q.rest = true; if (t.flutter) { q.rx = -Math.PI / 2; q.rz = q.ry; } } }
          }
        }
        for (const q of t.p) {
          if (n >= t.max) break;
          D.position.set(q.x, q.y, q.z); D.rotation.set(q.rx, q.ry, q.rz);
          // カメラのすぐ前の粒は画面を覆うので描かない
          const near = cp && (q.x - cp.x) ** 2 + (q.y - cp.y) ** 2 + (q.z - cp.z) ** 2 < 2.6;
          const s = near ? 0 : k === 'dust' ? 1 + (1.2 - q.life) * 2 : (t.stick && q.rest ? 1.6 : 1); D.scale.set(s, t.stick && q.rest ? 0.15 * s : s, s);
          D.updateMatrix(); t.mesh.setMatrixAt(n++, D.matrix);
        }
        t.mesh.count = n; t.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    clear() { for (const k in types) { types[k].p.length = 0; types[k].mesh.count = 0; } },
    count() { let s = 0; for (const k in types) s += types[k].p.length; return s; },
  };
}
