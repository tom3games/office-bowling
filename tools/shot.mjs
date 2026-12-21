// 画面を撮る: node tools/shot.mjs <名前> [幅x高さ] [台本]
import '../mute-auto.mjs'
import { chromium } from 'playwright'
import { MUTE_LAUNCH, muteContext } from '../mute.mjs'
const [name = 'a', size = '390x844', script = 'title'] = process.argv.slice(2)
const [w, h] = size.split('x').map(Number)
const PORT = process.env.VPORT || 5770
const b = await chromium.launch({ ...MUTE_LAUNCH, args: [...(MUTE_LAUNCH.args || []), '--use-angle=metal', '--enable-gpu'] })
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
await muteContext(ctx)
const p = await ctx.newPage()
const errs = []
p.on('pageerror', e => errs.push('pageerror ' + e.message))
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()) })
await p.goto(`http://localhost:${PORT}/?lang=${process.env.LANGQ || 'ja'}`)
await p.waitForFunction('window.__obReady', null, { timeout: 30000 })
await p.waitForTimeout(800)
const steps = script.split(',')
for (const s of steps) {
  if (s === 'title') {}
  else if (s === 'start') { await p.evaluate(() => { document.getElementById('btnStart').click() }); await p.waitForTimeout(300) }
  else if (s === 'skip') { await p.evaluate(() => { const b = document.getElementById('btnHowNext'); for (let i = 0; i < 5 && !document.getElementById('play').offsetParent; i++) b.click() }); await p.waitForTimeout(300) }
  else if (s.startsWith('aim')) { const [, pw, dx] = s.split(':'); await p.evaluate(([pw, dx]) => window.ob.game.aim(+dx, +pw), [pw || 0.8, dx || 0]); await p.waitForTimeout(400) }
  else if (s === 'launch') { await p.evaluate(() => window.ob.game.launch()) }
  else if (s.startsWith('wait')) await p.waitForTimeout(+s.slice(4))
  else if (s.startsWith('cam')) { const v = s.slice(3).split(':').map(Number); await p.evaluate(v => { const T = window.ob.THREE; window.ob.view.camHold = v.length ? { pos: new T.Vector3(v[0], v[1], v[2]), look: new T.Vector3(v[3], v[4], v[5]), fov: v[6] || 40 } : null }, v.length > 1 ? v : []); await p.waitForTimeout(200) }
  else if (s.startsWith('tp')) { const [, z, v, x] = s.split(':').map(Number); await p.evaluate(([z, v, x]) => { const b = window.ob.game.chair.body; b.setTranslation({ x: x || 0, y: 0, z }, true); b.setLinvel({ x: 0, y: 0, z: v }, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true) }, [z, v, x]) }
  else if (s.startsWith('brake')) await p.evaluate(on => window.ob.game.brake(on), s === 'brake1')
  else if (s === 'eject') await p.evaluate(() => window.ob.game.eject())
  else if (s.startsWith('shot')) await p.screenshot({ path: `shots/${name}-${s.slice(4) || 'x'}.png` })
  else if (s === 'result') { await p.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 60000 }); await p.waitForTimeout(1200) }
}
await p.screenshot({ path: `shots/${name}.png` })
const info = await p.evaluate(() => { const g = window.ob.game; return { phase: g.phase, t: +g.t.toFixed(1), total: g.total, z: +g.focus().z.toFixed(1), ents: g.ents.size, calls: window.__soundCalls, dc: window.ob.view.renderer.info.render.calls, tris: window.ob.view.renderer.info.render.triangles } })
console.log(JSON.stringify(info))
console.log(errs.slice(0, 15).join('\n'))
await b.close()
