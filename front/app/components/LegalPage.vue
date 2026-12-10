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
  <div class="min-h-screen bg-base-100 font-sans flex flex-col items-center w-full py-12 px-6">
    <section v-if="page" class="max-w-4xl w-full">
      <h1 class="text-4xl md:text-5xl font-black text-primary mb-2">{{ page.title }}</h1>
      <p class="text-sm text-base-content/60 mb-8">Dernière mise à jour le {{ updatedAt }}</p>

      <!-- HTML rendered from Markdown on the server, raw HTML disabled (server/utils/markdown.ts). -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <article class="legal-content text-base-content leading-relaxed" v-html="page.html" />
    </section>
  </div>
</template>

<style scoped>
.legal-content :deep(h2) {
  font-size: 1.5rem;
  line-height: 2rem;
  font-weight: 700;
  color: var(--color-primary);
  margin: 2rem 0 0.75rem;
}
.legal-content :deep(h2:first-child) {
  margin-top: 0;
}
.legal-content :deep(h3) {
  font-size: 1.25rem;
  font-weight: 700;
  margin: 1.5rem 0 0.5rem;
}
.legal-content :deep(p) {
  margin-bottom: 0.75rem;
}
.legal-content :deep(ul),
.legal-content :deep(ol) {
  margin: 0 0 0.75rem 1.5rem;
}
.legal-content :deep(ul) {
  list-style: disc;
}
.legal-content :deep(ol) {
  list-style: decimal;
}
.legal-content :deep(li) {
  margin-bottom: 0.25rem;
}
.legal-content :deep(a) {
  color: var(--color-primary);
  text-decoration: underline;
}
.legal-content :deep(strong) {
  font-weight: 700;
}
.legal-content :deep(blockquote) {
  border-left: 4px solid var(--color-primary);
  padding-left: 1rem;
  margin-bottom: 0.75rem;
  font-style: italic;
}
</style>
