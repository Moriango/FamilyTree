<script setup lang="ts">
import type { Connection } from '../types'

defineProps<{
  connection: Connection | null
}>()

defineEmits<{
  close: []
}>()
</script>

<template>
  <section v-if="connection" class="bar" role="status" aria-live="polite">
    <div>
      <p class="title">{{ connection.title }}</p>
      <p v-if="connection.detail" class="detail">{{ connection.detail }}</p>
      <p v-if="connection.chain" class="chain">
        {{ connection.chain }}
        <span v-if="connection.steps.length"> · {{ connection.steps.join(' · ') }}</span>
      </p>
    </div>
    <button type="button" @click="$emit('close')">Clear</button>
  </section>
</template>

<style scoped>
.bar {
  position: fixed;
  z-index: 5;
  top: 22%;
  left: 50%;
  display: flex;
  width: min(640px, calc(100% - 32px));
  gap: 16px;
  align-items: flex-start;
  transform: translateX(-50%);
  border-radius: 18px;
  background: var(--banner);
  padding: 16px 16px 16px 20px;
  color: var(--on-accent);
  box-shadow: 0 18px 44px var(--shadow);
}

button {
  flex: 0 0 auto;
  border: 0;
  border-radius: 999px;
  background: var(--wash);
  padding: 8px 12px;
  color: var(--ink);
  cursor: pointer;
}

.title {
  margin: 0;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 22px;
}

.detail,
.chain {
  margin: 4px 0 0;
  color: var(--banner-muted);
  font-size: 14px;
}
</style>
