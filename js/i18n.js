// 日本語・英語・韓国語。画面の文は data-i（本文）・data-ia（aria-label）で鍵を引く
export const LANGS = ['ja', 'en', 'ko']
const touch = matchMedia('(pointer: coarse)').matches
const yen = n => '¥' + Math.round(n).toLocaleString('en-US')
const D = {
  title: { ja: 'OFFICE BOWLING｜社長室チキンレース', en: 'OFFICE BOWLING: Chicken Race to the CEO', ko: 'OFFICE BOWLING｜사장실 치킨레이스' },
  loading: { ja: '社長が出社するまで待機中', en: 'Waiting for the CEO to arrive', ko: '사장님 출근 기다리는 중' },
  kicker: { ja: '社長室チキンレース', en: 'CHICKEN RACE TO THE CEO', ko: '사장실 치킨레이스' },
  tagline: { ja: 'キャスター椅子で社長室へ。<br>社長の目の前でぴたりと止まれ', en: 'Roll an office chair into the CEO’s office.<br>Stop right in front of the boss', ko: '사무용 의자로 사장실까지.<br>사장님 바로 앞에서 딱 멈춰라' },
  start: { ja: '出社する', en: 'Clock in', ko: '출근하기' },
  how: { ja: '遊び方', en: 'How to play', ko: '게임 방법' },
  sound: { ja: '音', en: 'Sound', ko: '소리' },
  lang: { ja: '言語', en: 'Language', ko: '언어' },
  quit: { ja: 'やめる', en: 'Quit', ko: '그만두기' },
  next: { ja: '次へ', en: 'Next', ko: '다음' },
  go: { ja: '出発', en: 'Go', ko: '출발' },
  close: { ja: '閉じる', en: 'Close', ko: '닫기' },
  best: { ja: '自己ベスト', en: 'Best', ko: '최고 기록' },
  brake: { ja: 'ブレーキ', en: 'Brake', ko: '브레이크' },
  h1a: touch
    ? { ja: '<b>下に引いて離す</b>と発射。弱く出しても<b>何にも当たらなければ社長に激突</b>', en: '<b>Pull down and let go</b> to launch. Even a weak launch <b>hits the CEO if nothing slows you</b>', ko: '<b>아래로 당겼다 놓으면</b> 출발. 약하게 밀어도 <b>아무것도 안 부딪치면 사장님께 돌진</b>' }
    : { ja: '<b>マウスで下に引いて離す</b>と発射。弱く出しても<b>何にも当たらなければ社長に激突</b>', en: '<b>Drag down and release</b> to launch. Even a weak launch <b>hits the CEO if nothing slows you</b>', ko: '<b>마우스로 당겼다 놓으면</b> 출발. 약하게 밀어도 <b>아무것도 안 부딪치면 사장님께 돌진</b>' },
  h1b: touch
    ? { ja: '走り出したら<b>左右に指を動かす</b>と体重移動で曲がる', en: 'While rolling, <b>slide left/right</b> to lean and turn', ko: '달리는 중 <b>좌우로 밀면</b> 체중 이동으로 꺾여요' }
    : { ja: '走り出したら <b>A D / ← →</b> で体重移動', en: 'While rolling, <b>A D / ← →</b> to lean', ko: '달리는 중 <b>A D / ← →</b> 로 체중 이동' },
  h2a: { ja: '物にぶつかると<b>遅くなる</b>。段ボールは少し、人はそこそこ、<b>コピー機は一気に</b>', en: 'Hitting things <b>slows you down</b>. Boxes a little, people more, <b>copiers a lot</b>', ko: '물건에 부딪치면 <b>느려져요</b>. 상자는 조금, 사람은 꽤, <b>복합기는 한 번에</b>' },
  h2b: { ja: 'でも<b>当たりすぎると手前で止まって遠い</b>。どれに当たるかを選ぶ', en: 'But <b>hit too much and you stop far away</b>. Pick what to hit', ko: '하지만 <b>너무 부딪치면 멀리서 멈춰요</b>. 뭘 칠지 골라요' },
  h3a: touch
    ? { ja: '右下の<b>ブレーキ</b>は<b>1回だけ</b>。押している間だけ足で踏ん張る', en: 'The <b>brake</b> (bottom right) works <b>once</b>. Hold it to dig your heels in', ko: '오른쪽 아래 <b>브레이크</b>는 <b>한 번만</b>. 누르는 동안만 발로 버텨요' }
    : { ja: '<b>スペース</b>でブレーキ。<b>1回だけ</b>。押している間だけ足で踏ん張る', en: '<b>Space</b> to brake. <b>Once only</b>. Hold it to dig your heels in', ko: '<b>스페이스</b>로 브레이크. <b>한 번만</b>. 누르는 동안만 발로 버텨요' },
  h3b: { ja: '<b>社長か机に触れたら懲戒解雇</b>。止まった所から<b>机までの距離</b>が記録。黄黒の線は目安', en: 'Touch the CEO or the desk and you’re <b>fired</b>. Score = <b>distance to the desk</b>. The tape is just a guide', ko: '<b>사장님이나 책상에 닿으면 징계 해고</b>. 멈춘 곳에서 <b>책상까지의 거리</b>가 기록. 노란 선은 기준일 뿐' },
  cred: { ja: '人物: MakeHuman (CC0)　環境音: Mooeypoo (CC BY-SA 4.0)　ほかの音: CC0', en: 'Characters: MakeHuman (CC0) / Office ambience: Mooeypoo (CC BY-SA 4.0) / Other sounds: CC0', ko: '인물: MakeHuman (CC0) / 사무실 소리: Mooeypoo (CC BY-SA 4.0) / 기타 소리: CC0' },
  pull: touch
    ? { ja: '下に引いて離す', en: 'Pull down, let go', ko: '아래로 당겼다 놓기' }
    : { ja: 'マウスで下に引いて離す', en: 'Drag down, release', ko: '마우스로 당겼다 놓기' },
  toBoss: { ja: '社長まで', en: 'TO CEO', ko: '사장님까지' },
  roomPlate: { ja: '社長室', en: 'CEO', ko: '사장실' },
  crashBig: { ja: '激突', en: 'CRASH', ko: '충돌' },
  // 結果（報告書）
  company: { ja: '株式会社 中堅総合商事', en: 'Chuken General Trading Co., Ltd.', ko: '주식회사 중견종합상사' },
  memo: { ja: '業務連絡', en: 'MEMO TO ALL STAFF', ko: '업무 연락' },
  report: { ja: '本日の損害報告書', en: "TODAY'S DAMAGE REPORT", ko: '오늘의 손해 보고서' },
  gapL: { ja: '社長との距離', en: 'Distance to CEO', ko: '사장님과의 거리' },
  crashL: { ja: '社長に激突', en: 'Crashed into the CEO', ko: '사장님께 충돌' },
  c_boss: { ja: '社長転倒による経営の停止', en: 'CEO knocked over', ko: '사장 전도로 인한 경영 정지' },
  c_staff: { ja: '社員転倒による業務停止', en: 'Work stoppage (people down)', ko: '사원 전도로 인한 업무 정지' },
  c_pc: { ja: 'パソコン破損', en: 'Broken PCs', ko: 'PC 파손' },
  c_furn: { ja: 'オフィス家具破損', en: 'Broken furniture', ko: '사무 가구 파손' },
  c_other: { ja: 'その他損害', en: 'Other damage', ko: '기타 손해' },
  total: { ja: '損害額', en: 'Damage', ko: '손해액' },
  verdict: { ja: '処分', en: 'Verdict', ko: '처분' },
  newBest: { ja: '新記録', en: 'NEW BEST', ko: '신기록' },
  s_hits: { ja: 'ぶつかった物', en: 'Things hit', ko: '부딪친 것' },
  s_fell: { ja: '倒した人', en: 'Knocked down', ko: '쓰러뜨린 사람' },
  s_speed: { ja: '最高速度', en: 'Top speed', ko: '최고 속도' },
  s_time: { ja: '走行時間', en: 'Time', ko: '주행 시간' },
  sec: { ja: n => `${n}秒`, en: n => `${n}s`, ko: n => `${n}초` },
  diffUp: { ja: y => `(${y} 縮めた)`, en: y => `(${y} closer)`, ko: y => `(${y} 단축)` },
  diffDown: { ja: y => `(あと ${y})`, en: y => `(${y} to go)`, ko: y => `(${y} 남음)` },
  people: { ja: n => `${n}人`, en: n => `${n}`, ko: n => `${n}명` },
  items: { ja: n => `${n}個`, en: n => `${n}`, ko: n => `${n}개` },
  again: { ja: 'もう一回', en: 'Again', ko: '한 번 더' },
  // 処分（距離で決まる）
  v0: { ja: '社長賞', en: 'CEO Award', ko: '사장상' },
  v1: { ja: '即日昇進', en: 'Promoted', ko: '즉시 승진' },
  v2: { ja: '特別賞与', en: 'Bonus', ko: '특별 상여' },
  v3: { ja: 'おとがめなし', en: 'No penalty', ko: '불문' },
  v4: { ja: '口頭注意', en: 'Verbal warning', ko: '구두 주의' },
  v5: { ja: '始末書', en: 'Written apology', ko: '시말서' },
  v6: { ja: '地方へ左遷', en: 'Sent to a branch office', ko: '지방 좌천' },
  v7: { ja: '懲戒解雇', en: 'FIRED', ko: '징계 해고' },
  share: {
    ja: (d, v) => `キャスター椅子で社長室に突っ込んで、社長の目の前 ${d} で止まった。処分は「${v}」`,
    en: (d, v) => `Rolled an office chair into the CEO’s office and stopped ${d} from the boss. Verdict: ${v}`,
    ko: (d, v) => `사무용 의자로 사장실에 돌진해서 사장님 앞 ${d}에서 멈췄다. 처분은 「${v}」`,
  },
  shareCrash: {
    ja: v => `キャスター椅子で社長室に突っ込んで、社長に激突した。処分は「${v}」`,
    en: v => `Rolled an office chair into the CEO’s office and crashed into the boss. Verdict: ${v}`,
    ko: v => `사무용 의자로 사장실에 돌진해서 사장님께 충돌했다. 처분은 「${v}」`,
  },
  tag: { ja: '#OFFICEBOWLING', en: '#OFFICEBOWLING', ko: '#OFFICEBOWLING' },
}
// 距離の書き方: 1m 未満は cm、それ以上は m
export const fmtDist = m => m < 1 ? Math.max(0, Math.round(m * 100)) + ' cm' : m < 10 ? m.toFixed(2) + ' m' : m.toFixed(1) + ' m'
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
