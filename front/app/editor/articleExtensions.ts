import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { Markdown } from '@tiptap/markdown'

// Même configuration que l'éditeur de l'admin (cleanwalk-v2-admin/src/editor/articleExtensions.ts) :
// contenu chargé et enregistré en Markdown, images comprises (![description](url)).
// Le titre de l'article est le h1 de la page : le contenu n'a que h2 et h3.
export const articleExtensions = [
  StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }),
  Image,
  Markdown,
]
