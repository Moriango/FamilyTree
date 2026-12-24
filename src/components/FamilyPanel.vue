<script setup lang="ts">
import { computed, ref } from 'vue'
import BioText from './BioText.vue'
import { familiesOf, familyBranch, type FamilyGroup } from '../family'
import { relationTerm } from '../kinship'
import { avatarColor, compareBirth, monogram, resizePhoto, years } from '../people'
import type { Person } from '../types'
import FamilyCircle from './FamilyCircle.vue'

const props = defineProps<{
  people: Person[]
  photos: Record<string, string>
  selectedId: string | null
  scopeId: string | null
}>()

const emit = defineEmits<{
  close: []
  select: [id: string]
  photo: [headId: string, photo: string | null]
}>()

const photoInput = ref<HTMLInputElement | null>(null)
const photoHeadId = ref<string | null>(null)
const error = ref('')

const groups = computed(() => familiesOf(props.people, props.scopeId))
const scope = computed(() => props.people.find((person) => person.id === props.scopeId) ?? null)
const names = computed(() => Object.fromEntries(props.people.map((person) => [person.id, person.name])))
const selected = computed(() => props.people.find((person) => person.id === props.selectedId) ?? null)
const profilePeople = computed(() => {
  const person = selected.value
  if (!person) return []
  const parentIds = new Set(person.parentIds)
  const spouseIds = new Set(person.spouseIds)
  for (const other of props.people) {
    if (other.spouseIds.includes(person.id)) spouseIds.add(other.id)
  }
  const childIds = new Set(props.people.filter((item) => item.parentIds.includes(person.id)).map((item) => item.id))
  const seen = new Set<string>()
  const relatives = []
  for (const group of familiesOf(props.people, person.id)) {
    for (const member of group.members) {
      if (member.id === person.id || seen.has(member.id)) continue
      seen.add(member.id)
      const relative = props.people.find((item) => item.id === member.id)
      if (!relative) continue
      relatives.push({
        person: relative,
        label: relationTerm(props.people, person.id, relative.id),
        kind: parentIds.has(relative.id) ? 'parent' : spouseIds.has(relative.id) ? 'spouse' : childIds.has(relative.id) ? 'child' : 'other',
      })
    }
  }
  return relatives.sort((a, b) => compareBirth(a.person, b.person))
})
const profileParents = computed(() => profilePeople.value.filter((item) => item.kind === 'parent'))
const profileSpouses = computed(() => profilePeople.value.filter((item) => item.kind === 'spouse'))
const profileChildren = computed(() => profilePeople.value.filter((item) => item.kind === 'child'))
const profileOthers = computed(() => profilePeople.value.filter((item) => item.kind === 'other'))

function branches(group: FamilyGroup) {
  return familyBranch(group, props.people, props.scopeId)
}

function headOf(id: string): Person | null {
  return props.people.find((person) => person.id === id) ?? null
}

function pickPhoto(headId: string) {
  photoHeadId.value = headId
  error.value = ''
  if (photoInput.value) photoInput.value.value = ''
  photoInput.value?.click()
}

async function onPhoto(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const headId = photoHeadId.value
  input.value = ''
  if (!file || !headId) return
  try {
    emit('photo', headId, await resizePhoto(file))
    error.value = ''
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Could not read that image.'
  }
}
</script>

