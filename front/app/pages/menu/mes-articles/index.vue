<script setup lang="ts">
import type { MyArticle } from '@/interfaces/articleInterface'
import { getApiErrorMessage } from '@/services/apiError'
import { getArticleStatus } from '@/services/articleStatus'

definePageMeta({ name: 'myArticles', middleware: 'auth' })

usePageSeo({
  title: 'Mes articles | Cleanwalk.org',
  description: 'Vos articles : brouillons, articles en attente de validation et articles publiés.',
})

const articleStore = useArticleStore()
const { showToast } = useUtilsStore()
const articles = ref<MyArticle[]>([])
const loading = ref(true)
const toDelete = ref<MyArticle | null>(null)
const deleting = ref(false)

onMounted(async () => {
  try {
    articles.value = await articleStore.listMine()
  } catch (error) {
    showToast(await getApiErrorMessage(error, 'Impossible de charger tes articles'), false)
  } finally {
    loading.value = false
  }
})

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })

async function confirmDelete() {
  const article = toDelete.value
  if (!article) return
  deleting.value = true
  try {
    await articleStore.remove(article.id)
    articles.value = articles.value.filter((item) => item.id !== article.id)
    toDelete.value = null
    showToast('Article supprimé', true)
  } catch (error) {
    showToast(await getApiErrorMessage(error, 'Erreur lors de la suppression'), false)
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div>
    <TopBar page-name="Mes articles" back-url="/menu" />
    <div class="mx-auto flex max-w-160 flex-col gap-4 px-6.5 pt-20 pb-24 lg:pt-8">
      <div class="flex items-center justify-between gap-4">
        <h1 class="hidden text-2xl font-bold text-primary lg:block">Mes articles</h1>
        <BaseButton size="sm" :to="{ name: 'myArticleEdit', params: { id: 'nouveau' } }" class="ml-auto">
          <IconPenLine :size="16" class="mr-1.5 inline" /> Écrire un article
        </BaseButton>
      </div>

      <div v-if="loading" class="py-12 text-center text-sm text-secondary-content">Chargement…</div>
      <div v-else-if="articles.length === 0" class="py-12 text-center text-sm text-secondary-content">
        Tu n'as pas encore écrit d'article. Raconte une cleanwalk, partage des conseils… Un admin le relira avant
        qu'il soit publié.
      </div>

      <ul v-else class="flex flex-col gap-4">
        <li v-for="article in articles" :key="article.id" class="flex flex-col gap-3 rounded-xl border border-border p-3">
          <div class="flex gap-3">
            <img
              :src="article.previewPicture || '/default-banner.svg'"
              alt=""
              class="aspect-square w-20 shrink-0 rounded-lg object-cover"
            >
            <div class="flex min-w-0 grow flex-col gap-1.5">
              <h2 class="font-bold text-strong">{{ article.title }}</h2>
              <span class="w-fit rounded-full px-3 py-0.5 text-xs font-bold" :class="getArticleStatus(article).badgeClass">
                {{ getArticleStatus(article).label }}
              </span>
              <span class="text-xs text-muted">Modifié le {{ formatDate(article.updatedAt) }}</span>
            </div>
          </div>

          <p v-if="article.revision?.rejectionReason" class="rounded-lg bg-error/10 p-3 text-sm">
            <span class="font-bold">Motif du refus :</span> {{ article.revision.rejectionReason }}
          </p>

          <div class="flex flex-wrap justify-end gap-2">
            <BaseButton v-if="article.published" size="sm" variant="outline" :to="{ name: 'article', params: { id: article.id } }">
              Voir en ligne
            </BaseButton>
            <BaseButton size="sm" variant="outline" @click="toDelete = article">Supprimer</BaseButton>
            <BaseButton size="sm" :to="{ name: 'myArticleEdit', params: { id: article.id } }">Modifier</BaseButton>
          </div>
        </li>
      </ul>
    </div>

    <BaseModal :open="toDelete !== null" title="Supprimer l'article ?" @close="toDelete = null">
      <p class="text-sm">
        « {{ toDelete?.title }} » sera supprimé définitivement{{ toDelete?.published ? ', y compris sa version en ligne' : '' }}.
      </p>
      <div class="mt-6 flex justify-end gap-2">
        <BaseButton size="sm" variant="outline" @click="toDelete = null">Annuler</BaseButton>
        <BaseButton size="sm" variant="danger" :loading="deleting" @click="confirmDelete">Supprimer</BaseButton>
      </div>
    </BaseModal>
  </div>
</template>
