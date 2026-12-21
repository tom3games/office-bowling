// 進行・操作・画面。物理は core、絵は view
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import RAPIER from '../vendor/rapier.mjs?v=1'
import { initPhysics, createGame, TUNE, comboMult } from './core.js?v=1'
import { createView } from './view.js?v=1'
import { t, lang, setLang, apply as applyLang, onLang, fmtYen } from './i18n.js?v=1'

window.__jsUp = true
const $ = id => document.getElementById(id)
const store = {
  get(k, d) { try { const v = localStorage.getItem('ob_' + k); return v == null ? d : JSON.parse(v) } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem('ob_' + k, JSON.stringify(v)) } catch (e) {} },
}
const Snd = window.Snd
const S = n => 'snd/' + n + '.mp3'
Snd.def({
  wood: [S('wood_hit_01'), S('wood_hit_02'), S('wood_hit_03')],
  hit: [S('hit_01'), S('hit_02'), S('hit_06')],
  metal: [S('metal_hit_02'), S('metal_hit_03')],
  metalFall: S('metal_falling_01'),
  fall: [S('falling_01'), S('falling_03')],
  breakS: S('breaking_01'),
  glass: [S('glass_breaking_01'), S('glass_breaking_03'), S('glass_breaking_06')],
  glassHit: S('glass_hit_01'),
  grunt: [S('grunt1'), S('grunt2'), S('grunt3')],
  paper: [S('paper1'), S('paper3')],
  creak: [S('creak1'), S('creak2')],
  strike: S('jingle_hit'),
  result: S('jingle_sax'),
  whoosh: S('whoosh'),
  phone: S('phone'),
})
const AMB = S('office'), KEYS = S('keyboard'), COPIER = S('amb_machine'), CROWD = S('crowd'), WIND = S('wind')
Snd.muted = store.get('mute', false)
let cur = 'title'
for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { if (!Snd.ctx) { Snd.init(); ambience() } }, { once: true, capture: true })
// 静かなオフィス（環境音・打鍵・遠くのコピー機・ときどき電話）
function ambience() { if (!Snd.ctx) return; Snd.loop('amb', AMB, 0.5, 1.5); Snd.loop('keys', KEYS, 0.18, 2); Snd.loop('copier', COPIER, 0.05, 2) }
setInterval(() => { if (Snd.ctx && !document.hidden && (cur === 'title' || game.phase === 'aim')) sfx('phone', { vol: 0.12, jitter: 0 }) }, 17000)
const sfx = (n, o) => Snd.play(n, o)

// ------------------------------------------------------------- 読み込み
const bar = $('loadBar').firstElementChild
let loaded = 0; const TOTAL = 4
const tick = () => { loaded++; bar.style.width = (loaded / TOTAL * 100) + '%' }
const loader = new GLTFLoader()
const loadGLB = u => new Promise((res, rej) => loader.load(u, g => { tick(); res(g) }, undefined, rej))
const [phys, mHero, mStaff, mBoss] = await Promise.all([
  initPhysics(RAPIER).then(tick), loadGLB('models/man_hero.glb?v=1'), loadGLB('models/man_staff.glb?v=1'), loadGLB('models/man_boss.glb?v=1'),
])
const assets = { models: { hero: mHero, staff: mStaff, boss: mBoss }, matCache: {}, heroSuitTex: heroSuit(mHero) }

// 主人公の服: 上（ジャケット）をワイシャツの白、下（ズボン）を濃い灰に塗り替える
function heroSuit(gltf) {
  let src = null
  gltf.scene.traverse(o => { if (o.isMesh && /suit/i.test(o.material.name) && o.material.map) src = o.material.map })
  if (!src) return null
  const img = src.image, w = img.width, h = img.height
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d'); x.drawImage(img, 0, 0)
  const d = x.getImageData(0, 0, w, h), a = d.data
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const k = (y * w + i) * 4, l = (a[k] * 0.3 + a[k + 1] * 0.59 + a[k + 2] * 0.11) / 255
    // ズボンは左下の2枚（帯を含む）。それ以外（上着・袖）をワイシャツに
    if (!(y >= h * 0.47 && i < w * 0.72)) { const v = 180 + l * 90; a[k] = Math.min(255, v); a[k + 1] = Math.min(255, v); a[k + 2] = Math.min(255, v * 0.98 + 4) }
    else { a[k] = 30 + l * 50; a[k + 1] = 33 + l * 52; a[k + 2] = 40 + l * 58 }
  }
  x.putImageData(d, 0, 0)
  const tx = new THREE.CanvasTexture(c); tx.flipY = src.flipY; tx.colorSpace = src.colorSpace; tx.channel = src.channel; tx.wrapS = src.wrapS; tx.wrapT = src.wrapT
  return tx
}

