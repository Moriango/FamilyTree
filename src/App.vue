<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import BioPanel from './components/BioPanel.vue'
import ConnectionBar from './components/ConnectionBar.vue'
import FamilyPanel from './components/FamilyPanel.vue'
import LinePanel from './components/LinePanel.vue'
import PersonForm from './components/PersonForm.vue'
import TreeBoard from './components/TreeBoard.vue'
import { loadExportTarget, loadFamilyPhotos, loadState, normalize, saveExportTarget, saveFamilyPhotos, saveState, type ExportTarget } from './db'
import { exportFilename, migrateFamilyPhotos, normalizeFamilyPhotos } from './family'
import { saveFamilyFile } from './filesave'
import { describeConnection } from './kinship'
import type { Connector } from './layout'
import { createPerson, removePerson, syncChildren, syncPeople } from './people'
import { samplePeople } from './sample'
import { THEMES, applyTheme, loadTheme, type ThemeId } from './themes'
import type { Person } from './types'

interface LineView {
  color: string
  title: string
  detail: string
  ids: string[]
  people: Person[]
}

const people = ref<Person[]>([])
const ready = ref(false)
const anchorId = ref<string | null>(null)
const pairedId = ref<string | null>(null)
const activeId = ref<string | null>(null)
const focusId = ref<string | null>(null)
const lineView = ref<LineView | null>(null)
const formDraft = ref<Person | null>(null)
const scale = ref(1)
const theme = ref<ThemeId>(loadTheme())
const themes = THEMES
const query = ref('')
const toolbarOpen = ref(false)
const toolbarPinned = ref(false)
const toolbarDismissed = ref(false)
const toolbar = ref<HTMLElement | null>(null)
const toolbarHovered = ref(false)
let ignoreTopReveal = false
const notice = ref('Portraits, family photos, and bios stay in this browser. Export a backup before you clear the tree.')
const familyOpen = ref(false)
const familyPhotos = ref<Record<string, string>>({})
const familyPersonId = ref<string | null>(null)
const familyScopeId = ref<string | null>(null)
const exportTarget = ref<ExportTarget | null>(null)
const displayPhotos = computed(() => migrateFamilyPhotos(people.value, familyPhotos.value))
let toolbarTimer = 0

const toolbarVisible = computed(() => {
  if (toolbarPinned.value) return true
  if (toolbarDismissed.value) return toolbarOpen.value
  return people.value.length === 0 || toolbarOpen.value
})
const active = computed(() => people.value.find((person) => person.id === activeId.value) ?? null)
const meId = computed(() => people.value.find((person) => person.isMe)?.id ?? '')
const connection = computed(() => {
  if (!anchorId.value || !pairedId.value) return null
  const me = people.value.find((person) => person.isMe)
  const pair = [anchorId.value, pairedId.value]
  if (me && pair.includes(me.id)) {
    const other = pair.find((id) => id !== me.id) ?? me.id
    return describeConnection(people.value, me.id, other)
  }
  return describeConnection(people.value, anchorId.value, pairedId.value)
})
const highlightIds = computed(() => lineView.value?.ids ?? connection.value?.pathIds ?? [])
const chosenIds = computed(() => [anchorId.value, pairedId.value].filter((id): id is string => Boolean(id)))
const matches = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) return []
  return people.value
    .filter((person) => person.name.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 8)
})

onMounted(async () => {
  window.addEventListener('keydown', onEscape)
  window.addEventListener('keyup', onMenuKey)
  window.addEventListener('pointermove', onTopPointerMove)
  const state = await loadState()
  const [photos, target] = await Promise.all([loadFamilyPhotos(), loadExportTarget()])
  exportTarget.value = target
  if (!state.people.length && !state.seeded) {
    const sample = samplePeople()
    await saveState(sample, true)
    people.value = sample
  } else {
    people.value = state.people
  }
  await persistFamilyPhotos(photos)
  ready.value = true
})

onUnmounted(() => {
  window.clearTimeout(selectTimer)
  window.clearTimeout(toolbarTimer)
  window.removeEventListener('keydown', onEscape)
  window.removeEventListener('keyup', onMenuKey)
  window.removeEventListener('pointermove', onTopPointerMove)
})

function showToolbar() {
  toolbarOpen.value = true
  scheduleToolbarHide()
}

