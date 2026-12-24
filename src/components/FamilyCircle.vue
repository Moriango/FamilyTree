<script setup lang="ts">
import type { CirclePerson } from '../family'

defineOptions({ name: 'FamilyCircle' })

defineProps<{
  nodes: CirclePerson[]
  names: Record<string, string>
  selectedId: string | null
  nested?: boolean
  showRole?: boolean
  oldestId?: string | null
}>()

defineEmits<{
  select: [id: string]
}>()
</script>

<template>
  <ul v-if="nodes.length" class="circle-list" :class="{ nested }">
    <li v-for="node in nodes" :key="node.id">
      <button type="button" :class="{ selected: node.id === selectedId }" :aria-pressed="node.id === selectedId" @click="$emit('select', node.id)">
        <span>{{ names[node.id] ?? 'Unknown' }}</span>
        <span v-if="showRole !== false && node.label" class="role">{{ node.label }}</span>
        <span v-if="node.id === oldestId" class="tag">Oldest</span>
        <span v-if="node.marriedIn && !(showRole !== false && node.label)" class="tag">Married in</span>
      </button>
      <FamilyCircle
        v-if="node.children.length"
        nested
        :nodes="node.children"
        :names="names"
        :selected-id="selectedId"
        :show-role="showRole"
        :oldest-id="oldestId"
        @select="$emit('select', $event)"
      />
    </li>
  </ul>
</template>

<style scoped>
.circle-list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.circle-list.nested {
  padding-left: 14px;
}

button {
  width: 100%;
  border: 0;
  border-radius: 12px;
  background: var(--wash);
  padding: 8px 10px;
  color: var(--ink);
  cursor: pointer;
  text-align: left;
}

button.selected {
  box-shadow: inset 0 0 0 2px var(--selected);
}

.role,
.tag {
  margin-left: 6px;
  color: var(--muted);
  font-size: 13px;
}

.tag {
  color: var(--quiet);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
</style>
