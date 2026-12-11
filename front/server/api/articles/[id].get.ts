import type { ArticleDetail } from '../../../app/interfaces/articleInterface'

interface ApiArticle {
  id: number
  title: string
  description: string
  // Markdown, enregistré par l'éditeur de l'admin.
  content: unknown
  createdAt: string
  previewPicture: string | null
  author: { id: number; name: string } | null
}

// Renders the Markdown here, on the Nuxt server: markdown-it never reaches the browser.
// The server does not send the visitor's cookies, so only published articles are found.
// Cached 5 minutes, then served stale while it is refreshed in the background.
export default defineCachedEventHandler(
  async (event): Promise<ArticleDetail> => {
    const id = getRouterParam(event, 'id') ?? ''
    if (!/^\d+$/.test(id)) {
      throw createError({ statusCode: 404, statusMessage: 'Article introuvable' })
    }

    const config = useRuntimeConfig(event)
    const apiUrl = (config.apiInternalUrl || config.public.apiUrl).replace(/\/$/, '')

    const article = await $fetch<ApiArticle>(`${apiUrl}/articles/${id}`).catch((error) => {
      const statusCode = [400, 404].includes(error?.response?.status) ? 404 : 502
      throw createError({ statusCode, statusMessage: statusCode === 404 ? 'Article introuvable' : 'API indisponible' })
    })

    return {
      id: article.id,
      title: article.title,
      description: article.description,
      html: renderMarkdown(typeof article.content === 'string' ? article.content : ''),
      createdAt: article.createdAt,
      previewPicture: article.previewPicture,
      author: article.author,
    }
  },
  { maxAge: 5 * 60, swr: true, getKey: (event) => getRouterParam(event, 'id') ?? '' },
)
