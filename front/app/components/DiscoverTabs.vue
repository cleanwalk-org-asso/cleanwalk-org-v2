<script setup lang="ts">
// Onglets de la page « Découvrir » : articles et associations.
const route = useRoute()

const tabs = [
  { to: { name: 'articles' }, label: 'Articles', name: 'articles' },
  { to: { name: 'associations' }, label: 'Associations', name: 'associations' },
]
</script>

<template>
  <nav
    class="fixed top-14.5 left-0 z-[888] flex w-full bg-base-100 shadow-[0_10px_100px_rgba(194,194,194,0.2)] lg:static lg:mx-auto lg:mt-8 lg:max-w-md lg:overflow-hidden lg:rounded-lg lg:border lg:border-border lg:shadow-none"
    aria-label="Découvrir"
  >
    <NuxtLink
      v-for="tab in tabs"
      :key="tab.name"
      :to="tab.to"
      class="w-1/2 py-3 text-center text-sm font-medium text-primary"
      :class="{ 'border-b-2 border-primary bg-secondary': route.name === tab.name }"
    >
      {{ tab.label }}
    </NuxtLink>
  </nav>
</template>
