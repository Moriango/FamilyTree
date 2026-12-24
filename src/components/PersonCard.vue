<script setup lang="ts">
import { avatarColor, cardBirthday, monogram, sexLabel, sexSymbol } from '../people'
import type { Person } from '../types'

defineProps<{
  person: Person
  selected: boolean
  onPath: boolean
}>()

defineEmits<{
  select: []
  open: []
}>()
</script>

<template>
  <article class="card" :class="{ selected, 'on-path': onPath }" @click="$emit('select')" @dblclick.stop="$emit('open')">
    <span class="photo" :style="{ background: avatarColor(person.name) }">
      <img v-if="person.photo" :src="person.photo" :alt="`${person.name} portrait`" draggable="false" />
      <span v-else>{{ monogram(person.name) }}</span>
      <span v-if="person.isMe" class="me">You</span>
      <span v-if="sexSymbol(person.gender)" class="sex" :class="person.gender" :title="sexLabel(person.gender)">{{ sexSymbol(person.gender) }}</span>
    </span>
    <span class="name">{{ person.name }}</span>
    <span v-if="cardBirthday(person)" class="years">{{ cardBirthday(person) }}</span>
  </article>
</template>

<style scoped>
.card {
  position: absolute;
  z-index: 1;
  display: flex;
  width: 168px;
  height: 214px;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 10px 12px;
  border: 1px solid var(--card-line, var(--line));
  border-radius: var(--card-radius, 18px);
  background: var(--card, var(--paper));
  box-shadow: 0 10px 24px var(--shadow);
  color: var(--card-ink, inherit);
  text-align: center;
  cursor: pointer;
  clip-path: var(--card-clip, none);
  transition: transform 0.22s ease, box-shadow 0.22s ease, filter 0.22s ease, border-color 0.22s ease;
}

.card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--card-shine, none);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.22s ease;
}

.card:hover,
.card.selected {
  transform: var(--card-pop, translateY(-4px));
  filter: var(--card-glow, none);
  animation: var(--card-animation, none);
}

.card:hover {
  box-shadow: var(--card-pop-shadow, 0 16px 28px var(--shadow));
}

.card:hover::after,
.card.selected::after,
.card.on-path::after {
  opacity: var(--card-shine-opacity, 0);
}

.card.selected {
  z-index: 2;
  border-color: var(--selected);
  box-shadow: var(--card-selected-shadow, 0 0 0 3px var(--selected-ring));
}

.card.on-path {
  border-color: var(--path);
  box-shadow: var(--card-path-shadow, 0 0 0 3px var(--path-ring));
}

@media (prefers-reduced-motion: reduce) {
  .card:hover,
  .card.selected {
    animation: none;
  }
}

.photo {
  position: relative;
  display: grid;
  width: 148px;
  height: 112px;
  place-items: center;
  font: inherit;
  overflow: hidden;
  border-radius: var(--photo-radius, 12px);
  color: var(--on-accent);
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 32px;
}

.photo img {
  width: 100%;
  height: 100%;
  padding: 8px;
  object-fit: contain;
}

.sex {
  position: absolute;
  top: 6px;
  right: 6px;
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  border-radius: 999px;
  background: var(--card-badge, #fffdf8);
  color: var(--card-ink, var(--ink));
  font-size: 14px;
  line-height: 1;
}

.sex.man {
  color: var(--male);
}

.sex.woman {
  color: var(--female);
}

.me {
  position: absolute;
  top: 6px;
  left: 6px;
  border-radius: 999px;
  background: var(--card-badge, #fffdf8);
  padding: 2px 7px;
  color: var(--quiet);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.name {
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 16px;
  line-height: 1.2;
}

.years {
  max-width: 100%;
  overflow: hidden;
  color: var(--card-muted, var(--muted));
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
