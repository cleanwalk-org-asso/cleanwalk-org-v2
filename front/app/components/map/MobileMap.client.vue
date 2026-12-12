<script setup lang="ts">
import { getCleanwalkRouteParams } from '@/services/cleanwalkSlug'

// Hauteur de la barre de recherche, en haut de l'écran (mt-14.5).
const SEARCH_BAR_HEIGHT = 58
// Au-delà de cette vitesse (px/ms), un glissement ouvre ou ferme le panneau, quelle que soit sa position.
const FLICK_VELOCITY = 0.4
// Au-delà de ce déplacement (px), même lent, le panneau va dans le sens du geste.
const SNAP_DISTANCE = 50
// En dessous de ce déplacement (px), le geste est un appui sur la poignée.
const TAP_DISTANCE = 6

const { cleanwalksTab } = storeToRefs(useCleanwalkStore())
const { mapInstance, filteredCleanwalks, selectedCleanwalk, searchInput, setMapEvents, setSelectedCleanwalk, isPointVisible, mapClick } =
  useCleanwalkMap()

const zoom = ref(4)
const center = ref<[number, number]>([47.866667, 2.333333])
const searchActive = ref(false)

const visibleCleanwalks = computed(() => {
  // La zone visible change avec le zoom et le centre.
  void zoom.value
  void center.value
  if (!mapInstance.value) return []
  return cleanwalksTab.value
    .filter((cleanwalk) => isPointVisible(cleanwalk.pos_lat, cleanwalk.pos_long))
    .sort((a, b) => new Date(a.date_begin).getTime() - new Date(b.date_begin).getTime())
})

/*
 * Panneau du bas : il repose sur la barre de navigation et s'arrête sous la barre de recherche.
 * Fermé, seul son en-tête dépasse (le nombre de cleanwalks, ou l'aperçu de celle choisie) ;
 * ouvert, il montre la liste des cleanwalks visibles sur la carte. Il suit le doigt, puis se
 * cale sur la position la plus proche, ou sur celle vers laquelle le geste a été lancé.
 */
const headerEl = useTemplateRef<HTMLElement>('sheet-header')
const navbarHeight = ref(64)
const viewportHeight = ref(800)
const headerHeight = ref(80)
const isOpen = ref(false)
// Hauteur visible pendant un glissement ; null quand le panneau est calé.
const dragHeight = ref<number | null>(null)

const maxHeight = computed(() => Math.max(viewportHeight.value - SEARCH_BAR_HEIGHT - navbarHeight.value, headerHeight.value))
const restingHeight = computed(() => (isOpen.value ? maxHeight.value : headerHeight.value))
const visibleHeight = computed(() => dragHeight.value ?? restingHeight.value)

const observers: ResizeObserver[] = []
const updateViewport = () => {
  viewportHeight.value = window.innerHeight
}

onMounted(() => {
  updateViewport()
  window.addEventListener('resize', updateViewport)

  // La hauteur de la barre de navigation dépend des polices et de l'appareil : elle est mesurée.
  const navbar = document.querySelector<HTMLElement>('[data-mobile-navbar]')
  if (navbar) {
    const observer = new ResizeObserver(() => (navbarHeight.value = navbar.offsetHeight))
    observer.observe(navbar)
    observers.push(observer)
  }
})

// L'en-tête change de hauteur quand une cleanwalk est choisie : le panneau fermé le suit.
watch(headerEl, (el) => {
  if (!el) return
  const observer = new ResizeObserver(() => (headerHeight.value = el.offsetHeight))
  observer.observe(el)
  observers.push(observer)
}, { immediate: true })

onUnmounted(() => {
  window.removeEventListener('resize', updateViewport)
  observers.forEach((observer) => observer.disconnect())
})

const openCard = (id?: number) => {
  if (!id) return
  setSelectedCleanwalk(id)
  isOpen.value = false
}

// Une seule cleanwalk dans la zone : sa carte s'ouvre.
watch(visibleCleanwalks, (cleanwalks) => {
  if (cleanwalks.length === 1) {
    openCard(cleanwalks[0]?.id)
  }
})

const onMapClick = () => {
  mapClick()
  isOpen.value = false
}

let drag: { startY: number; startHeight: number; lastY: number; lastTime: number; velocity: number } | null = null

const onPointerDown = (event: PointerEvent) => {
  drag = { startY: event.clientY, startHeight: visibleHeight.value, lastY: event.clientY, lastTime: event.timeStamp, velocity: 0 }
}

const onPointerMove = (event: PointerEvent) => {
  if (!drag) return
  const elapsed = event.timeStamp - drag.lastTime
  if (elapsed > 0) drag.velocity = (event.clientY - drag.lastY) / elapsed
  drag.lastY = event.clientY
  drag.lastTime = event.timeStamp

  if (dragHeight.value === null) {
    if (Math.abs(event.clientY - drag.startY) < TAP_DISTANCE) return
    // Capturé seulement une fois le glissement commencé : un simple appui sur l'aperçu reste un lien.
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }
  const height = drag.startHeight + drag.startY - event.clientY
  dragHeight.value = Math.min(Math.max(height, headerHeight.value), maxHeight.value)
}

const onPointerUp = (event: PointerEvent) => {
  if (!drag) return
  const moved = event.clientY - drag.startY
  const { velocity } = drag
  const height = dragHeight.value
  drag = null
  dragHeight.value = null

  if (height === null) {
    // Appui sans glissement : seule la poignée ouvre ou ferme le panneau.
    if ((event.target as HTMLElement).closest('[data-sheet-handle]')) isOpen.value = !isOpen.value
    return
  }
  if (velocity < -FLICK_VELOCITY || moved < -SNAP_DISTANCE) {
    isOpen.value = true
  } else if (velocity > FLICK_VELOCITY || moved > SNAP_DISTANCE) {
    // Fermé et glissé vers le bas : l'aperçu de la cleanwalk se ferme aussi.
    if (!isOpen.value) mapClick()
    isOpen.value = false
  } else {
    isOpen.value = height > (headerHeight.value + maxHeight.value) / 2
  }
}

