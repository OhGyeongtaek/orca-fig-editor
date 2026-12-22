<script setup>
import { computed, nextTick, ref, shallowReactive, onMounted, onUnmounted } from 'vue'
import { createEditor, createDefaultEditorState, getNodeEditCapability } from '@open-pencil/core'
import { provideEditor } from '@open-pencil/vue'
import { CanvasRoot, CanvasSurface } from '@open-pencil/vue/canvas'
import { textInk } from './text.js'
import { saveFig } from './fig.js'
import { resolveLink, selectionInfo } from './selection.js'
import Selection from './Selection.vue'

const { file, session } = defineProps(['file', 'session'])
const { graph } = file
const stage = ref(null)
const state = shallowReactive(createDefaultEditorState(graph.getPages()[0].id))
state.documentName = file.name
const editor = createEditor({
  graph,
  state,
  getViewportSize: () => ({ width: stage.value.clientWidth, height: stage.value.clientHeight })
})
editor.setReadOnly(session.readOnly)
const readOnly = computed(() => state.hostRestrictions.readOnly)
const access = orca.document.onDidChange((doc) => editor.setReadOnly(doc.readOnly))
provideEditor(editor)

const ready = ref(false)
const failed = ref(false)
const message = ref('')
const retry = ref(false)
const multiple = ref(false)
const expanded = ref(new Set())
const revision = ref(0)
const stamp = ref(file.stamp)
const received = ref('')
const feedback = ref('')
const opening = ref(false)
const linkInput = ref(null)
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
  const current = ++revision.value
  stamp.value = ''
  feedback.value = ''
  retry.value = false
  message.value = 'Syncing edits…'
  try {
    await session.change(() => {
      const renderer = editor.renderer
      return saveFig(file, { renderer, ck: renderer?.ck, pageId: state.currentPageId })
    })
    if (current !== revision.value) return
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

function shortcut(event) {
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
onMounted(() => window.addEventListener('keydown', shortcut))
onUnmounted(() => {
  window.removeEventListener('keydown', shortcut)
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
async function openLink() {
  if (opening.value || !ready.value || !stamp.value) return
  opening.value = true
  feedback.value = ''
  try {
    const version = revision.value
    const { pageId, ids } = resolveLink(received.value, file)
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
    received.value = ''
    feedback.value = 'Fitted ' + ids.length + (ids.length === 1 ? ' layer' : ' layers') + ' to the canvas.'
  } catch (error) {
    feedback.value = error.message || 'Cannot open this selection. Check the link and file.'
    linkInput.value?.focus()
    linkInput.value?.select()
  } finally {
    opening.value = false
  }
}
function fit() {
  ready.value = true
  editor.zoomToFit()
}
</script>

<template>
  <header>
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
      >OpenPencil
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
    <div class="actions zoom">
      <button aria-label="Zoom out" @click="editor.zoomToLevel(state.zoom / 1.25)">−</button>
      <button aria-label="Fit to window" title="Fit to window" @click="editor.zoomToFit()">
        {{ Math.round(state.zoom * 100) }}%
      </button>
      <button aria-label="Zoom in" @click="editor.zoomToLevel(state.zoom * 1.25)">+</button>
    </div>
  </header>
  <aside class="layers" aria-label="Document layers">
    <select aria-label="Page" :disabled="opening" :value="state.currentPageId" @change="switchPage">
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
        :aria-pressed="state.selectedIds.has(layer.id)"
        @click="select(layer.id, $event)"
      >
        {{ layer.name || 'Unnamed layer' }}
      </button>
    </div>
  </aside>
  <section class="stage" ref="stage" aria-label="Canvas">
    <CanvasRoot @ready="fit" @failed="failed = true">
      <CanvasSurface aria-label="Design canvas" />
    </CanvasRoot>
    <p v-if="!ready" class="loading" role="status">
      {{ failed ? 'Canvas unavailable. Check WebGL.' : 'Loading canvas…' }}
    </p>
  </section>
  <Selection :info="selected" :ready="ready" :read-only="readOnly" :stamp="stamp" :edited="revision > 0">
    <form class="follow" @submit.prevent="openLink">
      <label>Element link
        <input ref="linkInput" v-model="received" name="element-link" type="text" autocomplete="off"
          spellcheck="false" autocapitalize="off" placeholder="#openpencil-fig/…" :readonly="opening"
          @input="feedback = ''" />
      </label>
      <button class="outlined" :disabled="!ready || !stamp || opening">
        {{ opening ? 'Opening…' : 'Open element link' }}
      </button>
      <p role="status" aria-atomic="true">{{ feedback || 'Paste a link from this FIG to find its layers.' }}</p>
    </form>
  </Selection>
  <footer>
    <span v-if="readOnly">Read-only</span>
    <span v-else role="status">{{ message || 'Shift-click to select multiple layers.' }}</span>
    <button v-if="retry && !readOnly" @click="sync">Retry</button>
    <span class="count">{{ state.selectedIds.size }} selected</span>
  </footer>
</template>
