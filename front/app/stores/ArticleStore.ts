import { defineStore } from 'pinia'
import type { MyArticle, MyArticleDetail, MyArticleInput } from '@/interfaces/articleInterface'

// Articles de l'utilisateur connecté : brouillons, envoi pour validation, suppression.
export const useArticleStore = defineStore('article', () => {
  const { $api: api } = useNuxtApp()

  const listMine = () => api.get('articles/mine').json<MyArticle[]>()
  const getMine = (id: number) => api.get(`articles/mine/${id}`).json<MyArticleDetail>()
  const create = (data: MyArticleInput) => api.post('articles/mine', { json: data }).json<MyArticleDetail>()
  const save = (id: number, data: MyArticleInput) => api.put(`articles/mine/${id}`, { json: data }).json<MyArticleDetail>()
  const submit = (id: number) => api.post(`articles/mine/${id}/submit`).json<MyArticleDetail>()
  const withdraw = (id: number) => api.post(`articles/mine/${id}/withdraw`).json<MyArticleDetail>()
  const discardChanges = (id: number) => api.delete(`articles/mine/${id}/revision`).json<MyArticleDetail>()
  const remove = async (id: number) => {
    await api.delete(`articles/mine/${id}`)
  }

  return { listMine, getMine, create, save, submit, withdraw, discardChanges, remove }
})
