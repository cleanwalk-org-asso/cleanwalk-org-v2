<script setup lang="ts">
import type { Association } from '@/interfaces/userInterface'
import { getApiErrorMessage } from '@/services/apiError'

const SAVE_DELAY_MS = 2000

const accountStore = useAccountStore()
const { CurrentUser: user } = storeToRefs(accountStore)
const { showToast } = useUtilsStore()

const association = ref<Association>()
const name = ref(user.value?.name ?? '')
const description = ref('')
const avatarEditorOpen = ref(false)

const timers = new Map<string, ReturnType<typeof setTimeout>>()
const pendingSaves = new Map<string, () => Promise<void>>()
const runningSaves = new Set<Promise<void>>()
const loadFailed = ref(false)

const cancelSave = (key: string) => {
  clearTimeout(timers.get(key))
  pendingSaves.delete(key)
}

const saveLater = (key: string, save: () => Promise<void>, errorMessage: string) => {
  cancelSave(key)
  const run = async () => {
    cancelSave(key)
    const running = save().catch(async (error) => showToast(await getApiErrorMessage(error, errorMessage), false))
    runningSaves.add(running)
    await running
    runningSaves.delete(running)
  }
  pendingSaves.set(key, run)
  timers.set(key, setTimeout(run, SAVE_DELAY_MS))
}

/** Enregistre tout de suite les modifications en attente, et attend celles déjà envoyées. */
const flushSaves = async () => {
  await Promise.all([...runningSaves, ...[...pendingSaves.values()].map((run) => run())])
}

const loadAssociation = async () => {
  loadFailed.value = false
  try {
    association.value = user.value?.role === 'ASSOCIATION' ? await accountStore.getOrganizationById(user.value.id!) : undefined
    description.value = association.value?.description ?? ''
  } catch (error) {
    loadFailed.value = true
    showToast(await getApiErrorMessage(error, "Erreur lors du chargement de l'association"), false)
  }
}

onMounted(loadAssociation)

const onTypeSwitched = async () => {
  name.value = user.value?.name ?? ''
  await loadAssociation()
}

onUnmounted(() => {
  timers.forEach((timer) => clearTimeout(timer))
})

watch(name, (value) => {
  cancelSave('name')
  if (value === user.value?.name) return

  saveLater(
    'name',
    async () => {
      if (!value) {
        name.value = user.value?.name ?? ''
        showToast('Veuillez entrer un nom valide', false)
        return
      }
      await accountStore.modifyUser(user.value!.id!, value)
      user.value!.name = value
      showToast('Votre nom a été modifié', true)
    },
    'Erreur lors de la modification du nom',
  )
})

watch(description, (value) => {
  cancelSave('description')
  if (!association.value || value === (association.value.description ?? '')) return

  saveLater(
    'description',
    async () => {
      await accountStore.modifyAssociation({ description: value })
      association.value!.description = value
      showToast('Votre description a été modifiée', true)
    },
    'Erreur lors de la modification de la description',
  )
})
</script>

<template>
  <section class="flex flex-col items-center overflow-hidden pt-14.5 md:mx-auto md:w-160 lg:pt-8">
    <AccountAssoImages v-if="association" :association="association" />
    <div v-else-if="loadFailed" class="mt-10 flex flex-col items-center gap-3 text-sm">
      <p>Les informations de l'association n'ont pas pu être chargées.</p>
      <BaseButton size="sm" variant="outline" @click="loadAssociation">Réessayer</BaseButton>
    </div>

    <div v-if="user?.role !== 'ASSOCIATION'" class="relative mt-10 flex flex-col items-center justify-center">
      <button type="button" class="relative rounded-full" aria-label="Personnaliser mon avatar" @click="avatarEditorOpen = true">
        <BaseAvatar :src="user?.profilePicture" alt="Photo de profil" class="size-24" />
        <span class="absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full bg-brand text-on-brand ring-2 ring-base-100">
          <IconPencil :size="15" />
        </span>
      </button>
    </div>
    <LazyAccountAvatarEditor v-if="user?.role !== 'ASSOCIATION'" v-model:open="avatarEditorOpen" />

    <div class="w-full px-[2.45rem] pt-4 pb-8">
      <h3 class="mb-4">{{ user?.email }}</h3>
      <BaseInput v-model="name" name="name" label="Nom" placeholder="Votre nom" />
      <BaseTextarea v-if="association" v-model="description" name="description" label="Description" placeholder="Votre description" />
      <p class="mt-6 text-sm text-muted">
        Pour changer votre mot de passe,
        <NuxtLink :to="{ name: 'forgotPassword' }" class="font-medium text-base-content underline">demandez une réinitialisation par email</NuxtLink>.
      </p>
      <AccountSwitchTypeButton :before-open="flushSaves" @switched="onTypeSwitched" />
      <AccountLogoutButton />
    </div>
  </section>
</template>
