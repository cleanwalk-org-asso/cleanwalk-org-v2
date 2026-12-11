<script setup lang="ts">
const route = useRoute()
const showFooter = computed(() => !['map', 'addCleanwalk', 'editCleanwalk'].includes(String(route.name)))
</script>

<template>
  <div class="flex min-h-screen flex-col pb-15 lg:pt-22 lg:pb-0">
    <Navbar />
    <ClientOnly>
      <PwaInstallBanner />
    </ClientOnly>
    <!-- Colonne : le footer reste en bas de l'écran quand la page a peu de contenu. -->
    <main class="flex flex-1 flex-col">
      <slot />
      <Footer v-if="showFooter" class="mt-auto hidden md:flex" />
    </main>
  </div>
</template>
