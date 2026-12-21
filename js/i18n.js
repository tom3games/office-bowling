// 日本語・英語・韓国語。画面の文は data-i（本文）・data-ia（aria-label）で鍵を引く
export const LANGS = ['ja', 'en', 'ko']
const touch = matchMedia('(pointer: coarse)').matches
const yen = n => '¥' + Math.round(n).toLocaleString('en-US')
const D = {
  title: { ja: 'OFFICE BOWLING｜おっさん人間ボウリング', en: 'OFFICE BOWLING', ko: 'OFFICE BOWLING' },
  loading: { ja: '朝礼が終わるまで待機中', en: 'Waiting for the morning meeting', ko: '조회 끝나길 기다리는 중' },
  kicker: { ja: 'おっさん人間ボウリング', en: 'HUMAN BOWLING IN THE OFFICE', ko: '아저씨 인간 볼링' },
  tagline: { ja: 'キャスター椅子ごと突っ込んで、会社の損害額を競う', en: 'Ride an office chair into the office. Score = damage to the company', ko: '사무용 의자째 돌진해서 회사 손해액을 겨뤄요' },
  start: { ja: '出社する', en: 'Clock in', ko: '출근하기' },
  how: { ja: '遊び方', en: 'How to play', ko: '게임 방법' },
  sound: { ja: '音', en: 'Sound', ko: '소리' },
  lang: { ja: '言語', en: 'Language', ko: '언어' },
  quit: { ja: 'やめる', en: 'Quit', ko: '그만두기' },
  next: { ja: '次へ', en: 'Next', ko: '다음' },
  go: { ja: '突撃', en: 'Charge', ko: '돌격' },
  close: { ja: '閉じる', en: 'Close', ko: '닫기' },
  best: { ja: '自己ベスト', en: 'Best', ko: '최고 기록' },
  h1a: touch
    ? { ja: '<b>下に引いて離す</b>　引くほど速い', en: '<b>Pull down and let go.</b> Further = faster', ko: '<b>아래로 당겼다 놓기</b> 많이 당길수록 빨라요' }
    : { ja: '<b>マウスで下に引いて離す</b>　引くほど速い', en: '<b>Drag down with the mouse and release.</b> Further = faster', ko: '<b>마우스로 아래로 당겼다 놓기</b> 많이 당길수록 빨라요' },
  h1b: { ja: '<b>左右</b>に引くと向きが変わる（最大18°）', en: 'Pull <b>sideways</b> to aim (up to 18°)', ko: '<b>좌우</b>로 당기면 방향이 바뀌어요 (최대 18°)' },
  h2a: touch
    ? { ja: '走り出したら<b>左右に指を動かす</b>と体重移動で曲がる', en: 'While rolling, <b>slide left/right</b> to lean and turn', ko: '달리는 중 <b>좌우로 밀면</b> 체중 이동으로 꺾여요' }
    : { ja: '走り出したら <b>A D / ← →</b> で体重移動', en: 'While rolling, <b>A D / ← →</b> to lean', ko: '달리는 중 <b>A D / ← →</b> 로 체중 이동' },
  h2b: touch
    ? { ja: '<b>上に払う</b>でジャンプ、<b>下に払う</b>でかがむ', en: '<b>Flick up</b> to jump, <b>flick down</b> to duck', ko: '<b>위로 튕기면</b> 점프, <b>아래로 튕기면</b> 숙이기' }
    : { ja: '<b>W / ↑</b> でジャンプ、<b>S / ↓</b> でかがむ', en: '<b>W / ↑</b> jump, <b>S / ↓</b> duck', ko: '<b>W / ↑</b> 점프, <b>S / ↓</b> 숙이기' },
  h3a: touch
    ? { ja: '<b>タップ</b>で椅子から飛び出す。1回だけ。止まる直前が狙い目', en: '<b>Tap</b> to launch yourself off the chair. Once only. Best right before you stop', ko: '<b>탭</b>하면 의자에서 날아가요. 한 번뿐. 멈추기 직전이 노릴 때' }
    : { ja: '<b>スペース</b>で椅子から飛び出す。1回だけ。止まる直前が狙い目', en: '<b>Space</b> launches you off the chair. Once only. Best right before you stop', ko: '<b>스페이스</b>로 의자에서 날아가요. 한 번뿐. 멈추기 직전이 노릴 때' },
  h3b: { ja: '最初の10人を<b>2秒以内</b>に全員倒すと<b>STRIKE</b>', en: 'Knock down the first 10 within <b>2 seconds</b> for a <b>STRIKE</b>', ko: '처음 10명을 <b>2초 안에</b> 모두 쓰러뜨리면 <b>STRIKE</b>' },
  cred: { ja: '人物: MakeHuman (CC0)　環境音: Mooeypoo (CC BY-SA 4.0)　ほかの音: CC0', en: 'Characters: MakeHuman (CC0) / Office ambience: Mooeypoo (CC BY-SA 4.0) / Other sounds: CC0', ko: '인물: MakeHuman (CC0) / 사무실 소리: Mooeypoo (CC BY-SA 4.0) / 기타 소리: CC0' },
  pull: touch
    ? { ja: '下に引いて離す', en: 'Pull down, let go', ko: '아래로 당겼다 놓기' }
    : { ja: 'マウスで下に引いて離す', en: 'Drag down, release', ko: '마우스로 당겼다 놓기' },
  ejectHint: touch ? { ja: 'タップで飛び出せ', en: 'TAP to dive', ko: '탭해서 날아가' } : { ja: 'スペースで飛び出せ', en: 'SPACE to dive', ko: '스페이스로 날아가' },
  damage: { ja: '損害額', en: 'DAMAGE', ko: '손해액' },
  combo: { ja: n => `${n}連続`, en: n => `${n} CHAIN`, ko: n => `${n}연속` },
  // 結果（損害報告書）
  company: { ja: '株式会社 中堅総合商事', en: 'Chuken General Trading Co., Ltd.', ko: '주식회사 중견종합상사' },
  memo: { ja: '業務連絡', en: 'MEMO TO ALL STAFF', ko: '업무 연락' },
  report: { ja: '本日の損害報告書', en: "TODAY'S DAMAGE REPORT", ko: '오늘의 손해 보고서' },
  c_staff: { ja: '社員転倒による業務停止', en: 'Work stoppage (staff down)', ko: '사원 전도로 인한 업무 정지' },
  c_pc: { ja: 'パソコン破損', en: 'Broken PCs', ko: 'PC 파손' },
  c_furn: { ja: 'オフィス家具破損', en: 'Broken furniture', ko: '사무 가구 파손' },
  c_glass: { ja: '窓ガラス破損', en: 'Broken glass', ko: '유리 파손' },
  c_other: { ja: 'その他損害', en: 'Other damage', ko: '기타 손해' },
  c_strike: { ja: 'ストライク', en: 'Strike', ko: '스트라이크' },
  c_dist: { ja: '飛距離', en: 'Distance', ko: '비거리' },
  total: { ja: '合計損害額', en: 'TOTAL', ko: '합계 손해액' },
  verdict: { ja: '処分', en: 'Penalty', ko: '처분' },
  newBest: { ja: '新記録', en: 'NEW BEST', ko: '신기록' },
  s_fell: { ja: '倒した人', en: 'Knocked down', ko: '쓰러뜨린 사람' },
  s_broke: { ja: '壊した物', en: 'Things broken', ko: '부순 물건' },
  s_speed: { ja: '最高速度', en: 'Top speed', ko: '최고 속도' },
  s_combo: { ja: '最大連続', en: 'Best chain', ko: '최대 연속' },
  s_dist: { ja: '走行距離', en: 'Distance', ko: '주행 거리' },
  s_strike: { ja: 'ストライク', en: 'Strikes', ko: '스트라이크' },
  times: { ja: n => `${n}回`, en: n => `${n}`, ko: n => `${n}회` },
  diffUp: { ja: y => `(+${y} 更新)`, en: y => `(+${y})`, ko: y => `(+${y} 갱신)` },
  diffDown: { ja: y => `(あと ${y})`, en: y => `(${y} to go)`, ko: y => `(${y} 남음)` },
  people: { ja: n => `${n}人`, en: n => `${n}`, ko: n => `${n}명` },
  items: { ja: n => `${n}点`, en: n => `${n}`, ko: n => `${n}개` },
  again: { ja: 'もう一回', en: 'Again', ko: '한 번 더' },
  v0: { ja: '口頭注意', en: 'Verbal warning', ko: '구두 주의' },
  v1: { ja: '反省文', en: 'Written apology', ko: '반성문' },
  v2: { ja: '始末書', en: 'Formal reprimand', ko: '시말서' },
  v3: { ja: '減給', en: 'Pay cut', ko: '감봉' },
  v4: { ja: '降格', en: 'Demotion', ko: '강등' },
  v5: { ja: '出勤停止', en: 'Suspended', ko: '출근 정지' },
  v6: { ja: '懲戒解雇', en: 'Fired', ko: '징계 해고' },
  v7: { ja: '会社倒産', en: 'Company bankrupt', ko: '회사 도산' },
  share: {
    ja: (y, v) => `キャスター椅子で会社に突っ込んで、損害額 ${y}。処分は「${v}」でした`,
    en: (y, v) => `Rode an office chair through the office. Damage: ${y}. Penalty: ${v}`,
    ko: (y, v) => `사무용 의자로 회사에 돌진해서 손해액 ${y}. 처분은 「${v}」`,
  },
  tag: { ja: '#OFFICEBOWLING', en: '#OFFICEBOWLING', ko: '#OFFICEBOWLING' },
}
export const fmtYen = yen
const q = new URLSearchParams(location.search).get('lang')
const nav = (navigator.language || 'en').toLowerCase()
let saved = null; try { saved = localStorage.getItem('ob_lang') } catch (e) {}
export let lang = LANGS.includes(q) ? q : LANGS.includes(saved) ? saved : nav.startsWith('ja') ? 'ja' : nav.startsWith('ko') ? 'ko' : 'en'
export const t = (k, ...a) => { const v = D[k] && D[k][lang]; return typeof v === 'function' ? v(...a) : v ?? k }
export function setLang(l) { lang = l; try { localStorage.setItem('ob_lang', l) } catch (e) {} apply() }
const fns = []
export const onLang = f => fns.push(f)
export function apply() {
  document.documentElement.lang = lang
  document.title = t('title')
  for (const el of document.querySelectorAll('[data-i]')) el.innerHTML = t(el.dataset.i)
  for (const el of document.querySelectorAll('[data-ia]')) el.setAttribute('aria-label', t(el.dataset.ia))
  const lb = document.getElementById('langName'); if (lb) lb.textContent = { ja: 'JA', en: 'EN', ko: '한국' }[lang]
  for (const b of document.querySelectorAll('#langMenu [data-l]')) b.setAttribute('aria-checked', String(b.dataset.l === lang))
  for (const f of fns) f()
}
