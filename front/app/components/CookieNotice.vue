<script setup lang="ts">
// Simple information : le site ne pose que des cookies nécessaires (session), qui ne demandent pas
// de consentement. Si un outil de mesure d'audience ou de publicité est ajouté un jour, il faudra
// un vrai choix « Accepter / Refuser » avant de le charger.

// Sur mobile, le bas de ces pages est déjà occupé (carte, formulaires).
const HIDDEN_ON_MOBILE = ['map', 'addCleanwalk', 'editCleanwalk', 'cleanwalk']

const route = useRoute()
const { isSeen, load, markSeen } = useCookieNotice()

onMounted(load)
</script>

<template>
  <Transition
    enter-from-class="translate-y-4 opacity-0"
    enter-active-class="transition duration-300 ease-out"
    leave-to-class="translate-y-4 opacity-0"
    leave-active-class="transition duration-200 ease-in"
  >
    <aside
      v-if="isSeen === false"
      class="fixed inset-x-3 bottom-19 z-[998] items-center gap-3 rounded-xl border border-border bg-base-100 p-3 text-sm shadow-[0_4px_24px_rgba(0,0,0,0.15)] lg:right-auto lg:bottom-4 lg:left-4 lg:flex lg:max-w-md"
      :class="HIDDEN_ON_MOBILE.includes(String(route.name)) ? 'hidden' : 'flex'"
      aria-label="Information sur les cookies"
    >
      <p class="min-w-0 grow text-muted">
        Cleanwalk.org utilise uniquement des cookies nécessaires à son fonctionnement.
        <NuxtLink to="/politique-de-confidentialite" class="underline">En savoir plus</NuxtLink>
      </p>
      <BaseButton size="sm" class="shrink-0" @click="markSeen">OK</BaseButton>
    </aside>
  </Transition>
</template>
