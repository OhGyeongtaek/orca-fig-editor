import { exportBounds, renderNodesToImage } from '@open-pencil/core/io/formats/raster'
// OpenPencil 0.18 ships these page helpers but omits the PDF subpath from package exports.
import { exportPDFDocument, planPDFPages, PDFPlanError } from '../node_modules/@open-pencil/core/dist/io/formats/pdf/index.js'

export class ExportError extends Error {}

export function pageSpecs(graph, currentPageId, all = false) {
  try {
    return planPDFPages(graph, { mode: all ? 'pages' : 'single', currentPageId })
  } catch (error) {
    if (error instanceof PDFPlanError) throw new ExportError(error.message)
    throw error
  }
}

export function exportName(name, page, format) {
  const clean = value => Array.from(value.replace(/[\x00-\x1f\\/:*?"<>|]/g, '-')
    .replace(/^\.+|[. ]+$/g, '').trim()).slice(0, 30).join('')
  const doc = clean(name.replace(/\.fig$/i, '')) || 'Design'
  const suffix = page == null ? '' : ' - ' + (clean(page) || 'Page')
  return doc + suffix + '.' + format
}

export function pngScale(width, height) {
  if (!(width > 0 && height > 0)) throw new ExportError('No visible content to export.')
  return Math.min(1, 8192 / Math.max(width, height))
}

export async function renderExport({ graph, renderer }, name, pageId, format, all) {
  const specs = pageSpecs(graph, pageId, all)
  const suggestedName = exportName(name, all ? null : graph.getNode(pageId).name, format)
  let bytes
  if (format === 'pdf') {
    const pdf = await exportPDFDocument(graph, specs, { renderer, title: name })
    bytes = pdf?.data
  } else {
    const [{ nodeIds }] = specs
    await renderer.prepareForExport(graph, pageId, nodeIds)
    const box = exportBounds(graph, nodeIds)
    if (!box) throw new ExportError('No visible content to export.')
    const scale = pngScale(box.maxX - box.minX, box.maxY - box.minY)
    bytes = renderNodesToImage(renderer.ck, renderer, graph, pageId, nodeIds, { format: 'PNG', scale })
  }
  if (!bytes?.length) throw new ExportError('No image was rendered. Check the page content.')
  if (bytes.length > 64 * 1024 * 1024) throw new ExportError('Export exceeds the 64 MiB save limit.')
  return { data: bytes.buffer, suggestedName, mimeType: format === 'pdf' ? 'application/pdf' : 'image/png' }
}
