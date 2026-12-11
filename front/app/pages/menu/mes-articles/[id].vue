<script setup lang="ts">
import type { MyArticleDetail, MyArticleInput } from '@/interfaces/articleInterface'
import { FolderType } from '@/interfaces/FolderUploadinterfaces'
import { getApiErrorMessage, isNotFoundError } from '@/services/apiError'
import { getArticleStatus } from '@/services/articleStatus'

// Écriture d'un article : brouillon enregistré, puis envoyé aux admins pour validation.
// /menu/mes-articles/nouveau crée un article, /menu/mes-articles/<id> en modifie un.
definePageMeta({ name: 'myArticleEdit', middleware: 'auth' })

usePageSeo({ title: 'Écrire un article | Cleanwalk.org', description: 'Écrivez un article pour Cleanwalk.org.' })

const route = useRoute()
const router = useRouter()
const articleStore = useArticleStore()
const { showToast } = useUtilsStore()
const { uploadImage } = useImageUpload()

const articleId = ref<number | null>(route.params.id === 'nouveau' ? null : Number(route.params.id))
const article = ref<MyArticleDetail | null>(null)
const form = ref<MyArticleInput>({ title: '', description: '', content: '', previewPicture: null })
// Dernière version enregistrée, pour repérer les modifications non enregistrées.
const saved = ref('')
const loading = ref(articleId.value !== null)
const busy = ref(false)
const uploadingPreview = ref(false)
const editorRef = useTemplateRef<{ isUploading: boolean }>('editor')
const previewInput = useTemplateRef<HTMLInputElement>('preview-input')

const isDirty = computed(() => saved.value !== '' && JSON.stringify(form.value) !== saved.value)
const status = computed(() => (article.value ? getArticleStatus(article.value) : null))
const isPending = computed(() => article.value?.revision?.status === 'PENDING')
const isUploading = computed(() => uploadingPreview.value || !!editorRef.value?.isUploading)
const canSubmit = computed(() => form.value.title.trim() !== '' && form.value.content.trim() !== '' && !busy.value && !isUploading.value)

onMounted(async () => {
  if (articleId.value === null) return
  if (!Number.isInteger(articleId.value)) {
    throw showError({ statusCode: 404, statusMessage: 'Article introuvable' })
  }
  try {
    const data = await articleStore.getMine(articleId.value)
    article.value = data
    form.value = { title: data.title, description: data.description, content: data.content, previewPicture: data.previewPicture }
  } catch (error) {
    if (isNotFoundError(error)) throw showError({ statusCode: 404, statusMessage: 'Article introuvable' })
    showToast(await getApiErrorMessage(error, "Impossible de charger l'article"), false)
  } finally {
    loading.value = false
  }
})

// L'éditeur réécrit le Markdown chargé : la référence est prise une fois le contenu normalisé.
const onEditorReady = (markdown: string) => {
  form.value.content = markdown
  saved.value = JSON.stringify(form.value)
}

const payload = (): MyArticleInput => ({
  ...form.value,
  title: form.value.title.trim(),
  description: form.value.description.trim(),
})

const applySaved = async (data: MyArticleDetail) => {
  article.value = data
  saved.value = JSON.stringify(form.value)
  if (articleId.value === null) {
    articleId.value = data.id
    await router.replace({ name: 'myArticleEdit', params: { id: data.id } })
  }
}

/** Enregistre la version de travail. Renvoie false si l'enregistrement a échoué. */
async function save(notify = true) {
  if (!form.value.title.trim()) {
    showToast('Ajoute un titre avant d’enregistrer', false)
    return false
  }
  busy.value = true
  try {
    const data = articleId.value === null ? await articleStore.create(payload()) : await articleStore.save(articleId.value, payload())
    await applySaved(data)
    if (notify) showToast('Brouillon enregistré', true)
    return true
  } catch (error) {
    showToast(await getApiErrorMessage(error, "Erreur lors de l'enregistrement"), false)
    return false
  } finally {
    busy.value = false
  }
}

async function submit() {
  if (!canSubmit.value) return
  // Une version déjà envoyée et non modifiée n'a pas besoin d'être réenregistrée.
  const needsSave = articleId.value === null || isDirty.value || !article.value?.revision
  if (needsSave && !(await save(false))) return
  busy.value = true
  try {
    article.value = await articleStore.submit(articleId.value!)
    showToast('Article envoyé pour validation', true)
    await router.push({ name: 'myArticles' })
  } catch (error) {
    showToast(await getApiErrorMessage(error, "Erreur lors de l'envoi"), false)
  } finally {
    busy.value = false
  }
}

async function withdraw() {
  if (articleId.value === null) return
  busy.value = true
  try {
    article.value = await articleStore.withdraw(articleId.value)
    showToast("L'article est revenu en brouillon", true)
  } catch (error) {
    showToast(await getApiErrorMessage(error, 'Erreur lors du retrait'), false)
  } finally {
    busy.value = false
  }
}

