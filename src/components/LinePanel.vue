<script setup lang="ts">
import type { Person } from '../types'

defineProps<{
  color: string
  title: string
  detail: string
  people: Person[]
}>()

defineEmits<{
  close: []
  open: [id: string]
}>()
</script>

<template>
  <div class="overlay" role="presentation" @click.self="$emit('close')">
    <aside class="panel" role="dialog" aria-modal="true" aria-label="Line connection">
      <button type="button" class="quiet close" @click="$emit('close')">Close</button>
      <p class="key"><span class="swatch" :style="{ background: color }"></span> This color</p>
      <h2>{{ title }}</h2>
      <p v-if="detail" class="detail">{{ detail }}</p>
      <p class="eyebrow">On this line</p>
      <ul>
        <li v-for="person in people" :key="person.id">
          <button type="button" @click="$emit('open', person.id)">{{ person.name }}</button>
        </li>
      </ul>
    </aside>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  z-index: 6;
  inset: 0;
  display: grid;
  place-items: center;
  background: var(--overlay);
  padding: 24px;
}

.panel {
  position: relative;
  width: min(420px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  border-radius: 20px;
  background: var(--paper);
  padding: 28px 24px;
}

.close {
  position: absolute;
  z-index: 1;
  top: 16px;
  right: 16px;
  background: var(--paper);
  box-shadow: 0 0 0 1px var(--line);
}

.key {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.swatch {
  width: 28px;
  height: 8px;
  border-radius: 999px;
}

h2 {
  margin: 12px 0 0;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 28px;
  font-weight: 500;
  line-height: 1.15;
}

.detail {
  color: var(--body);
  line-height: 1.5;
}

.eyebrow {
  margin: 18px 0 8px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

ul {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

button,
.quiet {
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  padding: 10px 14px;
  color: var(--on-accent);
  cursor: pointer;
}

ul button {
  width: 100%;
  border-radius: 12px;
  background: var(--wash);
  color: var(--ink);
  text-align: left;
}

.quiet {
  background: transparent;
  color: var(--quiet);
}

.close.quiet {
  background: var(--paper);
}
</style>
