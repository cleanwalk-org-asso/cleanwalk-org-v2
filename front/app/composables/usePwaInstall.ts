// Événement non standard de Chrome, Edge et Samsung Internet (absent des types du DOM).
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISSED_KEY = 'cleanwalk-pwa-install-dismissed'
// Après un refus, le bandeau revient au bout de 30 jours.
const DISMISS_DURATION = 30 * 24 * 60 * 60 * 1000

/**
 * Installation du site comme application (PWA).
 * - Android (Chrome, Edge, Samsung Internet) : le navigateur envoie `beforeinstallprompt`,
 *   gardé ici pour ouvrir sa fenêtre d'installation depuis notre bouton.
 * - iPhone et iPad : aucune API, seule l'installation manuelle (Partager, puis « Sur l'écran
 *   d'accueil ») est possible : on l'explique.
 * L'événement peut arriver avant le montage des composants : il est écouté dès le
 * démarrage par le plugin pwa-install.client.ts.
 */
export function usePwaInstall() {
  const deferredPrompt = useState<BeforeInstallPromptEvent | null>('pwa-install-prompt', () => null)
  const isInstalled = useState('pwa-installed', () => false)
  const isIos = useState('pwa-is-ios', () => false)
  const isDismissed = useState('pwa-install-dismissed', () => false)

  const init = () => {
    if (!import.meta.client) return
    isInstalled.value =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    // Les iPad récents se présentent comme un Mac : on les reconnaît à l'écran tactile.
    isIos.value =
      /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    try {
      const dismissedAt = Number(localStorage.getItem(DISMISSED_KEY))
      isDismissed.value = Date.now() - dismissedAt < DISMISS_DURATION
    } catch {
      isDismissed.value = false
    }

    window.addEventListener('beforeinstallprompt', (event) => {
      // Empêche la mini-barre du navigateur : c'est notre bandeau qui propose l'installation.
      event.preventDefault()
      deferredPrompt.value = event as BeforeInstallPromptEvent
    })
    window.addEventListener('appinstalled', () => {
      isInstalled.value = true
      deferredPrompt.value = null
    })
  }

  /** Installable en un appui (Android) : ouvre la fenêtre d'installation du navigateur. */
  const canPrompt = computed(() => !isInstalled.value && deferredPrompt.value !== null)
  /** Installable seulement à la main (iPhone, iPad). */
  const needsIosSteps = computed(() => !isInstalled.value && isIos.value)

  const install = async () => {
    const event = deferredPrompt.value
    if (!event) return false
    // Une fois utilisé, l'événement ne peut plus servir.
    deferredPrompt.value = null
    await event.prompt()
    const { outcome } = await event.userChoice
    return outcome === 'accepted'
  }

  const dismiss = () => {
    isDismissed.value = true
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()))
    } catch {
      // Stockage indisponible (navigation privée) : le bandeau reviendra à la prochaine visite.
    }
  }

  return { init, canPrompt, needsIosSteps, isInstalled, isDismissed, install, dismiss }
}
