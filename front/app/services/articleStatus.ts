import type { MyArticle } from '@/interfaces/articleInterface'

export interface ArticleStatus {
  label: string
  /** Classes du badge. */
  badgeClass: string
  /** Explication affichée dans l'éditeur. */
  hint: string
}

const tones = {
  neutral: 'bg-neutral-content text-base-content',
  pending: 'bg-warning/20 text-warning-content',
  online: 'bg-success/20 text-success-content',
  rejected: 'bg-error/20 text-error-content',
}

/** État d'un article de « Mes articles », selon sa version en ligne et ses modifications en cours. */
export function getArticleStatus(article: Pick<MyArticle, 'published' | 'revision'>): ArticleStatus {
  const { published, revision } = article

  if (!revision) {
    return {
      label: 'En ligne',
      badgeClass: tones.online,
      hint: 'Ton article est en ligne. Tes modifications devront être validées avant de le remplacer.',
    }
  }

  switch (revision.status) {
    case 'PENDING':
      return {
        label: published ? 'Modifications en attente de validation' : 'En attente de validation',
        badgeClass: tones.pending,
        hint: published
          ? "La version en ligne reste visible jusqu'à la validation de tes modifications."
          : "Un admin va relire ton article. Si tu le modifies, il faudra le renvoyer.",
      }
    case 'REJECTED':
      return {
        label: published ? 'Modifications refusées' : 'Refusé',
        badgeClass: tones.rejected,
        hint: 'Corrige ton article puis renvoie-le pour validation.',
      }
    default:
      return {
        label: published ? 'En ligne · modifications non envoyées' : 'Brouillon',
        badgeClass: published ? tones.online : tones.neutral,
        hint: published
          ? "Tes modifications ne sont visibles que par toi tant qu'elles ne sont pas validées."
          : "Ton brouillon n'est visible que par toi. Envoie-le pour validation quand il est prêt.",
      }
  }
}