async function discardChanges() {
  if (articleId.value === null) return
  if (!window.confirm('Abandonner tes modifications ? La version en ligne restera telle quelle.')) return
  busy.value = true
  try {
    await articleStore.discardChanges(articleId.value)
    saved.value = ''
    await router.push({ name: 'myArticles' })
    showToast('Modifications abandonnées', true)
  } catch (error) {
    showToast(await getApiErrorMessage(error, "Erreur lors de l'abandon des modifications"), false)
  } finally {
    busy.value = false
  }
}

async function onPreviewFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  uploadingPreview.value = true
  const url = await uploadImage(file, FolderType.ARTICLES)
  uploadingPreview.value = false
  if (url) form.value.previewPicture = url
}

// Modifications non enregistrées : on demande avant de quitter la page.
const confirmLeave = () => !isDirty.value || window.confirm('Les modifications non enregistrées seront perdues. Continuer ?')
const onBeforeUnload = (event: BeforeUnloadEvent) => {
  if (isDirty.value) event.preventDefault()
}
onBeforeRouteLeave(() => confirmLeave())
onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))
</script>

<template>
  <div>
    <TopBar :page-name="articleId === null ? 'Nouvel article' : 'Modifier l\'article'" back-url="/menu/mes-articles" />
    <div class="mx-auto flex max-w-3xl flex-col gap-5 px-5 pt-20 pb-28 lg:pt-8 lg:pb-12">
      <NuxtLink :to="{ name: 'myArticles' }" class="hidden items-center gap-1 text-sm font-medium text-primary lg:flex">
        <IconChevronLeft :size="18" /> Mes articles
      </NuxtLink>

      <div v-if="loading" class="py-12 text-center text-sm text-secondary-content">Chargement…</div>
      <template v-else>
        <div v-if="status" class="flex flex-col gap-2 rounded-xl border border-border p-4">
          <span class="w-fit rounded-full px-3 py-0.5 text-xs font-bold" :class="status.badgeClass">{{ status.label }}</span>
          <p class="text-sm text-muted">{{ status.hint }}</p>
          <p v-if="article?.revision?.rejectionReason" class="rounded-lg bg-error/10 p-3 text-sm text-base-content">
            <span class="font-bold">Motif du refus :</span> {{ article.revision.rejectionReason }}
          </p>
        </div>

        <BaseInput v-model="form.title" name="title" label="Titre" placeholder="Titre de l'article" required />
        <BaseTextarea
          v-model="form.description"
          name="description"
          label="Résumé"
          placeholder="Quelques lignes affichées dans la liste des articles"
          :rows="3"
        />

        <div class="flex flex-col gap-2">
          <span class="text-sm font-medium text-strong">Image d'aperçu</span>
          <input ref="preview-input" type="file" accept="image/*" class="hidden" @change="onPreviewFile">
          <div v-if="form.previewPicture" class="relative">
            <img :src="form.previewPicture" alt="Image d'aperçu" class="aspect-video w-full rounded-xl border border-border object-cover">
            <div class="absolute right-2 bottom-2 flex gap-2">
              <BaseButton size="sm" variant="neutral" :disabled="uploadingPreview" @click="previewInput?.click()">Changer</BaseButton>
              <BaseButton size="sm" variant="danger" @click="form.previewPicture = null">Retirer</BaseButton>
            </div>
          </div>
          <button
            v-else
            type="button"
            class="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted"
            :disabled="uploadingPreview"
            @click="previewInput?.click()"
          >
            <IconLoaderCircle v-if="uploadingPreview" class="animate-spin" />
            <IconImagePlus v-else />
            Ajouter une image
          </button>
        </div>

        <ArticleEditor ref="editor" v-model="form.content" @ready="onEditorReady" />

        <div
          class="fixed inset-x-0 bottom-16 z-[997] flex flex-wrap items-center justify-end gap-2 border-t border-border bg-base-100 px-5 py-3 lg:static lg:border-0 lg:p-0"
        >
          <span v-if="isDirty" class="mr-auto text-xs text-warning-content">Modifications non enregistrées</span>
          <BaseButton
            v-if="article?.published && article.revision"
            size="sm"
            variant="outline"
            :disabled="busy"
            @click="discardChanges"
          >
            Annuler mes modifications
          </BaseButton>
          <BaseButton v-if="isPending && !isDirty" size="sm" variant="outline" :disabled="busy" @click="withdraw">
            Retirer de la validation
          </BaseButton>
          <BaseButton v-else size="sm" variant="outline" :disabled="busy || isUploading || (!isDirty && articleId !== null)" @click="save()">
            Enregistrer le brouillon
          </BaseButton>
          <BaseButton v-if="!isPending || isDirty" size="sm" :disabled="!canSubmit" :loading="busy" @click="submit">
            Envoyer pour validation
          </BaseButton>
        </div>
      </template>
    </div>
  </div>
</template>