// Un glissement capturé puis annulé (appel entrant, geste système) ne doit pas laisser le panneau en l'air.
const onPointerCancel = () => {
  drag = null
  dragHeight.value = null
}

const selectFromList = (id?: number) => {
  if (!id) return
  setSelectedCleanwalk(id)
  const cleanwalk = selectedCleanwalk.value
  if (cleanwalk) mapInstance.value?.flyTo({ center: [cleanwalk.pos_long, cleanwalk.pos_lat], zoom: Math.max(zoom.value, 12) })
  isOpen.value = false
}
</script>

<template>
  <div>
    <div class="mt-14.5 h-[calc(100dvh-7.375rem)]">
      <LazyMapView
        v-model:zoom="zoom"
        v-model:center="center"
        @ready="setMapEvents"
        @click="onMapClick"
      >
        <LazyMapCleanwalkMarker
          v-for="cleanwalk in cleanwalksTab"
          :key="cleanwalk.id"
          :cleanwalk="cleanwalk"
          @select="openCard(cleanwalk.id)"
        />
      </LazyMapView>
    </div>

    <SearchBar v-model="searchInput" v-model:active="searchActive">
      <template #actions>
        <NuxtLink
          :to="{ name: 'addCleanwalk' }"
          class="flex size-9.5 items-center justify-center rounded-lg text-[1.75rem] leading-none text-on-brand"
          aria-label="Ajouter une cleanwalk"
        >
          +
        </NuxtLink>
      </template>
    </SearchBar>

    <div v-if="isOpen" class="fixed inset-0 z-[997] bg-overlay" @click="isOpen = false" />

    <section
      class="fixed left-0 z-[998] flex w-full flex-col overflow-hidden rounded-t-2xl bg-base-100 shadow-top"
      :class="{ 'transition-transform duration-300 ease-out': dragHeight === null }"
      :style="{
        bottom: `${navbarHeight}px`,
        height: `${maxHeight}px`,
        transform: `translateY(${maxHeight - visibleHeight}px)`,
      }"
      aria-label="Cleanwalks à proximité"
    >
      <div
        ref="sheet-header"
        class="shrink-0 touch-none select-none"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
      >
        <button
          type="button"
          data-sheet-handle
          class="flex h-6 w-full items-center justify-center"
          :aria-label="isOpen ? 'Masquer la liste des cleanwalks' : 'Afficher la liste des cleanwalks'"
          :aria-expanded="isOpen"
        >
          <span class="block h-1 w-10.75 rounded-full bg-border" />
        </button>

        <div v-if="selectedCleanwalk && !isOpen" class="px-5 pb-5">
          <h3 class="text-sm font-medium">{{ selectedCleanwalk.name }}</h3>
          <NuxtLink
            :to="{ name: 'cleanwalk', params: getCleanwalkRouteParams(selectedCleanwalk) }"
            class="flex justify-between text-xs"
            draggable="false"
          >
            <CleanwalkWhenWhere
              class="w-4/5 min-w-0 pt-5"
              :date="selectedCleanwalk.date_begin"
              :duration="selectedCleanwalk.duration"
              :address="selectedCleanwalk.address"
            />
            <div class="mt-1.25 flex w-1/5 flex-col items-center gap-2 overflow-hidden">
              <BaseAvatar :src="selectedCleanwalk.host?.profilePicture" class="size-9.5" />
              <div class="max-w-full truncate text-center text-[0.7rem]">{{ selectedCleanwalk.host?.name }}</div>
            </div>
          </NuxtLink>
        </div>
        <h3 v-else class="px-5 pb-4 text-center text-sm font-medium">
          {{ visibleCleanwalks.length }} cleanwalk{{ visibleCleanwalks.length > 1 ? 's' : '' }} à proximité
        </h3>
      </div>

      <ul class="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-[5%] pb-4">
        <li v-for="cleanwalk in visibleCleanwalks" :key="cleanwalk.id" class="flex flex-col">
          <NuxtLink :to="{ name: 'cleanwalk', params: getCleanwalkRouteParams(cleanwalk) }">
            <CardsCleanwalkListCard :cleanwalk="cleanwalk" />
          </NuxtLink>
          <button type="button" class="self-end pt-1 text-xs font-medium text-primary" @click="selectFromList(cleanwalk.id)">
            Voir sur la carte
          </button>
        </li>
        <li v-if="visibleCleanwalks.length === 0" class="pt-6 text-center text-sm text-muted">
          Aucune cleanwalk dans cette zone. Dézoomez ou déplacez la carte.
        </li>
      </ul>
    </section>

    <div v-if="searchActive" class="fixed inset-0 z-[999] bg-overlay backdrop-blur-sm">
      <div class="mt-20 flex h-[calc(100%-5rem)] w-full flex-col items-center gap-2.5 overflow-auto px-[5%] pt-4 pb-20">
        <NuxtLink
          v-for="cleanwalk in filteredCleanwalks"
          :key="cleanwalk.id"
          :to="{ name: 'cleanwalk', params: getCleanwalkRouteParams(cleanwalk) }"
          class="flex w-full flex-col items-center"
        >
          <CardsCleanwalkListCard :cleanwalk="cleanwalk" />
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
