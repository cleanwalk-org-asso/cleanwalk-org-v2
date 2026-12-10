import type { GeocodeResult } from '~~/server/api/geocode.get'

export type AddressSuggestion = GeocodeResult

const DEBOUNCE_MS = 250
const MIN_LENGTH = 3

/** The address saved with the cleanwalk and shown in the field once chosen. */
export const formatSuggestion = ({ label, detail }: AddressSuggestion) => (detail ? `${label}, ${detail}` : label)

export function useAddressSearch() {
  const suggestions = ref<AddressSuggestion[]>([])
  const loading = ref(false)
  const failed = ref(false)
  const searchedText = ref('')
  // Whether the current suggestions include places (parks, beaches, Belgium).
  const withPlaces = ref(false)
  let timeout: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined

  const fetchSuggestions = async (text: string, places = false) => {
    // Only the latest search counts: an older, slower answer must not replace it.
    controller?.abort()
    searchedText.value = text.trim()
    withPlaces.value = places
    failed.value = false
    if (searchedText.value.length < MIN_LENGTH) {
      suggestions.value = []
      loading.value = false
      return
    }

    controller = new AbortController()
    loading.value = true
    try {
      suggestions.value = await $fetch<AddressSuggestion[]>('/api/geocode', {
        query: places ? { q: searchedText.value, places: 1 } : { q: searchedText.value },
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

  const search = (text: string) => {
    clearTimeout(timeout)
    timeout = setTimeout(() => fetchSuggestions(text), DEBOUNCE_MS)
  }

  /** Searches places too (parks, beaches, Belgium), right away: Enter, search button. */
  const searchPlaces = (text: string) => {
    clearTimeout(timeout)
    return fetchSuggestions(text, true)
  }

  onUnmounted(() => {
    clearTimeout(timeout)
    controller?.abort()
  })

  return { suggestions, loading, failed, searchedText, withPlaces, search, searchPlaces }
}
