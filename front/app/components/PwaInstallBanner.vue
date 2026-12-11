<script setup lang="ts">
// Bandeau mobile qui propose d'installer le site comme application.
// Masqué sur les pages dont le bas de l'écran est déjà occupé (carte, formulaires).
const HIDDEN_ON = ['map', 'addCleanwalk', 'editCleanwalk', 'cleanwalk']
// La modale de bienvenue passe d'abord : le bandeau n'apparaît qu'une fois celle-ci vue.
const NOTICE_SEEN_KEY = 'cleanwalk_v2_notice_seen'

const route = useRoute()
const { canPrompt, needsIosSteps, isDismissed, install, dismiss } = usePwaInstall()

const noticeSeen = ref(false)
const ready = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

const readNoticeSeen = () => {
  try {
    noticeSeen.value = localStorage.getItem(NOTICE_SEEN_KEY) === 'true'
  } catch {
    noticeSeen.value = true
  }
}

onMounted(() => {
  readNoticeSeen()
  // Laisse la page s'afficher avant de proposer quoi que ce soit.
  timer = setTimeout(() => (ready.value = true), 2000)
})
onUnmounted(() => clearTimeout(timer))
watch(() => route.fullPath, readNoticeSeen)

const visible = computed(
  () =>
    ready.value &&
    noticeSeen.value &&
    !isDismissed.value &&
    !HIDDEN_ON.includes(String(route.name)) &&
    (canPrompt.value || needsIosSteps.value),
)

const onInstall = async () => {
  const accepted = await install()
  if (!accepted) dismiss()
}
</script>

<template>
  <Transition
    enter-from-class="translate-y-4 opacity-0"
    enter-active-class="transition duration-300 ease-out"
    leave-to-class="translate-y-4 opacity-0"
    leave-active-class="transition duration-200 ease-in"
  >
    <aside
      v-if="visible"
      class="fixed inset-x-3 bottom-19 z-[998] flex items-start gap-3 rounded-xl border border-border bg-base-100 p-3 shadow-[0_4px_24px_rgba(0,0,0,0.15)] lg:hidden"
      aria-label="Installer l'application"
    >
      <img src="/icons/icon-192.png" alt="" class="size-11 shrink-0 rounded-lg">
      <div class="min-w-0 grow text-sm">
        <p class="font-bold text-strong">Installer Cleanwalk</p>
        <p v-if="canPrompt" class="text-muted">Retrouvez les cleanwalks depuis l'écran d'accueil, comme une application.</p>
        <p v-else class="text-muted">
          Touchez
          <IconShare :size="16" class="inline align-text-bottom text-primary" aria-label="Partager" />
          puis « Sur l'écran d'accueil ».
        </p>
        <BaseButton v-if="canPrompt" size="sm" class="mt-2" @click="onInstall">Installer</BaseButton>
      </div>
      <button type="button" class="shrink-0 p-1 text-muted" aria-label="Ne plus proposer" @click="dismiss">
        <IconX :size="18" />
      </button>
    </aside>
  </Transition>
</template>
