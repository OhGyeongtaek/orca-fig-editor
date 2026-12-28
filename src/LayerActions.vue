<script setup>
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { useEditor } from '@open-pencil/vue'
import { exportBounds, renderNodesToImage } from '@open-pencil/core/io/formats/raster'
import { copyLink, matchesTab, resolveLink } from './selection.js'

const { file, info, stamp, navigate } = defineProps(['file', 'info', 'stamp', 'navigate'])
const emit = defineEmits(['notice'])
const editor = useEditor()
const dialog = ref(null)
const mode = ref('')
const path = ref('')
const text = ref('')
const error = ref('')
const busy = ref(false)
const navigating = ref(false)
const marker = ref('')
let savedPath = ''
let request = 0

function close() {
  request++
  marker.value = ''
  busy.value = false
  navigating.value = false
  mode.value = ''
  path.value = ''
  text.value = ''
  error.value = ''
  dialog.value?.close()
}

onUnmounted(close)
watch(() => info, () => {
  if (mode.value !== 'open') close()
})

async function show(kind, message = '') {
  mode.value = kind
  error.value = message
  await nextTick()
  if (!dialog.value || mode.value !== kind) return
  if (!dialog.value.open) dialog.value.showModal()
  const field = dialog.value.querySelector('input, textarea, button.primary')
  field?.focus()
  field?.select?.()
}

function open() {
  if (busy.value) return
  request++
  path.value = savedPath
  show('open')
}

async function follow() {
  const ticket = ++request
  const version = file.digest
  busy.value = true
  try {
    const target = resolveLink(text.value, file, path.value)
    if (text.value.startsWith('/')) {
      // Never take the path to probe from the pasted link.
      const matches = await matchesTab(path.value, version)
      if (ticket !== request) return
      if (!matches || file.digest !== version || !stamp) throw Error('Check the path and save this FIG before opening the link.')
    }
    // Page switches cannot be interrupted once the editor starts them.
    navigating.value = true
    await navigate(target)
    if (ticket !== request) return
    if (text.value.startsWith('/')) savedPath = path.value
    close()
  } catch (cause) {
    if (ticket === request) error.value = cause.message || 'Check this link and try again.'
  } finally {
    if (ticket === request) {
      navigating.value = false
      busy.value = false
    }
  }
}

async function copy() {
  if (!info || !stamp || busy.value) return
  const ticket = ++request
  const target = info
  const version = file.digest
  busy.value = true
  let active
  if (!mode.value) {
    // A previously verified path may now refer to an identical copy in another tab.
    path.value = ''
    marker.value = 'openpencil-' + crypto.randomUUID()
    await nextTick()
    try {
      if (ticket !== request || target !== info || !stamp || version !== file.digest) return
      active = await orca.plugin.request('fig.active', {
        marker: marker.value, sha256: version, id: target.nodes.length === 1 ? target.nodes[0].id : ''
      })
    } catch {
      // Other hosts may not expose this tab through macOS accessibility.
    }
    if (ticket !== request || target !== info) return
    marker.value = ''
    if (active?.status === 'uncertain') {
      close()
      emit('notice', 'Could not verify the copy. Check the clipboard before pasting.')
      return
    }
    if (active?.status === 'conflict' || version !== file.digest || !stamp) {
      busy.value = false
      savedPath = ''
      emit('notice', 'File or clipboard changed. Nothing copied. Save this FIG and try again.')
      return
    }
    if (active?.status === 'verified' || active?.status === 'copied') path.value = active.path
    if (!path.value) {
      busy.value = false
      return show('path')
    }
  }
  const value = copyLink(target, file, path.value)
  const matches = value && (active?.path || await matchesTab(path.value, version))
  if (ticket !== request || target !== info) return
  if (!matches || !stamp || file.digest !== version) {
    busy.value = false
    savedPath = ''
    return show('path', 'Check the path and save this FIG first. Nothing copied.')
  }
  savedPath = path.value
  if (active?.status === 'copied') {
    close()
    emit('notice', 'Link copied with the saved FIG path.')
    return
  }
  try {
    // A legacy copy command can return true without updating the host clipboard.
    if (!document.hasFocus() || navigator.userActivation?.isActive === false) throw Error()
    const write = navigator.clipboard?.writeText?.(value)
    if (typeof write?.then !== 'function') throw Error()
    await write
    if (ticket !== request) return
    close()
    emit('notice', 'Link copied with the saved FIG path.')
  } catch {
    if (ticket !== request) return
    busy.value = false
    text.value = value
    show('manual')
  }
}

