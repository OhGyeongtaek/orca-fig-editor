<script setup>
import { computed, nextTick, ref, watch, shallowReactive, onMounted, onUnmounted } from 'vue'
import { createEditor, createDefaultEditorState, getNodeEditCapability } from '@open-pencil/core'
import { provideEditor } from '@open-pencil/vue'
import { CanvasRoot, CanvasSurface } from '@open-pencil/vue/canvas'
import { textInk } from './text.js'
import { figDigest, saveFig } from './fig.js'
import { selectionInfo } from './selection.js'
import Selection from './Selection.vue'
import ExportMenu from './ExportMenu.vue'
import LayerActions from './LayerActions.vue'

const { file, session } = defineProps(['file', 'session'])
const { graph } = file
const stage = ref(null)
const layersOpen = ref(true)
const propertiesOpen = ref(true)
const layerActions = ref(null)
const menu = ref(null)
const position = ref(null)
const notice = ref('')
let restoreFocus
let keyboardMenu = false
let closeTimer
let observer
const state = shallowReactive(createDefaultEditorState(graph.getPages()[0].id))
state.documentName = file.name
const editor = createEditor({
  graph,
  state,
  getViewportSize: () => ({ width: stage.value.clientWidth, height: stage.value.clientHeight })
})
editor.setReadOnly(file.readOnly || session.readOnly)
const readOnly = computed(() => state.hostRestrictions.readOnly)
const access = orca.document.onDidChange((doc) => editor.setReadOnly(file.readOnly || doc.readOnly))
provideEditor(editor)

const ready = ref(false)
const failed = ref(false)
const message = ref('')
const retry = ref(false)
const multiple = ref(false)
const expanded = ref(new Set())
const revision = ref(0)
const stamp = ref(file.stamp)
const pages = graph.getPages()
const layers = computed(() => {
  revision.value
  const rows = []
  function collect(id, depth) {
    for (const child of graph.getChildren(id)) {
      rows.push({ id: child.id, name: child.name, depth, parent: !!child.childIds.length })
      if (expanded.value.has(child.id)) collect(child.id, depth + 1)
    }
  }
  collect(state.currentPageId, 0)
  return rows
})
const selected = computed(() => {
  revision.value
  return selectionInfo(file, state.currentPageId, state.selectedIds)
})
const history = computed(() => {
  revision.value
  return { undo: editor.undo.canUndo, redo: editor.undo.canRedo }
})

async function sync() {
  if (file.readOnly) return
  const current = ++revision.value
  stamp.value = ''
  notice.value = ''
  retry.value = false
  message.value = 'Syncing edits…'
  try {
    await session.change(() => {
      const renderer = editor.renderer
      return saveFig(file, { renderer, ck: renderer?.ck, pageId: state.currentPageId })
    })
    if (current !== revision.value) return
    file.digest = figDigest(session.value)
    stamp.value = file.stamp
    message.value = 'Tab updated · Press ⌘S or Ctrl+S to save'
  } catch (error) {
    if (current !== revision.value) return
    retry.value = error.code !== 'conflict'
    message.value = retry.value
      ? 'Could not sync your changes. Try again.'
      : 'Loaded external changes to this file.'
  }
}

const unsubscribe = editor.onEditorEvent('history:changed', (change) => {
  if (change !== 'load' && change !== 'clear') sync()
})

const canDelete = computed(() => !readOnly.value && !!selected.value?.nodes.every(({ id }) =>
  !graph.closest(id, n => n.locked) && getNodeEditCapability(graph, id).editable))

function dismiss(focus = false) {
  clearTimeout(closeTimer)
  position.value = null
  if (focus) restoreFocus?.focus({ preventScroll: true })
}

function outside(event) {
  if (!position.value) return
  // Orca can briefly deactivate a keyboard-driven editor between keystrokes.
  if (event.type === 'blur' && keyboardMenu) {
    clearTimeout(closeTimer)
    closeTimer = setTimeout(dismiss, 4000)
    return
  }
  if (event.type === 'blur' || !menu.value?.contains(event.target)) dismiss()
}

function resumeMenu() {
  clearTimeout(closeTimer)
  if (position.value && keyboardMenu && document.activeElement === document.body) {
    menu.value?.querySelector('button:enabled')?.focus({ preventScroll: true })
  }
}