function toggleToolbar() {
  if (toolbarVisible.value) {
    toolbarPinned.value = false
    toolbarDismissed.value = true
    toolbarOpen.value = false
    toolbarHovered.value = false
    ignoreTopReveal = true
    window.clearTimeout(toolbarTimer)
    const focused = document.activeElement
    if (focused instanceof HTMLElement && toolbar.value?.contains(focused)) focused.blur()
    return
  }
  toolbarDismissed.value = false
  toolbarPinned.value = true
  toolbarOpen.value = true
  window.clearTimeout(toolbarTimer)
}

function scheduleToolbarHide() {
  window.clearTimeout(toolbarTimer)
  if (toolbarPinned.value || toolbarHovered.value) return
  if (!people.value.length && !toolbarDismissed.value) return
  toolbarTimer = window.setTimeout(() => {
    toolbarOpen.value = false
    const focused = document.activeElement
    if (focused instanceof HTMLElement && toolbar.value?.contains(focused)) focused.blur()
  }, 1500)
}

function onTopPointerMove(event: PointerEvent) {
  if (event.clientY > 40) ignoreTopReveal = false
  if (event.pointerType !== 'mouse' || event.buttons || event.clientY > 24 || ignoreTopReveal || toolbarPinned.value) return
  if (formDraft.value || activeId.value || lineView.value || familyOpen.value) return
  if (!toolbarOpen.value) showToolbar()
}

function onToolbarEnter() {
  toolbarHovered.value = true
  window.clearTimeout(toolbarTimer)
}

function onToolbarLeave() {
  toolbarHovered.value = false
  scheduleToolbarHide()
}

function onToolbarFocusOut(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && toolbar.value?.contains(event.relatedTarget)) return
  if (toolbarOpen.value) scheduleToolbarHide()
}

watch(() => people.value.length, (count, previous) => {
  if (count === 0) {
    window.clearTimeout(toolbarTimer)
  } else if (previous === 0 && toolbarOpen.value) {
    scheduleToolbarHide()
  }
})

function onMenuKey(event: KeyboardEvent) {
  if (event.key === 'Alt' || event.key === 'Control') showToolbar()
}

function onEscape(event: KeyboardEvent) {
  if (event.key === 'Alt') event.preventDefault()
  if (event.key === 'Escape' || event.key === 'Alt' || event.key === 'Control') showToolbar()
  if (event.key !== 'Escape') return
  resetConnection()
  if (formDraft.value) formDraft.value = null
  if (activeId.value) activeId.value = null
  if (familyOpen.value) familyOpen.value = false
}

function onEmptyDouble(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof Element)) return
  if (target.closest('.card, button, a, input, textarea, select, label, path')) return
  showToolbar()
}

function resetConnection() {
  anchorId.value = null
  pairedId.value = null
  lineView.value = null
}

let selectTimer = 0

function select(id: string) {
  window.clearTimeout(selectTimer)
  selectTimer = window.setTimeout(() => applySelect(id), 220)
}

function applySelect(id: string) {
  lineView.value = null
  if (!anchorId.value || anchorId.value === id || pairedId.value) {
    anchorId.value = id
    pairedId.value = null
    return
  }
  pairedId.value = id
}

function openPerson(id: string) {
  window.clearTimeout(selectTimer)
  lineView.value = null
  activeId.value = id
}

function setScale(value: number) {
  scale.value = Math.min(1.75, Math.max(0.4, value))
}

function onTheme() {
  applyTheme(theme.value)
}

function closeBio() {
  activeId.value = null
  resetConnection()
}

function clearSelection() {
  activeId.value = null
  anchorId.value = null
  pairedId.value = null
  focusId.value = null
  lineView.value = null
  familyPersonId.value = null
}

async function findPerson(id: string) {
  query.value = ''
  lineView.value = null
  activeId.value = id
  focusId.value = null
  await nextTick()
  focusId.value = id
}

function pickMatch() {
  const person = matches.value[0]
  if (person) void findPerson(person.id)
}

