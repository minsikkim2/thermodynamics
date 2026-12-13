/**
 * 포트폴리오 PPT 생성: node portfolio/build_pptx.cjs
 *
 * - 캡처 이미지: portfolio/images/*.png (npm run capture)
 * - 슬라이드의 모든 수치는 portfolio/captured_values.json에서 읽는다 (손으로 옮겨 적지 않음)
 * - 결과: portfolio/portfolio.pptx
 */
const fs = require('fs')
const path = require('path')
const pptxgen = require('pptxgenjs')
const QRCode = require('qrcode')

const DIR = __dirname
const IMG = (f) => path.join(DIR, 'images', f)
const DATA = JSON.parse(fs.readFileSync(path.join(DIR, 'captured_values.json'), 'utf8'))
const SHOTS = DATA.shots
const APP_URL = DATA.app + '/'
const APP_HOST = DATA.app.replace(/^https?:\/\//, '')

// 개인정보(이름·학번·전공·교수님 성함)는 git에 올리지 않는 personal.json에서 읽는다
const PERSONAL_FILE = path.join(DIR, 'personal.json')
if (!fs.existsSync(PERSONAL_FILE)) {
  console.error('portfolio/personal.json이 필요합니다: {"name","studentId","major","majorShort","course","professor"}')
  process.exit(1)
}
const ME = JSON.parse(fs.readFileSync(PERSONAL_FILE, 'utf8'))

// ── 캡처 수치 읽기 ─────────────────────────────────────
function shot(id) {
  const s = SHOTS[id]
  if (!s) throw new Error(`captured_values.json에 ${id}가 없습니다`)
  return s
}
function rv(id, label) {
  const v = shot(id).readouts[label]
  if (v === undefined) throw new Error(`${id}: 표시값 '${label}' 없음`)
  return v
}
function vv(id, key) {
  const v = shot(id).values[key]
  if (v === undefined) throw new Error(`${id}: 값 '${key}' 없음`)
  return v
}
function bar(id, name) {
  const b = shot(id).energyBars.flat().find((x) => x.name === name)
  if (!b) throw new Error(`${id}: 막대 '${name}' 없음`)
  return b.value.toFixed(2)
}
/** '∂ln Ω_A/∂q_A = 0.6051 ≈ ∂ln Ω_B/∂q_B = 0.6045' → ['0.6051', '0.6045'] */
const slopes = (id) => vv(id, '봉우리 기울기').match(/\d+\.\d+/g)
/** 'T* = ΔH/ΔS = 373.4 K (100.2 °C)' → '373.4 K (100.2 °C)' */
const tStar = () => vv('08_gibbs_dG_T', 'T*').split('= ').pop()
/** footer 'k_BT ≈ 0.417ε → T ≈ 97 K' 에서 숫자 */
const schottkyT = () => shot('22_schottky').footers[0].match(/T ≈ (\d+) K/)[1]
const lnOmegaTotal = () => Number(rv('17_exchange_converged', '전체 미시상태 수 ln Ω(N, q)').replace(/,/g, ''))
const unitless = (s) => s.replace(/\s*%$/, '%')

/** PNG 크기 (IHDR) */
function pngSize(file) {
  const b = fs.readFileSync(file)
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }
}

// ── 테마 ─────────────────────────────────────────────
const THEME = {
  name: 'Thermo Portfolio',
  headFontFace: '맑은 고딕',
  bodyFontFace: '맑은 고딕',
  colors: {
    dk1: '1B2333', // 본문 글자
    lt1: 'FFFFFF',
    dk2: '23314D', // 표지·마무리 배경 (짙은 남색)
    lt2: 'F2F4F7', // 카드 배경
    accent1: 'D9482B', // 열 (주황빛 빨강) – 강조
    accent2: '1F7A8C', // 차가움 (청록)
    accent3: 'E9A23B', // 노랑 – 검토 표시
    accent4: '5B6B84', // 보조 글자
    accent5: '2E9E5B',
    accent6: 'C7D0DD', // 테두리
    hlink: '1F7A8C',
    folHlink: '5B6B84',
  },
}
const HEX = THEME.colors

const pres = new pptxgen()
pres.layout = 'LAYOUT_WIDE' // 13.333 × 7.5 in
pres.title = '열역학 포트폴리오'
pres.author = ME.name
pres.subject = '열역학 인터랙티브 웹앱 포트폴리오'
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace }
const C = pres.SchemeColor
const W = 13.333
const M = 0.6 // 좌우 여백

// ── 레이아웃 ──────────────────────────────────────────
pres.defineSlideMaster({
  title: 'DARK',
  background: { color: C.text2 },
  objects: [],
})
pres.defineSlideMaster({
  title: 'CONTENT',
  background: { color: C.background1 },
  margin: [0.4, M, 0.5, M],
  objects: [
    {
      placeholder: {
        options: { name: 'title', type: 'title', x: M, y: 0.35, w: W - 2 * M, h: 0.7, fontSize: 28, bold: true, color: C.text1, align: 'left', valign: 'middle', margin: 0 },
        text: '',
      },
    },
    {
      text: {
        text: `${ME.course} 포트폴리오 · ${ME.name} · ${APP_HOST}`,
        options: { x: M, y: 7.05, w: 8, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 },
      },
    },
  ],
  slideNumber: { x: W - M - 0.6, y: 7.05, w: 0.6, h: 0.3, fontSize: 10, color: C.accent4, align: 'right', margin: 0 },
})

// ── 공통 도우미 ───────────────────────────────────────
/** 이미지를 상자 안에 비율 유지로 맞추고 얇은 테두리를 두른다. 아래에 캡션(재현 경로). */
/** 10pt 캡션이 차지할 높이 추정: 제목 1줄 + URL 줄 수 (글자당 약 0.075in) */
function captionHeight(label, url, w) {
  const line = 0.19
  const urlLines = url ? Math.ceil((url.length * 0.075) / Math.max(w, 1)) : 0
  return (label ? line : 0) + urlLines * line + 0.1
}

function placeImage(slide, { file, box, label, url, align = 'center', name }) {
  const { w: pw, h: ph } = pngSize(IMG(file))
  const ratio = pw / ph
  let w = box.w
  let capH = captionHeight(label, url, w)
  let h = w / ratio
  if (h > box.h - capH) {
    // 높이가 모자라면 이미지를 줄인다. 줄어든 폭에 맞춰 캡션 높이를 다시 계산 (두 번이면 수렴)
    for (let i = 0; i < 3; i++) {
      h = box.h - capH
      w = h * ratio
      capH = captionHeight(label, url, Math.max(w, 1.6))
    }
    h = box.h - capH
    w = h * ratio
  }
  const x = align === 'left' ? box.x : box.x + (box.w - w) / 2
  const y = box.y
  slide.addShape(pres.shapes.RECTANGLE, {
    x: x - 0.02, y: y - 0.02, w: w + 0.04, h: h + 0.04,
    fill: { color: C.background1 }, line: { color: HEX.accent6, width: 0.75 },
    objectName: `${name ?? file} 테두리`,
  })
  slide.addImage({ path: IMG(file), x, y, w, h, altText: label ?? file, objectName: name ?? file })
  if (label || url) {
    const runs = []
    if (label) runs.push({ text: label, options: { bold: true, color: C.text1, breakLine: !!url } })
    const href = SHOTS[file.replace(/\.png$/, '')]?.url
    if (url) runs.push({ text: url, options: { color: C.accent4, ...(href ? { hyperlink: { url: href, tooltip: '웹앱에서 이 화면 열기' } } : {}) } })
    slide.addText(runs, {
      x, y: y + h + 0.05, w: Math.max(w, 1.6), h: capH - 0.05, fontSize: 10, margin: 0, valign: 'top', lineSpacingMultiple: 0.95,
      isTextBox: true, objectName: `${name ?? file} 캡션`,
    })
  }
  return { x, y, w, h }
}

