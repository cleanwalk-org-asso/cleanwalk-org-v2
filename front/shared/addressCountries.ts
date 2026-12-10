/**
 * Countries offered by the address search. To add one: an entry here, and if the
 * country has an address service that allows searching while typing, a provider in
 * server/api/geocode.get.ts. Without one, Nominatim (OpenStreetMap) is used on request.
 */
export const ADDRESS_COUNTRIES = {
  fr: { label: 'France', flag: '🇫🇷', autocomplete: true },
  be: { label: 'Belgique', flag: '🇧🇪', autocomplete: false },
} as const

export type AddressCountry = keyof typeof ADDRESS_COUNTRIES

export const DEFAULT_ADDRESS_COUNTRY: AddressCountry = 'fr'

export const isAddressCountry = (value: unknown): value is AddressCountry =>
  typeof value === 'string' && Object.hasOwn(ADDRESS_COUNTRIES, value)
