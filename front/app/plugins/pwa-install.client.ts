// Écoute `beforeinstallprompt` dès le démarrage : le navigateur peut l'envoyer avant que
// le bandeau d'installation soit monté.
export default defineNuxtPlugin(() => {
  usePwaInstall().init()
})
