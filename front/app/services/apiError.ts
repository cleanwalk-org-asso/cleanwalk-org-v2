import { HTTPError } from 'ky'

export const isNotFoundError = (error: unknown) => error instanceof HTTPError && error.response.status === 404

/** `ky` lève une erreur pour toute réponse non-2xx : on récupère le message renvoyé par l'API. */
export async function getApiErrorMessage(error: unknown, fallback: string) {
  if (error instanceof HTTPError) {
    try {
      const data = (await error.response.clone().json()) as { message?: string; error?: string }
      if (data.message) return data.message
      // L'upload répond avec `error`. Les refus d'accès et les erreurs serveur aussi, mais en anglais :
      // on garde alors le message par défaut.
      const { status } = error.response
      if (data.error && status < 500 && status !== 401 && status !== 403) return data.error
    } catch {
      // Réponse sans JSON : on garde le message par défaut.
    }
  }
  return fallback
}
