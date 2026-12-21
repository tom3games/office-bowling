import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// OFFICE BOWLING の検証。node verify.mjs（約3分）
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const ROOT = import.meta.dirname
mkdirSync(ROOT + '/shots', { recursive: true })
const PORT = +(process.env.VPORT || 5773)
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const URL0 = `http://localhost:${PORT}/`
let pass = 0, fail = 0
const results = []
async function t(name, fn) {
  try { const r = await fn(); if (r === false) throw new Error('false'); pass++; results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) }
  catch (e) { fail++; results.push(`FAIL ${name}  ${e.message.split('\n')[0]}`) }
}
const expect = (c, msg) => { if (!c) throw new Error(msg) }
async function open(browser, opts = {}, q = '') {
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  await ctx.addInitScript(() => { try { localStorage.clear() } catch (e) {} window.__opened = []; window.open = (u) => { window.__opened.push(u); return null } })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  // ERR_ABORTED は Playwright の続けて開いた画面で、読み込みが終わっているのに出ることがある（読み込みが本当に失敗したら __obReady が立たず下で落ちる）
  p.on('requestfailed', r => { const why = (r.failure() || {}).errorText || ''; if (!/fonts\.|tom3games\.com/.test(r.url()) && !/ERR_ABORTED/.test(why)) p.errs.push('reqfail ' + r.url() + ' ' + why) })
  await p.goto(URL0 + q); await p.waitForFunction(() => window.__obReady, null, { timeout: 30000 })
  return p
}
const overflow = p => p.evaluate(() => {
  const W = document.documentElement.clientWidth, bad = []
  for (const el of document.querySelectorAll('.view:not([hidden]) *')) {
    if (el.closest('[hidden]') || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) continue
    if (el.closest('.speedfx,.pops')) continue
    const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right))
  }
  return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5) }
})
const fit = q => q.evaluate(() => {
  const H = innerHeight, de = document.documentElement, over = []
  if (de.scrollHeight > H + 1) over.push('page:' + de.scrollHeight)
  for (const el of document.querySelectorAll('.view:not([hidden]) button,.view:not([hidden]) .sheet')) { if (!el.offsetParent) continue; const r = el.getBoundingClientRect(); if (r.bottom > H + 1 || r.top < -1) over.push((el.id || el.className) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom)) }
  return { H, over: over.slice(0, 6) }
})
// 本物の指（CDP のタッチ）でなぞる
async function swipe(p, pts, ms = 300) {
  const cdp = p.__cdp || (p.__cdp = await p.context().newCDPSession(p))
  const step = ms / Math.max(1, pts.length - 1)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] })
  for (let i = 1; i < pts.length; i++) { await p.waitForTimeout(step); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pts[i][0], y: pts[i][1] }] }) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
const lerp = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])
const toPlay = async p => { await p.click('#btnStart'); for (let i = 0; i < 4; i++) { if (await p.evaluate(() => !document.getElementById('play').hidden)) break; await p.click('#btnHowNext') } }
const G = (p, f, a) => p.evaluate(f, a)

