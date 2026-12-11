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

// Articles écrits par l'utilisateur connecté (« Mes articles »).
export type ArticleRevisionStatus = 'DRAFT' | 'PENDING' | 'REJECTED'

export interface MyArticle {
  id: number
  title: string
  description: string
  previewPicture: string | null
  /** En ligne (validé au moins une fois par un admin). */
  published: boolean
  publishedAt: string | null
  updatedAt: string
  /** Modifications en cours ; null si l'article est en ligne tel quel. */
  revision: {
    status: ArticleRevisionStatus
    rejectionReason: string | null
    submittedAt: string | null
    reviewedAt: string | null
  } | null
}

export interface MyArticleDetail extends MyArticle {
  /** Markdown de la version de travail, ou de la version en ligne s'il n'y en a pas. */
  content: string
}

export interface MyArticleInput {
  title: string
  description: string
  content: string
  previewPicture: string | null
}
