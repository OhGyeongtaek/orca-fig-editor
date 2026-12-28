<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { useEditor } from '@open-pencil/vue'
import { ExportError, renderExport } from './export.js'

const { name, pageId, revision, ready, multiple } = defineProps(['name', 'pageId', 'revision', 'ready', 'multiple'])
const emit = defineEmits(['notice'])
const editor = useEditor()
const menu = ref(null)
const busy = ref(false)
let disposed = false
onBeforeUnmount(() => { disposed = true })

async function save(format, all = false) {
  if (busy.value || !ready) return
  const version = revision
  const current = pageId
  const label = format.toUpperCase()
  menu.value.hidePopover()
  busy.value = true
  emit('notice', 'Preparing ' + label + '…')
  try {
    const output = await renderExport(editor, name, current, format, all)
    if (disposed) return
    if (revision !== version || current !== pageId) {
      throw new ExportError('The page changed. Export again.')
    }
    const { status } = await orca.files.saveAs(output)
    if (status === 'saved') emit('notice', label + ' exported.')
    else if (status === 'cancelled') emit('notice', 'Export cancelled.')
    else throw Error()
  } catch (error) {
    if (!disposed) emit('notice', error instanceof ExportError ? error.message : 'Could not save ' + label + '. Try again.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <button popovertarget="export-options" class="primary export" :disabled="!ready || busy">
    Export
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
      <path d="M2 4 6 8 10 4" stroke="currentColor" stroke-width="1.5" fill="none" />
    </svg>
  </button>
  <div ref="menu" id="export-options" popover role="group" aria-label="Export options" @keydown.stop>
    <strong>Current page</strong>
    <button aria-label="PDF, current page" autofocus @click="save('pdf')">PDF</button>
    <button aria-label="PNG, current page" @click="save('png')">PNG</button>
    <template v-if="multiple">
      <strong class="all-pages">All pages</strong>
      <button class="all-pages-pdf" aria-label="PDF, all pages" @click="save('pdf', true)">PDF</button>
      <small>Empty pages are skipped.</small>
    </template>
  </div>
</template>
