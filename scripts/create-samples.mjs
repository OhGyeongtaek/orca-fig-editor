import { mkdtemp, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { orbit, study } from '../editor/sample.mjs'

const folder = await mkdtemp(resolve('Orbit-'))
await writeFile(resolve(folder, 'Orbit.fig'), orbit, { flag: 'wx' })
await writeFile(resolve(folder, 'Orbit-Study.fig'), study, { flag: 'wx' })
console.log(folder)
