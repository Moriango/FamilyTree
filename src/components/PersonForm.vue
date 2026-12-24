<script setup lang="ts">
import { computed, ref } from 'vue'
import { createPerson, resizePhoto, wouldCycle } from '../people'
import type { Person } from '../types'

const props = defineProps<{
  draft: Person
  people: Person[]
}>()

const emit = defineEmits<{
  save: [person: Person, created: Person[], childIds: string[]]
  close: []
}>()

const person = ref<Person>({ ...props.draft, parentIds: [...props.draft.parentIds], spouseIds: [...props.draft.spouseIds] })
const created = ref<Person[]>([])
const childIds = ref(props.people.filter((item) => item.parentIds.includes(props.draft.id)).map((item) => item.id))
const parentName = ref('')
const spouseName = ref('')
const childName = ref('')
const childBirthYear = ref<number | null>(null)
const otherParentId = ref('')
const error = ref('')

const pool = computed(() => {
  const seen = new Set<string>()
  return [...props.people, ...created.value].filter((item) => {
    if (item.id === person.value.id || seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
})
const spouseChoices = computed(() => pool.value.filter((item) => person.value.spouseIds.includes(item.id)))
const listedChildren = computed(() =>
  childIds.value
    .map((id) => pool.value.find((item) => item.id === id))
    .filter((item): item is Person => Boolean(item)),
)

function toggle(list: string[], id: string, kind: 'parent' | 'spouse') {
  error.value = ''
  if (list.includes(id)) {
    const next = list.filter((item) => item !== id)
    if (kind === 'parent') person.value.parentIds = next
    else person.value.spouseIds = next
    return
  }
  if (kind === 'parent' && wouldCycle([...props.people, ...created.value, person.value], person.value.id, id)) {
    error.value = 'That would make someone their own ancestor.'
    return
  }
  if (kind === 'spouse' && illegalSpouse(id)) {
    error.value = 'A parent or child cannot also be a spouse.'
    return
  }
  if (kind === 'parent') person.value.parentIds = [...list, id]
  else person.value.spouseIds = [...list, id]
}

function toggleChild(id: string) {
  error.value = ''
  if (childIds.value.includes(id)) {
    childIds.value = childIds.value.filter((item) => item !== id)
    if (created.value.some((item) => item.id === id) && !person.value.spouseIds.includes(id)) {
      created.value = created.value.filter((item) => item.id !== id)
    }
    return
  }
  if (person.value.parentIds.includes(id) || person.value.spouseIds.includes(id)) {
    error.value = 'A parent or spouse cannot also be a child.'
    return
  }
  if (wouldCycle([...props.people, ...created.value, person.value], id, person.value.id)) {
    error.value = 'That would make someone their own ancestor.'
    return
  }
  childIds.value = [...childIds.value, id]
}

function addByName(raw: string, kind: 'parent' | 'spouse') {
  const name = raw.trim()
  if (!name) return
  const existing = pool.value.find((item) => item.name.toLowerCase() === name.toLowerCase())
  const next = existing ?? createPerson({ name })
  if (!existing) created.value = [...created.value, next]
  toggle(kind === 'parent' ? person.value.parentIds : person.value.spouseIds, next.id, kind)
  if (kind === 'parent') parentName.value = ''
  else spouseName.value = ''
}

function addChild() {
  const name = childName.value.trim()
  if (!name) return
  const existing = pool.value.find((item) => item.name.toLowerCase() === name.toLowerCase())
  if (existing) {
    toggleChild(existing.id)
    childName.value = ''
    return
  }
  const parentIds = [person.value.id, otherParentId.value].filter(Boolean)
  const birthYear = typeof childBirthYear.value === 'number' && Number.isFinite(childBirthYear.value) ? childBirthYear.value : null
  const next = createPerson({ name, parentIds, birthYear })
  created.value = [...created.value, next]
  childIds.value = [...childIds.value, next.id]
  childName.value = ''
  childBirthYear.value = null
}

function otherParentLabel(item: Person): string {
  const names = item.parentIds
    .filter((id) => id !== person.value.id)
    .map((id) => pool.value.find((other) => other.id === id)?.name)
    .filter((value): value is string => Boolean(value))
  return names.length ? `other parent ${names.join(', ')}` : ''
}

function illegalSpouse(id: string): boolean {
  const pool = [...props.people, ...created.value]
  const other = pool.find((item) => item.id === id)
  if (!other) return false
  return other.parentIds.includes(person.value.id) || person.value.parentIds.includes(id)
}

async function onPhoto(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    person.value.photo = await resizePhoto(file)
    error.value = ''
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Could not read that image.'
  }
}

function setBirthday(event: Event) {
  const value = (event.target as HTMLInputElement).value
  person.value.birthday = value || null
  if (!value) return
  const year = Number(value.slice(0, 4))
  if (Number.isFinite(year)) person.value.birthYear = year
}

function setDeathDate(event: Event) {
  const value = (event.target as HTMLInputElement).value
  person.value.deathDate = value || null
  person.value.deathYear = value ? Number(value.slice(0, 4)) : null
}

function submit() {
  if (!person.value.name.trim()) {
    error.value = 'A name is required.'
    return
  }
  if (person.value.birthday) {
    const year = Number(person.value.birthday.slice(0, 4))
    if (Number.isFinite(year)) person.value.birthYear = year
  }
  if (person.value.deathDate) {
    const year = Number(person.value.deathDate.slice(0, 4))
    if (Number.isFinite(year)) person.value.deathYear = year
  }
  emit(
    'save',
    { ...person.value, name: person.value.name.trim(), birthday: person.value.birthday || null, deathDate: person.value.deathDate || null },
    created.value,
    childIds.value,
  )
}
</script>

<template>
  <div class="overlay" role="presentation" @click.self="emit('close')">
    <form class="dialog" @submit.prevent="submit">
      <header>
        <h2>{{ draft.name ? 'Edit person' : 'Add person' }}</h2>
        <button type="button" class="text" @click="emit('close')">Close</button>
      </header>
      <label>
        Name
        <input v-model="person.name" required autofocus />
      </label>
      <label>
        Bio
        <textarea v-model="person.bio" rows="4" placeholder="A few sentences. Add a link as [alias](https://example.com)." />
      </label>
      <div class="row">
        <label>
          Sex
          <select v-model="person.gender">
            <option value="unspecified">Not set</option>
            <option value="woman">Female</option>
            <option value="man">Male</option>
          </select>
        </label>
        <label>
          Birth year
          <input v-model.number="person.birthYear" type="number" min="1000" max="2100" />
        </label>
        <label>
          Date of death
          <input :value="person.deathDate ?? ''" type="date" @input="setDeathDate" />
        </label>
      </div>
      <p class="hint">Female and male add a symbol on the card. They also choose aunt, uncle, niece, and nephew.</p>
      <fieldset>
        <legend>Birthday</legend>
        <label>
          Date
          <input :value="person.birthday ?? ''" type="date" @input="setBirthday" />
        </label>
        <p class="hint">The month and day are shown on the card. The full date sets sibling order, so January comes before June in the same year.</p>
      </fieldset>
      <label class="check">
        <input v-model="person.isMe" type="checkbox" />
        This is me. Only one person can be you.
      </label>
      <label>
        Portrait
        <input type="file" accept="image/*" @change="onPhoto" />
      </label>
      <button v-if="person.photo" type="button" class="text" @click="person.photo = null">Remove portrait</button>
      <fieldset class="children">
        <legend>Children</legend>
        <p class="hint">Add each child by name. Choose the other parent if the child belongs to one marriage. Birth year sets sibling order.</p>
        <div class="add-row">
          <input v-model="childName" placeholder="Child's name" @keydown.enter.prevent="addChild" />
          <input v-model.number="childBirthYear" type="number" min="1000" max="2100" placeholder="Birth year" />
          <select v-model="otherParentId">
            <option value="">Other parent</option>
            <option v-for="spouse in spouseChoices" :key="spouse.id" :value="spouse.id">{{ spouse.name }}</option>
          </select>
          <button type="button" @click="addChild">Add child</button>
        </div>
        <ul v-if="listedChildren.length" class="child-list">
          <li v-for="child in listedChildren" :key="child.id">
            <span>{{ child.name }}<template v-if="child.birthYear">, {{ child.birthYear }}</template><template v-if="otherParentLabel(child)"> · {{ otherParentLabel(child) }}</template></span>
            <button type="button" class="text" @click="toggleChild(child.id)">Remove</button>
          </li>
        </ul>
        <p v-else class="hint">No children added yet.</p>
        <details v-if="pool.length">
          <summary>Link a child already in the tree</summary>
          <label v-for="other in pool" :key="`c-${other.id}`" class="check">
            <input type="checkbox" :checked="childIds.includes(other.id)" @change="toggleChild(other.id)" />
            {{ other.name }}
          </label>
        </details>
      </fieldset>
      <fieldset>
        <legend>Spouses</legend>
        <p class="hint">List every marriage. A death or a later marriage does not remove the earlier one.</p>
        <div class="add-row">
          <input v-model="spouseName" placeholder="Add a spouse by name" @keydown.enter.prevent="addByName(spouseName, 'spouse')" />
          <button type="button" @click="addByName(spouseName, 'spouse')">Add</button>
        </div>
        <details v-if="pool.length">
          <summary>Link a spouse already in the tree</summary>
          <label v-for="other in pool" :key="`s-${other.id}`" class="check">
            <input
              type="checkbox"
              :checked="person.spouseIds.includes(other.id)"
              @change="toggle(person.spouseIds, other.id, 'spouse')"
            />
            {{ other.name }}
          </label>
        </details>
      </fieldset>
      <fieldset>
        <legend>Parents</legend>
        <div class="add-row">
          <input v-model="parentName" placeholder="Add a parent by name" @keydown.enter.prevent="addByName(parentName, 'parent')" />
          <button type="button" @click="addByName(parentName, 'parent')">Add</button>
        </div>
        <details v-if="pool.length">
          <summary>Link a parent already in the tree</summary>
          <label v-for="other in pool" :key="`p-${other.id}`" class="check">
            <input
              type="checkbox"
              :checked="person.parentIds.includes(other.id)"
              @change="toggle(person.parentIds, other.id, 'parent')"
            />
            {{ other.name }}
          </label>
        </details>
      </fieldset>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="footer">
        <button type="submit">Save</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  z-index: 8;
  inset: 0;
  display: grid;
  place-items: center;
  background: var(--overlay);
  padding: 24px;
}

.dialog {
  display: grid;
  width: min(560px, 100%);
  max-height: calc(100vh - 48px);
  gap: 12px;
  overflow: auto;
  border-radius: 20px;
  background: var(--paper);
  padding: 22px;
}

header,
.footer,
.add-row,
.row {
  display: flex;
  gap: 10px;
  align-items: end;
}

.add-row input {
  flex: 1;
  min-width: 0;
  width: auto;
}

.add-row select {
  width: 140px;
}

.add-row button {
  flex: 0 0 auto;
}

.child-list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.child-list li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
}

details summary {
  cursor: pointer;
  color: var(--muted);
}

header {
  align-items: center;
  justify-content: space-between;
}

h2 {
  margin: 0;
  font-family: Georgia, 'Iowan Old Style', Palatino, serif;
  font-weight: 500;
}

label,
fieldset {
  display: grid;
  gap: 6px;
  color: var(--body);
  font-size: 14px;
}

.row label {
  flex: 1;
}

input,
textarea,
select {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--input);
  padding: 9px 10px;
  color: var(--ink);
  font: inherit;
}

.check {
  display: flex;
  grid-auto-flow: column;
  justify-content: start;
  align-items: center;
}

.check input {
  width: auto;
}

fieldset {
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 12px;
}

.hint,
.error {
  margin: 0;
  font-size: 13px;
}

.hint {
  color: var(--muted);
}

.error {
  color: var(--quiet);
}

button,
.text {
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  padding: 10px 14px;
  color: var(--on-accent);
  cursor: pointer;
}

.text {
  background: transparent;
  color: var(--quiet);
}
</style>
