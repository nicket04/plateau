// Erzeugt iOS-Splash-Screens (apple-touch-startup-image) aus public/icon.svg
// und trägt die passenden <link>-Tags in index.html ein.
// Aufruf: npm run splash
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import sharp from 'sharp'

const BG = '#181717'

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

const iconSvg = (await readFile('public/icon.svg', 'utf8'))
  .replace(/<metadata>[\s\S]*?<\/metadata>/, '') // eingebettete Metadaten weglassen
  .replace(/xmlns:c2pa="[^"]*"/, '')

await mkdir('public/splash', { recursive: true })
const links = []

for (const [w, h, dpr] of DEVICES) {
  const pw = w * dpr
  const ph = h * dpr
  const size = Math.round(pw * 0.5) // Icon = halbe Bildschirmbreite
  const icon = await sharp(Buffer.from(iconSvg)).resize(size, size).png().toBuffer()
  const name = `splash/apple-splash-${pw}x${ph}.png`
  await sharp({ create: { width: pw, height: ph, channels: 3, background: BG } })
    .composite([{ input: icon, top: Math.round((ph - size) / 2), left: Math.round((pw - size) / 2) }])
    .png({ compressionLevel: 9 })
    .toFile(`public/${name}`)
  links.push(
    `    <link rel="apple-touch-startup-image" href="/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" />`,
  )
  console.log('✓', name)
}

const html = await readFile('index.html', 'utf8')
const block = `<!-- splash:start (automatisch erzeugt mit npm run splash) -->\n${links.join('\n')}\n    <!-- splash:end -->`
const next = html.includes('<!-- splash:start')
  ? html.replace(/<!-- splash:start[\s\S]*?<!-- splash:end -->/, block)
  : html.replace('    <title>', `    ${block}\n    <title>`)
await writeFile('index.html', next)
console.log('index.html aktualisiert')