// ------------------------------------------------------------- ゲームと絵
let game = createGame()
const canvas = $('stage')
const view = createView(canvas, game, assets)
function resize() { const w = innerWidth, h = innerHeight; view.resize(w, h) }
addEventListener('resize', resize); resize()

let best = store.get('best', 0)
let howSeen = false
const show = v => { cur = v; for (const id of ['title', 'how', 'play']) $(id).hidden = id !== v }

// 言語・音
$('btnLang').onclick = e => { e.stopPropagation(); const m = $('langMenu'); m.hidden = !m.hidden; $('btnLang').setAttribute('aria-expanded', String(!m.hidden)) }
for (const b of document.querySelectorAll('#langMenu [data-l]')) b.onclick = () => { setLang(b.dataset.l); $('langMenu').hidden = true }
addEventListener('pointerdown', e => { if (!e.target.closest('#langMenu,#btnLang')) $('langMenu').hidden = true })
function syncSnd() { $('sndX').hidden = !Snd.muted; $('sndWave').hidden = Snd.muted }
$('btnSnd').onclick = () => { Snd.init(); Snd.setMute(!Snd.muted); store.set('mute', Snd.muted); syncSnd(); ambience() }
syncSnd()
function syncBest() { $('bestV').textContent = best ? fmtYen(best) : '' ; $('bestRow').hidden = !best }
onLang(() => { syncBest(); if (howP != null) howPage(howP) })

// 遊び方
let howFrom = 'title', howP = 0
const HOWN = document.querySelectorAll('.hp').length
function howPage(i) {
  howP = i
  for (const ol of document.querySelectorAll('.hp')) { const on = +ol.dataset.p === i; ol.hidden = !on; if (on) { ol.classList.remove('in'); void ol.offsetWidth; ol.classList.add('in') } }
  $('hPg').textContent = `${i + 1}/${HOWN}`
  $('hNextL').textContent = i < HOWN - 1 ? t('next') : howFrom === 'start' ? t('go') : t('close')
}
function openHow(from) { howFrom = from; howPage(0); show('how') }
$('btnHow').onclick = () => openHow('title')
$('btnHowNext').onclick = () => {
  sfx('paper', { vol: 0.35 })
  if (howP < HOWN - 1) return howPage(howP + 1)
  howSeen = true
  if (howFrom === 'start') startRun(); else show('title')
}
$('btnStart').onclick = () => { Snd.init(); ambience(); if (!howSeen) openHow('start'); else startRun() }
$('btnQuit').onclick = () => { newGame(); show('title') }
$('btnAgain').onclick = () => { Snd.init(); startRun() }

// ------------------------------------------------------------- 1回
let timeScale = 1, slowUntil = 0, acc = 0, settledAt = 0, resultShown = false, hintCd = 0
function newGame() {
  game.dispose()
  game = createGame()
  view.bindGame(game)
  timeScale = 1; slowUntil = 0; acc = 0; resultShown = false
  $('result').hidden = true; $('big').hidden = true; $('hint').hidden = true
  $('pops').textContent = ''
  hud(true)
}
function startRun() {
  if (game.phase !== 'aim' || resultShown) newGame()
  show('play')
  $('pullTip').hidden = false
  Snd.loop('crowd', null); Snd.loop('wind', WIND, 0.0001, 0.3)
}

