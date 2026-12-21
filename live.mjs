import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// 公開URLの確認。node live.mjs（ログインしていないブラウザで見る）。SKIPGH=1 で GitHub ページの確認を省く
import { chromium, webkit } from 'playwright'
import { execSync } from 'node:child_process'
// 個人のアカウント名は公開リポジトリに書かない。実行時に gh から取る（2026-11-02 live.mjs に名前が文字で入ったまま5本公開していた）
const OWNER = (() => { try { return execSync('gh api user -q .login', { encoding: 'utf8' }).trim().toLowerCase() } catch { return '' } })()
const URL0 = process.env.URL || 'https://tom3games.com/play/office-bowling/'
const out = []
for (const [name, bt, opts] of [['chromium', chromium, {}], ['webkit', webkit, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const b = await bt.launch(bt === chromium ? { ...MUTE_LAUNCH, args: [...(MUTE_LAUNCH.args || []), '--use-angle=metal', '--enable-gpu'] } : {}), ctx = await b.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  const p = await ctx.newPage()
  const errs = []
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/googlesyndication|moneytizer|adsbygoogle|doubleclick|CORS|access control/i.test(m.text())) errs.push(m.text()) })
  p.on('requestfailed', r => { const w = (r.failure() || {}).errorText || ''; if (!/ERR_ABORTED|cancelled/.test(w) && !/googlesyndication|doubleclick|themoneytizer|adtrafficquality|google/.test(r.url())) errs.push('fail ' + r.url() + ' ' + w) })
  await p.goto(URL0 + '?t=' + Date.now(), { waitUntil: 'networkidle' })
  await p.waitForFunction(() => window.__obReady, null, { timeout: 30000 })
  // 遊びの通し: スタート → 遊び方3枚 → 発射 → 飛び出し → 損害報告書
  await p.click('#btnStart'); for (let i = 0; i < 3; i++) { await p.click('#btnHowNext'); await p.waitForTimeout(150) }
  await p.evaluate(() => { const g = window.ob.game; g.aim(0.03, 0.9); g.launch() })
  await p.waitForTimeout(5000); await p.evaluate(() => window.ob.game.eject())
  await p.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 40000 })
  const r = await p.evaluate(() => ({ total: window.ob.game.total, txt: document.getElementById('rTotal').textContent, ad: !!document.querySelector('[data-ad-anchor]'), mute: window.__muteOk ? window.__muteOk() : null }))
  out.push(`${name}: result total=${r.total} shown=${r.txt} adAnchor=${r.ad} mute=${r.mute}`)
  await p.screenshot({ path: `shots/live-${name}.png` })
  const og = await p.evaluate(async () => { const r = await fetch(document.querySelector('meta[property="og:image"]').content); return r.status + ' ' + r.headers.get('content-type') })
  out.push(`${name}: og=${og} errors=${errs.length ? errs.join(' | ') : 'none'}`)
  await b.close()
}
if (process.env.SKIPGH) { console.log(out.join('\n')); process.exit(0) }
// ログアウト状態でリポジトリ・更新履歴に個人のIDが出ていないか
const b = await chromium.launch(MUTE_LAUNCH), p = await b.newPage()
for (const u of ['https://github.com/tom3games/office-bowling', 'https://github.com/tom3games/office-bowling/commits/main']) {
  const res = await p.goto(u, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500)
  out.push(`${u} status=${res.status()} owner=${OWNER && (await p.content()).toLowerCase().includes(OWNER) ? 'FOUND' : 'none'}`)
}
await b.close()
console.log(out.join('\n'))
