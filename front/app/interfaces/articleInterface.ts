// Forme renvoyée par GET /articles (seuls les articles publiés hors admin)
export interface Article {
  id: number
  title: string
  description: string
  createdAt: string
  previewPicture: string | null
  categories: string[]
  author: { id: number; name: string } | null
}

// Forme renvoyée par la route Nuxt /api/articles/:id : le Markdown est déjà rendu en HTML.
export interface ArticleDetail {
  id: number
  title: string
  description: string
  html: string
  createdAt: string
  previewPicture: string | null
  author: { id: number; name: string } | null
}
