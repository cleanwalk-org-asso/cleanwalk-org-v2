const STORAGE_KEY = 'cleanwalk-cookie-notice-seen'

/**
 * Bandeau d'information sur les cookies : fermé ou non. L'état est partagé, pour que le bandeau
 * d'installation attende sa fermeture au lieu de s'afficher par-dessus.
 */
export function useCookieNotice() {
  // null tant que le stockage du navigateur n'a pas été lu (et pendant le rendu serveur).
  const isSeen = useState<boolean | null>('cookie-notice-seen', () => null)

  const load = () => {
    if (isSeen.value !== null) return
    try {
      isSeen.value = localStorage.getItem(STORAGE_KEY) === 'true'
    } catch {
      isSeen.value = false
    }
  }

  const markSeen = () => {
    isSeen.value = true
    try {
      localStorage.setItem(STORAGE_KEY, 'true')
    } catch {
      // Stockage indisponible : le bandeau reviendra à la prochaine visite.
    }
  }

  return { isSeen, load, markSeen }
}
