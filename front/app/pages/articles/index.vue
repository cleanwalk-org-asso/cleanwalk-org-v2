<script setup lang="ts">
import type { Article } from '@/interfaces/articleInterface'

definePageMeta({ name: 'articles' })

usePageSeo({
  title: 'Articles | Cleanwalk.org',
  description: 'Conseils, actualités et retours d’expérience sur le ramassage de déchets et les cleanwalks.',
})

const { $api: api } = useNuxtApp()
const search = ref('')

const { data: articles, error } = await useAsyncData('articles', async () => (await api.get('articles').json()) as Article[], {
  default: () => [],
})

const filteredArticles = computed(() => {
  const text = search.value.trim().toLowerCase()
  return articles.value.filter((article) => article.title.toLowerCase().includes(text))
})

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })
</script>

<template>
  <div>
    <TopBar page-name="Découvrir" />
    <DiscoverTabs />
    <div class="mx-auto w-full max-w-3xl px-7.5 pt-28 lg:pt-6">
      <BaseSearchInput v-model="search" name="search" type="search" placeholder="Rechercher un article" />
    </div>
    <section class="mx-auto flex w-full max-w-3xl flex-col pt-5 pb-7.5 lg:pb-22.5">
      <!-- Sans session, la page d'écriture renvoie vers la connexion puis revient ici. -->
      <div class="mx-7.5 flex items-center justify-between gap-4 rounded-xl bg-secondary p-4">
        <p class="text-sm text-base-content">Une cleanwalk à raconter, des conseils à partager ?</p>
        <BaseButton size="sm" class="shrink-0" :to="{ name: 'myArticleEdit', params: { id: 'nouveau' } }">
          Écrire un article
        </BaseButton>
      </div>
      <NuxtLink
        v-for="article in filteredArticles"
        :key="article.id"
        :to="{ name: 'article', params: { id: article.id } }"
        class="mx-7.5 flex gap-4 border-b border-border py-6 last:border-b-0"
      >
        <img
          :src="article.previewPicture || '/default-banner.svg'"
          alt=""
          class="aspect-square w-[22vw] max-w-36 shrink-0 rounded-lg object-cover"
        >
        <div class="flex min-w-0 grow flex-col justify-between gap-2 py-0.5">
          <div>
            <h2 class="text-sm font-bold text-strong lg:text-lg">{{ article.title }}</h2>
            <p class="line-clamp-2 text-xs text-muted lg:text-sm">{{ article.description }}</p>
          </div>
          <time :datetime="article.createdAt" class="text-xs text-muted">{{ formatDate(article.createdAt) }}</time>
        </div>
      </NuxtLink>
      <p v-if="error" class="text-center">Erreur lors de la récupération des articles</p>
      <p v-else-if="filteredArticles.length === 0" class="pt-6 text-center">
        {{ search.trim() ? 'Aucun article correspondant' : 'Aucun article pour le moment' }}
      </p>
    </section>
  </div>
</template>