/** 번호 동그라미 + 제목 + 본문 카드 (확인 슬라이드 왼쪽 단) */
function stepCard(slide, { n, title, body, x, y, w, h, accent = C.accent1 }) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, rectRadius: 0.08, fill: { color: C.background2 }, line: { type: 'none' }, objectName: `${title} 카드`,
  })
  slide.addShape(pres.shapes.OVAL, { x: x + 0.18, y: y + 0.16, w: 0.36, h: 0.36, fill: { color: accent }, line: { type: 'none' }, objectName: `${title} 번호` })
  slide.addText(String(n), {
    x: x + 0.18, y: y + 0.16, w: 0.36, h: 0.36, fontSize: 13, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true,
  })
  slide.addText(title, { x: x + 0.65, y: y + 0.16, w: w - 0.8, h: 0.36, fontSize: 14, bold: true, color: C.text1, valign: 'middle', margin: 0, isTextBox: true })
  const items = Array.isArray(body) ? body : [body]
  slide.addText(
    items.map((t, i) => ({
      text: t,
      options: { bullet: items.length > 1 ? { indent: 12 } : false, breakLine: i < items.length - 1, paraSpaceAfter: 4 },
    })),
    { x: x + 0.2, y: y + 0.62, w: w - 0.4, h: h - 0.72, fontSize: 14, color: C.text1, valign: 'top', margin: 0, isTextBox: true, objectName: `${title} 내용` },
  )
}

/** 수치 상자 줄 */
/** 글자 폭 대략치 (in): 한글 1, 그 밖 0.55 (글자 크기 1pt 기준 × pt/72) */
function textWidth(t, pt) {
  let units = 0
  for (const ch of t) units += /[\u3131-\uD7A3]/.test(ch) ? 1 : 0.58
  return (units * pt) / 72
}
function statRow(slide, stats, { x, y, w, h }) {
  const gap = 0.15
  // 내용이 긴 칸을 넓게: 값 한 줄, 설명은 두 줄 안에 들어가도록 필요한 폭에 비례해 나눈다
  const need = stats.map((s) => Math.max(textWidth(s.value, 15), textWidth(s.label, 10) / 2, 1.2) + 0.3)
  const scale = (w - gap * (stats.length - 1)) / need.reduce((a, b) => a + b, 0)
  let bx = x
  stats.forEach((s, i) => {
    const bw = need[i] * scale
    if (i > 0) bx += need[i - 1] * scale + gap
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
      x: bx, y, w: bw, h, rectRadius: 0.06, fill: { color: C.background1 }, line: { color: HEX.accent6, width: 0.75 }, objectName: `수치 ${i + 1}`,
    })
    slide.addText(
      [
        { text: s.value, options: { fontSize: 14, bold: true, color: s.color ?? C.accent1, breakLine: true } },
        { text: s.label, options: { fontSize: 10, color: C.accent4 } },
      ],
      { x: bx + 0.14, y: y + 0.06, w: bw - 0.28, h: h - 0.12, valign: 'middle', margin: 0, isTextBox: true, objectName: `수치 ${i + 1} 내용` },
    )
  })
}

/**
 * 확인 슬라이드 공통 틀: ① 질문 → ② 조작한 변수 → ③ 관찰 결과(캡처·수치) → ④ 열역학적 의미
 */
const LEFT = { x: M, w: 4.0 }
const RIGHT = { x: 4.9, y: 1.3, w: W - M - 4.9 }
function checkSlide({ title, question, variables, meaning, notes, draw, stats, base }) {
  const slide = pres.addSlide({ masterName: 'CONTENT', sectionTitle: '확인' })
  slide.addText(title, { placeholder: 'title' })
  stepCard(slide, { n: 1, title: '질문', body: question, x: LEFT.x, y: 1.3, w: LEFT.w, h: 1.35 })
  stepCard(slide, { n: 2, title: '조작한 변수', body: variables, x: LEFT.x, y: 2.8, w: LEFT.w, h: 1.8 })
  stepCard(slide, { n: 4, title: '열역학적 의미', body: meaning, x: LEFT.x, y: 4.75, w: LEFT.w, h: 2.15, accent: C.accent2 })
  // ③ 관찰 결과 머리글
  slide.addShape(pres.shapes.OVAL, { x: RIGHT.x, y: RIGHT.y, w: 0.36, h: 0.36, fill: { color: C.accent1 }, line: { type: 'none' }, objectName: '관찰 결과 번호' })
  slide.addText('3', { x: RIGHT.x, y: RIGHT.y, w: 0.36, h: 0.36, fontSize: 13, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true })
  slide.addText(
    [
      { text: '관찰 결과', options: { bold: true, color: C.text1, fontSize: 14 } },
      { text: '   재현 링크: ', options: { color: C.accent4, fontSize: 10 } },
      { text: `${APP_HOST}${base}`, options: { color: C.accent4, fontSize: 10, hyperlink: { url: DATA.app + base, tooltip: '웹앱 열기' } } },
      { text: ' + 캡처 아래 주소', options: { color: C.accent4, fontSize: 10 } },
    ],
    { x: RIGHT.x + 0.47, y: RIGHT.y, w: RIGHT.w - 0.47, h: 0.36, valign: 'middle', margin: 0, isTextBox: true },
  )
  draw(slide, { x: RIGHT.x, y: 1.8, w: RIGHT.w, h: 4.15 })
  statRow(slide, stats, { x: RIGHT.x, y: 6.1, w: RIGHT.w, h: 0.8 })
  slide.addNotes(notes)
  return slide
}

