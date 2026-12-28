import { build } from 'esbuild'
import { compileScript, parse } from 'vue/compiler-sfc'
import { copyFile, readFile, readdir } from 'node:fs/promises'
import { basename } from 'node:path'
import { writeNotices } from './notices.mjs'

if ((await readdir('editor')).some(file => /\.(ttf|otf)$/i.test(file))) {
  throw Error('Use a clean checkout with the bundled WOFF2 fonts before building.')
}

const decode = { 'woff2-encoder/decompress': './src/woff2.js' }
const unused = /^(unifont|\.\.\/design-jsx\/renderer\.js|shaders\/.*|elkjs\/.*)$/
function offlineAssets(builder) {
  builder.onResolve({ filter: unused }, ({ path }) => ({ path, namespace: 'offline' }))
  builder.onLoad({ filter: /.*/, namespace: 'offline' }, () => ({ contents: 'module.exports = {}' }))
}

const output = await build({
  entryPoints: ['src/main.js'],
  outfile: 'editor/bundle.js',
  platform: 'browser',
  alias: decode,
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
        offlineAssets(builder)
        builder.onResolve(
          { filter: /^(node:.*|module)$/ },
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
// The offline sample generator uses the same adjacent taffy.wasm as the editor.
const samples = await build({
  entryPoints: ['scripts/sample.mjs'],
  outfile: 'editor/sample.mjs',
  platform: 'node',
  target: 'node24',
  format: 'esm',
  alias: decode,
  minify: true,
  bundle: true,
  metafile: true,
  legalComments: 'inline',
  plugins: [{ name: 'offline-samples', setup: offlineAssets }]
})
await writeNotices({
  ...samples.metafile.outputs['editor/sample.mjs'].inputs,
  ...output.metafile.outputs['editor/bundle.js'].inputs,
  ...server.metafile.outputs['mcp/fig-links.cjs'].inputs
})
for (const asset of [
  '@open-pencil/canvaskit/dist/canvaskit.wasm',
  '@open-pencil/taffy/dist/taffy.wasm',
  'harfbuzzjs/dist/harfbuzz.wasm',
  '@open-pencil/core/assets/CaveatVariable.woff2'
])
  await copyFile('node_modules/' + asset, 'editor/' + basename(asset))
