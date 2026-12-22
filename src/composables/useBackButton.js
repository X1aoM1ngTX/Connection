import { onBeforeUnmount, onMounted } from 'vue'
import { Capacitor } from '@capacitor/core'
import { App as CapacitorApp } from '@capacitor/app'

// Android gesture navigation / hardware back: without a listener Capacitor's App plugin
// swallows the event, so the handler must decide for every screen, including exit on home.
export function useBackButton(handler) {
  let subscription = null

  onMounted(async () => {
    if (!Capacitor.isNativePlatform()) return
    subscription = await CapacitorApp.addListener('backButton', () => handler())
  })

  onBeforeUnmount(() => {
    subscription?.remove()
  })
}

export function exitApp() {
  // exitApp throws on web, so guard with the platform check
  if (Capacitor.isNativePlatform()) CapacitorApp.exitApp()
}