async function build() {
  const qr = await QRCode.toDataURL(APP_URL, { margin: 1, width: 600, color: { dark: '#' + HEX.dk2, light: '#FFFFFF' } })

  // ── 1. 표지 ──────────────────────────────────────────
  pres.addSection({ title: '도입' })
  {
    const s = pres.addSlide({ masterName: 'DARK', sectionTitle: '도입' })
    s.addText('열역학 포트폴리오', { x: M, y: 1.55, w: 5.9, h: 0.95, fontSize: 40, bold: true, color: C.background1, margin: 0, isTextBox: true, fontFace: THEME.headFontFace })
    s.addText('변수를 직접 바꾸며 확인하는 열역학 웹앱', { x: M, y: 2.5, w: 5.9, h: 0.5, fontSize: 18, color: HEX.accent6, margin: 0, isTextBox: true })
    const info = [
      ['전공', ME.major],
      ['이름 / 학번', `${ME.name} / ${ME.studentId}`],
      ['교과목', ME.course],
      ['교수자', `${ME.professor} 교수님`],
    ]
    s.addText(
      info.flatMap(([k, v], i) => [
        { text: `${k}   `, options: { color: HEX.accent6, fontSize: 14 } },
        { text: v, options: { color: C.background1, fontSize: 14, bold: true, breakLine: i < info.length - 1 } },
      ]),
      { x: M, y: 3.75, w: 5.9, h: 1.7, margin: 0, valign: 'top', paraSpaceAfter: 8, isTextBox: true, objectName: '발표자 정보' },
    )
    s.addText([{ text: APP_HOST, options: { hyperlink: { url: APP_URL, tooltip: '웹앱 열기' } } }], { x: M, y: 6.6, w: 5.9, h: 0.35, fontSize: 12, color: HEX.accent6, margin: 0, isTextBox: true })
    // 오른쪽: 메인 화면 캡처
    const box = { x: 6.85, y: 1.45, w: 5.9 }
    const { w: pw, h: ph } = pngSize(IMG('02_tab_basics.png'))
    const h = box.w * (ph / pw)
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, {
      x: box.x - 0.12, y: box.y - 0.12, w: box.w + 0.24, h: h + 0.24, rectRadius: 0.08,
      fill: { color: C.background1 }, line: { type: 'none' },
      shadow: { type: 'outer', color: '000000', opacity: 0.35, blur: 12, offset: 4, angle: 90 }, objectName: '메인 화면 틀',
    })
    s.addImage({ path: IMG('02_tab_basics.png'), x: box.x, y: box.y, w: box.w, h, altText: '웹앱 메인 화면 (기본 개념 · 이상기체)', objectName: '메인 화면' })
    s.addText('웹앱 메인 화면 (기본 개념 › 이상기체)', { x: box.x, y: box.y + h + 0.25, w: box.w, h: 0.3, fontSize: 11, color: HEX.accent6, margin: 0, isTextBox: true })
    s.addNotes(
      `안녕하세요. ${ME.major} 전공 ${ME.name}입니다. ` +
        '이번 열역학 포트폴리오로 열역학 개념을 직접 조작해 볼 수 있는 웹앱을 만들었고, 그 과정에서 확인한 것들을 발표하겠습니다. ' +
        '오른쪽은 실제 웹앱의 첫 화면입니다.',
    )
  }

  // ── 2. 동기 ──────────────────────────────────────────
  {
    const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: '도입' })
    s.addText('동기', { placeholder: 'title' })
    const cards = [
      { head: '수식으로만 배울 때', body: '변수가 바뀌면 결과가 어떻게 달라지는지 감이 잘 오지 않았다', color: C.accent4 },
      { head: '그래서 직접 만들기로 했다', body: '외우는 대신, 변수를 바꿔 가며\n바로 확인할 수 있는 웹을 만들어 보자', color: C.accent1 },
    ]
    cards.forEach((c, i) => {
      const y = 1.45 + i * 2.25
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: M, y, w: 6.9, h: 1.95, rectRadius: 0.08, fill: { color: C.background2 }, line: { type: 'none' }, objectName: `동기 카드 ${i + 1}` })
      s.addText(c.head, { x: M + 0.35, y: y + 0.3, w: 6.2, h: 0.45, fontSize: 18, bold: true, color: c.color, margin: 0, isTextBox: true })
      s.addText(c.body, { x: M + 0.35, y: y + 0.85, w: 6.2, h: 0.85, fontSize: 16, color: C.text1, margin: 0, valign: 'top', isTextBox: true })
    })
    s.addShape(pres.shapes.DOWN_ARROW, { x: M + 3.2, y: 3.42, w: 0.5, h: 0.26, fill: { color: HEX.accent6 }, line: { type: 'none' }, objectName: '화살표' })
    s.addText('예) PV = nRT에서 T를 2배로 하면?\n→ 슬라이더를 움직이면 압력과 입자 속도가 바로 바뀐다', {
      x: M, y: 5.95, w: 6.9, h: 0.6, fontSize: 13, color: C.accent4, margin: 0, isTextBox: true, valign: 'top',
    })
    // QR
    const qx = 8.15
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: qx, y: 1.45, w: 4.58, h: 5.1, rectRadius: 0.08, fill: { color: C.text2 }, line: { type: 'none' }, objectName: 'QR 카드' })
    s.addText('직접 체험해 보세요', { x: qx, y: 1.7, w: 4.58, h: 0.5, fontSize: 20, bold: true, color: C.background1, align: 'center', margin: 0, isTextBox: true })
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: qx + 0.84, y: 2.4, w: 2.9, h: 2.9, rectRadius: 0.06, fill: { color: C.background1 }, line: { type: 'none' }, objectName: 'QR 바탕' })
    s.addImage({ data: qr, x: qx + 0.94, y: 2.5, w: 2.7, h: 2.7, altText: `웹앱 QR 코드 (${APP_URL})`, objectName: 'QR 코드', hyperlink: { url: APP_URL, tooltip: '웹앱 열기' } })
    s.addText([{ text: APP_HOST, options: { hyperlink: { url: APP_URL, tooltip: '웹앱 열기' } } }], { x: qx + 0.2, y: 5.5, w: 4.18, h: 0.4, fontSize: 14, bold: true, color: C.background1, align: 'center', margin: 0, isTextBox: true })
    s.addText('휴대폰 카메라로 찍으면 바로 열립니다', { x: qx + 0.2, y: 5.9, w: 4.18, h: 0.35, fontSize: 11, color: HEX.accent6, align: 'center', margin: 0, isTextBox: true })
    s.addNotes(
      '이 앱을 만들게 된 이유부터 말씀드리겠습니다. 기본 개념, 열기관, 통계열역학을 수식으로만 배우다 보니, 변수가 바뀔 때 결과가 어떻게 달라지는지가 직관적으로 와닿지 않았습니다. ' +
        '예를 들어 PV = nRT에서 온도를 두 배로 올리면 압력이 두 배가 된다는 건 알지만, 그때 분자들이 실제로 어떻게 움직이는지는 머릿속으로 그려지지 않았습니다. ' +
        '그래서 수식을 외우기보다는 변수를 직접 바꿔 가며 확인할 수 있는 웹을 만들어 보면 더 깊이 이해할 수 있겠다고 생각했습니다. ' +
        '오른쪽 QR 코드로 들어가시면 지금 바로 직접 조작해 보실 수 있습니다.',
    )
  }

  // ── 3. 목표와 웹앱 구성 ─────────────────────────────
  {
    const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: '도입' })
    s.addText('목표와 웹앱 구성', { placeholder: 'title' })
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: M, y: 1.3, w: W - 2 * M, h: 0.75, rectRadius: 0.08, fill: { color: C.background2 }, line: { type: 'none' }, objectName: '원칙' })
    s.addText(
      [
        { text: '원칙   ', options: { bold: true, color: C.accent1 } },
        { text: '“변수를 직접 바꾸며 확인한다”', options: { bold: true, color: C.text1 } },
        { text: '   — 모든 화면은 설명 → 수식 → 조작 → “이렇게 바꿔보세요” 순서', options: { color: C.accent4, fontSize: 13 } },
      ],
      { x: M + 0.3, y: 1.3, w: W - 2 * M - 0.6, h: 0.75, fontSize: 17, valign: 'middle', margin: 0, isTextBox: true },
    )
    const tabs = [
      { file: '02_tab_basics.png', kicker: '거시', name: '기본 개념', detail: '이상기체 · 내부에너지 · 열과 일\n열역학 법칙 · 엔탈피 · 엔트로피 · 깁스', path: '/basics' },
      { file: '03_tab_cycles.png', kicker: '응용', name: '열기관과 사이클', detail: '카르노 사이클 · 냉동기와 열펌프\n오토·디젤 사이클', path: '/cycles' },
      { file: '04_tab_statistical.png', kicker: '미시', name: '통계열역학', detail: '미시상태 · 볼츠만 분포 · 에너지 교환\n분배함수 · 맥스웰 분포', path: '/statistical' },
    ]
    const colW = 3.55
    const gap = (W - 2 * M - 3 * colW) / 2
    tabs.forEach((t, i) => {
      const x = M + i * (colW + gap)
      s.addText(
        [
          { text: `${i + 1}  ${t.kicker}  `, options: { color: C.accent1, bold: true } },
          { text: t.name, options: { color: C.text1, bold: true } },
        ],
        { x, y: 2.35, w: colW, h: 0.45, fontSize: 18, margin: 0, isTextBox: true },
      )
      placeImage(s, { file: t.file, box: { x, y: 2.95, w: colW, h: 2.4 }, url: t.path, capH: 0.4, name: `${t.name} 첫 화면` })
      s.addText(t.detail, { x, y: 5.45, w: colW, h: 0.8, fontSize: 12, color: C.accent4, margin: 0, valign: 'top', isTextBox: true })
      if (i < 2) {
        s.addShape(pres.shapes.RIGHT_ARROW, { x: x + colW + gap / 2 - 0.2, y: 3.85, w: 0.4, h: 0.35, fill: { color: C.accent1 }, line: { type: 'none' }, objectName: `흐름 화살표 ${i + 1}` })
      }
    })
    s.addText('사용 기술   React · TypeScript · Vite · Tailwind CSS · Recharts · KaTeX · Vitest(단위 테스트) · Playwright(캡처) · GitHub Pages 배포', {
      x: M, y: 6.45, w: W - 2 * M, h: 0.35, fontSize: 11, color: C.accent4, margin: 0, isTextBox: true,
    })
    s.addNotes(
      '웹앱을 만들 때 세운 원칙은 하나였습니다. 변수를 직접 바꾸며 확인한다는 것입니다. 그래서 모든 화면을 짧은 설명, 핵심 수식, 직접 조작하는 그래프, 그리고 이렇게 바꿔 보라는 관찰 안내 순서로 똑같이 구성했습니다. ' +
        '탭은 세 개입니다. 거시적인 기본 개념에서 시작해서, 그것을 응용한 열기관과 사이클, 마지막으로 그 밑바탕인 미시적인 통계열역학으로 내려갑니다. ' +
        '기술은 React와 TypeScript로 화면을 만들고, 물리 계산은 따로 함수로 빼서 단위 테스트로 검증했고, GitHub Pages에 배포했습니다.',
    )
  }

  // ── 4. 확인① 상태함수와 경로함수 ─────────────────────
  pres.addSection({ title: '확인' })
  const q = (id, prefix) => shot(id).path.replace(prefix, '')
  checkSlide({
    title: '확인① 기본 개념 – 상태함수와 경로함수',
    base: '/basics/heat-work',
    question: '시작과 끝 상태가 같으면\n열과 일도 같을까?',
    variables: ['경로: 등온 ↔ 등압→등적', '10 L → 25 L, 처음 온도 300 K', '단원자 기체 1 mol'],
    meaning: ['Q, W는 경로마다 다르다 (경로 함수)', 'ΔU는 같다 (상태 함수)', '어느 경로든 ΔU = Q − W'],
    draw: (s, a) => {
      const w = (a.w - 0.3) / 2
      placeImage(s, { file: '05_path_isothermal.png', box: { x: a.x, y: a.y, w, h: a.h }, label: '등온', url: q('05_path_isothermal', '/basics/heat-work') })
      placeImage(s, { file: '06_path_isobaric_isochoric.png', box: { x: a.x + w + 0.3, y: a.y, w, h: a.h }, label: '등압→등적', url: q('06_path_isobaric_isochoric', '/basics/heat-work') })
    },
    stats: [
      { value: `${bar('05_path_isothermal', 'W (일)')} kJ`, label: '등온 경로의 W = Q' },
      { value: `${bar('06_path_isobaric_isochoric', 'W (일)')} kJ`, label: '등압→등적의 W = Q' },
      { value: `ΔU = ${rv('05_path_isothermal', 'ΔU')}`, label: `두 경로 모두 (${rv('06_path_isobaric_isochoric', 'ΔU')})`, color: C.accent2 },
      { value: 'ΔU = Q − W ✓', label: '두 경로 모두 성립', color: C.accent2 },
    ],
    notes:
      `첫 번째로 확인한 것은 상태함수와 경로함수의 차이입니다. 질문은, 시작 상태와 끝 상태가 같으면 열과 일도 같을까였습니다. ` +
      `단원자 기체 1몰을 300 K, 10 L에서 25 L까지 보내는데, 한 번은 등온으로, 한 번은 등압으로 팽창한 뒤 등적으로 식혀서 같은 끝 상태로 보냈습니다. ` +
      `등온 경로에서는 W와 Q가 ${bar('05_path_isothermal', 'W (일)')} kJ, 등압→등적 경로에서는 ${bar('06_path_isobaric_isochoric', 'W (일)')} kJ로 달랐습니다. P-V 선도에서 색칠된 면적이 달라지는 것으로도 볼 수 있습니다. ` +
      `하지만 ΔU는 두 경로 모두 0이었습니다. 끝 온도가 처음과 같기 때문입니다. ` +
      `그래서 Q와 W는 경로 함수이고 ΔU는 상태 함수라는 것, 그리고 어느 경로든 ΔU = Q − W가 성립한다는 것을 직접 확인할 수 있었습니다. 여기서 W는 계가 외부에 한 일입니다.`,
  })

  // ── 5. 확인② 엔탈피 · 엔트로피 · 깁스 ─────────────────
  checkSlide({
    title: '확인② 기본 개념 – 엔탈피·엔트로피·깁스 에너지',
    base: '/basics',
    question: 'C_p는 왜 C_v보다 클까?\nΔG의 부호는 언제 바뀔까?',
    variables: ['단원자 1 mol, ΔT = 100 K', '물의 기화 ΔH, ΔS (고정)', '온도 T'],
    meaning: ['등압 가열은 열 일부가 PΔV로 나가서 C_p = C_v + R', 'T > T* = ΔH/ΔS 이면 ΔG < 0 (자발적)'],
    draw: (s, a) => {
      const w1 = 4.35
      const top = a.y + 0.7
      placeImage(s, { file: '07_enthalpy_heat_split.png', box: { x: a.x, y: top, w: w1, h: a.h - 0.7 }, label: '등적 vs 등압 가열', url: q('07_enthalpy_heat_split', '/basics'), align: 'left' })
      placeImage(s, { file: '08_gibbs_dG_T.png', box: { x: a.x + w1 + 0.3, y: top, w: a.w - w1 - 0.3, h: a.h - 0.7 }, label: 'ΔG–T 그래프 (물의 기화)', url: q('08_gibbs_dG_T', '/basics'), align: 'left' })
    },
    stats: [
      { value: `C_v = ${rv('07_enthalpy_heat_split', 'C_v').replace(' J/(mol·K)', '')}`, label: 'J/(mol·K)' },
      { value: `C_p = ${rv('07_enthalpy_heat_split', 'C_p').replace(' J/(mol·K)', '')}`, label: 'J/(mol·K), 차이 ≈ R' },
      { value: `T* = ${tStar().split(' (')[0]}`, label: `(${tStar().split(' (')[1]} ΔG = 0`, color: C.accent2 },
      { value: vv('08_gibbs_dG_T', 'ΔG'), label: `298 K의 ΔG: 비자발적` },
    ],
    notes:
      `두 번째는 엔탈피와 깁스 에너지입니다. 먼저 같은 온도 변화를 줘도 등압 가열에 열이 더 많이 드는 이유를 봤습니다. ` +
      `단원자 기체 1몰을 100 K 올릴 때 왼쪽 막대처럼 등적 가열은 열이 전부 내부에너지로 가지만, 등압 가열은 일부가 팽창하는 일 PΔV로 빠져나갑니다. ` +
      `그래서 C_v는 ${rv('07_enthalpy_heat_split', 'C_v')}, C_p는 ${rv('07_enthalpy_heat_split', 'C_p')}로, 차이가 기체 상수 R만큼 납니다. ` +
      `다음으로 물의 기화(ΔH = 40.7 kJ/mol, ΔS = 109 J/(mol·K))를 예로 ΔG = ΔH − TΔS를 그려 봤습니다. ΔH와 ΔS가 둘 다 양수라서 온도가 낮을 때는 ΔG가 양수, 즉 비자발적이고, 298 K에서는 ${vv('08_gibbs_dG_T', 'ΔG')}였습니다. ` +
      `온도를 올리면 TΔS 항이 커져서 T* = ΔH/ΔS = ${tStar()}에서 부호가 바뀝니다. 물이 100도에서 끓는 것과 거의 같은 값이 나와서 신기했습니다.`,
  })

  // ── 6. 확인③ 카르노 사이클 ───────────────────────────
  checkSlide({
    title: '확인③ 열기관과 사이클 – 카르노 사이클',
    base: '/cycles/carnot',
    question: '카르노 기관의 효율은\n무엇으로 정해질까?',
    variables: ['T_h = 600 K, T_c = 300 K (고정)', '등온 팽창 비율 V₂/V₁ = 2 → 4', '단원자 1 mol, V₁ = 5 L'],
    meaning: ['W_net/Q_h = 1 − T_c/T_h 일치', '단열 구간은 Q = 0, ΔS = 0', 'V₂/V₁을 키워도 η는 그대로 → 효율은 온도로만 정해진다'],
    draw: (s, a) => {
      const w = (a.w - 0.3) / 2
      placeImage(s, { file: '09_carnot_ratio2.png', box: { x: a.x, y: a.y, w, h: a.h }, label: 'V₂/V₁ = 2', url: q('09_carnot_ratio2', '/cycles/carnot') })
      placeImage(s, { file: '11_carnot_ratio4.png', box: { x: a.x + w + 0.3, y: a.y, w, h: a.h }, label: 'V₂/V₁ = 4', url: q('11_carnot_ratio4', '/cycles/carnot') })
    },
    stats: [
      { value: `${rv('10_carnot_ratio2_results', '고온에서 받은 열 Q_h').replace(' J', '')} → ${rv('12_carnot_ratio4_results', '고온에서 받은 열 Q_h')}`, label: 'Q_h (V₂/V₁ = 2 → 4)' },
      { value: `${rv('10_carnot_ratio2_results', '순일 W_net = Q_h − Q_c').replace(' J', '')} → ${rv('12_carnot_ratio4_results', '순일 W_net = Q_h − Q_c')}`, label: 'W_net (V₂/V₁ = 2 → 4)' },
      {
        value: `η = ${unitless(rv('10_carnot_ratio2_results', 'η = W_net / Q_h (에너지로 계산)'))} → ${unitless(rv('12_carnot_ratio4_results', 'η = W_net / Q_h (에너지로 계산)'))}`,
        label: `W_net/Q_h = 1 − T_c/T_h = ${unitless(rv('10_carnot_ratio2_results', 'η = 1 − T_c / T_h (온도로 계산)'))}`,
        color: C.accent2,
      },
    ],
    notes:
      `세 번째는 카르노 사이클입니다. 고온 600 K, 저온 300 K 사이에서 돌아가는 사이클을 P-V 선도와 T-S 선도에 같이 그렸고, 재생 버튼을 누르면 두 선도와 피스톤이 함께 움직이게 만들었습니다. ` +
      `아래 단계별 표를 보면 단열 구간 두 곳은 Q와 ΔS가 모두 0이고, 한 바퀴를 돌면 ΔU와 ΔS의 합도 0이 됩니다. ` +
      `효율은 두 가지 방법으로 계산했습니다. 에너지로 구한 W_net/Q_h와 온도로 구한 1 − T_c/T_h가 둘 다 ${unitless(rv('10_carnot_ratio2_results', 'η = 1 − T_c / T_h (온도로 계산)'))}로 일치했습니다. ` +
      `그다음 온도는 그대로 두고 등온 팽창 비율 V₂/V₁만 2에서 4로 키웠습니다. 오른쪽 그림처럼 사이클이 옆으로 넓어지면서 Q_h는 ${rv('10_carnot_ratio2_results', '고온에서 받은 열 Q_h')}에서 ${rv('12_carnot_ratio4_results', '고온에서 받은 열 Q_h')}로, 순일은 ${rv('10_carnot_ratio2_results', '순일 W_net = Q_h − Q_c')}에서 ${rv('12_carnot_ratio4_results', '순일 W_net = Q_h − Q_c')}로 두 배가 됐지만, 효율은 그대로였습니다. ` +
      `Q_h와 Q_c가 같은 비율로 늘어나기 때문입니다. 그래서 카르노 효율은 두 열원의 온도만으로 정해진다는 것을 확인했습니다.`,
  })

  // ── 7. 확인④ 미시상태와 볼츠만 분포 ──────────────────
  const [sA1, sB1] = slopes('13_two_solids_small')
  const [sA2, sB2] = slopes('14_two_solids_large')
  const strip = (id) => q(id, '/statistical/')
  checkSlide({
    title: '확인④ 통계열역학 – 미시상태와 볼츠만 분포',
    base: '/statistical/',
    question: '무작위로 에너지를 주고받기만 해도\n볼츠만 분포가 나올까?',
    variables: ['두 고체의 크기 (진동자 50 → 1000개)', '교환 횟수 (입자당 0 → 3 → 300회)', '온도 100 K → 1500 K'],
    meaning: ['Ω가 가장 큰 상태 = 평형', '평형에서 두 고체의 ∂ln Ω/∂q가 같다', '→ 1/T = ∂S/∂U가 같다 (온도의 정의)', '무작위 교환만으로 지수 분포에 수렴'],
    draw: (s, a) => {
      const gap = 0.15
      const wA = (a.w - 2 * gap) / 3
      const rowA = 2.05
      ;[
        ['15_exchange_start', '교환 0회'],
        ['16_exchange_mid', '입자당 3회'],
        ['17_exchange_converged', '입자당 300회'],
      ].forEach(([id, label], i) => placeImage(s, { file: `${id}.png`, box: { x: a.x + i * (wA + gap), y: a.y, w: wA, h: rowA }, label, url: strip(id) }))
      const yB = a.y + rowA + 0.1
      const hB = a.h - rowA - 0.1
      const wS = 2.15
      const wL = (a.w - 2 * wS - 3 * gap) / 2
      let x = a.x
      ;[
        ['13_two_solids_small', '작은 N (30·20)', wS],
        ['14_two_solids_large', '큰 N (600·400)', wS],
        ['19_boltzmann_low_T', '100 K', wL],
        ['20_boltzmann_high_T', '1500 K', wL],
      ].forEach(([id, label, w]) => {
        placeImage(s, { file: `${id}.png`, box: { x, y: yB, w, h: hB }, label, url: strip(id), align: 'left' })
        x += w + gap
      })
    },
    stats: [
      { value: `${unitless(rv('13_two_solids_small', '봉우리 상대 폭 σ/q'))} → ${unitless(rv('14_two_solids_large', '봉우리 상대 폭 σ/q'))}`, label: '봉우리 폭 σ/q (작은 N → 큰 N)' },
      { value: `${sA2} ≈ ${sB2}`, label: '봉우리의 ∂ln Ω/∂q (A ≈ B)', color: C.accent2 },
      { value: `${unitless(rv('16_exchange_mid', '현재 / 전체'))} → ${unitless(rv('17_exchange_converged', '현재 / 전체'))}`, label: `ln Ω / 전체 (3 → 300회, 0회는 ${unitless(rv('15_exchange_start', '현재 / 전체'))})` },
      { value: `${unitless(vv('19_boltzmann_low_T', '점유 확률 n=0'))} → ${unitless(vv('20_boltzmann_high_T', '점유 확률 n=0'))}`, label: '바닥 준위 점유 (100 → 1500 K)' },
    ],
    notes:
      `네 번째부터는 통계열역학입니다. 먼저 두 아인슈타인 고체가 에너지 양자를 나눠 가지는 상황을 만들었습니다. 고체 A에 양자가 몇 개 있을 확률을 그리면 봉우리가 하나 생기는데, 진동자 수를 30·20에서 600·400으로 키우니 봉우리 폭이 ${rv('13_two_solids_small', '봉우리 상대 폭 σ/q')}에서 ${rv('14_two_solids_large', '봉우리 상대 폭 σ/q')}로 좁아졌습니다. ` +
      `계가 커질수록 사실상 한 상태만 보이게 되고, 그게 바로 평형입니다. 봉우리에서 두 고체의 ∂ln Ω/∂q가 ${sA2}와 ${sB2}로 거의 같았는데, S = k_B ln Ω이므로 이건 두 고체의 1/T = ∂S/∂U가 같다는 뜻입니다. 작은 N에서도 ${sA1}과 ${sB1}로 비슷했습니다. ` +
      `다음은 에너지 교환 시뮬레이션입니다. 입자 1000개가 모두 양자 3개씩 가진 상태에서 시작해서, 무작위로 두 입자를 골라 양자 하나를 넘기는 것만 반복했습니다. 지수 분포를 만들라는 규칙은 어디에도 없는데도, 입자당 300번쯤 교환하자 빨간 볼츠만 분포 곡선과 거의 겹쳤습니다. ` +
      `이 분포의 ln Ω는 전체의 ${rv('15_exchange_start', '현재 / 전체')}에서 ${rv('16_exchange_mid', '현재 / 전체')}, ${rv('17_exchange_converged', '현재 / 전체')}까지 올라갔습니다. 엔트로피가 커지는 방향으로 저절로 간다는 걸 눈으로 본 것 같았습니다. ` +
      `마지막으로 등간격 준위에서 온도를 바꾸면, 100 K에서는 바닥 준위에 ${vv('19_boltzmann_low_T', '점유 확률 n=0')}가 몰려 있다가 1500 K에서는 ${vv('20_boltzmann_high_T', '점유 확률 n=0')}로 줄고 위 준위로 고르게 퍼졌습니다.`,
  })

  // ── 8. 확인⑤ 분배함수에서 거시량으로 ─────────────────
  checkSlide({
    title: '확인⑤ 통계열역학 – 분배함수에서 거시량으로',
    base: '/statistical/',
    question: '분배함수 Z 하나로\n거시량을 모두 구할 수 있을까?',
    variables: ['준위 구조: 회전 · 2준위 · 조화 진동자', '온도 T', '기체: He ↔ CO₂ (300 K)'],
    meaning: ['Z 하나로 U, C_v, S, F 계산', '축퇴도 때문에 점유 최대가 J=1', '고온에서 U → k_BT (등분배)', '가벼운 분자일수록 빠르고 넓다'],
    draw: (s, a) => {
      const gap = 0.25
      const w = (a.w - gap) / 2
      const h = (a.h - 0.1) / 2
      const items = [
        ['21_rotor', '회전 준위 (g_J = 2J + 1)'],
        ['22_schottky', '2준위계 C_v: 쇼트키 봉우리'],
        ['23_harmonic_U', '조화 진동자 U (점선: k_BT)'],
        ['24_maxwell_he_co2', 'He vs CO₂ 속력 분포'],
      ]
      items.forEach(([id, label], i) => {
        const col = i % 2
        const row = Math.floor(i / 2)
        placeImage(s, { file: `${id}.png`, box: { x: a.x + col * (w + gap), y: a.y + row * (h + 0.1), w, h }, label, url: strip(id), align: 'left' })
      })
    },
    stats: [
      { value: `J=1: ${unitless(vv('21_rotor', '점유 확률 J=1'))}`, label: `회전 준위 점유 최대 (J=0은 ${unitless(vv('21_rotor', '점유 확률 J=0'))})` },
      { value: `T ≈ ${schottkyT()} K`, label: '쇼트키 봉우리 (ε = 20 meV)' },
      { value: `U = ${rv('23_harmonic_U', 'U / ε')}ε`, label: `1000 K에서 k_BT = ${rv('23_harmonic_U', 'k_BT / ε')}ε`, color: C.accent2 },
      { value: `${rv('24_maxwell_he_co2', 'rms 속력 v_rms').replace(' m/s', '')} / ${rv('24b_maxwell_co2_values', 'rms 속력 v_rms')}`, label: 'v_rms: He / CO₂ (300 K)' },
    ],
    notes:
      `다섯 번째는 분배함수입니다. 분배함수 Z는 각 준위의 볼츠만 인자를 더한 것인데, 이것 하나만 있으면 내부에너지, 열용량, 엔트로피, 자유에너지를 모두 계산할 수 있습니다. 웹앱에서도 Z 하나로 네 그래프를 모두 그렸습니다. ` +
      `먼저 회전 준위는 J가 커질수록 축퇴도 2J+1이 커집니다. 그래서 300 K에서 점유가 가장 많은 준위가 바닥 상태가 아니라 J=1이었고, J=0은 ${vv('21_rotor', '점유 확률 J=0')}, J=1은 ${vv('21_rotor', '점유 확률 J=1')}였습니다. 볼츠만 인자만 보면 바닥 상태가 제일 많을 것 같은데 결과가 달라서 기억에 남았습니다. ` +
      `2준위계의 열용량은 준위 간격이 20 meV일 때 약 ${schottkyT()} K에서 봉우리를 가집니다. 이것을 쇼트키 비정상이라고 합니다. 온도가 너무 낮으면 위 준위로 못 올라가고, 너무 높으면 두 준위가 이미 반반이라 더 흡수할 에너지가 없기 때문입니다. ` +
      `조화 진동자는 온도가 높아지면 U가 k_BT 점선과 나란해집니다. 1000 K에서 U는 ${rv('23_harmonic_U', 'U / ε')}ε, k_BT는 ${rv('23_harmonic_U', 'k_BT / ε')}ε이었습니다. 이것이 에너지 등분배이고, 기본 개념 탭에서 다룬 U = (f/2)nRT와 이어집니다. ` +
      `마지막으로 맥스웰-볼츠만 속력 분포에서 같은 300 K라도 가벼운 헬륨은 rms 속력이 ${rv('24_maxwell_he_co2', 'rms 속력 v_rms')}, 무거운 이산화탄소는 ${rv('24b_maxwell_co2_values', 'rms 속력 v_rms')}로 훨씬 느리고 분포도 좁았습니다. 기본 개념 탭의 이상기체 입자 애니메이션도 이 분포에서 속력을 뽑아서 움직입니다.`,
  })

  // ── 9. 만들면서 얻은 것 (초안) ───────────────────────
  pres.addSection({ title: '정리' })
  {
    const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: '정리' })
    s.addText('만들면서 얻은 것', { placeholder: 'title' })
    const tenPow = Math.floor(lnOmegaTotal() / Math.LN10)
    const sup = String(tenPow).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])
    const cards = [
      {
        head: '부호 규약을 먼저 정해야 했다',
        body: `W를 '계가 외부에 한 일'로 정하면 ΔU = Q − W.\n부호 하나만 틀려도 막대 그래프가 전부 어긋나서\n규약부터 정하고 화면에도 적어 두었다.`,
      },
      {
        head: '계산은 켈빈으로만',
        body: '1 − T_c/T_h, ln(T₂/T₁), 1/T 같은 식은\n절대온도에서만 뜻이 있다.\n°C를 넣으면 0으로 나누거나\n음수의 로그가 나온다.',
      },
      {
        head: 'Ω는 너무 커서 ln Ω로 다뤘다',
        body: `입자 1000개만 돼도 Ω ≈ 10${sup}이라\n숫자로 저장할 수가 없었다. 로그를 쓰니\n곱이 합이 됐고, S = k_B ln Ω로 정의하는\n이유(두 계를 합치면 S가 더해진다)가 이해됐다.`,
      },
      {
        head: '물리 법칙을 테스트로 확인했다',
        body: 'ΔU = Q − W, 카르노 효율 두 값의 일치,\n확률의 합 = 1 같은 조건을 테스트로 만들어\n코드를 고칠 때마다 법칙이 깨지지 않는지\n확인했다.',
      },
    ]
    const gw = (W - 2 * M - 0.3) / 2
    const gh = 2.5
    cards.forEach((c, i) => {
      const x = M + (i % 2) * (gw + 0.3)
      const y = 1.3 + Math.floor(i / 2) * (gh + 0.25)
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: gw, h: gh, rectRadius: 0.08, fill: { color: C.background2 }, line: { type: 'none' }, objectName: `배운 점 ${i + 1}` })
      s.addShape(pres.shapes.OVAL, { x: x + 0.25, y: y + 0.25, w: 0.42, h: 0.42, fill: { color: i % 2 ? C.accent2 : C.accent1 }, line: { type: 'none' }, objectName: `배운 점 번호 ${i + 1}` })
      s.addText(String(i + 1), { x: x + 0.25, y: y + 0.25, w: 0.42, h: 0.42, fontSize: 15, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true })
      s.addText(c.head, { x: x + 0.82, y: y + 0.25, w: gw - 1.05, h: 0.42, fontSize: 17, bold: true, color: C.text1, valign: 'middle', margin: 0, isTextBox: true })
      s.addText(c.body, { x: x + 0.3, y: y + 0.85, w: gw - 0.6, h: gh - 1.0, fontSize: 15, color: C.text1, valign: 'top', margin: 0, isTextBox: true })
    })
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: W - M - 2.0, y: 6.62, w: 2.0, h: 0.32, rectRadius: 0.06, fill: { color: C.accent3 }, line: { type: 'none' }, objectName: '초안 표시' })
    s.addText('초안 – 검토 필요', { x: W - M - 2.0, y: 6.62, w: 2.0, h: 0.32, fontSize: 10, bold: true, color: C.text1, align: 'center', valign: 'middle', margin: 0, isTextBox: true })
    s.addNotes(
      '[초안 – 본인 경험에 맞게 고쳐서 말하기] ' +
        '앱을 만들면서 배운 점을 네 가지로 정리했습니다. ' +
        '첫째, 부호 규약입니다. 일 W를 계가 외부에 한 일로 정하면 제1법칙이 ΔU = Q − W가 되는데, 처음에 이 부호를 헷갈리면 그래프가 전부 반대로 나와서 규약부터 정하고 화면에도 적어 두었습니다. ' +
        '둘째, 계산은 반드시 켈빈으로 해야 했습니다. 효율 1 − T_c/T_h나 ln(T₂/T₁)처럼 온도의 비나 로그가 들어가는 식은 절대온도에서만 의미가 있기 때문입니다. ' +
        `셋째, 미시상태 수 Ω가 너무 커서 그대로 계산할 수가 없었습니다. 입자 1000개만 돼도 10의 ${tenPow}제곱 정도라서 컴퓨터가 숫자로 저장하지 못합니다. 그래서 ln Ω로 계산했는데, 로그를 쓰면 곱이 합이 되고, 이게 엔트로피를 S = k_B ln Ω로 정의하는 이유와 같다는 걸 알게 됐습니다. 두 계를 합치면 Ω는 곱해지지만 엔트로피는 더해져야 하기 때문입니다. ` +
        '넷째, 물리 법칙을 단위 테스트로 검증했습니다. ΔU = Q − W가 성립하는지, 카르노 효율을 두 방법으로 구한 값이 같은지, 확률의 합이 1인지를 테스트로 만들어 두고 코드를 고칠 때마다 확인했습니다.',
    )
  }

  // ── 10. 개념 정리 노트 ──────────────────────────────
  {
    const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: '정리' })
    s.addText('웹앱과 함께 – 열역학 개념 정리 노트', { placeholder: 'title' })
    const LW = 4.6
    stepCard(s, {
      n: 1,
      title: '어떻게 공부했나',
      body: '강의 자료와 교재를 참고해\n32쪽 개념 정리 PDF를 직접 만들었다.\n절마다 핵심 공식 → 물리적 의미 → 예제,\n관련 문항까지 함께 정리했다.',
      x: M, y: 1.3, w: LW, h: 2.25,
    })
    stepCard(s, {
      n: 2,
      title: '웹앱과 함께 쓰기',
      body: '노트로 식과 의미를 정리하고\n웹앱으로 변수를 바꿔 직접 확인했다.\n예) 아인슈타인 고체: 노트에서 정리 → 확인④\n웹앱에 없는 결함·용액·상태도·HEA는\n노트로 공부했다.',
      x: M, y: 3.7, w: LW, h: 2.91, accent: C.accent2,
    })
    // 오른쪽: 노트 페이지 4장
    const rx = M + LW + 0.4
    const rw = W - M - rx
    const pages = [
      ['notes_p01.png', 'p.1 목차'],
      ['notes_p15.png', 'p.15 아인슈타인 고체'],
      ['notes_p26.png', 'p.26 상태도'],
      ['notes_p32.png', 'p.32 열역학과 딥러닝'],
    ]
    const pg = 0.18
    const pw = (rw - pg * 3) / 4
    pages.forEach(([file, label], i) =>
      placeImage(s, { file, box: { x: rx + i * (pw + pg), y: 1.3, w: pw, h: 2.75 }, label, align: 'left', name: `노트 ${label}` }),
    )
    // 목차 칩: 웹앱에서도 다룬 장은 색으로 표시
    const chapters = [
      ['0', '수학 도구'], ['1', '기초·이상기체', true], ['2', '엔트로피·2·3법칙', true], ['3', '자유에너지와 평형', true],
      ['4', '통계역학', true], ['5', '스핀계·이징 모델'], ['6', '원자간 결합'], ['7', '결함·열활성'],
      ['8', '용액의 열역학'], ['9', '상태도'], ['10', '비정질·HEA'], ['11', '계산 재료과학·AI'],
    ]
    const cy = 4.45
    s.addText(
      [
        { text: '노트 목차 (0~11장)', options: { bold: true, color: C.text1 } },
        { text: '   색칠한 장은 웹앱에서도 다룬 내용', options: { color: C.accent4, fontSize: 10 } },
      ],
      { x: rx, y: cy, w: rw, h: 0.3, fontSize: 13, margin: 0, valign: 'middle', isTextBox: true },
    )
    const cg = 0.12
    const cw = (rw - cg * 3) / 4
    const ch = 0.5
    chapters.forEach(([n, t, inApp], i) => {
      const x = rx + (i % 4) * (cw + cg)
      const y = cy + 0.42 + Math.floor(i / 4) * (ch + cg)
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, {
        x, y, w: cw, h: ch, rectRadius: 0.06,
        fill: { color: inApp ? HEX.accent2 : HEX.lt2 }, line: { type: 'none' }, objectName: `목차 ${n}장`,
      })
      s.addText(
        [
          { text: `${n}  `, options: { bold: true, color: inApp ? C.background1 : C.accent1 } },
          { text: t, options: { color: inApp ? C.background1 : C.text1 } },
        ],
        { x: x + 0.1, y, w: cw - 0.15, h: ch, fontSize: 11, margin: 0, valign: 'middle', isTextBox: true },
      )
    })
    s.addNotes(
      '웹앱만 만든 것은 아닙니다. 웹앱을 만들기 전에, 교수님께서 올려 주신 강의 자료와 교재를 참고해서 열역학 개념 정리 PDF를 직접 만들어 공부했습니다. ' +
        '모두 32쪽이고, 수학 도구부터 기초와 법칙, 자유에너지, 통계역학, 스핀계, 원자간 결합과 결함, 용액과 상태도, 비정질·고엔트로피 합금, 계산 재료과학과 AI까지 12개 장으로 정리했습니다. ' +
        '각 절은 핵심 공식, 물리적 의미, 예제 순서로 쓰고, 어떤 문항과 관련되는지도 함께 적어 두었습니다. ' +
        '노트로 식과 의미를 먼저 정리하고, 웹앱에서는 그 식의 변수를 직접 바꿔 보면서 확인하는 식으로 둘을 같이 썼습니다. 예를 들어 아인슈타인 고체에서 두 고체의 ∂ln Ω/∂q가 같아지는 조건을 노트에서 정리한 뒤, 앞에서 보여 드린 확인④ 화면에서 실제로 확인했습니다. ' +
        '오른쪽 목차에서 색칠한 장이 웹앱에서도 다룬 내용이고, 결함, 용액, 상태도, 고엔트로피 합금처럼 재료 전공과 더 가까운 내용은 웹앱에는 없어서 노트로 공부했습니다. 마지막 장에는 볼츠만 분포와 softmax처럼 열역학과 딥러닝이 어떻게 연결되는지도 정리했는데, 이 내용은 결론에서 다시 말씀드리겠습니다.',
    )
  }

  // ── 11. 결론 및 소감 ────────────────────────────────
  {
    const s = pres.addSlide({ masterName: 'DARK', sectionTitle: '정리' })
    s.addText('결론 및 소감', { x: M, y: 0.45, w: W - 2 * M, h: 0.8, fontSize: 32, bold: true, color: C.background1, margin: 0, isTextBox: true, fontFace: THEME.headFontFace })
    const blocks = [
      { head: '계기', body: '학생의 직접 참여를 강조하신 수업과\n“AI로 누구나 만들어 볼 수 있는 시대”라는\n말씀을 듣고 직접 만들어 보기로 했다.' },
      { head: '깨달음', body: '변수를 직접 바꿔 보니 수식이\n외울 대상이 아니라 실제 현상을\n설명하는 언어로 보이기 시작했다.' },
      {
        head: '열역학의 확장성 (AI · 전공)',
        body: 'p ∝ e^(−E/kT)는 softmax와 같은 꼴\n(언어 모델의 temperature도 같은 역할)\n엔트로피 → 교차 엔트로피(AI 손실 함수)\n배터리 전압 ΔG = −nFE, 상 안정성도 깁스',
      },
      { head: '발전 방향', body: '지금은 이상기체 가정이다.\n실제 기체(반데르발스), 상평형,\n배터리 전기화학 열역학으로 넓혀 보고 싶다.' },
    ]
    const gw = (W - 2 * M - 0.3) / 2
    const gh = 2.55
    blocks.forEach((b, i) => {
      const x = M + (i % 2) * (gw + 0.3)
      const y = 1.5 + Math.floor(i / 2) * (gh + 0.25)
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: gw, h: gh, rectRadius: 0.08, fill: { color: C.background1, transparency: 90 }, line: { type: 'none' }, objectName: `소감 ${b.head}` })
      s.addText(b.head, { x: x + 0.35, y: y + 0.3, w: gw - 0.7, h: 0.45, fontSize: 18, bold: true, color: i === 2 ? HEX.accent3 : 'F28A6B', margin: 0, isTextBox: true })
      s.addText(b.body, { x: x + 0.35, y: y + 0.85, w: gw - 0.7, h: gh - 1.05, fontSize: 16, color: C.background1, valign: 'top', margin: 0, isTextBox: true })
    })
    s.addText([{ text: APP_HOST, options: { hyperlink: { url: APP_URL, tooltip: '웹앱 열기' } } }, { text: '  ·  감사합니다' }], { x: M, y: 7.0, w: W - 2 * M, h: 0.3, fontSize: 11, color: HEX.accent6, margin: 0, isTextBox: true })
    s.addNotes(
      '마지막으로 결론과 소감입니다. ' +
        `${ME.professor} 교수님께서는 문제 풀이 중심의 강의보다 학생이 직접 참여하는 것을 강조하셨고, 특히 지금은 AI를 이용해 누구나 직접 만들어 볼 수 있는 시대라는 점을 일깨워 주셨습니다. 그 말씀 덕분에 이 앱을 직접 만들어 봐야겠다고 생각하게 됐습니다. ` +
        '직접 변수를 바꾸며 확인해 보니, 수식이 외워야 할 대상이 아니라 실제 현상을 설명하는 언어로 보이기 시작했습니다. ' +
        '또 열역학이 오래된 고전 학문에 머무르지 않고 여러 분야에 쓰인다는 것도 알게 됐습니다. 볼츠만 분포 p ∝ e^(−E/kT)는 AI 언어 모델이 다음 단어를 고를 때 쓰는 softmax 함수와 같은 형태이고, 모델의 temperature 매개변수도 같은 역할을 합니다. ' +
        '엔트로피 개념은 정보 이론의 엔트로피와 AI 학습의 손실 함수인 교차 엔트로피로 이어지고, 시뮬레이티드 어닐링이나 확산 모델 같은 AI 기법에도 통계열역학의 아이디어가 쓰입니다. ' +
        `제 전공인 ${ME.majorShort}와도 직접 연결됩니다. 배터리의 전압은 반응의 깁스 에너지로 정해지고(ΔG = −nFE), 재료의 상이 안정한지도 깁스 에너지로 판단합니다. ` +
        '다만 지금 앱은 이상기체 가정에 기반하고 있어서, 앞으로는 반데르발스 방정식 같은 실제 기체와 상평형, 그리고 배터리 전기화학 열역학까지 넓혀 보고 싶습니다. 들어 주셔서 감사합니다.',
    )
  }

  const out = path.join(DIR, 'portfolio.pptx')
  await pres.writeFile({ fileName: out })
  const { applyTheme } = require(process.env.APPLY_THEME)
  await applyTheme(out, THEME)
  await keepKoreanWords(out)
  console.log('✓', out)
}

