import { readFile, readdir, writeFile } from 'node:fs/promises'

export async function writeNotices(inputs) {
  const packages = new Set()
  for (const [file, usage] of Object.entries(inputs)) {
    if (!file.startsWith('node_modules/') || !usage.bytesInOutput) continue
    packages.add(file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)[1])
  }

  const notices = [
    'OpenPencil for Orca',
    'JavaScript dependencies were bundled and minified for this plugin.',
    'Zstandard 1.5.7 is used under the BSD-3-Clause option.',
    'See licenses/ in the editor distribution for font and native library notices.',
    (await readFile('licenses/Additional.txt', 'utf8')).trim()
  ]
  const sections = []
  for (const dir of [...packages].sort()) {
    const { name, version, license } = JSON.parse(await readFile(dir + '/package.json', 'utf8'))
    const files = (await readdir(dir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && /license|notice|copying/i.test(entry.name))
      .map((entry) => entry.name)
      .sort()
    if (!files.length) throw Error(name + ' 라이선스 누락')
    if (['@open-pencil/canvaskit', '@open-pencil/taffy'].includes(name)) {
      files.push('dist/THIRD-PARTY-NOTICES.md')
    }
    if (name === 'culori') files.push('src/okhsl/LICENSE')
    if (name === '@open-pencil/mermaid') files.push('src/upstream/MERMAID-LICENSE.txt')
    if (name === '@open-pencil/core') {
      for (const file of (await readdir(dir + '/assets')).sort()) {
        if (file.endsWith('-OFL.txt')) files.push('assets/' + file)
      }
    }
    const section = ['=== ' + name + ' ' + version + ' (' + license + ') ===']
    for (const file of files) section.push(file, (await readFile(dir + '/' + file, 'utf8')).trim())
    sections.push(section.join('\n\n'))
  }
  // npm may hoist the same package to different directories.
  const text = notices.concat(sections.sort()).join('\n\n').replaceAll('\r\n', '\n').replace(/[ \t]+$/gm, '')
  await writeFile('THIRD_PARTY_NOTICES.txt', text + '\n')
}
