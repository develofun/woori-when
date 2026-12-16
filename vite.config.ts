import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
// 빌드 결과 목록을 넣어 서비스 워커를 만든다. 내용이 바뀌면 버전도 바뀐다.
function serviceWorker(): Plugin {
  return { name: 'service-worker', apply: 'build', generateBundle(_, bundle) {
    const hash = createHash('sha256')
    for (const [name, item] of Object.entries(bundle)) hash.update(name + (item.type === 'chunk' ? item.code : item.source))
    const fixed = ['manifest.json', 'favicon.png', 'icons/Icon-192.png', 'data/directory.json', 'data/places/index.json']
    for (const name of fixed) hash.update(readFileSync(`public/${name}`))
    const files = ['./', ...Object.keys(bundle).filter(n => n !== 'index.html' && /\.(js|css)$/.test(n)), ...fixed]
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync('src/sw.js', 'utf8')
      .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)) })
  } }
}
export default defineConfig({ base: '/woori-when/', plugins: [react(), serviceWorker()], build: { chunkSizeWarningLimit: 1200 } })
