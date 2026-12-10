import { MAP_BOUNDS } from '../../app/services/mapBounds'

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

// Base Adresse Nationale (Géoplateforme): official French addresses, house numbers,
// localities and towns. Fast, and made for searching while typing.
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
}

// Nominatim's usage policy allows at most one request per second, and no search while
// typing: it is only called when a place search is asked for, one at a time.
let nominatimQueue: Promise<unknown> = Promise.resolve()
function throttled<T>(task: () => Promise<T>): Promise<T> {
  const run = nominatimQueue.then(task)
  nominatimQueue = run.catch(() => undefined).then(() => new Promise((resolve) => setTimeout(resolve, 1000)))
  return run
}

// Nominatim (OpenStreetMap): places such as parks, beaches and squares, and addresses
// in Belgium, which the Base Adresse Nationale does not cover.
async function searchNominatim(q: string): Promise<GeocodeResult[]> {
  const { west, south, east, north } = MAP_BOUNDS
  const places = await throttled(() =>
    $fetch<NominatimPlace[]>('https://nominatim.openstreetmap.org/search', {
      query: {
        q,
        format: 'jsonv2',
        addressdetails: 1,
        limit: LIMIT,
        countrycodes: 'fr,be',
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

/**
 * GET /api/geocode?q=...            addresses, while typing (Base Adresse Nationale)
 * GET /api/geocode?q=...&places=1   also places and Belgium (Nominatim), on request
 *
 * The browser calls this route rather than the services: visitors' IP addresses are not
 * sent to them, and a search already made is answered from the cache for a day.
 */
export default defineCachedEventHandler(
  async (event): Promise<GeocodeResult[]> => {
    const query = getQuery(event)
    const q = normalize(query.q)
    if (q.length < MIN_LENGTH || q.length > 200) return []
    const withPlaces = query.places === '1'

    const [addresses, places] = await Promise.allSettled([
      searchBan(q),
      withPlaces ? searchNominatim(q) : Promise.resolve([]),
    ])
    for (const result of [addresses, places]) {
      if (result.status === 'rejected') console.warn('Address search:', (result.reason as Error).message)
    }
    if (addresses.status === 'rejected' && places.status === 'rejected') {
      throw createError({ statusCode: 502, statusMessage: 'Recherche d\'adresse indisponible' })
    }

    const found = (result: PromiseSettledResult<GeocodeResult[]>) => (result.status === 'fulfilled' ? result.value : [])
    // A place search puts the places first: that is what was asked for.
    return dedupe(withPlaces ? [...found(places), ...found(addresses)] : found(addresses)).slice(0, LIMIT + 2)
  },
  {
    maxAge: 24 * 60 * 60,
    getKey: (event) => `${getQuery(event).places === '1' ? 'places' : 'addresses'}:${normalize(getQuery(event).q).toLowerCase()}`,
  },
)
