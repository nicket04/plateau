// Erzeugt das App-Icon (SVG + PNGs) und die iOS-Startbilder (hell + dunkel) im Plateau-Design
// und trägt die <link>-Tags für die Startbilder in index.html ein.
// Aufruf: npm run icons
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import sharp from 'sharp'

// Logo „Satz, luftig“: drei Hantelscheiben hintereinander, um 40° geneigt, nach hinten verblassend.
// Gezeichnet auf einer 100er-Fläche. Jede Scheibe: Kante (Dicke), Vorderseite, Ring, Nabe, Loch.
// Die Töne der hinteren Scheiben liegen in gleichen Schritten zwischen Scheibe und Hintergrund (OKLab).

/** Eine Scheibe; bg = Farbe des Untergrunds (für Fuge, Loch und – vorne – die Linien). */
const plate = (dx, { p, e }, bg, front) => {
  const line = front ? bg : e
  return `<g transform="translate(${dx} 0)">
    <path d="M54 12H44A27 38 0 0 0 44 88H54A27 38 0 0 0 54 12Z" fill="${bg}" stroke="${bg}" stroke-width="3.4" stroke-linejoin="round"/>
    <path d="M54 12H44A27 38 0 0 0 44 88H54Z" fill="${e}"/>
    <ellipse cx="54" cy="50" rx="27" ry="38" fill="${p}"/>
    <ellipse cx="54" cy="50" rx="22" ry="31" fill="none" stroke="${line}" stroke-width="1.8"/>
    <ellipse cx="54" cy="50" rx="9" ry="12.5" fill="none" stroke="${line}" stroke-width="1.8"/>
    <ellipse cx="54" cy="50" rx="4.5" ry="6.5" fill="${bg}"/>
  </g>`
}

/** Die drei Scheiben (hinten → vorne), mittig auf der 100er-Fläche. */
const logo = ({ bg, back, mid, front }) => `<g transform="translate(50 50) rotate(40) scale(0.66) translate(-27 -50)">
  ${plate(-44, back, bg, false)}
  ${plate(-22, mid, bg, false)}
  ${plate(0, front, bg, true)}
</g>`

// App-Icon: Asphalt-Kachel, Scheiben in Paper
const ICON = {
  bg: '#302F2C',
  back: { p: '#73716C', e: '#4E4D49' },
  mid: { p: '#A9A79F', e: '#82807A' },
  front: { p: '#EFEDE3', e: '#BBB9B1' },
}

// Startbild: nur das Logo (ohne Kachel) auf dem App-Hintergrund des Standard-Schemas „Blau & Rot“
const SPLASH = {
  light: {
    bg: '#ECE5DC',
    back: { p: '#9F9A94', e: '#C7C1B9' },
    mid: { p: '#6A6762', e: '#8F8B85' },
    front: { p: '#302F2C', e: '#5A5853' },
  },
  dark: {
    bg: '#0B1928',
    back: { p: '#58616A', e: '#2E3A46' },
    mid: { p: '#999E9F', e: '#6A7278' },
    front: { p: '#EFEDE3', e: '#AFB2B0' },
  },
}

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect width="100" height="100" fill="${ICON.bg}"/>
${logo(ICON)}
</svg>
`
// Nur das Logo, eng zugeschnitten (für die Startbilder); Umriss gemessen: x 14–86, y 15–85
const GLYPH = { x: 14, y: 15, w: 72, h: 70 }
const glyphSvg = (colors) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${GLYPH.x} ${GLYPH.y} ${GLYPH.w} ${GLYPH.h}">${logo(colors)}</svg>`

// ---- Icon ----
await writeFile('public/icon.svg', iconSvg)
for (const size of [180, 192, 512, 1024]) {
  await sharp(Buffer.from(iconSvg), { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toFile(`public/icon-${size}.png`)
  console.log(`✓ icon-${size}.png`)
}

// ---- Startbilder ----
// Bildschirmgrößen aktueller iPhones: [Breite, Höhe] in CSS-Pixeln, Pixeldichte
const DEVICES = [
  [440, 956, 3], // 16/17 Pro Max
  [430, 932, 3], // 14 Pro Max, 15/16 Plus, 15 Pro Max
  [420, 912, 3], // iPhone Air
  [428, 926, 3], // 12/13 Pro Max, 14 Plus
  [414, 896, 3], // XS Max, 11 Pro Max
  [414, 896, 2], // XR, 11
  [402, 874, 3], // 16/17 Pro, 17
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [390, 844, 3], // 12, 13, 14, 12/13 Pro
  [375, 812, 3], // X, XS, 11 Pro, 12/13 mini
  [414, 736, 3], // 6s/7/8 Plus
  [375, 667, 2], // SE (2./3. Gen.), 6s/7/8
]

await rm('public/splash', { recursive: true, force: true })
await mkdir('public/splash', { recursive: true })
const links = []

for (const [w, h, dpr] of DEVICES) {
  const pw = w * dpr
  const ph = h * dpr
  const gw = Math.round(pw * 0.4) // Logo = 40 % der Bildschirmbreite
  const gh = Math.round((gw * GLYPH.h) / GLYPH.w)
  for (const [scheme, colors] of Object.entries(SPLASH)) {
    const glyph = await sharp(Buffer.from(glyphSvg(colors)), { density: 600 }).resize(gw, gh).png().toBuffer()
    const name = `splash/apple-splash-${pw}x${ph}-${scheme}.png`
    await sharp({ create: { width: pw, height: ph, channels: 3, background: colors.bg } })
      .composite([{ input: glyph, top: Math.round((ph - gh) / 2), left: Math.round((pw - gw) / 2) }])
      .png({ compressionLevel: 9 })
      .toFile(`public/${name}`)
    links.push(
      `    <link rel="apple-touch-startup-image" href="/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait) and (prefers-color-scheme: ${scheme})" />`,
    )
  }
  console.log(`✓ Startbilder ${pw}x${ph}`)
}

const html = await readFile('index.html', 'utf8')
const block = `<!-- splash:start (automatisch erzeugt mit npm run icons) -->\n${links.join('\n')}\n    <!-- splash:end -->`
const next = html.includes('<!-- splash:start')
  ? html.replace(/<!-- splash:start[\s\S]*?<!-- splash:end -->/, block)
  : html.replace('    <title>', `    ${block}\n    <title>`)
await writeFile('index.html', next)
console.log('index.html aktualisiert')
