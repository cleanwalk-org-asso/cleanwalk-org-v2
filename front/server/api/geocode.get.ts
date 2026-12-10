import { MAP_BOUNDS } from '../../app/services/mapBounds'
import { DEFAULT_ADDRESS_COUNTRY, isAddressCountry, type AddressCountry } from '../../shared/addressCountries'

/** An address or a place, the same whatever service found it. */
export interface GeocodeResult {
  id: string
  /** Main line: the place name, or the number and street. */
  label: string
  /** Second line: postcode and city. */
  detail: string
  city: string
  lat: number
  lon: number
}

const USER_AGENT = 'cleanwalk.org (https://cleanwalk.org)'
const LIMIT = 6
const MIN_LENGTH = 3

interface BanFeature {
  geometry: { coordinates: [number, number] }
  properties: { id: string; name: string; postcode?: string; city?: string; type: string }
}

interface NominatimPlace {
  osm_type: string
  osm_id: number
  lat: string
  lon: string
  name: string
  display_name: string
  address: Record<string, string | undefined>
}

const join = (parts: (string | undefined)[], separator = ', ') => parts.filter(Boolean).join(separator)

const inMapBounds = ({ lat, lon }: GeocodeResult) =>
  lat >= MAP_BOUNDS.south && lat <= MAP_BOUNDS.north && lon >= MAP_BOUNDS.west && lon <= MAP_BOUNDS.east

// Base Adresse Nationale (Géoplateforme): official French addresses, house numbers,
// localities and towns. Fast, and made for searching while typing. Covers the overseas
// departments too, which the map does not show: they are left out.
async function searchBan(q: string): Promise<GeocodeResult[]> {
  const data = await $fetch<{ features: BanFeature[] }>('https://data.geopf.fr/geocodage/search', {
    query: { q, limit: LIMIT, autocomplete: 1 },
    headers: { 'User-Agent': USER_AGENT },
    timeout: 4000,
  })

  return data.features
    // Unnamed ways recorded in the database ("Voie sans nom ..."): never what is looked for.
    .filter(({ properties: p }) => !/^voie sans nom/i.test(p.name))
    .map(({ geometry, properties: p }) => {
      const isTown = p.type === 'municipality'
      return {
        id: `ban-${p.id}`,
        label: isTown ? p.city ?? p.name : p.name,
        detail: isTown ? p.postcode ?? '' : join([p.postcode, p.city], ' '),
        city: p.city ?? '',
        lat: geometry.coordinates[1],
        lon: geometry.coordinates[0],
      }
    })
    .filter(inMapBounds)
}

/** Services that allow searching while typing, by country. */
const AUTOCOMPLETE: Partial<Record<AddressCountry, (q: string) => Promise<GeocodeResult[]>>> = {
  fr: searchBan,
}

// Nominatim's usage policy allows at most one request per second, and no search while
// typing: it is only called on request, one at a time.
let nominatimQueue: Promise<unknown> = Promise.resolve()
function throttled<T>(task: () => Promise<T>): Promise<T> {
  const run = nominatimQueue.then(task)
  nominatimQueue = run.catch(() => undefined).then(() => new Promise((resolve) => setTimeout(resolve, 1000)))
  return run
}

// Nominatim (OpenStreetMap): addresses and places (parks, beaches, squares...) in any
// country. Used on request: for places in France, and for countries without an
// autocomplete service.
async function searchNominatim(q: string, country: AddressCountry): Promise<GeocodeResult[]> {
  const { west, south, east, north } = MAP_BOUNDS
  const places = await throttled(() =>
    $fetch<NominatimPlace[]>('https://nominatim.openstreetmap.org/search', {
      query: {
        q,
        format: 'jsonv2',
        addressdetails: 1,
        limit: LIMIT,
        countrycodes: country,
        'accept-language': 'fr',
        viewbox: `${west},${north},${east},${south}`,
        bounded: 1,
      },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 6000,
    }),
  )

  return places.map((place) => {
    const a = place.address
    const city = a.city || a.town || a.village || a.municipality || ''
    const street = join([a.house_number, a.road], ' ')
    const label = place.name || street || place.display_name.split(',')[0]!
    return {
      id: `osm-${place.osm_type}${place.osm_id}`,
      label,
      detail: join([street !== label ? street : undefined, join([a.postcode, city], ' ')]),
      city,
      lat: Number(place.lat),
      lon: Number(place.lon),
    }
  })
}

function dedupe(results: GeocodeResult[]) {
  const seen = new Set<string>()
  return results.filter((result) => {
    const key = `${result.label}|${result.detail}`.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

const normalize = (q: unknown) => (typeof q === 'string' ? q.trim().replace(/\s+/g, ' ') : '')

function readQuery(query: Record<string, unknown>) {
  return {
    q: normalize(query.q),
    country: isAddressCountry(query.country) ? query.country : DEFAULT_ADDRESS_COUNTRY,
    // places=1: an explicit search (Enter, search button), which may call Nominatim.
    explicit: query.places === '1',
  }
}

/**
 * GET /api/geocode?q=...&country=fr            while typing: the country's autocomplete service
 * GET /api/geocode?q=...&country=fr&places=1   on request: also Nominatim (places, other countries)
 *
 * The browser calls this route rather than the services: visitors' IP addresses are not
 * sent to them, and a search already made is answered from the cache for a day.
 */
export default defineCachedEventHandler(
  async (event): Promise<GeocodeResult[]> => {
    const { q, country, explicit } = readQuery(getQuery(event))
    if (q.length < MIN_LENGTH || q.length > 200) return []

    const autocomplete = AUTOCOMPLETE[country]
    // Without an autocomplete service, nothing is searched while typing.
    if (!explicit && !autocomplete) return []

    const [addresses, places] = await Promise.allSettled([
      autocomplete ? autocomplete(q) : Promise.resolve([]),
      explicit ? searchNominatim(q, country) : Promise.resolve([]),
    ])
    for (const result of [addresses, places]) {
      if (result.status === 'rejected') console.warn(`Address search (${country}):`, (result.reason as Error).message)
    }
    if (addresses.status === 'rejected' && (places.status === 'rejected' || !explicit)) {
      throw createError({ statusCode: 502, statusMessage: 'Recherche d\'adresse indisponible' })
    }

    const found = (result: PromiseSettledResult<GeocodeResult[]>) => (result.status === 'fulfilled' ? result.value : [])
    // An explicit search puts Nominatim's results first: places are what was asked for.
    return dedupe(explicit ? [...found(places), ...found(addresses)] : found(addresses)).slice(0, LIMIT + 2)
  },
  {
    maxAge: 24 * 60 * 60,
    getKey: (event) => {
      const { q, country, explicit } = readQuery(getQuery(event))
      return `${country}:${explicit ? 'explicit' : 'typing'}:${q.toLowerCase()}`
    },
  },
)