function imageData() {
  const ids = info.nodes.map(n => n.id)
  const { graph, renderer } = editor
  const box = exportBounds(graph, ids)
  if (!box || !renderer) throw Error()
  const scale = Math.min(1, 2048 / Math.max(box.maxX - box.minX, box.maxY - box.minY))
  const data = renderNodesToImage(renderer.ck, renderer, graph, info.pageId, ids, { format: 'PNG', scale })
  if (!data) throw Error()
  return data
}

async function writeImage(data, ticket) {
  // Split large PNGs so each JSON message stays within Orca's frame request limit.
  const encoded = data.toBase64()
  const size = 192 * 1024
  const id = crypto.randomUUID()
  for (let offset = 0; offset < encoded.length; offset += size) {
    const input = encoded.length <= size ? encoded :
      { id, offset, total: encoded.length, chunk: encoded.slice(offset, offset + size) }
    const status = await orca.plugin.request('fig.copyPng', input)
    if (request !== ticket) return
    if (offset + size < encoded.length) {
      if (status !== 'more') throw Error()
      continue
    }
    if (status === 'copied') return
    if (status !== 'unsupported') throw Error()
    const blob = new Blob([data], { type: 'image/png' })
    const write = navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    if (typeof write?.then !== 'function') throw Error()
    await write
  }
}

async function copyPng() {
  if (!info || busy.value) return
  const ticket = ++request
  busy.value = true
  try {
    await writeImage(imageData(), ticket)
    if (ticket === request) emit('notice', 'PNG copied.')
  } catch {
    if (ticket === request) emit('notice', 'Could not copy PNG. Try again or choose Save PNG.')
  } finally {
    if (ticket === request) busy.value = false
  }
}

async function saveImage() {
  if (!info || busy.value) return
  const ticket = ++request
  busy.value = true
  try {
    const { status } = await orca.files.saveAs({ data: imageData(), mimeType: 'image/png', suggestedName: 'selection.png' })
    if (ticket === request) {
      close()
      emit('notice', status === 'saved' ? 'PNG saved.' : 'Save cancelled.')
    }
  } catch {
    if (ticket === request) {
      busy.value = false
      emit('notice', 'Could not export the selection as PNG.')
    }
  }
}

function submit() {
  if (busy.value) return
  if (mode.value === 'path') copy()
  if (mode.value === 'open') follow()
}

defineExpose({ copy, copyPng, saveImage, open, marker })
</script>

<template>
  <dialog ref="dialog" aria-labelledby="action-title" @keydown.stop @cancel.prevent="!navigating && close()">
    <form v-if="mode" @submit.prevent="submit">
      <h2 id="action-title">
        {{ { path: 'Copy element link', open: 'Open element link', manual: 'Copy manually' }[mode] }}
      </h2>
      <label v-if="mode === 'open'">Element link
        <input v-model="text" name="element-link" placeholder="/folder/design.fig#node=12:34" required
          :readonly="busy" autocomplete="off" spellcheck="false" autocapitalize="off" @input="error = ''" />
      </label>
      <template v-if="mode === 'path' || (mode === 'open' && text.startsWith('/'))">
        <label>Saved FIG path
          <input v-model="path" name="saved-path" placeholder="/folder/design.fig" required
            :readonly="busy" autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="path-help" @input="error = ''" />
        </label>
        <p id="path-help">
          Enter this file’s absolute path to verify the saved FIG (32 MiB max).
          Copies share your full path. Multi-select includes document, page and layer names and IDs. Check the exact path if you have identical copies.
        </p>
      </template>
      <template v-if="mode === 'manual'">
        <p>Automatic copy unavailable. Press ⌘C or Ctrl+C to copy the selected link.</p>
        <textarea aria-label="Copy manually" readonly name="manual-link" :value="text" spellcheck="false" @focus="$event.target.select()" />
      </template>
      <p v-if="busy" role="status">{{ navigating ? 'Opening…' : 'Working…' }}</p>
      <p role="alert" v-if="error">{{ error }}</p>
      <div class="choices">
        <button type="button" :disabled="navigating" @click="close">{{ mode === 'manual' ? 'Done' : 'Cancel' }}</button>
        <button v-if="mode !== 'manual'" class="primary" :disabled="busy">
          {{ mode === 'path' ? 'Copy link' : 'Open' }}
        </button>
      </div>
    </form>
  </dialog>
</template>