// ------------------------------------------------------------- 操作
const ptr = { id: null, x0: 0, y0: 0, t0: 0, x: 0, y: 0, moved: 0, lastX: 0, lastY: 0, lastT: 0, flicked: false }
const W = () => innerWidth, H = () => innerHeight
canvas.addEventListener('pointerdown', e => {
  if (cur !== 'play' || resultShown) return
  if (ptr.id != null) return
  ptr.id = e.pointerId; ptr.x0 = ptr.x = ptr.lastX = e.clientX; ptr.y0 = ptr.y = ptr.lastY = e.clientY; ptr.t0 = ptr.lastT = performance.now(); ptr.moved = 0; ptr.flicked = false
  canvas.setPointerCapture?.(e.pointerId)
  if (game.phase === 'aim') { $('pullTip').hidden = true }
})
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== ptr.id) return
  const now = performance.now()
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = Math.max(ptr.moved, Math.hypot(ptr.x - ptr.x0, ptr.y - ptr.y0))
  const s = Math.min(W(), H() * 0.75)
  if (game.phase === 'aim') {
    // 引っ張る向きの反対へ飛ぶ（ゴムを引くのと同じ）。画面の右へ引く＝画面の左へ飛ぶ
    const pw = Math.max(0, (ptr.y - ptr.y0) / (s * 0.55)), dx = (ptr.x - ptr.x0) / (s * 0.45)
    game.aim(dx, Math.min(1, pw))
    if (pw > 0.1 && !ptr.creak) { ptr.creak = true; sfx('creak', { vol: 0.5 }) }
    return
  }
  if (game.phase === 'run' && !game.ejected) {
    // 素早い上下の払い（80ms で 40px 以上）はジャンプ・かがむ。それ以外の横の動きは体重移動
    const dt = now - ptr.lastT, vy = (ptr.y - ptr.lastY) / Math.max(1, dt)
    if (!ptr.flicked && Math.abs(ptr.y - ptr.y0) > 38 && Math.abs(ptr.y - ptr.y0) > Math.abs(ptr.x - ptr.x0) * 1.2 && now - ptr.t0 < 350) {
      ptr.flicked = true
      if (ptr.y < ptr.y0) game.jump(); else game.duck()
    }
    if (!ptr.flicked || Math.abs(ptr.x - ptr.x0) > 30) game.steer(-(ptr.x - ptr.x0) / (s * 0.28))
    void vy
  }
  if (game.phase === 'fly') {
    const dx = ptr.x - ptr.lastX, dy = ptr.y - ptr.lastY
    if (Math.hypot(dx, dy) > 6) game.airSpin(Math.max(-1, Math.min(1, dx / 30)), Math.max(-1, Math.min(1, dy / 30)))
  }
  ptr.lastX = ptr.x; ptr.lastY = ptr.y; ptr.lastT = now
})
function ptrEnd(e) {
  if (e.pointerId !== ptr.id) return
  ptr.id = null; ptr.creak = false
  const dt = performance.now() - ptr.t0
  if (game.phase === 'aim') {
    if (!game.launch()) { game.aim(0, 0); $('pullTip').hidden = false }
    return
  }
  if (game.phase === 'run') {
    game.steer(0)
    if (!ptr.flicked && ptr.moved < 14 && dt < 300) game.eject(false)
  }
}
canvas.addEventListener('pointerup', ptrEnd)
canvas.addEventListener('pointercancel', ptrEnd)
const keys = new Set()
addEventListener('keydown', e => {
  if (cur !== 'play' || resultShown) return
  const k = e.key.toLowerCase()
  if (keys.has(k)) return; keys.add(k)
  if (k === 'arrowup' || k === 'w') { game.jump(); e.preventDefault() }
  if (k === 'arrowdown' || k === 's') { game.duck(); e.preventDefault() }
  if (k === ' ') { if (game.phase === 'aim') { game.aim(game.aimDx, Math.max(game.aimPower, 0.85)); game.launch() } else game.eject(false); e.preventDefault() }
  keySteer()
})
addEventListener('keyup', e => { keys.delete(e.key.toLowerCase()); keySteer() })
function keySteer() {
  if (game.phase !== 'run') return
  const l = keys.has('a') || keys.has('arrowleft'), r = keys.has('d') || keys.has('arrowright')
  if (l || r || ptr.id == null) game.steer((l ? 1 : 0) - (r ? 1 : 0))
}
function keyAim(dt) {
  // PC の発射前: ←→ で向き
  if (game.phase !== 'aim' || ptr.id != null) return
  const l = keys.has('a') || keys.has('arrowleft'), r = keys.has('d') || keys.has('arrowright')
  if (l || r) game.aim(Math.max(-1, Math.min(1, game.aimDx + ((l ? 1 : 0) - (r ? 1 : 0)) * dt * 1.5)), game.aimPower)
}