async function actions(event, layer) {
  if (file.readOnly || !ready.value || state.editingTextId) return
  const canvas = stage.value
  const pointer = event.type === 'contextmenu' && event.button === 2
  if (layer) {
    editor.setTool('SELECT')
    if (!state.selectedIds.has(layer.dataset.layerId)) editor.select([layer.dataset.layerId])
    if (!state.selectedIds.has(layer.dataset.layerId)) return dismiss()
  } else if (pointer) {
    const box = canvas.getBoundingClientRect()
    const at = editor.screenToCanvas(event.clientX - box.left, event.clientY - box.top)
    editor.setTool('SELECT')
    if (!editor.selectAtPoint(at.x, at.y)) return dismiss()
  }
  if (!selected.value) return
  const anchor = layer || (pointer ? canvas : event.currentTarget)
  const box = anchor.getBoundingClientRect()
  keyboardMenu = !pointer && !event.detail
  restoreFocus = anchor
  notice.value = ''
  position.value = { left: '0px', top: '0px' }
  await nextTick()
  if (!menu.value) return
  const { width, height } = menu.value.getBoundingClientRect()
  position.value = {
    layerId: layer?.dataset.layerId,
    left: Math.max(4, Math.min(pointer ? event.clientX : box.left, innerWidth - width - 4)) + 'px',
    top: Math.max(4, Math.min(pointer ? event.clientY : box.bottom, innerHeight - height - 4)) + 'px'
  }
  menu.value.querySelector('button:enabled')?.focus()
}

function choose(action) {
  if (!position.value || !selected.value) return
  dismiss(true)
  if (action === 'delete') {
    if (canDelete.value) editor.deleteSelected()
  } else if (action === 'link') layerActions.value.copy()
  else if (action === 'save') layerActions.value.saveImage()
  else if (action === 'png') layerActions.value.copyPng()
}

function menuKey(event) {
  const items = [...menu.value.querySelectorAll('button:enabled')]
  const index = items.indexOf(document.activeElement)
  const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key]
  if (next !== undefined) {
    event.preventDefault()
    items[(next + items.length) % items.length]?.focus()
  }
}

watch(selected, () => {
  notice.value = ''
  if (position.value) dismiss()
}, { flush: 'sync' })

function shortcut(event) {
  if (event.altKey && event.shiftKey && event.code === 'KeyL' && ready.value && stamp.value &&
      !state.editingTextId && !event.target.matches('input, textarea, select')) {
    event.preventDefault()
    dismiss()
    layerActions.value.open()
    return
  }
  if (position.value) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      dismiss(true)
    }
    return
  }
  if (event.shiftKey && event.key === 'F10' && !event.target.matches('input, textarea, select')) {
    event.preventDefault()
    actions({ currentTarget: event.target.tabIndex >= 0 ? event.target : stage.value }, event.target.closest('[data-layer-id]'))
    return
  }
  if (event.target.matches('input, textarea, select') || state.editingTextId) return
  if (!readOnly.value && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) editor.redoAction()
    else editor.undoAction()
  }
  if (event.key === 'Escape') {
    editor.setTool('SELECT')
    editor.clearSelection()
    multiple.value = false
  }
}
onMounted(() => {
  window.addEventListener('keydown', shortcut)
  window.addEventListener('pointerdown', outside, true)
  window.addEventListener('focusin', outside)
  window.addEventListener('focus', resumeMenu)
  window.addEventListener('blur', outside)
  let width = stage.value.clientWidth
  let height = stage.value.clientHeight
  observer = new ResizeObserver(() => {
    const w = stage.value.clientWidth
    const h = stage.value.clientHeight
    if (w && h && ready.value) editor.pan((w - width) / 2, (h - height) / 2)
    if (w && h) { width = w; height = h }
    dismiss()
  })
  observer.observe(stage.value)
})
onUnmounted(() => {
  window.removeEventListener('keydown', shortcut)
  window.removeEventListener('pointerdown', outside, true)
  window.removeEventListener('focusin', outside)
  window.removeEventListener('focus', resumeMenu)
  clearTimeout(closeTimer)
  window.removeEventListener('blur', outside)
  observer.disconnect()
  access.dispose()
  unsubscribe()
  editor.dispose()
})

