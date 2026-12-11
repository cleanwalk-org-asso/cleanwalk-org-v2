<script setup lang="ts">
const props = defineProps<{
  slug: string
  description: string
}>()

const { data: page, error } = await useFetch(`/api/legal-pages/${props.slug}`, { key: `legal-page-${props.slug}` })

if (error.value || !page.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 500, statusMessage: 'Page introuvable', fatal: true })
}

usePageSeo({
  title: () => `${page.value?.title ?? ''} | Cleanwalk.org`,
  description: props.description,
})

const updatedAt = computed(() =>
  page.value
    ? new Date(page.value.updatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '',
)
</script>

<template>
  <div class="bg-base-100 font-sans flex flex-col items-center w-full py-12 px-6">
    <section v-if="page" class="max-w-4xl w-full">
      <h1 class="text-4xl md:text-5xl font-black text-primary mb-2">{{ page.title }}</h1>
      <p class="text-sm text-base-content/60 mb-8">Dernière mise à jour le {{ updatedAt }}</p>

      <!-- HTML rendered from Markdown on the server, raw HTML disabled (server/utils/markdown.ts). -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <article class="markdown-content text-base-content leading-relaxed" v-html="page.html" />
    </section>
  </div>
</template>
