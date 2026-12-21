import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// SNS 用の画像 og.png（1200x630）: 最初の10人に突っ込んだ瞬間＋題名。node og.mjs
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
const ROOT = import.meta.dirname
const PORT = 5771
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, '--use-angle=metal', '--enable-gpu'] })
const ctx = await b.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
await muteContext(ctx)
const p = await ctx.newPage()
await p.goto(`http://localhost:${PORT}/?lang=ja`)
await p.waitForFunction(() => window.__obReady, null, { timeout: 30000 })
await p.evaluate(() => { document.getElementById('btnStart').click(); for (let i = 0; i < 3; i++) document.getElementById('btnHowNext').click() })
const STEPS = +(process.env.OGSTEP || 62)
await p.evaluate((n) => {
  const o = window.ob; o.dbg.pause(); const g = o.game
  g.aim(0, 0.5); g.launch(); o.dbg.step(2)
  // 社長の机の手前ギリギリを走っている所
  g.chair.body.setTranslation({ x: -0.3, y: 0, z: 63.6 }, true); g.chair.body.setLinvel({ x: 0, y: 0, z: 1.6 }, true); o.dbg.step(n % 20 + 8)
  const c = g.chair.body.translation(), T = o.THREE
  o.view.camHold = { pos: new T.Vector3(c.x - 2.2, 1.45, c.z - 2.0), look: new T.Vector3(c.x + 0.9, 0.85, c.z + 2.4), fov: 56 }
  o.dbg.step(1); o.dbg.step(1)
  document.querySelector('#play .hud').style.display = 'none'; document.getElementById('btnQuit').style.display = 'none'
  for (const id of ['big', 'pullTip', 'gauge', 'speedfx', 'btnBrake']) document.getElementById(id).style.display = 'none'
  const d = document.createElement('div')
  d.innerHTML = `<p style="margin:0;display:inline-block;padding:.35em .7em;background:#f2c200;color:#1d2430;font:900 30px var(--sans);letter-spacing:.14em;transform:skewX(-8deg)">社長室チキンレース</p>
  <h1 style="margin:.15em 0 0;font:900 118px/.86 var(--cond);color:#fff;text-shadow:0 5px 0 #13264a,0 12px 26px rgba(0,0,0,.5)">OFFICE<br>BOWLING</h1>
  <p style="margin:.6em 0 0;font:800 30px/1.35 var(--sans);color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.8)">社長の目の前で、止まれ。</p>`
  d.style.cssText = 'position:fixed;right:44px;top:50%;transform:translateY(-50%);text-align:right;z-index:60'
  const sh = document.createElement('div'); sh.style.cssText = 'position:fixed;inset:0 0 0 45%;background:linear-gradient(90deg,transparent,rgba(20,28,42,.62) 45%);z-index:59'
  document.body.append(sh, d)
}, STEPS)
await p.waitForTimeout(400)
await p.screenshot({ path: `${ROOT}/og.png` })
await b.close(); server.kill()
console.log('og.png')
