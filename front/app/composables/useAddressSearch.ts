import type { GeocodeResult } from '~~/server/api/geocode.get'
import { ADDRESS_COUNTRIES, DEFAULT_ADDRESS_COUNTRY, type AddressCountry } from '~~/shared/addressCountries'

export type AddressSuggestion = GeocodeResult

const DEBOUNCE_MS = 250
const MIN_LENGTH = 3

/** The address saved with the cleanwalk and shown in the field once chosen. */
export const formatSuggestion = ({ label, detail }: AddressSuggestion) => (detail ? `${label}, ${detail}` : label)

export function useAddressSearch() {
  const country = ref<AddressCountry>(DEFAULT_ADDRESS_COUNTRY)
  /** Whether suggestions come while typing; otherwise the search runs on Enter. */
  const autocomplete = computed(() => ADDRESS_COUNTRIES[country.value].autocomplete)
  const suggestions = ref<AddressSuggestion[]>([])
  const loading = ref(false)
  const failed = ref(false)
  const searchedText = ref('')
  // Whether the current suggestions come from an explicit search (places, other countries).
  const explicit = ref(false)
  let timeout: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined

  const fetchSuggestions = async (text: string, isExplicit = false) => {
    // Only the latest search counts: an older, slower answer must not replace it.
    controller?.abort()
    searchedText.value = text.trim()
    explicit.value = isExplicit
    failed.value = false
    if (searchedText.value.length < MIN_LENGTH || (!isExplicit && !autocomplete.value)) {
      suggestions.value = []
      loading.value = false
      return
    }

    controller = new AbortController()
    loading.value = true
    try {
      suggestions.value = await $fetch<AddressSuggestion[]>('/api/geocode', {
        query: { q: searchedText.value, country: country.value, ...(isExplicit ? { places: 1 } : {}) },
        signal: controller.signal,
      })
      loading.value = false
    } catch (error) {
      if ((error as Error).name === 'AbortError' || controller.signal.aborted) return
      console.error('Error fetching suggestions:', error)
      suggestions.value = []
      failed.value = true
      loading.value = false
    }
  }

  /** While typing. */
  const search = (text: string) => {
    clearTimeout(timeout)
    timeout = setTimeout(() => fetchSuggestions(text), DEBOUNCE_MS)
  }

  /** Right away, with places too (Enter, search button). */
  const searchNow = (text: string) => {
    clearTimeout(timeout)
    return fetchSuggestions(text, true)
  }

  // Suggestions of another country are no longer valid.
  watch(country, () => {
    controller?.abort()
    suggestions.value = []
    searchedText.value = ''
    loading.value = false
  })

  onUnmounted(() => {
    clearTimeout(timeout)
    controller?.abort()
  })

  return { country, autocomplete, suggestions, loading, failed, searchedText, explicit, search, searchNow }
}