const SIZES = [[360, 640, 'small'], [375, 667, 'se'], [390, 844, 'phone'], [430, 932, 'max'], [1440, 900, 'pc']]
const browser = await chromium.launch({ ...MUTE_LAUNCH, args: [...(MUTE_LAUNCH.args || []), '--use-angle=metal', '--enable-gpu'] })
const p = await open(browser, { hasTouch: true, isMobile: true })
await t('起動時にエラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await t('ブラウザの拡大が起きない', async () => {
  const r = await p.evaluate(() => {
    const vp = document.querySelector('meta[name=viewport]').content
    const g = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(g)
    const w = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true }); window.dispatchEvent(w)
    return { vp, gesture: g.defaultPrevented, wheel: w.defaultPrevented, us: getComputedStyle(document.body).userSelect }
  })
  expect(/user-scalable=no/.test(r.vp) && r.gesture && r.wheel && r.us === 'none', JSON.stringify(r))
})
await t('OGP 一式がある', async () => {
  const r = await p.evaluate(() => ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].map(k => !!document.querySelector(`meta[property="${k}"]`)).concat(!!document.querySelector('meta[name="twitter:card"]')))
  expect(r.every(Boolean), JSON.stringify(r))
})
await t('スタート→遊び方3ページ→出発で遊ぶ画面へ', async () => {
  await p.click('#btnStart')
  const pages = []
  for (let i = 0; i < 3; i++) { pages.push(await p.textContent('#hPg')); await p.click('#btnHowNext') }
  const r = await G(p, () => ({ play: !document.getElementById('play').hidden, phase: window.ob.game.phase }))
  expect(pages.join() === '1/3,2/3,3/3' && r.play && r.phase === 'aim', JSON.stringify({ pages, r })); return pages
})
await t('指で下に引いて離すと発射（強さと向きが引いた量で決まる・発射で飛び出さない）', async () => {
  await swipe(p, lerp([195, 420], [150, 700], 12), 400)
  await p.waitForTimeout(150)
  const r = await G(p, () => { const g = window.ob.game; return { phase: g.phase, v: +g.launchV.toFixed(1), a: +(g.launchA * 180 / Math.PI).toFixed(1), ejected: g.ejected } })
  // 左へ引いたので右（-x・角度は負）へ飛ぶ（ゴムを引くのと同じ向き）
  expect(r.phase === 'run' && r.v > 12 && r.a < -2 && !r.ejected, JSON.stringify(r)); return r
})
await t('走行中: 右へなぞると右へ体重移動（画面の右）', async () => {
  const cdp = p.__cdp
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 600 }] })
  for (let i = 1; i <= 6; i++) { await p.waitForTimeout(30); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 150 + i * 16, y: 602 }] }) }
  const lean = await G(p, () => window.ob.game.leanTarget)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const after = await G(p, () => ({ lt: window.ob.game.leanTarget, ej: window.ob.game.ejected }))
  expect(lean < -0.3 && after.lt === 0 && !after.ej, JSON.stringify({ lean, after })); return { lean }
})
await t('走行中: ブレーキは押している間だけ効き、離したらもう使えない（タップで何も飛び出さない）', async () => {
  await p.touchscreen.tap(200, 500)
  const vis = await G(p, () => !document.getElementById('btnBrake').hidden)
  const box = await p.locator('#btnBrake').boundingBox()
  const cdp = p.__cdp
  const v0 = await G(p, () => window.ob.game.chairSpeed())
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] })
  await p.waitForTimeout(300)
  const on = await G(p, () => ({ b: window.ob.game.braking, cls: document.getElementById('btnBrake').classList.contains('on') }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForTimeout(50)
  const off = await G(p, () => ({ b: window.ob.game.braking, used: window.ob.game.brakeUsed, again: window.ob.game.brake(true), ej: window.ob.game.ejected, left: +window.ob.game.brakeLeft.toFixed(2) }))
  expect(vis && on.b && on.cls && !off.b && off.used && off.again === false && !off.ej && off.left < 3, JSON.stringify({ vis, on, off, v0 })); return { on, off }
})
await t('結果の損害報告書が出て、合計が表の合計と一致', async () => {
  await p.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 30000 })
  const r = await G(p, () => {
    const num = s => +s.replace(/[^\d]/g, '')
    const rows = [...document.querySelectorAll('#rRows td')].map(td => num(td.textContent))
    return { sum: rows.reduce((a, b) => a + b, 0), total: num(document.getElementById('rTotal').textContent), game: window.ob.game.total, stamp: document.getElementById('stamp').textContent, gap: document.getElementById('rGap').textContent, cm: window.ob.game.cm() }
  })
  expect(r.sum === r.total && r.total === r.game && r.stamp && r.gap, JSON.stringify(r)); return r
})
await t('Xで共有: 作 @ktomo_dev と #OFFICEBOWLING と横丁の URL', async () => {
  await p.click('#btnPost')
  const u = decodeURIComponent(await G(p, () => window.__opened[window.__opened.length - 1] || ''))
  expect(/作 @ktomo_dev/.test(u) && /#OFFICEBOWLING/.test(u) && /tom3games\.com\/play\/office-bowling/.test(u), u.slice(0, 200))
})
await t('もう一回ですぐ最初から（遊び方は出ない）', async () => {
  await p.click('#btnAgain')
  const r = await G(p, () => ({ phase: window.ob.game.phase, total: window.ob.game.total, res: !document.getElementById('result').hidden, how: !document.getElementById('how').hidden }))
  expect(r.phase === 'aim' && r.total === 0 && !r.res && !r.how, JSON.stringify(r))
})
await t('少し引いただけで離すと発射しない（誤発射なし）', async () => {
  await swipe(p, lerp([195, 500], [195, 515], 3), 120)
  const r = await G(p, () => window.ob.game.phase)
  expect(r === 'aim', r)
})
// ---- 物理と採点（ページの中で時間を止めて進める）
await t('置いただけで物が壊れない・点が入らない（コースの上を通過）', async () => {
  const r = await G(p, () => {
    const o = window.ob; o.dbg.pause(); o.newGame(); const g = o.game
    let scores = 0, breaks = 0
    g.aim(0, 0.5); g.launch()
    const t0 = performance.now()
    for (let i = 0; i < 700; i++) {
      g.chair.body.setTranslation({ x: 0, y: 6, z: i * 0.2 }, true); g.chair.body.setLinvel({ x: 0, y: 0, z: 0.01 }, true)
      g.step(); for (const ev of g.events) { if (ev.t === 'score') scores++; if (ev.t === 'break' || ev.t === 'hit' || ev.t === 'crash') breaks++; o.view.onEvent(ev) } g.events.length = 0
    }
    const ms = performance.now() - t0
    const r = { scores, breaks, ents: g.ents.size, bodies: g.world.bodies.len(), msPerStep: +(ms / 700).toFixed(2) }
    o.newGame(); o.dbg.pause(false); return r
  })
  expect(r.scores === 0 && r.breaks === 0, JSON.stringify(r)); return r
})
await t('何にも当たらなければ、一番弱く出しても社長に激突する', async () => {
  const r = await G(p, () => {
    const o = window.ob; o.dbg.pause(); o.newGame(); const g = o.game
    g.aim(0, 0.12); g.launch()
    let hits = 0
    for (let i = 0; i < 60 * 30 && g.phase !== 'done'; i++) {
      // 通り道の物を消して、本当に何にも当たらない場合を見る
      g.step(); for (const ev of g.events) { if (ev.t === 'hit') hits++; o.view.onEvent(ev) } g.events.length = 0
      if (i === 0) for (const e of g.ents.values()) if (!e.boss && e.kind !== 'chair' && e.kind !== 'hero' && e.cols && !e.kind.startsWith('r')) for (const c of e.cols) c.setEnabled(false)
    }
    const r = { reason: g.endReason, cm: g.cm(), hits, phase: g.phase, launchV: +g.launchV.toFixed(1), shacho: g.shacho.state }
    o.newGame(); o.dbg.pause(false); return r
  })
  expect(r.reason === 'crash' && r.cm === null && r.hits === 0 && r.shacho === 'rag', JSON.stringify(r)); return r
})
await t('同じ人・同じ物から2回点が入らない／激突で社長が倒れ懲戒解雇・結果は止まる', async () => {
  const r = await G(p, () => {
    const o = window.ob; o.dbg.pause(); o.newGame(); const g = o.game
    const seen = new Set(); let dup = 0, hits = new Set(), hitDup = 0
    g.aim(0, 1); g.launch()
    for (let i = 0; i < 60 * 40 && g.phase !== 'done'; i++) {
      g.step()
      for (const ev of g.events) {
        if (ev.t === 'score' && ev.e) { const k = ev.e.id; if (seen.has(k)) dup++; seen.add(k) }
        if (ev.t === 'hit') { if (hits.has(ev.e.id)) hitDup++; hits.add(ev.e.id) }
        o.view.onEvent(ev)
      }
      g.events.length = 0
    }
    const after = g.total; for (let i = 0; i < 120; i++) g.step(); g.events.length = 0
    const r = { dup, hitDup, scored: seen.size, phase: g.phase, reason: g.endReason, frozen: g.total === after, boss: g.score.boss }
    o.newGame(); o.dbg.pause(false); return r
  })
  expect(r.dup === 0 && r.hitDup === 0 && r.phase === 'done' && r.reason === 'crash' && r.boss === 3e6 && r.frozen, JSON.stringify(r)); return r
})
await t('社長の手前で止まると距離が cm で出て、自己ベストに残る', async () => {
  const r = await G(p, async () => {
    const o = window.ob; o.newGame(); o.startRun(); const g = o.game
    g.aim(0, 0.5); g.launch()
    g.chair.body.setTranslation({ x: 0, y: 0, z: 127.0 }, true); g.chair.body.setLinvel({ x: 0, y: 0, z: 1.2 }, true)
    for (let i = 0; i < 400 && !document.getElementById('result').offsetParent; i++) await new Promise(r => setTimeout(r, 25))
    return { reason: g.endReason, cm: g.cm(), gapTxt: document.getElementById('rGap').textContent, stamp: document.getElementById('stamp').textContent, best: localStorage.getItem('ob_bestCm'), shacho: g.shacho.state }
  })
  expect(r.reason === 'stop' && r.cm > 0 && r.cm < 200 && /cm|m/.test(r.gapTxt) && r.stamp !== '懲戒解雇' && +r.best === r.cm && r.shacho === 'stand', JSON.stringify(r)); return r
})
await t('黄黒の線を越えても、机と社長に触れていなければ激突しない（机の横を通る）', async () => {
  const r = await G(p, async () => {
    const o = window.ob; o.dbg.pause(); o.newGame(); const g = o.game
    g.aim(0, 0.5); g.launch()
    g.chair.body.setTranslation({ x: -1.6, y: 0, z: 126.5 }, true); g.chair.body.setLinvel({ x: 0, y: 0, z: 1.8 }, true)
    let crossed = false
    for (let i = 0; i < 60 * 12 && g.phase !== 'done' && g.phase !== 'crash'; i++) { g.step(); if (g.frontZ() > 130.1) crossed = true; for (const ev of g.events) o.view.onEvent(ev); g.events.length = 0 }
    const r = { crossed, reason: g.endReason, phase: g.phase, cm: g.cm(), shacho: g.shacho.state }
    o.newGame(); o.dbg.pause(false); return r
  })
  expect(r.crossed && r.reason === 'stop' && r.cm != null && r.shacho === 'stand', JSON.stringify(r)); return r
})
await t('社長の机にそっと触れたら激突（遅くても）', async () => {
  const r = await G(p, async () => {
    const o = window.ob; o.dbg.pause(); o.newGame(); const g = o.game
    g.aim(0, 0.5); g.launch()
    g.chair.body.setTranslation({ x: 0, y: 0, z: 129.0 }, true); g.chair.body.setLinvel({ x: 0, y: 0, z: 1.5 }, true)
    for (let i = 0; i < 60 * 8 && g.phase === 'run'; i++) { g.step(); g.events.length = 0 }
    const r = { phase: g.phase, reason: g.endReason }
    o.newGame(); o.dbg.pause(false); return r
  })
  expect(r.reason === 'crash', JSON.stringify(r)); return r
})
await t('20回続けてリトライしても体の数が増えない・エラーなし', async () => {
  const r = await G(p, () => {
    const o = window.ob; o.dbg.pause(); const counts = []
    for (let k = 0; k < 20; k++) {
      o.newGame(); const g = o.game; g.aim((k % 5 - 2) * 0.3, 0.6 + (k % 3) * 0.2); g.launch()
      for (let i = 0; i < 240; i++) { if (i === 150) g.chair.body.setTranslation({ x: 0, y: 0, z: 128 }, true); g.step(); for (const ev of g.events) o.view.onEvent(ev); g.events.length = 0 }
      counts.push(o.view.scene.children.length)
    }
    o.newGame(); o.dbg.pause(false)
    return { first: counts[0], last: counts[19], max: Math.max(...counts) }
  })
  expect(r.last <= r.first * 1.3 && p.errs.length === 0, JSON.stringify(r) + p.errs.join('|')); return r
})
await t('音: 鳴らす処理は呼ばれていて、実際には無音', async () => {
  const r = await G(p, () => ({ played: Object.keys(window.Snd.played).length, mute: window.__muteOk ? window.__muteOk() : null }))
  expect(r.played >= 5 && r.mute, JSON.stringify(r)); return r
})
await t('通しでエラーなし', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await p.close()

// ---- PC: マウスで発射・キーで操作
{
  const q = await open(browser, { viewport: { width: 1440, height: 900 } })
  await toPlay(q)
  await t('PC: マウスで下に引いて発射・A/D で体重移動・スペースを押している間だけブレーキ', async () => {
    await q.mouse.move(720, 300); await q.mouse.down(); await q.mouse.move(720, 700, { steps: 10 }); await q.mouse.up()
    await q.waitForTimeout(200)
    const a = await G(q, () => window.ob.game.phase)
    await q.keyboard.down('a'); await q.waitForTimeout(60); const l = await G(q, () => window.ob.game.leanTarget); await q.keyboard.up('a')
    await q.keyboard.down('ArrowRight'); await q.waitForTimeout(60); const rr = await G(q, () => window.ob.game.leanTarget); await q.keyboard.up('ArrowRight')
    await q.keyboard.down(' '); await q.waitForTimeout(150); const j = await G(q, () => window.ob.game.braking)
    await q.keyboard.up(' '); const d = await G(q, () => !window.ob.game.braking && window.ob.game.brakeUsed)
    expect(a === 'run' && l === 1 && rr === -1 && j && d, JSON.stringify({ a, l, rr, j, d }))
  })
  await t('PC: エラーなし', async () => { expect(q.errs.length === 0, q.errs.join('|')) })
  await q.close()
}

// ---- 画面の大きさごとに一画面に収まる（タイトル・遊び方・発射前・結果）と英語・韓国語
for (const [w, h, name] of SIZES) {
  for (const lang of name === 'small' ? ['ja', 'en', 'ko'] : ['ja']) {
    const q = await open(browser, { viewport: { width: w, height: h }, hasTouch: name !== 'pc', isMobile: name !== 'pc' }, `?lang=${lang}`)
    const views = {}
    await q.waitForTimeout(600); views.title = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-${lang}-title.png` })
    await q.click('#btnStart'); views.how = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-${lang}-how.png` })
    for (let i = 0; i < 3; i++) await q.click('#btnHowNext')
    views.aim = await fit(q)
    await G(q, () => { const g = window.ob.game; g.aim(0, 1); g.launch() })
    await q.waitForTimeout(2500)
    await q.screenshot({ path: `${ROOT}/shots/fit-${name}-${lang}-run.png` })
    await G(q, () => { const b = window.ob.game.chair.body; b.setTranslation({ x: 0, y: 0, z: 124 }, true); b.setLinvel({ x: 0, y: 0, z: 8 }, true) })
    await q.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 60000 }); await q.waitForTimeout(900)
    views.result = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-${lang}-result.png` })
    for (const [v, r] of Object.entries(views)) await t(`一画面に収まる ${name} ${lang} ${w}x${h} ${v}`, async () => { expect(!r.over.length, JSON.stringify(r)) })
    await t(`${name} ${lang}: はみ出し・エラーなし`, async () => { const o = await overflow(q); expect(o.sw <= o.W && !o.bad.length && !q.errs.length, JSON.stringify(o) + q.errs.join('|')) })
    await q.close()
  }
}
await browser.close()

// ---- WebKit（iPhone 相当）
const wb = await webkit.launch(), wp = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await t('WebKit: スタート→発射→飛び出し→結果まで通る', async () => {
  await toPlay(wp)
  await G(wp, () => { const g = window.ob.game; g.aim(0.2, 0.9); g.launch() })
  await wp.waitForTimeout(1500)
  await G(wp, () => { const b = window.ob.game.chair.body; b.setTranslation({ x: 0, y: 0, z: 124 }, true); b.setLinvel({ x: 0, y: 0, z: 8 }, true) })
  await wp.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 30000 })
  return await G(wp, () => ({ total: window.ob.game.total, reason: window.ob.game.endReason }))
})
await t('WebKit: 実際には無音', async () => { const r = await wp.evaluate(() => window.__muteOk()); expect(r, r) })
await t('WebKit: エラーなし', async () => { expect(wp.errs.length === 0, wp.errs.join('|')) })
await wb.close()
server.kill()
console.log(results.join('\n'))
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
