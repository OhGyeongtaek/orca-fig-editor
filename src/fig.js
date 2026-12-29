import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { penFormat } from '@open-pencil/core/io'
import { parseFigFile, exportFigFile } from '@open-pencil/core/io/formats/fig'
import { readZipDirectory, zipEntryContents, readFigArchiveMeta } from '@open-pencil/fig'

const isIdentity = (entry) => entry.pluginId === 'orca-fig-elements' && entry.key === 'identity'

function documentName(bytes) {
  const meta = readZipDirectory(bytes)?.find((item) => item.name === 'meta.json')
  if (!meta || meta.size > 1024 * 1024) return
  const parsed = readFigArchiveMeta(new TextDecoder().decode(zipEntryContents(bytes, meta)))
  if (parsed.success) return parsed.output.file_name
}

export function figDigest(bytes) {
  return bytesToHex(sha256(new Uint8Array(bytes)))
}

export async function openFig(bytes) {
  const graph = await parseFigFile(bytes, { populate: 'all' })
  if (!graph.getPages().length) throw Error('This file contains no pages.')
  const root = graph.getNode(graph.rootId)
  // Orca는 경로를 주지 않으며 서로 다른 FIG가 같은 루트 ID를 가질 수 있다.
  const stored = root.pluginData?.find(isIdentity)?.value
  const match = /^([a-f0-9]{64}):([a-f0-9]{64})$/.exec(stored)
  const digest = figDigest(bytes)
  return {
    graph,
    digest,
    name: documentName(new Uint8Array(bytes)) || root.name,
    stamp: match?.[1] ?? digest,
    originalStamp: match?.[2]
  }
}

export async function saveFig(file, preview) {
  const { graph, name } = file
  // 첫 편집 때 독립 사본에 새 ID를 부여하되 원본에서 만든 기존 링크도 유지한다.
  if (!file.originalStamp) {
    const stamp = bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
    const data = graph.getNode(graph.rootId).pluginData ?? []
    const entry = { pluginId: 'orca-fig-elements', key: 'identity', value: stamp + ':' + file.stamp }
    graph.updateNode(graph.rootId, { pluginData: [...data.filter((item) => !isIdentity(item)), entry] })
    file.originalStamp = file.stamp
    file.stamp = stamp
  }
  const bytes = await exportFigFile(graph, { documentName: name, ...preview })
  return bytes.slice().buffer
}

// .pen is JSON text, so its first non-blank byte is '{' (after an optional UTF-8 BOM). FIG always
// starts with a binary header.
function looksLikePen(bytes) {
  const data = new Uint8Array(bytes)
  let at = data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf ? 3 : 0
  while (at < data.length && [0x20, 0x09, 0x0a, 0x0d].includes(data[at])) at++
  return data[at] === 0x7b
}

// fileType is the manifest suffix Orca matched (no dot). Without it the content decides.
export function detectKind(bytes, fileType) {
  if (fileType) return fileType.replace(/^\./, '').toLowerCase() === 'pen' ? 'pen' : 'fig'
  return looksLikePen(bytes) ? 'pen' : 'fig'
}

async function openPen(bytes) {
  const { graph } = await penFormat.readDocument({ name: 'document.pen', data: new Uint8Array(bytes) })
  const [page] = graph.getPages()
  if (!page) throw Error('This file contains no pages.')
  // Orca does not provide the original file name to the editor.
  return { graph, digest: '', stamp: '', name: (page.name || 'Document') + '.pen' }
}

export async function openDocument(bytes, fileType) {
  return detectKind(bytes, fileType) === 'pen'
    ? { ...(await openPen(bytes)), kind: 'pen', readOnly: true }
    : { ...(await openFig(bytes)), kind: 'fig', readOnly: false }
}