// ------------------------------------------------------------- 出来事 → 絵・音・表示
const _v = new THREE.Vector3()
function pop(pos, text, cls) {
  if (!pos) return
  const s = view.screenOf(_v.set(pos.x, pos.y + 0.6, pos.z)); if (s.z > 1 || s.x < -0.1 || s.x > 1.1) return
  const el = document.createElement('i'); el.className = 'pop ' + (cls || ''); el.textContent = text
  el.style.left = (s.x * 100) + '%'; el.style.top = (s.y * 100) + '%'
  const box = $('pops'); box.appendChild(el); if (box.children.length > 14) box.firstChild.remove()
  setTimeout(() => el.remove(), 1100)
}
function bigText(txt, cls, sec) {
  const b = $('big'); b.textContent = txt; b.className = 'bigtxt ' + (cls || ''); b.hidden = false
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''
  clearTimeout(bigText.tm); bigText.tm = setTimeout(() => { b.hidden = true }, sec * 1000)
}
// 浮かぶ金額の短い書き方（日本語は万・億、ほかは K・M）
const short = n => lang === 'ja'
  ? (n >= 1e8 ? +(n / 1e8).toFixed(1) + '億' : n >= 1e4 ? Math.round(n / 1e4) + '万' : n.toLocaleString('en-US')) + '円'
  : '¥' + (n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : n)
function onEvent(ev) {
  view.onEvent(ev)
  const near = ev.pos ? Math.max(0.15, 1 - Math.abs(ev.pos.z - game.focus().z) / 25) : 1
  switch (ev.t) {
    case 'launch': $('pullTip').hidden = true; sfx('whoosh', { vol: 0.25, rate: 1.4 }); sfx('creak', { vol: 0.6, rate: 0.8 }); Snd.loop('wind', WIND, 0.0001, 0.2); break
    case 'topple': sfx('grunt', { vol: 0.55 * near, jitter: 0.12 }); sfx('hit', { vol: 0.5 * near }); break
    case 'fall': {
      if (ev.e.role === 'shacho') { sfx('metalFall', { vol: 0.6 }); Snd.loop('crowd', CROWD, 0.18, 0.3); setTimeout(() => Snd.loop('crowd', null, 0, 2), 2600) }
      sfx('fall', { vol: 0.5 * near, jitter: 0.1 })
      if (ev.combo >= 3) { const m = ev.mult; $('combo').hidden = false; $('comboN').textContent = t('combo', ev.combo); $('comboM').textContent = '×' + m; $('combo').classList.remove('bump'); void $('combo').offsetWidth; $('combo').classList.add('bump') }
      break
    }
    case 'score': {
      if (ev.cat === 'dist' || ev.cat === 'strike') break
      pop(ev.pos, '+' + short(ev.amount), ev.cat === 'staff' ? (ev.amount >= 1e6 ? 'boss' : 'staff') : 'thing')
      $('total').classList.remove('tick'); void $('total').offsetWidth; $('total').classList.add('tick')
      break
    }
    case 'strike': bigText('STRIKE!', 'strike', 1.9); slowUntil = performance.now() + 1100; sfx('strike', { vol: 0.8, jitter: 0 }); Snd.duck(0.3, 1.5); navigator.vibrate?.(80); break
    case 'boost': break
    case 'break': {
      const k = ev.e.kind
      if (k === 'monitor' || k === 'pctower' || k === 'phone' || k === 'keyboard') sfx('metal', { vol: 0.45 * near })
      else if (k === 'mug' || k === 'bottle') sfx('glassHit', { vol: 0.4 * near })
      else if (k === 'copier' || k === 'locker' || k === 'extinguisher') { sfx('metal', { vol: 0.6 * near, rate: 0.7 }); sfx('breakS', { vol: 0.35 * near }) }
      else { sfx('wood', { vol: 0.5 * near }); if (k === 'desk') sfx('paper', { vol: 0.35 * near }) }
      break
    }
    case 'glass': sfx('glass', { vol: 0.85 * near, jitter: 0.08 }); navigator.vibrate?.(40); break
    case 'crack': sfx('glassHit', { vol: 0.6 * near, rate: 0.8 }); break
    case 'spill': sfx('glassHit', { vol: 0.25 * near, rate: 1.3 }); break
    case 'bump': if (ev.speed > 2) sfx(ev.e && /copier|locker|beam|stand|crate/.test(ev.e.kind) ? 'metal' : 'wood', { vol: Math.min(0.6, ev.speed * 0.07) * near }); break
    case 'jump': sfx('creak', { vol: 0.5, rate: 1.3 }); break
    case 'duck': sfx('creak', { vol: 0.35, rate: 0.7 }); break
    case 'eject': if (!ev.auto) { sfx('whoosh', { vol: 0.4, rate: 1.1 }); sfx('grunt', { vol: 0.7, rate: 0.85 }) } else sfx('hit', { vol: 0.6 }); $('hint').hidden = true; break
    case 'settle': Snd.loop('wind', null, 0, 0.8); break
    case 'done': settledAt = performance.now(); break
  }
}

