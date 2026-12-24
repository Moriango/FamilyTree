<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { layoutTree, type Connector } from '../layout'
import type { Person } from '../types'
import PersonCard from './PersonCard.vue'

const ZOOM_MIN = 0.4
const ZOOM_MAX = 1.75

const props = defineProps<{
  people: Person[]
  pathIds: string[]
  activeId: string | null
  chosenIds: string[]
  focusId: string | null
  scale: number
}>()

const emit = defineEmits<{
  select: [id: string]
  open: [id: string]
  line: [connector: Connector]
  zoom: [scale: number]
  clear: []
}>()

const viewport = ref<HTMLElement | null>(null)
const dragging = ref(false)
const smoothing = ref(false)
const panX = ref(32)
const panY = ref(32)
let startX = 0
let startY = 0
let startPanX = 0
let startPanY = 0
let pointerMoved = false
let ignoreScale = Number.NaN
let smoothTimer = 0

const layout = computed(() => layoutTree(props.people))
const path = computed(() => new Set(props.pathIds))
const boxes = computed(() => new Map(layout.value.nodes.map((node) => [node.id, node])))

function onPath(id: string): boolean {
  return path.value.size > 1 && path.value.has(id)
}

function chosen(id: string): boolean {
  return id === props.activeId || props.chosenIds.includes(id)
}

function connectorClass(ids: string[]): string {
  if (path.value.size < 2) return ''
  return ids.filter((id) => path.value.has(id)).length >= 2 ? 'hot' : ''
}

function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('.card, path, button, a, input, textarea, select'))
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0 || isInteractive(event.target)) return
  const frame = viewport.value
  if (!frame) return
  event.preventDefault()
  smoothing.value = false
  pointerMoved = false
  dragging.value = true
  startX = event.clientX
  startY = event.clientY
  startPanX = panX.value
  startPanY = panY.value
  frame.setPointerCapture(event.pointerId)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function onPointerMove(event: PointerEvent) {
  if (!dragging.value) return
  const dx = event.clientX - startX
  const dy = event.clientY - startY
  if (dx * dx + dy * dy > 16) pointerMoved = true
  panX.value = startPanX + dx
  panY.value = startPanY + dy
}

function onPointerUp() {
  const clear = dragging.value && !pointerMoved
  dragging.value = false
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  if (clear) emit('clear')
}

function wheelPixels(event: WheelEvent): number {
  const frame = viewport.value
  if (event.deltaMode === 1) return event.deltaY * 16
  if (event.deltaMode === 2) return event.deltaY * (frame?.clientHeight ?? 800)
  return event.deltaY
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  const frame = viewport.value
  if (!frame) return
  const old = props.scale
  const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, old * Math.exp(-wheelPixels(event) * 0.0015)))
  if (Math.abs(next - old) < 0.001) return
  const rect = frame.getBoundingClientRect()
  const pointerX = event.clientX - rect.left
  const pointerY = event.clientY - rect.top
  const boardX = (pointerX - panX.value) / old
  const boardY = (pointerY - panY.value) / old
  ignoreScale = next
  smoothing.value = false
  panX.value = pointerX - boardX * next
  panY.value = pointerY - boardY * next
  emit('zoom', next)
}

function centerOn(x: number, y: number, smooth: boolean) {
  const frame = viewport.value
  if (!frame) return
  smoothing.value = smooth
  panX.value = frame.clientWidth / 2 - x * props.scale
  panY.value = frame.clientHeight / 2 - y * props.scale
  window.clearTimeout(smoothTimer)
  if (smooth) smoothTimer = window.setTimeout(() => { smoothing.value = false }, 380)
}

watch(
  () => props.scale,
  (next, old) => {
    if (next === ignoreScale) {
      ignoreScale = Number.NaN
      return
    }
    const frame = viewport.value
    if (!frame || old === next) return
    const centerX = frame.clientWidth / 2
    const centerY = frame.clientHeight / 2
    const boardX = (centerX - panX.value) / old
    const boardY = (centerY - panY.value) / old
    panX.value = centerX - boardX * next
    panY.value = centerY - boardY * next
  },
)

watch(
  () => props.focusId,
  async (id) => {
    if (!id) return
    await nextTick()
    const box = boxes.value.get(id)
    if (!box) return
    centerOn(box.x + 84, box.y + 107, true)
  },
)

onMounted(() => {
  viewport.value?.addEventListener('wheel', onWheel, { passive: false })
  const frame = viewport.value
  if (!frame || !layout.value.nodes.length) return
  panX.value = frame.clientWidth / 2 - (layout.value.width / 2) * props.scale
  panY.value = 32
})

onUnmounted(() => {
  viewport.value?.removeEventListener('wheel', onWheel)
  window.clearTimeout(smoothTimer)
  onPointerUp()
})
</script>

<template>
  <div ref="viewport" class="viewport" :class="{ dragging }" @pointerdown="onPointerDown">
    <div
      class="board"
      :class="{ smooth: smoothing }"
      :style="{
        width: `${layout.width}px`,
        height: `${layout.height}px`,
        transform: `translate(${panX}px, ${panY}px) scale(${scale})`,
      }"
    >
      <svg class="lines" :viewBox="`0 0 ${layout.width} ${layout.height}`" :width="layout.width" :height="layout.height">
        <template v-for="(connector, index) in layout.connectors" :key="`${connector.kind}-${connector.ids.join('-')}-${index}`">
          <path class="halo" :d="connector.d" />
          <path :d="connector.d" :class="[connector.kind, connectorClass(connector.ids)]" :style="{ stroke: connector.color }" />
          <path class="hit" :d="connector.d" @click.stop="emit('line', connector)" />
        </template>
      </svg>
      <PersonCard
        v-for="person in people"
        :key="person.id"
        :person="person"
        :selected="chosen(person.id)"
        :on-path="onPath(person.id)"
        :style="{ left: `${boxes.get(person.id)?.x ?? 0}px`, top: `${boxes.get(person.id)?.y ?? 0}px` }"
        @select="emit('select', person.id)"
        @open="emit('open', person.id)"
      />
    </div>
  </div>
</template>

<style scoped>
.viewport {
  flex: 1;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  user-select: none;
  background-color: var(--canvas);
  background-image:
    radial-gradient(circle at 20% 0%, var(--board-glow), transparent 36%),
    linear-gradient(var(--board-veil), var(--board-veil)),
    var(--board-image),
    var(--board);
  background-position: center;
  background-size: auto, auto, cover, auto;
}

.viewport.dragging,
.viewport.dragging .card {
  cursor: grabbing;
}

.board {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
}

.board.smooth {
  transition: transform 0.35s ease;
}

.lines {
  position: absolute;
  inset: 0;
  overflow: visible;
}

path {
  fill: none;
  stroke-width: 3.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

path.halo,
path.hit {
  pointer-events: none;
}

path.halo {
  stroke: var(--halo);
  stroke-width: 8;
}

path.hit {
  stroke: transparent;
  stroke-width: 18;
  pointer-events: stroke;
  cursor: pointer;
}

path.hot {
  stroke-width: 4;
}
</style>
