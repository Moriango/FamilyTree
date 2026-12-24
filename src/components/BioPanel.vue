<script setup lang="ts">
import { computed } from 'vue'
import { avatarColor, compareBirth, formatBirthday, monogram, sexLabel, sexSymbol } from '../people'
import type { Person } from '../types'

const props = defineProps<{
  person: Person | null
  people: Person[]
}>()

defineEmits<{
  edit: []
  remove: []
  close: []
  makeMe: []
}>()

const parents = computed(() => related(props.person?.parentIds ?? []))
const spouses = computed(() => related(props.person?.spouseIds ?? []))
const children = computed(() =>
  props.people.filter((person) => props.person && person.parentIds.includes(props.person.id)).sort(compareBirth),
)

function related(ids: string[]): Person[] {
  return ids.map((id) => props.people.find((person) => person.id === id)).filter((person): person is Person => Boolean(person))
}

function label(list: Person[]): string {
  return list.map((person) => person.name).join(', ')
}
</script>

<template>
  <div v-if="person" class="overlay" role="presentation" @click.self="$emit('close')">
    <aside class="panel" role="dialog" aria-modal="true" :aria-label="person.name">
      <button type="button" class="quiet close" @click="$emit('close')">Close</button>
      <div class="portrait" :class="{ 'has-photo': person.photo }" :style="{ background: avatarColor(person.name) }">
        <img v-if="person.photo" :src="person.photo" :alt="`${person.name} portrait`" />
        <span v-else>{{ monogram(person.name) }}</span>
      </div>
      <p v-if="person.isMe" class="eyebrow">You</p>
      <h2>
        {{ person.name }}
        <span v-if="sexSymbol(person.gender)" class="sex" :class="person.gender" :aria-label="sexLabel(person.gender)">{{ sexSymbol(person.gender) }}</span>
      </h2>
      <p class="bio">{{ person.bio || 'No bio yet.' }}</p>
      <dl>
        <div v-if="person.birthday">
          <dt>Birthday</dt>
          <dd>{{ formatBirthday(person.birthday) }}</dd>
        </div>
        <div v-if="person.deathDate || person.deathYear">
          <dt>Date of death</dt>
          <dd>{{ person.deathDate ? formatBirthday(person.deathDate) : person.deathYear }}</dd>
        </div>
        <div v-if="parents.length">
          <dt>Parents</dt>
          <dd>{{ label(parents) }}</dd>
        </div>
        <div v-if="spouses.length">
          <dt>Spouses</dt>
          <dd>{{ label(spouses) }}</dd>
        </div>
        <div v-if="children.length">
          <dt>Children</dt>
          <dd>{{ label(children) }}</dd>
        </div>
      </dl>
      <div class="actions">
        <button v-if="!person.isMe" type="button" @click="$emit('makeMe')">This is me</button>
        <button type="button" @click="$emit('edit')">Edit</button>
        <button type="button" class="quiet" @click="$emit('remove')">Remove</button>
      </div>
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
  padding: 64px 24px 28px;
}

.close {
  position: absolute;
  z-index: 1;
  top: 16px;
  right: 16px;
  background: var(--paper);
  box-shadow: 0 0 0 1px var(--line);
}

.portrait {
  display: grid;
  width: 100%;
  height: 220px;
  place-items: center;
  overflow: hidden;
  border-radius: 18px;
  color: var(--on-accent);
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 64px;
}

.portrait.has-photo {
  height: min(55vh, 360px);
}

.portrait img {
  width: 100%;
  height: 100%;
  padding: 12px;
  object-fit: contain;
}

.eyebrow {
  margin: 18px 0 0;
  color: var(--quiet);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

h2 {
  margin: 6px 0 0;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 32px;
  font-weight: 500;
  line-height: 1.1;
}

.sex {
  font-family: 'Segoe UI', Candara, sans-serif;
  font-size: 22px;
}

.sex.man {
  color: var(--male);
}

.sex.woman {
  color: var(--female);
}

.years,
.bio {
  color: var(--body);
  line-height: 1.5;
}

dl {
  display: grid;
  gap: 10px;
  margin: 18px 0;
}

dt {
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

dd {
  margin: 2px 0 0;
}

.actions {
  display: flex;
  gap: 8px;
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

.quiet {
  background: transparent;
  color: var(--quiet);
}

.close.quiet {
  background: var(--paper);
}
</style>