<template>
  <div class="overlay" role="presentation" @click.self="emit('close')" @dblclick.stop>
    <section class="panel" role="dialog" aria-modal="true" :aria-label="scope ? `${scope.name} family tree` : 'All families'">
      <button type="button" class="quiet close" @click="emit('close')">Close</button>
      <header class="intro">
        <h2>{{ scope ? `${scope.name}'s family tree` : 'Families' }}</h2>
        <p v-if="scope">Only the families {{ scope.name }} belongs to. Each person is labeled by their relationship to {{ scope.name }}.</p>
        <p v-else>Every family in the tree. A group is the oldest person in a line, their blood relatives, and the people who married them.</p>
      </header>
      <p v-if="error" class="error">{{ error }}</p>
      <input ref="photoInput" class="file" type="file" accept="image/*" aria-hidden="true" tabindex="-1" @change="onPhoto" />
      <div class="body">
        <div class="groups">
          <p v-if="!groups.length" class="empty">{{ scope ? 'This person is not in a recorded family.' : 'Add a person to start a family group.' }}</p>
          <article v-for="group in groups" :key="group.id" class="group" :aria-label="group.title">
            <div class="group-head">
              <div class="portrait" :class="{ 'has-photo': photos[group.id] }" :style="{ background: avatarColor(headOf(group.headId)?.name ?? group.title) }">
                <img v-if="photos[group.id]" :src="photos[group.id]" :alt="`${group.title} photo`" />
                <span v-else>{{ monogram(headOf(group.headId)?.name ?? group.title) }}</span>
              </div>
              <div>
                <h3>{{ group.title }}</h3>
                <p class="meta">Oldest: {{ headOf(group.headId)?.name }} · {{ group.members.length }} {{ group.members.length === 1 ? 'person' : 'people' }}</p>
                <div class="photo-actions">
                  <button type="button" @click="pickPhoto(group.id)">{{ photos[group.id] ? 'Change photo' : 'Add photo' }}</button>
                  <button v-if="photos[group.id]" type="button" class="quiet" @click="emit('photo', group.id, null)">Remove photo</button>
                </div>
              </div>
            </div>
            <div class="tree">
              <FamilyCircle
                :nodes="branches(group)"
                :names="names"
                :selected-id="selectedId"
                :show-role="Boolean(scopeId)"
                :oldest-id="group.headId"
                @select="emit('select', $event)"
              />
            </div>
          </article>
        </div>
        <aside class="detail" :aria-label="selected ? `${selected.name} profile` : 'Profile'">
          <template v-if="selected">
            <div class="who">
              <div class="mini" :style="{ background: avatarColor(selected.name) }">
                <img v-if="selected.photo" :src="selected.photo" :alt="`${selected.name} portrait`" />
                <span v-else>{{ monogram(selected.name) }}</span>
              </div>
              <div>
                <p class="eyebrow">Profile</p>
                <h3>{{ selected.name }}</h3>
                <p v-if="years(selected)" class="meta">{{ years(selected) }}</p>
              </div>
            </div>
            <BioText v-if="selected.bio" :text="selected.bio" />
            <h4>Parents</h4>
            <ul v-if="profileParents.length" class="relations">
              <li v-for="item in profileParents" :key="item.person.id">
                <button type="button" @click="emit('select', item.person.id)">
                  {{ item.person.name }}
                  <span v-if="item.label" class="role">{{ item.label }}</span>
                </button>
              </li>
            </ul>
            <p v-else class="empty">No parents are recorded.</p>
            <template v-if="profileSpouses.length">
              <h4>{{ profileSpouses.length === 1 ? 'Spouse' : 'Spouses' }}</h4>
              <ul class="relations">
                <li v-for="item in profileSpouses" :key="item.person.id">
                  <button type="button" @click="emit('select', item.person.id)">
                    {{ item.person.name }}
                    <span v-if="item.label" class="role">{{ item.label }}</span>
                  </button>
                </li>
              </ul>
            </template>
            <h4>Children</h4>
            <ul v-if="profileChildren.length" class="relations">
              <li v-for="item in profileChildren" :key="item.person.id">
                <button type="button" @click="emit('select', item.person.id)">
                  {{ item.person.name }}
                  <span v-if="item.label" class="role">{{ item.label }}</span>
                </button>
              </li>
            </ul>
            <p v-else class="empty">No children are recorded.</p>
            <h4>Rest of the family</h4>
            <ul v-if="profileOthers.length" class="relations">
              <li v-for="item in profileOthers" :key="item.person.id">
                <button type="button" @click="emit('select', item.person.id)">
                  {{ item.person.name }}
                  <span v-if="item.label" class="role">{{ item.label }}</span>
                </button>
              </li>
            </ul>
            <p v-else class="empty">No other relatives are recorded.</p>
          </template>
          <p v-else class="empty">Click a person to see their relationships.</p>
        </aside>
      </div>
    </section>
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
  display: flex;
  width: min(1040px, 100%);
  height: min(820px, calc(100vh - 48px));
  flex-direction: column;
  overflow: hidden;
  border-radius: 20px;
  background: var(--paper);
  padding: 56px 24px 20px;
}

.close {
  position: absolute;
  z-index: 1;
  top: 16px;
  right: 16px;
  background: var(--paper);
  box-shadow: 0 0 0 1px var(--line);
}

.intro h2,
.group h3,
.detail h3 {
  margin: 0;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-weight: 500;
}

.intro h2 {
  font-size: 32px;
}

.intro p,
.meta,
.empty {
  color: var(--body);
  line-height: 1.45;
}

.intro p {
  max-width: 760px;
  margin: 6px 0 0;
}

.error {
  margin: 8px 0 0;
  color: var(--quiet);
}

.file {
  display: none;
}

.body {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1.15fr) minmax(280px, 0.85fr);
  gap: 18px;
  min-height: 0;
  margin-top: 16px;
}

.groups,
.detail {
  min-height: 0;
  overflow: auto;
  padding-right: 4px;
}

.group {
  margin-bottom: 18px;
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 14px;
}

.group-head {
  display: flex;
  gap: 14px;
  align-items: center;
}

.portrait,
.mini {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  overflow: hidden;
  border-radius: 14px;
  color: var(--on-accent);
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
}

.portrait {
  width: 92px;
  height: 92px;
  font-size: 28px;
}

.portrait.has-photo,
.mini {
  background: var(--wash);
}

.mini {
  width: 64px;
  height: 64px;
  font-size: 20px;
}

.portrait img,
.mini img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.photo-actions,
.spouses {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.tree {
  margin-top: 12px;
}

button,
.quiet,
.text {
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  padding: 8px 12px;
  color: var(--on-accent);
  cursor: pointer;
  font: inherit;
}

.quiet,
.text {
  background: transparent;
  color: var(--quiet);
}

.close.quiet {
  background: var(--paper);
}

.tag,
.role {
  margin-left: 6px;
  color: var(--muted);
  font-size: 12px;
}

.tag {
  color: var(--quiet);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.detail h4,
.eyebrow {
  margin: 16px 0 8px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.eyebrow {
  margin: 0 0 4px;
}

.bio {
  color: var(--body);
  line-height: 1.45;
}

.relations {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.relations button {
  width: 100%;
  border-radius: 12px;
  background: var(--wash);
  color: var(--ink);
  text-align: left;
}

.relations .role {
  color: var(--muted);
  font-size: 13px;
  text-transform: none;
  letter-spacing: 0;
  font-weight: 400;
}

.who {
  display: flex;
  gap: 12px;
  align-items: center;
}

@media (max-width: 800px) {
  .panel {
    height: auto;
    max-height: calc(100vh - 48px);
    overflow: auto;
  }

  .body {
    display: block;
    overflow: visible;
  }

  .groups,
  .detail {
    overflow: visible;
  }

  .detail {
    margin-top: 8px;
  }
}
</style>
