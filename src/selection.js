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

export function resolveLink(input, file) {
  const invalid = 'Paste a complete element link. A file link cannot select layers.'
  if (input.length > 2500) throw Error(invalid)
  const link = input.trim()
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
  return { pageId, ids }
}