function onLine(connector: Connector) {
  const named = connector.ids
    .map((id) => people.value.find((person) => person.id === id))
    .filter((person): person is Person => Boolean(person))
  const known = new Set(named.map((person) => person.id))
  activeId.value = null

  if (connector.kind === 'spouse') {
    const [first, second] = named
    const described = first && second ? describeConnection(people.value, first.id, second.id) : null
    lineView.value = {
      color: connector.color,
      title: described?.title ?? 'Spouse link',
      detail: described?.chain || 'This color marks their marriage.',
      ids: connector.ids,
      people: named,
    }
    return
  }

  const children = named.filter((person) => person.parentIds.some((id) => known.has(id)))
  const childIds = new Set(children.map((person) => person.id))
  const parents = named.filter((person) => !childIds.has(person.id))
  const single = parents.length === 1 && children.length === 1 ? describeConnection(people.value, parents[0].id, children[0].id) : null
  const parentNames = joinNames(parents.map((person) => person.name)) || 'These parents'
  const childNames = joinNames(children.map((person) => person.name)) || 'their children'
  const role = parents.length === 1 ? 'Parent' : 'Parents'
  lineView.value = {
    color: connector.color,
    title: single?.title ?? parentNames,
    detail: single?.chain || `${role} of ${childNames}.`,
    ids: connector.ids,
    people: [...parents, ...children],
  }
}

