<script setup>
import { textChanges } from './text.js'
import { elementLink } from './selection.js'
import { computed, nextTick, ref, watch } from 'vue'
import { getNodeEditCapability } from '@open-pencil/core'
import { useEditor } from '@open-pencil/vue'
import { exportBounds, renderNodesToImage } from '@open-pencil/core/io/formats/raster'

const { info, ready, readOnly, stamp, edited } = defineProps(['info', 'ready', 'readOnly', 'stamp', 'edited'])
const editor = useEditor()
const manual = ref(null)
const blocked = ref(false)
const result = ref('')
const single = computed(() => {
  if (info?.nodes.length !== 1) return null
  const node = editor.graph.getNode(info.nodes[0].id)
  const locked =
    !!editor.graph.closest(node.id, (layer) => layer.locked) ||
    !getNodeEditCapability(editor.graph, node.id).editable
  const text = node.type === 'TEXT' && !node.textPathData ? node.text : undefined
  return { text, id: node.id, name: node.name, x: node.x, y: node.y, width: node.width, height: node.height, locked }
})
let range
let draft
function rememberRange({ target }) {
  range = [target.selectionStart, target.selectionEnd]
}
function typeText(event) {
  const field = event.target
  const node = single.value
  if (!node || node.locked || readOnly || node.text === undefined) return
  // Preserve formatting between separate edits, then record one undo step on commit.
  draft = textChanges(draft ?? editor.graph.getNode(node.id), field.value, field.selectionStart, range)
  range = undefined
}
const link = computed(() => elementLink(info, stamp))
watch(
  [() => info, link],
  () => {
    blocked.value = false
    result.value = ''
    draft = undefined
  }
)

function update(event) {
  const field = event.target
  const key = field.name
  const node = single.value
  if (!node || readOnly || node.locked) return
  if (key === 'text') {
    if (node.text !== undefined && node.text !== field.value) {
      const changes = draft?.text === field.value ? draft : textChanges(editor.graph.getNode(node.id), field.value)
      editor.updateNodeWithUndo(node.id, changes)
    }
    return
  }
  const value = key === 'name' ? field.value.trim() : field.valueAsNumber
  if (!field.checkValidity() || (key === 'name' ? !value : !Number.isFinite(value))) {
    field.value = node[key]
    result.value = 'Check your entry.'
    return
  }
  if (node[key] !== value) editor.updateNodeWithUndo(node.id, { [key]: value })
}

function copySelection(text) {
  const field = document.createElement('textarea')
  field.readOnly = true
  field.value = text
  field.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none'
  const previous = document.activeElement
  document.body.append(field)
  try {
    field.focus({ preventScroll: true })
    field.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
    previous?.focus({ preventScroll: true })
  }
}

async function copy() {
  const current = link.value
  if (!current) return
  try {
    // The isolated frame may lose its copy gesture while awaiting Clipboard API permission.
    if (!copySelection(current)) await navigator.clipboard.writeText(current)
  } catch {
    if (current !== link.value) return
    blocked.value = true
    result.value = 'Copy blocked. Press ⌘C or Ctrl+C.'
    await nextTick()
    manual.value?.focus()
    manual.value?.select()
    return
  }
  if (current !== link.value) return
  blocked.value = false
  result.value = 'Link copied. Paste it into any chat.'
}

async function saveImage() {
  const current = info
  try {
    const ids = current.nodes.map((n) => n.id)
    const renderer = editor.renderer
    const box = exportBounds(editor.graph, ids)
    if (!box || !renderer) throw Error()
    const scale = Math.min(1, 2048 / Math.max(box.maxX - box.minX, box.maxY - box.minY))
    const data = renderNodesToImage(renderer.ck, renderer, editor.graph, current.pageId, ids, {
      format: 'PNG',
      scale
    })
    if (!data) throw Error()
    const { status } = await orca.files.saveAs({ data, mimeType: 'image/png', suggestedName: 'selection.png' })
    if (current === info) result.value = status === 'saved' ? 'PNG saved.' : 'Save cancelled.'
  } catch {
    if (current === info) result.value = 'Could not export the selection as PNG.'
  }
}
</script>

<template>
  <aside class="inspect" aria-label="Selection properties">
    <h2>
      Selection<span v-if="info"> · {{ info.nodes.length }}</span>
    </h2>
    <p v-if="!info">Select a layer on the canvas or in the list.</p>
    <template v-else>
      <fieldset v-if="single" :disabled="readOnly || single.locked" :key="single.id" @change="update">
        <label v-if="single.text !== undefined" class="name">Text content
          <textarea name="text" :value="single.text" spellcheck="false"
            @focus="draft = undefined" @beforeinput="rememberRange" @input="typeText"
            @keydown.enter="!$event.isComposing && !$event.shiftKey && $event.target.blur()" />
        </label>
        <label class="name"
          >Layer name
          <input
            name="name"
            :value="single.name"
            autocomplete="off"
            required
            @keydown.enter="$event.target.blur()"
          />
        </label>
        <label v-for="key in ['x', 'y', 'width', 'height']" :key="key">
          {{ { x: 'X', y: 'Y', width: 'Width', height: 'Height' }[key] }}
          <input
            type="number"
            step="any"
            required
            :name="key"
            :value="single[key]"
            autocomplete="off"
            :min="['width', 'height'].includes(key) ? 0.01 : undefined"
            @keydown.enter="$event.target.blur()"
          />
        </label>
      </fieldset>
      <ul v-else>
        <li v-for="node in info.nodes" :key="node.id">
          {{ node.name }} <code>{{ node.id }}</code>
        </li>
      </ul>
      <div class="row">
        <button class="primary" :disabled="!link" @click="copy">Copy link</button>
        <button class="outlined" :disabled="!ready" @click="saveImage">Save PNG</button>
      </div>
      <label v-if="blocked">Copy manually
        <textarea ref="manual" name="manual-link" readonly :value="link" spellcheck="false"
          @focus="$event.target.select()" />
      </label>
      <p role="status" aria-atomic="true" v-if="result">{{ result }}</p>
      <p v-if="!stamp">Wait for edits to sync before copying.</p>
      <p v-else-if="!link">Select up to 100 supported layers.</p>
      <p v-else-if="edited">This link uses the current tab. Save the FIG before sharing changes.</p>
      <p v-else>The recipient needs the same FIG.</p>
    </template>
    <slot />
  </aside>
</template>
