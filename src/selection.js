import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { generatedFrameOwner } from '@open-pencil/scene-graph/generated'

export function selectionInfo({ graph }, pageId, ids) {
  if (!ids.size || !graph.getPages().some((p) => p.id === pageId)) return null
  const nodes = []
  for (const id of ids) {
    const node = graph.getNode(id)
    if (!node || id === pageId || graph.pageOf(id) !== pageId) return null
    nodes.push({ id, name: node.name })
  }
  return { rootId: graph.rootId, pageId, nodes }
}

const prefix = '#openpencil-fig/v1'
const validId = (id) => /^\d{1,10}:\d{1,10}$/.test(id)
const maxNodes = 100

export function elementLink(info, stamp) {
  if (!info || !stamp || info.nodes.length > maxNodes) return ''
  const ids = info.nodes.map((node) => node.id)
  if (![info.rootId, info.pageId, ...ids].every(validId)) return ''
  return [prefix, info.rootId, info.pageId, ids.join(','), stamp].join('/')
}

export function shareLink(info, file, path = '') {
  const link = elementLink(info, file.stamp)
  if (!link) return ''
  const data = JSON.stringify({
    ...(path ? { path } : {}),
    sha256: file.digest,
    document: { id: info.rootId, name: file.name },
    page: { id: info.pageId, name: file.graph.getNode(info.pageId).name },
    nodes: info.nodes
  })
  if (data.length > 32768) return ''
  const check = bytesToHex(sha256(new TextEncoder().encode(data)))
  return link + ' sha256(json)=' + check + ' ' + data
}

const validPath = path => typeof path === 'string' && path.length <= 4096 &&
  /^\/.+\.fig$/i.test(path) && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}#]/u.test(path) &&
  !/\/(?:\.{0,2})\//.test(path)

export function copyLink(info, file, path) {
  if (!validPath(path) || !elementLink(info, file.stamp)) return ''
  if (info.nodes.length === 1) return path + '#node=' + info.nodes[0].id
  return shareLink(info, file, path)
}

export async function matchesTab(path, digest) {
  if (!validPath(path)) return false
  try {
    return await orca.plugin.request('fig.matches', { path, sha256: digest }) === true
  } catch {
    return false
  }
}

export function resolveLink(input, file, path) {
  const invalid = 'Paste a complete element link. A file link cannot select layers.'
  if (input.length > 36000) throw Error(invalid)
  if (input.startsWith('/')) {
    const [source, id] = input.split('#node=')
    if (!validPath(source) || !validId(id) || input !== source + '#node=' + id) throw Error(invalid)
    if (!path) throw Error('Enter the saved FIG path first.')
    if (source !== path) throw Error('Open the original FIG and check its path.')
    const pageId = file.graph.pageOf(id)
    const info = selectionInfo(file, pageId, new Set([id]))
    if (!info || generatedFrameOwner(file.graph, file.graph.getNode(id))) throw Error('A page or layer was deleted or moved.')
    return { pageId, ids: [id] }
  }
  const full = input.trim()
  const link = full.split(' ', 1)[0]
  if (link.length > 2500) throw Error(invalid)
  if (!link.startsWith(prefix + '/')) throw Error(invalid)
  const parts = link.slice(prefix.length + 1).split('/')
  if (parts.length !== 4) throw Error(invalid)
  const [root, pageId, list, stamp] = parts
  const ids = list.split(',')
  if (ids.length > maxNodes || new Set(ids).size !== ids.length ||
      ![root, pageId, ...ids].every(validId) || !/^[a-f0-9]{64}$/.test(stamp)) throw Error(invalid)
  if (root !== file.graph.rootId || (file.stamp !== stamp && file.originalStamp !== stamp)) {
    throw Error('Open the original FIG to use this link.')
  }
  const selected = new Set(ids)
  if (!selectionInfo(file, pageId, selected)) throw Error('A page or layer was deleted or moved.')
  // OpenPencil은 부모와 자식을 함께 선택하거나 자동 생성한 children를 직접 선택하지 않는다.
  for (const id of ids) {
    const node = file.graph.getNode(id)
    if (generatedFrameOwner(file.graph, node) ||
        file.graph.closest(node.parentId, (parent) => selected.has(parent.id))) throw Error(invalid)
  }
  if (link !== full) {
    let data
    try {
      data = JSON.parse(full.slice(full.indexOf('{')))
    } catch {
      throw Error(invalid)
    }
    // Pasted paths are data only. Never open or probe a path from a link.
    if (data?.sha256 !== file.digest ||
        full !== shareLink(selectionInfo(file, pageId, selected), file, data.path)) {
      throw Error('This link or file changed. Copy a fresh element link.')
    }
  }
  return { pageId, ids }
}
