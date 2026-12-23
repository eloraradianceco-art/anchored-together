// Renders the app icon (scripts/icon.html) to public/icon.png (1024), icon-512.png and icon-192.png.
let chromium; try { ({ chromium } = require('playwright')) } catch { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')) }
const path = require('path')
;(async () => {
  const b = await chromium.launch()
  for (const [size, name] of [[1024, 'icon.png'], [512, 'icon-512.png'], [192, 'icon-192.png']]) {
    const p = await b.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: size / 1024 })
    await p.goto('file://' + path.resolve(__dirname, 'icon.html'))
    await p.screenshot({ path: path.resolve(__dirname, '../public', name), clip: { x: 0, y: 0, width: 1024, height: 1024 } })
    await p.close()
  }
  await b.close(); console.log('icons written')
})()