async function switchPage(event) {
  editor.clearSelection()
  multiple.value = false
  await editor.switchPage(event.target.value)
  editor.zoomToFit()
}
const textFrame = computed(() => {
  const node = selected.value?.nodes.length === 1 && graph.getNode(selected.value.nodes[0].id)
  return node?.type === 'FRAME' ? node : null
})
const canAddText = computed(() => {
  const frame = textFrame.value
  return ready.value && !readOnly.value && (!frame ||
    (!graph.closest(frame.id, node => node.locked) && getNodeEditCapability(graph, frame.id).editable))
})
async function addText() {
  if (!canAddText.value) return
  propertiesOpen.value = true
  const frame = textFrame.value
  const center = editor.screenToCanvas(stage.value.clientWidth / 2, stage.value.clientHeight / 2)
  const width = frame ? Math.min(240, frame.width * 0.9) : 200
  const x = (frame ? frame.width / 2 : center.x) - width / 2
  const y = frame ? Math.max(0, frame.height - 66) : center.y - 18
  const ink = textInk(frame, graph.getNode(state.currentPageId))
  let id
  editor.setTool('SELECT')
  editor.undo.runBatch('Add text', () => {
    id = editor.createShape('TEXT', x, y, width, 36, frame?.id, 'Text')
    editor.updateNodeWithUndo(id, {
      text: 'Text', fontSize: 24, textAlignHorizontal: 'CENTER', textAutoResize: 'HEIGHT',
      fills: [{ type: 'SOLID', color: { r: ink, g: ink, b: ink, a: 1 }, visible: true, opacity: 1, blendMode: 'NORMAL' }]
    })
  })
  if (frame) expanded.value.add(frame.id)
  editor.select([id])
  await nextTick()
  document.querySelector('textarea[name="text"]')?.select()
}

function select(id, event) {
  editor.setTool('SELECT')
  editor.select([id], multiple.value || event.shiftKey || event.metaKey || event.ctrlKey)
}
async function focusLayers({ pageId, ids }) {
  const version = revision.value
  if (state.currentPageId !== pageId) await editor.switchPage(pageId)
  if (state.currentPageId !== pageId || revision.value !== version) {
    throw Error('The page or file changed. Try again.')
  }
  multiple.value = false
  editor.setTool('SELECT')
  editor.select(ids)
  for (const id of ids) {
    let parent = graph.getNode(id).parentId
    while (parent && parent !== pageId) {
      expanded.value.add(parent)
      parent = graph.getNode(parent).parentId
    }
  }
  editor.zoomToSelection()
  notice.value = 'Fitted ' + ids.length + (ids.length === 1 ? ' layer' : ' layers') + ' to the canvas.'
}
function fit() {
  ready.value = true
  editor.zoomToFit()
}
</script>

