import { activeFile } from './active.mjs'
import { registerLinks } from './links.mjs'
import { sameSavedFile } from './path.mjs'
import { makePngHandler } from './png.mjs'

export default function activate(orca) {
  registerLinks(orca)
  orca.panels.handle('fig.copyPng', makePngHandler())
  orca.panels.handle('fig.active', (input, context) => activeFile(input, context))
  orca.panels.handle('fig.matches', input => sameSavedFile(input))
}
