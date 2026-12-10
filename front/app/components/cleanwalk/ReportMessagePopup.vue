<script setup lang="ts">
import type { ChatMessage } from '~/composables/useCleanwalkChat'

const open = defineModel<boolean>('open', { default: false })
defineProps<{ message: ChatMessage | null }>()
const emit = defineEmits<{ confirm: [reason: string] }>()

const reason = ref('')
const sending = ref(false)

// Repart d'un champ vide à chaque ouverture
watch(open, (isOpen) => {
  if (isOpen) {
    reason.value = ''
    sending.value = false
  }
})

const confirm = () => {
  sending.value = true
  emit('confirm', reason.value.trim().slice(0, 500))
}
</script>

<template>
  <BaseModal v-model:open="open" title="Signaler ce message">
    <div v-if="message" class="mb-4 rounded-lg border border-border bg-neutral px-3 py-2 text-sm">
      <p class="text-xs font-semibold text-muted">{{ message.user }}</p>
      <p class="break-all text-strong">{{ message.text }}</p>
    </div>
    <p class="mb-2 text-xs">Le message sera envoyé à l'équipe de modération, qui décidera de le supprimer ou non.</p>
    <BaseTextarea
      v-model="reason"
      name="report-reason"
      label="Raison (facultatif)"
      placeholder="Insulte, spam, propos déplacés…"
      :rows="3"
    />
    <template #actions>
      <BaseButton variant="neutral" class="flex-1" @click="open = false">annuler</BaseButton>
      <BaseButton variant="danger" class="flex-1" :loading="sending" :disabled="sending" @click="confirm">signaler</BaseButton>
    </template>
  </BaseModal>
</template>