<template>
  <header>
    <div class="actions panes" role="group" aria-label="Panels">
      <button aria-label="Layers panel" :aria-expanded="layersOpen" aria-controls="layers"
        :title="layersOpen ? 'Hide layers' : 'Show layers'" @click="layersOpen = !layersOpen">
        <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="2" /><path d="M8 3v14"/></svg>
      </button>
      <button aria-label="Properties panel" :aria-expanded="propertiesOpen" aria-controls="properties"
        :title="propertiesOpen ? 'Hide properties' : 'Show properties'" @click="propertiesOpen = !propertiesOpen">
        <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="2" /><path d="M12 3v14"/></svg>
      </button>
    </div>
    <strong class="brand">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M5 15 17 3l4 4L9 19l-6 2zM14 6l4 4M5 15l4 4" /></svg
      >FIG Editor for Orca
    </strong>
    <span class="title" :title="file.name">{{ file.name }}</span>
    <div class="actions" role="group" aria-label="Tools">
      <button :aria-pressed="state.activeTool === 'SELECT'" @click="editor.setTool('SELECT')">Select</button>
      <button :aria-pressed="state.activeTool === 'HAND'" @click="editor.setTool('HAND')">Pan</button>
      <button
        :disabled="readOnly"
        :aria-pressed="state.activeTool === 'RECTANGLE'"
        @click="editor.setTool('RECTANGLE')"
      >
        Rectangle
      </button>
      <button
        :disabled="readOnly"
        :aria-pressed="state.activeTool === 'ELLIPSE'"
        @click="editor.setTool('ELLIPSE')"
      >
        Ellipse
      </button>
      <button :disabled="!canAddText" @click="addText">Add text</button>
      <button
        aria-label="Undo"
        title="Undo"
        :disabled="readOnly || !history.undo"
        @click="editor.undoAction()"
      >
        ↶
      </button>
      <button
        aria-label="Redo"
        title="Redo"
        :disabled="readOnly || !history.redo"
        @click="editor.redoAction()"
      >
        ↷
      </button>
    </div>
    <!-- Orca’s accessibility tree can retain an old ID on an existing toolbar button. -->
    <span v-if="layerActions?.marker" :id="layerActions.marker" class="copy-status" role="status">Checking saved file…</span>
    <button v-if="!file.readOnly" class="more" aria-label="Layer actions" title="Layer actions (Shift+F10)" aria-haspopup="menu"
      :aria-expanded="!!position && !position.layerId" :disabled="!selected" @click="actions">•••</button>
    <button v-if="!file.readOnly" class="open-link" aria-label="Open element link" aria-haspopup="dialog"
      title="Open element link (Alt+Shift+L)" :disabled="!ready || !stamp" @click="layerActions.open()">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14l4-4M7 12l-2 2a4 4 0 0 0 5.7 5.7l3-3a4 4 0 0 0 0-5.7M17 12l2-2a4 4 0 0 0-5.7-5.7l-3 3a4 4 0 0 0 0 5.7" /></svg>
    </button>
    <div class="actions zoom">
      <button aria-label="Zoom out" @click="editor.zoomToLevel(state.zoom / 1.25)">−</button>
      <button aria-label="Fit to window" title="Fit to window" @click="editor.zoomToFit()">
        {{ Math.round(state.zoom * 100) }}%
      </button>
      <button aria-label="Zoom in" @click="editor.zoomToLevel(state.zoom * 1.25)">+</button>
    </div>
    <ExportMenu v-if="!file.readOnly" :name="file.name" :page-id="state.currentPageId" :revision="revision" :ready="ready"
      :multiple="pages.length > 1" @notice="notice = $event" />
  </header>
  <aside id="layers" :hidden="!layersOpen" class="layers" aria-label="Document layers">
    <select aria-label="Page" :value="state.currentPageId" @change="switchPage">
      <option v-for="page in pages" :key="page.id" :value="page.id">{{ page.name }}</option>
    </select>
    <div class="row">
      <h2>Layers</h2>
      <button :aria-pressed="multiple" @click="multiple = !multiple">Multi-select</button>
    </div>
    <p v-if="!layers.length">No layers on this page.</p>
    <div
      v-for="layer in layers"
      :key="layer.id"
      class="layer"
      :style="{ paddingLeft: Math.min(layer.depth, 6) * 10 + 'px' }"
    >
      <button
        v-if="layer.parent"
        :aria-label="layer.name + ' children'"
        :aria-expanded="expanded.has(layer.id)"
        @click="expanded.has(layer.id) ? expanded.delete(layer.id) : expanded.add(layer.id)"
      >
        {{ expanded.has(layer.id) ? '⌄' : '›' }}
      </button>
      <span v-else aria-hidden="true">·</span>
      <button
        :title="layer.name"
        :data-layer-id="layer.id"
        aria-haspopup="menu"
        :aria-expanded="position?.layerId === layer.id"
        :aria-pressed="state.selectedIds.has(layer.id)"
        @click="select(layer.id, $event)"
        @contextmenu.prevent="actions($event, $event.currentTarget)"
      >
        {{ layer.name || 'Unnamed layer' }}
      </button>
    </div>
  </aside>
  <section class="stage" ref="stage" tabindex="0" aria-label="Canvas" @pointerdown.capture="$event.button === 2 && $event.stopPropagation()"
    @mousedown.capture="$event.button === 2 && $event.stopPropagation()" @contextmenu.prevent.capture="actions">
    <CanvasRoot @ready="fit" @failed="failed = true">
      <CanvasSurface aria-label="Design canvas" />
    </CanvasRoot>
    <p v-if="!ready" class="loading" role="status">
      {{ failed ? 'Canvas unavailable. Check WebGL.' : 'Loading canvas…' }}
    </p>
  </section>
  <div v-if="position" ref="menu" class="context" role="menu" aria-label="Layer actions"
    :style="{ left: position.left, top: position.top }" @keydown="menuKey" @contextmenu.prevent>
    <span>{{ selected.nodes.length === 1 ? selected.nodes[0].name : selected.nodes.length + ' layers' }}</span>
    <small id="copy-warning">Links include the full file path</small>
    <button role="menuitem" aria-describedby="copy-warning" :disabled="!stamp || selected.nodes.length > 100" @click="choose('link')">Copy element link</button>
    <button role="menuitem" @click="choose('png')">Copy as PNG</button>
    <button role="menuitem" @click="choose('save')">Save PNG…</button>
    <button role="menuitem" class="delete" :disabled="!canDelete" @click="choose('delete')">Delete</button>
  </div>
  <Selection :hidden="!propertiesOpen" :info="selected" :read-only="readOnly" />
  <LayerActions v-if="!file.readOnly" ref="layerActions" :info="selected" :file="file" :stamp="stamp"
    :navigate="focusLayers" @notice="notice = $event" />
  <footer>
    <span v-if="file.readOnly" role="status">Read-only · .pen files are view-only and are never saved.</span>
    <span v-else-if="readOnly">Read-only</span>
    <span role="status">{{ notice || message || 'Shift-click to select multiple layers.' }}</span>
    <button v-if="retry && !readOnly" @click="sync">Retry</button>
    <span class="count">{{ state.selectedIds.size }} selected</span>
  </footer>
</template>
