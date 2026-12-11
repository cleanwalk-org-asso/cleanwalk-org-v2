<script setup lang="ts">
definePageMeta({ name: 'article' })

const route = useRoute()
const origin = useSiteOrigin()
const id = String(route.params.id)

const { data: article, error } = await useFetch(`/api/articles/${id}`, { key: `article-${id}` })

if (error.value || !article.value) {
  const statusCode = error.value?.statusCode === 404 ? 404 : 503
  throw createError({ statusCode, statusMessage: statusCode === 404 ? 'Article introuvable' : 'Service indisponible', fatal: true })
}

const url = `${origin}/articles/${id}`

usePageSeo({
  title: () => `${article.value?.title ?? ''} | Cleanwalk.org`,
  description: () => article.value?.description ?? '',
  ogImage: () => article.value?.previewPicture ?? undefined,
})

useHead({ link: [{ rel: 'canonical', href: url }] })

useJsonLd(() => ({
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: article.value?.title,
  description: article.value?.description,
  image: article.value?.previewPicture ?? undefined,
  datePublished: article.value?.createdAt,
  author: article.value?.author ? { '@type': 'Person', name: article.value.author.name } : undefined,
  url,
}))

const createdAt = computed(() =>
  article.value
    ? new Date(article.value.createdAt).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Europe/Paris',
      })
    : '',
)
</script>

<template>
  <div>
    <TopBar back-url="/articles" page-name="Article" />
    <article v-if="article" class="mx-auto flex w-full max-w-3xl flex-col px-6 pt-20 pb-12 lg:pt-12">
      <NuxtLink :to="{ name: 'articles' }" class="mb-6 hidden items-center gap-1 text-sm font-medium text-primary lg:flex">
        <IconChevronLeft :size="18" /> Tous les articles
      </NuxtLink>
      <img
        v-if="article.previewPicture"
        :src="article.previewPicture"
        alt=""
        class="mb-6 aspect-video w-full rounded-lg object-cover"
      >
      <h1 class="mb-2 text-3xl font-black text-primary md:text-4xl">{{ article.title }}</h1>
      <p class="mb-8 text-sm text-muted">
        <time :datetime="article.createdAt">{{ createdAt }}</time>
        <template v-if="article.author"> · {{ article.author.name }}</template>
      </p>

      <!-- HTML rendered from Markdown on the server, raw HTML disabled (server/utils/markdown.ts). -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div class="markdown-content leading-relaxed text-base-content" v-html="article.html" />
    </article>
  </div>
</template>
