interface LegalPage {
  slug: string
  title: string
  content: string
  updatedAt: string
}

// Renders the Markdown here, on the Nuxt server: markdown-it never reaches the browser.
// Cached 5 minutes, then served stale while it is refreshed in the background.
export default defineCachedEventHandler(
  async (event) => {
    const slug = getRouterParam(event, 'slug') ?? ''
    if (!/^[a-z0-9-]+$/.test(slug)) {
      throw createError({ statusCode: 404, statusMessage: 'Page introuvable' })
    }

    const config = useRuntimeConfig(event)
    const apiUrl = (config.apiInternalUrl || config.public.apiUrl).replace(/\/$/, '')

    const page = await $fetch<LegalPage>(`${apiUrl}/legal-pages/${slug}`).catch((error) => {
      const statusCode = error?.response?.status === 404 ? 404 : 502
      throw createError({ statusCode, statusMessage: statusCode === 404 ? 'Page introuvable' : 'API indisponible' })
    })

    return {
      title: page.title,
      html: renderMarkdown(page.content),
      updatedAt: page.updatedAt,
    }
  },
  { maxAge: 5 * 60, swr: true, getKey: (event) => getRouterParam(event, 'slug') ?? '' },
)
