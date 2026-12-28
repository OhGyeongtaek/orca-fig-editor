<script setup>
import { textChanges } from './text.js'
import { computed, ref, watch } from 'vue'
import { getNodeEditCapability } from '@open-pencil/core'
import { useEditor } from '@open-pencil/vue'

const { info, readOnly } = defineProps(['info', 'readOnly'])
const editor = useEditor()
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
watch(() => info, () => {
  result.value = ''
  draft = undefined
  range = undefined
})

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

</script>

<template>
  <aside id="properties" class="inspect" aria-label="Selection properties">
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
    </template>
    <p role="status" v-if="result">{{ result }}</p>
  </aside>
</template>
