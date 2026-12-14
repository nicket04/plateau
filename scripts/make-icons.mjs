// Erzeugt das App-Icon (SVG + PNGs) und die iOS-Startbilder (hell + dunkel) im Plateau-Design
// und trägt die <link>-Tags für die Startbilder in index.html ein.
// Aufruf: npm run icons
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import sharp from 'sharp'

const C = { beige: '#D8CFBC', carbon: '#1F1E1D', red: '#721214' }
// Farben des Standard-Schemas „Blau & Rot“ für die Startbilder
const B = { paper: '#ECE5DC', ink: '#00345E', red: '#BA2B2A', night: '#0B1928', paperText: '#EDE7DF', redLight: '#ED756B' }

// App-Icon: Hintergrund, Stange + äußere Scheiben, innere Scheiben
const ICON = { bg: C.carbon, bar: C.beige, plates: C.red }

// Startbild: nur die Hantel (ohne Kachel) auf dem App-Hintergrund – passend zur Systemeinstellung
const SPLASH = {
  light: { bg: B.paper, bar: B.ink, plates: B.red },
  dark: { bg: B.night, bar: B.paperText, plates: B.redLight },
}

/** Die Langhantel aus dem ursprünglichen Icon, auf einer 1024er-Fläche. */
const barbell = ({ bar, plates }) => `
  <rect x="200" y="492" width="624" height="40" rx="8" fill="${bar}"/>
  <rect x="268" y="332" width="76" height="360" rx="20" fill="${plates}"/>
  <rect x="680" y="332" width="76" height="360" rx="20" fill="${plates}"/>
  <rect x="196" y="392" width="60" height="240" rx="18" fill="${bar}"/>
  <rect x="768" y="392" width="60" height="240" rx="18" fill="${bar}"/>`

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${ICON.bg}"/>${barbell(ICON)}
</svg>
`
// Nur die Hantel, eng zugeschnitten (für die Startbilder)
const glyphSvg = (colors) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="196 332 632 360">${barbell(colors)}</svg>`

// ---- Icon ----
await writeFile('public/icon.svg', iconSvg)
for (const size of [180, 192, 512, 1024]) {
  await sharp(Buffer.from(iconSvg)).resize(size, size).png({ compressionLevel: 9 }).toFile(`public/icon-${size}.png`)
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
  const gw = Math.round(pw * 0.42) // Hantel = gut 40 % der Bildschirmbreite
  const gh = Math.round((gw * 360) / 632)
  for (const [scheme, colors] of Object.entries(SPLASH)) {
    const glyph = await sharp(Buffer.from(glyphSvg(colors))).resize(gw, gh).png().toBuffer()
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
