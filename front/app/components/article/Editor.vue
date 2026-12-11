<script setup lang="ts">
import { useEditor, EditorContent } from '@tiptap/vue-3'
import type { EditorView } from '@tiptap/pm/view'
import { articleExtensions } from '@/editor/articleExtensions'
import { FolderType } from '@/interfaces/FolderUploadinterfaces'

// Éditeur du contenu d'un article, en Markdown. Même fonctionnement que celui de l'admin :
// barre d'outils, images envoyées puis insérées (bouton, collage ou glisser-déposer).

const content = defineModel<string>({ required: true })
const emit = defineEmits<{
  /** Contenu chargé et réécrit par l'éditeur : sert de référence pour les modifications non enregistrées. */
  ready: [markdown: string]
}>()

const { uploadImage } = useImageUpload()
const uploading = ref(0)
const fileInput = useTemplateRef<HTMLInputElement>('file-input')

const imageFiles = (list: FileList | null | undefined) =>
  Array.from(list ?? []).filter((file) => file.type.startsWith('image/'))

const editor = useEditor({
  extensions: articleExtensions,
  editorProps: {
    attributes: { class: 'markdown-content article-editor', 'aria-label': "Contenu de l'article" },
    handlePaste: (_view, event) => {
      const files = imageFiles(event.clipboardData?.files)
      if (files.length === 0) return false
      insertImages(files)
      return true
    },
    handleDrop: (view: EditorView, event, _slice, moved) => {
      if (moved) return false
      const files = imageFiles(event.dataTransfer?.files)
      if (files.length === 0) return false
      event.preventDefault()
      insertImages(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos)
      return true
    },
  },
  onCreate: ({ editor }) => {
    editor.commands.setContent(content.value, { contentType: 'markdown', emitUpdate: false })
    // Le Markdown réécrit par l'éditeur peut différer un peu de celui enregistré.
    content.value = editor.getMarkdown()
    emit('ready', content.value)
  },
  onUpdate: ({ editor }) => {
    content.value = editor.getMarkdown()
  },
})

/** Envoie les images une par une et les insère à la position donnée, ou au curseur. */
async function insertImages(files: File[], position?: number) {
  for (const file of files) {
    uploading.value++
    const url = await uploadImage(file, FolderType.ARTICLES)
    uploading.value--
    if (!url || !editor.value) continue
    const chain = editor.value.chain().focus()
    if (position !== undefined) chain.insertContentAt(position, { type: 'image', attrs: { src: url, alt: '' } })
    else chain.setImage({ src: url, alt: '' })
    chain.run()
    position = undefined
  }
}

async function onFiles(event: Event) {
  const input = event.target as HTMLInputElement
  await insertImages(imageFiles(input.files))
  input.value = ''
}

function setLink() {
  if (!editor.value) return
  const previous = editor.value.getAttributes('link').href as string | undefined
  const url = window.prompt('Adresse du lien (laisse vide pour retirer le lien)', previous ?? 'https://')
  if (url === null) return
  const chain = editor.value.chain().focus().extendMarkRange('link')
  if (url.trim() === '') chain.unsetLink().run()
  else chain.setLink({ href: url.trim() }).run()
}

function setImageAlt() {
  if (!editor.value?.isActive('image')) return
  const current = (editor.value.getAttributes('image').alt as string | undefined) ?? ''
  const alt = window.prompt("Description de l'image, lue par les lecteurs d'écran", current)
  if (alt === null) return
  editor.value.chain().focus().updateAttributes('image', { alt: alt.trim() }).run()
}

defineExpose({ isUploading: computed(() => uploading.value > 0) })

const buttonClass = (active = false) =>
  ['flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg px-2 text-sm font-medium', active ? 'bg-primary text-primary-content' : 'text-base-content hover:bg-base-300']
</script>

<template>
  <div class="flex flex-col gap-2">
    <input ref="file-input" type="file" accept="image/*" multiple class="hidden" @change="onFiles">

    <div
      class="sticky top-14.5 z-10 flex flex-wrap items-center gap-1 rounded-xl border border-border bg-base-200 p-1.5 lg:top-22"
      role="toolbar"
      aria-label="Mise en forme"
    >
      <button type="button" :class="buttonClass(editor?.isActive('heading', { level: 2 }))" title="Titre de section" @click="editor?.chain().focus().toggleHeading({ level: 2 }).run()">
        <IconHeading2 :size="18" />
      </button>
      <button type="button" :class="buttonClass(editor?.isActive('heading', { level: 3 }))" title="Sous-titre" @click="editor?.chain().focus().toggleHeading({ level: 3 }).run()">
        <IconHeading3 :size="18" />
      </button>
      <button type="button" :class="buttonClass(editor?.isActive('bold'))" title="Gras" @click="editor?.chain().focus().toggleBold().run()">
        <IconBold :size="18" />
      </button>
      <button type="button" :class="buttonClass(editor?.isActive('italic'))" title="Italique" @click="editor?.chain().focus().toggleItalic().run()">
        <IconItalic :size="18" />
      </button>
      <button type="button" :class="buttonClass(editor?.isActive('bulletList'))" title="Liste à puces" @click="editor?.chain().focus().toggleBulletList().run()">
        <IconList :size="18" />
      </button>
      <button type="button" :class="buttonClass(editor?.isActive('orderedList'))" title="Liste numérotée" @click="editor?.chain().focus().toggleOrderedList().run()">
        <IconListOrdered :size="18" />
      </button>
      <button type="button" :class="buttonClass(editor?.isActive('blockquote'))" title="Citation" @click="editor?.chain().focus().toggleBlockquote().run()">
        <IconQuote :size="18" />
      </button>
      <button type="button" :class="buttonClass(editor?.isActive('link'))" title="Lien" @click="setLink">
        <IconLink :size="18" />
      </button>
      <button type="button" :class="buttonClass()" title="Insérer des images" :disabled="uploading > 0" @click="fileInput?.click()">
        <IconLoaderCircle v-if="uploading > 0" :size="18" class="animate-spin" />
        <IconImage v-else :size="18" />
        <span class="hidden sm:inline">Image</span>
      </button>
      <button v-if="editor?.isActive('image')" type="button" :class="buttonClass()" title="Description de l'image sélectionnée" @click="setImageAlt">
        <IconText :size="18" />
        <span class="hidden sm:inline">Description</span>
      </button>
      <div class="grow" />
      <button type="button" :class="buttonClass()" title="Annuler" :disabled="!editor?.can().undo()" @click="editor?.chain().focus().undo().run()">
        <IconUndo2 :size="18" />
      </button>
      <button type="button" :class="buttonClass()" title="Rétablir" :disabled="!editor?.can().redo()" @click="editor?.chain().focus().redo().run()">
        <IconRedo2 :size="18" />
      </button>
    </div>

    <p class="text-xs text-muted">
      Les images peuvent aussi être collées ou glissées dans le texte (10 Mo max chacune). Touche une image pour lui
      ajouter une description.
    </p>

    <div class="rounded-xl border border-border bg-base-100 p-4">
      <EditorContent :editor="editor" />
    </div>
  </div>
</template>

<style scoped>
:deep(.article-editor) {
  outline: none;
  min-height: 50vh;
}
:deep(.article-editor img.ProseMirror-selectednode) {
  outline: 3px solid var(--color-primary);
}
</style>
