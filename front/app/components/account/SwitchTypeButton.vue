<script setup lang="ts">
import { getApiErrorMessage } from '@/services/apiError'

// Pour les personnes qui se sont trompées de type de compte à l'inscription.
const props = defineProps<{
  /** Appelé avant l'ouverture, pour enregistrer les modifications en attente du profil. */
  beforeOpen?: () => Promise<void>
}>()
const emit = defineEmits<{ switched: [] }>()

const accountStore = useAccountStore()
const { CurrentUser: user } = storeToRefs(accountStore)
const { showToast } = useUtilsStore()

const open = ref(false)
const name = ref('')
const pending = ref(false)

const isAssociation = computed(() => user.value?.role === 'ASSOCIATION')
const label = computed(() => (isAssociation.value ? 'Passer en compte personnel' : 'Passer en compte association'))

const openModal = async () => {
  await props.beforeOpen?.()
  name.value = user.value?.name ?? ''
  open.value = true
}

// La demande envoyée ne s'annule pas : la fenêtre reste ouverte jusqu'à la réponse.
const setOpen = (value: boolean) => {
  if (!pending.value) open.value = value
}

const switchType = async () => {
  const newName = name.value.trim()
  if (newName.length < 2) {
    showToast('Veuillez entrer un nom valide', false)
    return
  }
  pending.value = true
  try {
    await accountStore.switchAccountType(isAssociation.value ? 'USER' : 'ASSOCIATION', newName)
    open.value = false
    emit('switched')
    showToast(isAssociation.value ? 'Votre compte est maintenant un compte association' : 'Votre compte est maintenant un compte personnel', true)
  } catch (error) {
    showToast(await getApiErrorMessage(error, 'Erreur lors du changement de type de compte'), false)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <!-- Les comptes admin ne changent pas de type. -->
  <div v-if="user && user.role !== 'ADMIN'" class="mt-6 text-sm text-muted">
    Vous vous êtes trompé de type de compte ?
    <button type="button" class="font-medium text-base-content underline" @click="openModal">{{ label }}</button>

    <BaseModal :open="open" :title="label" :hide-close="pending" @update:open="setOpen">
      <div class="px-4 text-left text-sm">
        <p v-if="isAssociation">
          La page publique de votre association ne sera plus visible. Sa description et sa bannière sont conservées : vous les
          retrouverez si vous repassez en compte association.
        </p>
        <p v-else>Votre association aura une page publique et apparaîtra dans la liste des associations.</p>
        <p class="mt-2">Vous gardez votre email, vos cleanwalks et vos articles. Ils afficheront le nom choisi ici.</p>
        <form id="switch-type-form" class="mt-6" @submit.prevent="switchType">
          <BaseInput v-model="name" name="switch-type-name" :label="isAssociation ? 'Votre nom' : 'Nom de l\'association'" required />
        </form>
      </div>
      <template #actions>
        <BaseButton variant="neutral" class="flex-1" :disabled="pending" @click="setOpen(false)">Annuler</BaseButton>
        <BaseButton class="flex-1" type="submit" form="switch-type-form" :loading="pending">Confirmer</BaseButton>
      </template>
    </BaseModal>
  </div>
</template>