// ------------------------------------------------------------- 表示
let shownTotal = 0
function hud(reset) {
  if (reset) shownTotal = 0
  shownTotal += (game.total - shownTotal) * (reset ? 1 : 0.18)
  if (Math.abs(game.total - shownTotal) < 1000) shownTotal = game.total
  $('totalV').textContent = fmtYen(shownTotal)
  $('kmh').textContent = Math.round(game.speed() * 3.6)
  const c = game.combo
  if (game.t - c.lastT > TUNE.comboGap || c.n < 3) $('combo').hidden = true
}
function verdictIdx(y) { const T = [1e6, 3e6, 6e6, 1e7, 2e7, 4e7, 8e7]; let i = 0; while (i < T.length && y >= T[i]) i++; return i }
let lastRep = null
function showResult() {
  resultShown = true
  const r = game.report(); lastRep = r
  const vi = verdictIdx(r.total)
  const prevBest = best
  const isBest = r.total > best; if (isBest) { best = r.total; store.set('best', best) }
  const rows = [['c_staff', r.score.staff], ['c_pc', r.score.pc], ['c_furn', r.score.furn], ['c_glass', r.score.glass], ['c_other', r.score.other], ['c_strike', r.score.strike], ['c_dist', r.score.dist]]
  const tb = $('rRows'); tb.textContent = ''
  for (const [k, v] of rows) { if (!v && k !== 'c_staff') continue; const tr = document.createElement('tr'); tr.innerHTML = `<th>${t(k)}</th><td>${fmtYen(v)}</td>`; tb.appendChild(tr) }
  $('rTotal').textContent = fmtYen(r.total)
  $('stamp').textContent = t('v' + vi); $('stamp').dataset.lv = vi
  $('rNew').hidden = !isBest
  $('rBest').textContent = fmtYen(best)
  $('sFell').textContent = t('people', r.stats.fallen)
  $('sBroke').textContent = t('items', r.stats.broken)
  $('sSpeed').textContent = Math.round(r.stats.maxSpeed * 3.6) + ' km/h'
  $('sDist').textContent = r.stats.dist + ' m'
  $('sCombo').textContent = t('people', r.stats.maxCombo)
  $('sStrike').textContent = t('times', r.stats.strikes)
  $('rDiff').textContent = !prevBest ? '' : isBest ? t('diffUp', fmtYen(r.total - prevBest)) : t('diffDown', fmtYen(prevBest - r.total))
  const d = new Date(); $('rDate').textContent = `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
  $('result').hidden = false
  $('result').classList.remove('in'); void $('result').offsetWidth; $('result').classList.add('in')
  sfx('result', { vol: 0.6, jitter: 0 })
  window.tm?.('result', { total: r.total, v: vi })
}
$('btnPost').onclick = () => {
  if (!lastRep) return
  const txt = t('share', fmtYen(lastRep.total), t('v' + verdictIdx(lastRep.total)))
  const by = ({ ja: '作', ko: '제작' }[lang] || 'by') + ' @ktomo_dev'
  window.open('https://x.com/intent/post?text=' + encodeURIComponent(txt + '\n' + by + '\n' + t('tag')) + '&url=' + encodeURIComponent('https://tom3games.com/play/office-bowling/' + (lang === 'ja' ? '' : '?lang=' + lang)), '_blank', 'noopener')
}

// ------------------------------------------------------------- ループ
let last = performance.now(), paused = false, fps = 60, lowCount = 0
function frame(now) {
  requestAnimationFrame(frame)
  let dtR = Math.min(0.1, (now - last) / 1000); last = now
  if (paused) return
  fps += ((1 / Math.max(0.001, dtR)) - fps) * 0.05
  // 重い端末は描く細かさを下げる
  if (fps < 40) { if (++lowCount > 90 && view.pixelRatio() > 1) { view.setPixelRatio(Math.max(1, view.pixelRatio() - 0.25)); lowCount = 0; resize() } } else lowCount = 0
  timeScale += ((now < slowUntil ? 0.3 : 1) - timeScale) * Math.min(1, dtR * 10)
  keyAim(dtR)
  let simDt = 0
  if (!game.frozen || game.phase !== 'done') {
    acc += dtR * timeScale
    let n = 0
    while (acc >= TUNE.dt && n < 4) { game.step(); acc -= TUNE.dt; n++; simDt += TUNE.dt; for (const ev of game.events) onEvent(ev); game.events.length = 0 }
    if (n === 4) acc = 0
  }
  for (const ev of game.events) onEvent(ev); game.events.length = 0
  view.render(dtR, simDt)
  if (cur === 'play') {
    hud(false)
    // 発射前のパワーゲージ
    const aiming = game.phase === 'aim' && game.aimPower > 0.02
    $('gauge').hidden = !aiming
    if (aiming) { const pw = game.aimPower; $('gaugeF').style.transform = `scaleY(${pw})`; $('gaugeF').style.background = `hsl(${46 - pw * 46},90%,52%)`; $('gaugeV').textContent = Math.round((TUNE.vMin + (TUNE.vMax0 - TUNE.vMin) * pw) * 3.6) }
    // 速い時は画面の縁に流れる線
    $('speedfx').style.opacity = Math.max(0, Math.min(0.75, (game.speed() - 13) / 12))
    // 止まりかけたら飛び出しの合図
    const low = game.lowSpeedHint() && game.t - game.runT > 0.6
    $('hint').hidden = !low
    // 風の音は速さで
    const w = Snd.loops.wind; if (w && w.g && Snd.ctx) w.g.gain.setTargetAtTime(Math.min(0.5, game.speed() / 40), Snd.ctx.currentTime, 0.1)
    if (game.phase === 'done' && !resultShown && now - settledAt > 700) showResult()
  }
}
requestAnimationFrame(frame)
document.addEventListener('visibilitychange', () => { paused = document.hidden; last = performance.now() })

// ------------------------------------------------------------- 起動
applyLang(); syncBest(); show('title')
window.ob = {
  get game() { return game }, view, THREE, TUNE, showResult, newGame, startRun,
  dbg: { pause(v = true) { paused = v }, step(n = 1) { for (let i = 0; i < n; i++) { game.step(); for (const ev of game.events) onEvent(ev); game.events.length = 0 } view.render(1 / 60, 1 / 60) } },
}
setTimeout(() => { window.__obReady = true; const l = $('loading'); l.style.opacity = '0'; setTimeout(() => l.remove(), 400) }, 80)
