<script setup lang="ts">
import { formatSuggestion, type AddressSuggestion } from '~/composables/useAddressSearch'
import type { SelectedAddress } from '~/composables/useCleanwalkForm'

const query = defineModel<string>('query', { default: '' })

withDefaults(
  defineProps<{
    label?: string
    placeholder?: string
  }>(),
  { label: '', placeholder: 'Adresse, parc, plage, place...' },
)

const emit = defineEmits<{ select: [address: SelectedAddress] }>()

const id = useId()
const listId = `${id}-suggestions`
const wrapper = useTemplateRef<HTMLElement>('wrapper')
const isOpen = ref(false)
const selectedId = ref<string>()
// Suggestion highlighted with the arrow keys, -1 for none.
const activeIndex = ref(-1)
const { suggestions, loading, failed, searchedText, withPlaces, search, searchPlaces } = useAddressSearch()

watch(suggestions, () => (activeIndex.value = -1))

const onInput = () => {
  isOpen.value = true
  selectedId.value = undefined
  search(query.value)
}

const selectSuggestion = (suggestion: AddressSuggestion) => {
  const address = formatSuggestion(suggestion)
  selectedId.value = suggestion.id
  query.value = address
  isOpen.value = false
  emit('select', { address, lat: suggestion.lat, lon: suggestion.lon, city: suggestion.city })
}

const move = (step: number) => {
  if (!suggestions.value.length) return
  isOpen.value = true
  const count = suggestions.value.length
  activeIndex.value = (activeIndex.value + step + count) % count
}

const onEnter = () => {
  const active = suggestions.value[activeIndex.value]
  if (isOpen.value && active) {
    selectSuggestion(active)
  } else {
    isOpen.value = true
    searchPlaces(query.value)
  }
}

const onClickOutside = (event: MouseEvent) => {
  if (!wrapper.value?.contains(event.target as Node)) {
    isOpen.value = false
  }
}

onMounted(() => document.addEventListener('click', onClickOutside, true))
onUnmounted(() => document.removeEventListener('click', onClickOutside, true))
</script>

<template>
  <div ref="wrapper" class="relative mt-2 flex w-full flex-col">
    <label v-if="label" :for="id" class="absolute -top-2.5 left-2.5 z-1 bg-base-100 px-1 text-xs font-medium text-secondary-content">
      {{ label }}
    </label>
    <div class="flex overflow-hidden rounded-lg border border-secondary-content bg-base-100">
      <input
        :id="id"
        v-model="query"
        type="text"
        role="combobox"
        autocomplete="off"
        :aria-expanded="isOpen"
        :aria-controls="listId"
        :aria-activedescendant="activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined"
        :placeholder="placeholder"
        class="min-w-0 flex-1 bg-transparent p-3 text-sm font-medium text-strong outline-none placeholder:text-secondary-content"
        @input="onInput"
        @focus="isOpen = true"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="onEnter"
        @keydown.esc="isOpen = false"
      >
      <span class="my-1.5 w-px bg-border" />
      <button type="button" class="flex items-center justify-center px-3 text-muted" aria-label="Rechercher l'adresse" @click="searchPlaces(query); isOpen = true">
        <span v-if="loading" class="loading loading-spinner loading-xs" />
        <IconSearch v-else :size="20" />
      </button>
    </div>

    <ul
      v-if="isOpen && searchedText"
      :id="listId"
      role="listbox"
      class="absolute top-full right-0 left-0 z-1000 mt-1 max-h-72 overflow-y-auto rounded-lg bg-base-100 shadow-md"
    >
      <li
        v-for="(suggestion, index) in suggestions"
        :id="`${listId}-${index}`"
        :key="suggestion.id"
        role="option"
        :aria-selected="index === activeIndex"
      >
        <button
          type="button"
          class="flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-base-200"
          :class="{ 'bg-base-200': index === activeIndex || selectedId === suggestion.id }"
          @click="selectSuggestion(suggestion)"
          @mouseenter="activeIndex = index"
        >
          <IconMapPin :size="16" class="mt-0.5 shrink-0 text-muted" />
          <span class="min-w-0">
            <span class="block truncate text-sm font-medium text-strong">{{ suggestion.label }}</span>
            <span v-if="suggestion.detail" class="block truncate text-xs text-secondary-content">{{ suggestion.detail }}</span>
          </span>
        </button>
      </li>
      <li v-if="!loading && failed" class="px-3 py-2.5 text-sm text-secondary-content italic">
        La recherche d'adresse ne répond pas, réessayez dans un instant.
      </li>
      <li v-else-if="!loading && suggestions.length === 0 && searchedText.length >= 3 && withPlaces" class="px-3 py-2.5 text-sm text-secondary-content italic">
        Aucun résultat. Essayez avec la ville, ou le nom d'un lieu proche.
      </li>
      <!-- While typing, only addresses are searched: places are searched on request. -->
      <li v-if="!loading && !withPlaces && searchedText.length >= 3" class="border-t border-border">
        <button type="button" class="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-primary hover:bg-base-200" @click="searchPlaces(query)">
          <IconSearch :size="16" class="shrink-0" />
          <span>Chercher « {{ searchedText }} » comme lieu (parc, plage, place...) ou en Belgique</span>
        </button>
      </li>
      <li v-else-if="searchedText.length < 3" class="px-3 py-2.5 text-sm text-secondary-content italic">
        Tapez au moins 3 caractères.
      </li>
    </ul>
  </div>
</template>
