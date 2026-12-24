<script setup lang="ts">
import { computed } from 'vue'
import { bioParts } from '../bio'

const props = defineProps<{
  text: string
}>()

const parts = computed(() => bioParts(props.text))
</script>

<template>
  <p class="bio">
    <template v-for="(part, index) in parts" :key="index">
      <br v-if="part.kind === 'break'" />
      <a v-else-if="part.kind === 'link'" :href="part.href" target="_blank" rel="noopener noreferrer">{{ part.text }}</a>
      <template v-else>{{ part.text }}</template>
    </template>
  </p>
</template>

<style scoped>
.bio {
  color: var(--body);
  line-height: 1.5;
}

a {
  color: var(--quiet);
}
</style>