function openFromLine(id: string) {
  void findPerson(id)
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`
}

async function setMe(id: string) {
  if (!id || id === meId.value) return
  const next = people.value.map((person) => ({ ...person, isMe: person.id === id }))
  people.value = next
  await saveState(next, true)
  const name = next.find((person) => person.id === id)?.name ?? 'That person'
  notice.value = `${name} is you. Relationships are worded from their place in the tree.`
}

function openNew() {
  formDraft.value = createPerson({ isMe: people.value.every((person) => !person.isMe) })
}

function openEdit() {
  if (!active.value) return
  formDraft.value = {
    ...active.value,
    parentIds: [...active.value.parentIds],
    spouseIds: [...active.value.spouseIds],
  }
}

async function onSave(person: Person, created: Person[], childIds: string[]) {
  const next = syncChildren(syncPeople(people.value, person, created), person.id, childIds)
  people.value = next
  await saveState(next, true)
  await persistFamilyPhotos()
  formDraft.value = null
  activeId.value = person.id
  anchorId.value = person.id
  pairedId.value = null
  lineView.value = null
}

async function onRemove() {
  if (!active.value) return
  if (!confirm(`Remove ${active.value.name} from the tree?`)) return
  const next = removePerson(people.value, active.value.id)
  people.value = next
  await saveState(next, true)
  await persistFamilyPhotos()
  clearSelection()
}

async function startMine() {
  if (people.value.length && !confirm('Replace this tree with an empty one? Export first if you want a backup.')) return
  people.value = []
  familyPhotos.value = {}
  familyOpen.value = false
  await saveState([], true)
  await saveFamilyPhotos({})
  clearSelection()
  formDraft.value = createPerson({ isMe: true, name: '' })
}

async function loadSample() {
  if (people.value.length && !confirm('Replace the current tree with the fictional sample?')) return
  const sample = samplePeople()
  people.value = sample
  familyPhotos.value = {}
  await saveState(sample, true)
  await saveFamilyPhotos({})
  clearSelection()
  familyPersonId.value = sample.find((person) => person.isMe)?.id ?? null
  notice.value = 'Sample family loaded. It is fictional.'
}

function openFamily(id?: string) {
  familyScopeId.value = id ?? null
  if (id) familyPersonId.value = id
  else if (!familyPersonId.value || !people.value.some((person) => person.id === familyPersonId.value)) {
    familyPersonId.value = people.value.find((person) => person.isMe)?.id ?? null
  }
  familyOpen.value = true
}

async function onFamilyPhoto(headId: string, photo: string | null) {
  const next = { ...displayPhotos.value }
  if (photo) next[headId] = photo
  else delete next[headId]
  familyPhotos.value = next
  await saveFamilyPhotos(next)
}

async function persistFamilyPhotos(photos = familyPhotos.value) {
  const next = migrateFamilyPhotos(people.value, photos)
  familyPhotos.value = next
  await saveFamilyPhotos(next)
}

async function exportTree() {
  const filename = exportFilename(people.value)
  const photos = migrateFamilyPhotos(people.value, familyPhotos.value)
  if (!samePhotos(photos, familyPhotos.value)) {
    familyPhotos.value = photos
    void saveFamilyPhotos(photos)
  }
  const blob = new Blob([JSON.stringify({ version: 2, people: people.value, families: photos }, null, 2)], { type: 'application/json' })
  const result = await saveFamilyFile(blob, filename, exportTarget.value?.handle ?? null, exportTarget.value?.filename ?? '')
  if (result.method === 'cancelled') return
  if (result.handle) {
    const target = { handle: result.handle, filename }
    exportTarget.value = target
    void saveExportTarget(target)
  }
  if (result.method === 'overwrite') {
    notice.value = `Exported ${result.filename}, replacing the saved file. Do not commit it to a public repo.`
  } else if (result.method === 'picker') {
    notice.value = `Exported ${result.filename}. Later exports replace this file while your last name stays the same. Do not commit it to a public repo.`
  } else {
    notice.value = `Exported ${filename}. This browser may save a new copy instead of replacing the old file. Do not commit it to a public repo.`
  }
}

function samePhotos(left: Record<string, string>, right: Record<string, string>): boolean {
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  return leftKeys.length === rightKeys.length && leftKeys.every((key) => left[key] === right[key])
}

async function importTree(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const data = JSON.parse(await file.text()) as { people?: Partial<Person>[]; families?: unknown }
    if (!Array.isArray(data.people)) throw new Error('That file is not a family tree export.')
    const next = data.people.map((person) => normalize(person))
    const photos = migrateFamilyPhotos(next, normalizeFamilyPhotos(data.families))
    people.value = next
    familyPhotos.value = photos
    await saveState(next, true)
    await saveFamilyPhotos(photos)
    clearSelection()
    notice.value = `Imported ${next.length} people.`
  } catch (reason) {
    notice.value = reason instanceof Error ? reason.message : 'Could not import that file.'
  }
}
</script>

<template>
  <div v-if="ready" class="app" @dblclick="onEmptyDouble">
    <button
      type="button"
      class="toolbar-toggle"
      :aria-expanded="toolbarVisible"
      :aria-label="toolbarVisible ? 'Hide toolbar' : 'Show toolbar'"
      @click="toggleToolbar"
    >
      {{ toolbarVisible ? 'Hide menu' : 'Menu' }}
    </button>
    <header
      ref="toolbar"
      class="toolbar"
      :class="{ 'toolbar-visible': toolbarVisible }"
      :inert="!toolbarVisible"
      :aria-hidden="!toolbarVisible"
      @mouseenter="onToolbarEnter"
      @mouseleave="onToolbarLeave"
      @pointerdown="showToolbar"
      @focusin="showToolbar"
      @focusout="onToolbarFocusOut"
      @keydown="showToolbar"
      @input="showToolbar"
      @change="showToolbar"
    >
      <div>
        <p class="mark">Kin</p>
        <p class="notice">{{ notice }}</p>
      </div>
      <div class="search">
        <input
          v-model="query"
          type="search"
          placeholder="Search for a person"
          aria-label="Search for a person"
          autocomplete="off"
          @keydown.enter.prevent="pickMatch"
        />
        <ul v-if="query.trim()" class="results" role="listbox">
          <li v-for="person in matches" :key="person.id">
            <button type="button" @click="findPerson(person.id)">{{ person.name }}</button>
          </li>
          <li v-if="!matches.length" class="none">No one by that name.</li>
        </ul>
      </div>
      <div class="tools">
        <button type="button" @click="startMine">Start my tree</button>
        <button type="button" class="secondary" @click="openNew">Add person</button>
        <button type="button" class="secondary" @click="openFamily()">Family</button>
        <button type="button" class="secondary" @click="exportTree">Export</button>
        <label class="secondary file">
          Import
          <input type="file" accept="application/json,.json" @change="importTree" />
        </label>
        <button type="button" class="ghost" @click="loadSample">Sample</button>
        <label class="zoom">
          Theme
          <select v-model="theme" aria-label="Theme" @change="onTheme">
            <option v-for="item in themes" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
      </div>
    </header>

    <ConnectionBar :connection="connection" @close="resetConnection" />

    <main>
      <TreeBoard
        v-if="people.length"
        :people="people"
        :path-ids="highlightIds"
        :active-id="activeId"
        :chosen-ids="chosenIds"
        :focus-id="focusId"
        :scale="scale"
        @select="select"
        @open="openPerson"
        @line="onLine"
        @zoom="setScale"
        @clear="resetConnection"
      />
      <section v-else class="empty">
        <h1>Start with yourself.</h1>
        <p>Add a person, mark them as you, then add parents by name. Click two cards to see the relationship. Double-click a card to open the bio. Choose Menu at the top to show or hide the toolbar.</p>
        <button type="button" @click="openNew">Add the first person</button>
      </section>
    </main>

    <BioPanel :person="active" :people="people" @edit="openEdit" @remove="onRemove" @close="closeBio" @make-me="active && setMe(active.id)" @family="active && openFamily(active.id)" />
    <LinePanel
      v-if="lineView"
      :color="lineView.color"
      :title="lineView.title"
      :detail="lineView.detail"
      :people="lineView.people"
      @close="resetConnection"
      @open="openFromLine"
    />

    <PersonForm
      v-if="formDraft"
      :key="formDraft.id"
      :draft="formDraft"
      :people="people"
      @save="onSave"
      @close="formDraft = null"
    />
    <FamilyPanel
      v-if="familyOpen"
      :people="people"
      :photos="displayPhotos"
      :selected-id="familyPersonId"
      :scope-id="familyScopeId"
      @close="familyOpen = false"
      @select="familyPersonId = $event"
      @photo="onFamilyPhoto"
    />
  </div>
</template>

<style scoped>
.app {
  display: flex;
  height: 100vh;
  flex-direction: column;
  overflow: hidden;
}

.toolbar-toggle {
  position: fixed;
  top: 0;
  left: 50%;
  z-index: 5;
  border: 1px solid var(--line);
  border-top: 0;
  border-radius: 0 0 12px 12px;
  background: var(--paper);
  padding: 6px 14px;
  color: var(--ink);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  box-shadow: 0 8px 18px var(--shadow);
  transform: translateX(-50%);
}

.toolbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 18px;
  align-items: center;
  border-bottom: 1px solid var(--line);
  background: var(--paper);
  padding: 16px 22px;
  transform: translateY(-100%);
  visibility: hidden;
  pointer-events: none;
  transition: transform 0.3s ease, visibility 0s linear 0.3s;
}

.toolbar-visible {
  transform: translateY(0);
  visibility: visible;
  pointer-events: auto;
  transition: transform 0.3s ease, visibility 0s;
}

@media (prefers-reduced-motion: reduce) {
  .toolbar,
  .toolbar-visible {
    transition: none;
  }
}

.mark {
  margin: 0;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-size: 28px;
}

.notice {
  margin: 2px 0 0;
  max-width: 520px;
  color: var(--muted);
  font-size: 13px;
}

.search {
  position: relative;
  flex: 1 1 240px;
  max-width: 360px;
}

.search input {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--input);
  padding: 9px 14px;
  color: var(--ink);
}

.results {
  position: absolute;
  z-index: 3;
  top: calc(100% + 6px);
  right: 0;
  left: 0;
  margin: 0;
  padding: 6px;
  list-style: none;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--paper);
  box-shadow: 0 12px 30px var(--shadow);
}

.results button {
  width: 100%;
  border-radius: 10px;
  background: transparent;
  color: var(--ink);
  text-align: left;
}

.results button:hover {
  background: var(--wash);
}

.none {
  padding: 8px 10px;
  color: var(--muted);
  font-size: 14px;
}

.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
}

button,
.secondary,
.ghost,
.file {
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  padding: 10px 14px;
  color: var(--on-accent);
  cursor: pointer;
  font: inherit;
}

.secondary,
.file {
  background: var(--wash);
  color: var(--ink);
}

.ghost {
  background: transparent;
  color: var(--muted);
}

.file input {
  display: none;
}

.zoom {
  display: flex;
  gap: 8px;
  align-items: center;
  color: var(--muted);
  font-size: 13px;
}

.zoom select {
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--input);
  padding: 8px 12px;
  color: var(--ink);
}

main {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.empty {
  display: grid;
  flex: 1;
  align-content: center;
  justify-items: start;
  gap: 8px;
  min-width: 0;
  padding: 48px;
}

.empty h1 {
  margin: 0;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-weight: 500;
}

@media (max-width: 900px) {
  .tools {
    justify-content: flex-start;
  }

  .search {
    max-width: none;
  }
}
</style>
