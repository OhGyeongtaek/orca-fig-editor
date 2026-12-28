import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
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
