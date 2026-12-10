<script setup lang="ts">
import type { ChatMessage } from '~/composables/useCleanwalkChat'
import { getApiErrorMessage } from '@/services/apiError'

const props = defineProps<{ cleanwalkId: string }>()

const route = useRoute()
const { CurrentUser: user } = storeToRefs(useAccountStore())

const { messages, newMessage, sendMessage } = useCleanwalkChat(props.cleanwalkId)

// Distance au bas de la liste sous laquelle on considère que la personne suit la conversation.
const STICK_THRESHOLD_PX = 80

const list = useTemplateRef<HTMLElement>('list')
// Vrai pour l'historique et après un envoi : on descend même si la personne relisait plus haut.
let forceScroll = true
let firstLoad = true

const isNearBottom = () => {
  const el = list.value
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX
}

// Appelé avant la mise à jour du DOM : la position mesurée est celle d'avant le nouveau message.
watch(
  () => messages.value.length,
  async () => {
    const stick = forceScroll || isNearBottom()
    const behavior = firstLoad ? 'instant' : 'smooth'
    forceScroll = false
    firstLoad = false
    if (!stick) return

    await nextTick()
    list.value?.scrollTo({ top: list.value.scrollHeight, behavior })
  },
)

// Un admin est signalé en rouge, même s'il organise la cleanwalk.
const messageStyle = (message: ChatMessage) => {
  if (message.isAdmin) return { box: 'border-error/60 bg-error/15', name: 'text-error-content' }
  if (message.isOrganizer) return { box: 'border-accent/60 bg-accent/15', name: 'text-accent-content' }
  return { box: 'border-border bg-neutral', name: 'text-muted' }
}

// Signalement d'un message
const { $api } = useNuxtApp()
const { showToast } = useUtilsStore()
const messageToReport = ref<ChatMessage | null>(null)
const reportOpen = ref(false)
const reportedIds = ref(new Set<number>())

const canReport = (message: ChatMessage) => !!user.value && message.authorId !== user.value.id

const openReport = (message: ChatMessage) => {
  messageToReport.value = message
  reportOpen.value = true
}

const report = async (reason: string) => {
  const message = messageToReport.value
  if (!message) return
  try {
    await $api.post(`cleanwalks/messages/${message.id}/report`, { json: { reason } })
    reportedIds.value.add(message.id)
    reportOpen.value = false
    showToast('Message signalé, merci. Un admin va le vérifier.', true)
  } catch (error) {
    showToast(await getApiErrorMessage(error, 'Impossible de signaler ce message.'), false)
  }
}

const send = () => {
  if (!newMessage.value.trim()) return
  forceScroll = true
  sendMessage()
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl">
    <div class="border-b border-border px-4 py-3" />

    <div ref="list" class="flex h-72 flex-col gap-2 overflow-y-auto px-4 py-4">
      <div
        v-for="message in messages"
        :key="message.id"
        class="flex flex-col gap-1.5 rounded-lg border px-3 py-2"
        :class="messageStyle(message).box"
      >
        <div class="flex items-center gap-2 text-xs font-semibold" :class="messageStyle(message).name">
          <BaseAvatar :src="message.avatar" :alt="message.user" class="size-6" />
          {{ message.user }}
          <span v-if="message.isAdmin" class="rounded-full bg-error px-2 py-0.5 text-[0.625rem] font-bold tracking-wide text-error-content uppercase">
            Admin
          </span>
          <span v-else-if="message.isOrganizer" class="rounded-full bg-accent px-2 py-0.5 text-[0.625rem] font-bold tracking-wide text-accent-content uppercase">
            Organisateur
          </span>
          <template v-if="canReport(message)">
            <span v-if="reportedIds.has(message.id)" class="ml-auto font-normal text-muted">Signalé</span>
            <button
              v-else
              type="button"
              class="ml-auto rounded p-1 text-muted transition hover:text-error"
              title="Signaler ce message"
              :aria-label="`Signaler le message de ${message.user}`"
              @click="openReport(message)"
            >
              <IconFlag :size="14" />
            </button>
          </template>
        </div>
        <div class="text-sm leading-relaxed break-all text-strong">{{ message.text }}</div>
      </div>
    </div>

    <CleanwalkReportMessagePopup v-model:open="reportOpen" :message="messageToReport" @confirm="report" />

    <div v-if="user" class="flex gap-3 border-t border-border px-4 py-3">
      <input
        v-model="newMessage"
        placeholder="Écris ton message..."
        aria-label="Message"
        class="flex-1 rounded-lg border border-border bg-base-100 px-3 py-2 text-sm text-strong placeholder:text-secondary-content focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
        @keyup.enter="send"
      >
      <BaseButton size="sm" class="font-semibold" @click="send">Envoyer</BaseButton>
    </div>

    <div v-else class="border-t border-border px-4 py-3">
      <BaseButton :to="{ name: 'login', query: { redirect: route.fullPath } }" size="sm" block class="font-semibold">
        Connectez-vous pour envoyer un message
      </BaseButton>
    </div>
  </div>
</template>
