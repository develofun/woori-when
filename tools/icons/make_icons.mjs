// 앱 아이콘 만들기: SVG를 크로미움으로 그려 PNG로 저장한다. 실행: npx playwright install chromium && node tools/icons/make_icons.mjs
import { chromium } from 'playwright'
const svg = rounded => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#20344b"/>
<rect x="122" y="140" width="268" height="250" rx="34" fill="#f8fbff"/>
<path d="M122 206v-32a34 34 0 0 1 34-34h200a34 34 0 0 1 34 34v32z" fill="#ec9259"/>
<path d="M188 112v54M324 112v54" stroke="#f8fbff" stroke-width="24" stroke-linecap="round"/>
<path d="m194 296 44 44 82-88" fill="none" stroke="#20344b" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const browser = await chromium.launch()
for (const [path, size, rounded] of [['icons/Icon-192.png', 192, true], ['icons/Icon-512.png', 512, true],
  ['icons/Icon-maskable-192.png', 192, false], ['icons/Icon-maskable-512.png', 512, false], ['icons/apple-touch-icon.png', 180, false], ['favicon.png', 32, true]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<body style="margin:0"><div style="width:${size}px;height:${size}px">${svg(rounded)}</div>`)
  await page.screenshot({ path: `public/${path}`, omitBackground: true })
  await page.close()
}
await browser.close()