/**
 * PowerPoint는 기본으로 한글을 글자 단위로 줄바꿈한다 ('만들/어').
 * 모든 문단에 eaLnBrk="0"을 넣어 단어(어절) 단위로만 줄바꿈하게 한다.
 */
async function keepKoreanWords(file) {
  const JSZip = require(require.resolve('jszip', { paths: [path.dirname(require.resolve('pptxgenjs'))] }))
  const zip = await JSZip.loadAsync(fs.readFileSync(file))
  const parts = Object.keys(zip.files).filter((n) => /^ppt\/(slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(n))
  for (const n of parts) {
    let xml = await zip.file(n).async('string')
    xml = xml
      .replace(/<a:pPr(?![^>]*eaLnBrk)/g, '<a:pPr eaLnBrk="0"')
      .replace(/<a:p>(?!<a:pPr)/g, '<a:p><a:pPr eaLnBrk="0"/>')
      // 한국어로 표시해야 PowerPoint가 어절 단위 줄바꿈 규칙을 적용한다
      .replace(/lang="en-US"/g, 'lang="ko-KR" altLang="en-US"')
    zip.file(n, xml)
  }
  // 폴더 항목 없이 파일만 다시 담는다 (폴더 항목이 있으면 클라우드 동기화에서 열기 실패하는 경우가 있음)
  const out = new JSZip()
  for (const [n, f] of Object.entries(zip.files)) if (!f.dir) out.file(n, await f.async('nodebuffer'), { createFolders: false })
  fs.writeFileSync(file, await out.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
}

build().catch((e) => {
  console.error(e)
  process.exit(1)
})
