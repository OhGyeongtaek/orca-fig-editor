import { build } from 'esbuild'
import { compileScript, parse } from 'vue/compiler-sfc'
import { copyFile, readFile, readdir } from 'node:fs/promises'
import { basename } from 'node:path'
import { writeNotices } from './notices.mjs'

const output = await build({
  entryPoints: ['src/main.js'],
  outfile: 'editor/bundle.js',
  platform: 'browser',
  target: 'es2023',
  format: 'esm',
  minify: true,
  bundle: true,
  metafile: true,
  legalComments: 'inline',
  define: {
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
    'process.env.NODE_ENV': '"production"',
    // FIG 파서와 압축기에서 SDK의 단일 스레드 경로를 사용한다.
    Worker: 'undefined'
  },
  plugins: [
    {
      name: 'offline-editor',
      setup(builder) {
        builder.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
          const filename = basename(path)
          const { descriptor, errors } = parse(await readFile(path, 'utf8'), { filename })
          if (errors.length) throw errors[0]
          return {
            contents: compileScript(descriptor, { id: filename, isProd: true, inlineTemplate: true }).content
          }
        })
        // Node 전용 코드, 온라인 폰트, 동적 JSX와 셰이더, 다이어그램 정렬은 포함하지 않는다.
        builder.onResolve(
          { filter: /^(node:.*|module|unifont|\.\.\/design-jsx\/renderer\.js|shaders\/.*|elkjs\/.*)$/ },
          ({ path }) => ({ path, namespace: 'offline' })
        )
        builder.onResolve({ filter: /^\.\/locales\// }, (args) => {
          if (
            args.importer.replaceAll('\\', '/').endsWith('/vue/dist/i18n/create.js') &&
            !args.path.includes('/ko/')
          ) {
            return { path: args.path, namespace: 'offline' }
          }
        })
        builder.onLoad({ filter: /.*/, namespace: 'offline' }, () => ({ contents: 'module.exports = {}' }))
      }
    }
  ]
})
const server = await build({
  entryPoints: ['mcp/server.mjs'],
  outfile: 'mcp/fig-links.cjs',
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  minify: true,
  bundle: true,
  metafile: true,
  legalComments: 'inline'
})
await writeNotices({
  ...output.metafile.outputs['editor/bundle.js'].inputs,
  ...server.metafile.outputs['mcp/fig-links.cjs'].inputs
})
for (const asset of [
  '@open-pencil/canvaskit/dist/canvaskit.wasm',
  '@open-pencil/taffy/dist/taffy.wasm',
  'harfbuzzjs/dist/harfbuzz.wasm',
  ...(await readdir('node_modules/@open-pencil/core/assets'))
    .filter((file) => /\.(ttf|woff2)$/.test(file))
    .map((file) => '@open-pencil/core/assets/' + file)
])
  await copyFile('node_modules/' + asset, 'editor/' + basename(asset))
