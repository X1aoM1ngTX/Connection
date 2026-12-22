<script setup>
import { ref, computed } from 'vue'
import PackHome from './components/PackHome.vue'
import FlashcardStudy from './components/FlashcardStudy.vue'
import WordListSheet from './components/WordListSheet.vue'
import SettingsSheet from './components/SettingsSheet.vue'
import { PACKS } from './data/packs'
import { useProgress } from './composables/useProgress'
import { useBackButton, exitApp } from './composables/useBackButton'

const { getStatus, isStarred, getAllFlatWords, getResume } = useProgress()

const view = ref('home') // 'home' | 'study'
const activePack = ref(null)
const studyMode = ref('pack') // 'pack' | 'learning' | 'starred'
const startIndex = ref(0)
// Bumped on every list jump so FlashcardStudy re-mounts even when the index didn't change
const studyNonce = ref(0)
// Deck snapshot handed to FlashcardStudy when entering from home; null = start fresh
const resumePayload = ref(null)

const showSettings = ref(false)
const showWordList = ref(false)
const browsingAll = ref(false)

// Lightweight toast for "press back again" and resume hints
const toast = ref('')
let toastTimer = null

function showToast(message, ms = 1800) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, ms)
}

function withPackMeta(pack) {
  return pack.words.map((w) => ({
    ...w,
    packId: pack.id,
    packLevel: pack.level,
    packTitle: pack.title,
  }))
}

const activeWords = computed(() => {
  if (studyMode.value === 'pack' && activePack.value) {
    return withPackMeta(activePack.value)
  }
  const all = getAllFlatWords()
  if (studyMode.value === 'learning') {
    return all.filter((w) => getStatus(w.packId, w.id) === 'learning')
  }
  if (studyMode.value === 'starred') {
    return all.filter((w) => isStarred(w.packId, w.id))
  }
  return []
})

const studyTitle = computed(() => {
  if (studyMode.value === 'pack' && activePack.value) return activePack.value.title
  if (studyMode.value === 'learning') return '待复习'
  return '星标词'
})

const studyLevel = computed(() => (studyMode.value === 'pack' ? activePack.value?.level || '' : ''))

const hasNextPack = computed(() => {
  if (studyMode.value !== 'pack' || !activePack.value) return false
  const idx = PACKS.findIndex((p) => p.id === activePack.value.id)
  return idx >= 0 && idx < PACKS.length - 1
})

// Each pack (and each special list) remembers its own place
const currentResumeSlot = computed(() =>
  studyMode.value === 'pack' ? `pack:${activePack.value?.id || ''}` : studyMode.value
)

// `resume: false` when the caller already decided where to land (word picked from the list)
function openPack(pack, wordIndex = 0, { resume = true } = {}) {
  studyMode.value = 'pack'
  activePack.value = pack
  startIndex.value = wordIndex
  resumePayload.value = resume ? getResume(`pack:${pack.id}`) : null
  view.value = 'study'
}

function openSpecial(mode) {
  studyMode.value = mode
  activePack.value = null
  startIndex.value = 0
  resumePayload.value = getResume(mode)
  view.value = 'study'
}

function goNextPack() {
  if (!activePack.value) return
  const idx = PACKS.findIndex((p) => p.id === activePack.value.id)
  if (idx >= 0 && idx < PACKS.length - 1) {
    openPack(PACKS[idx + 1], 0)
  }
}

function openBrowseAll() {
  browsingAll.value = true
  showWordList.value = true
}

function openPackList() {
  browsingAll.value = false
  showWordList.value = true
}

function handleSelectWordFromList(w) {
  showWordList.value = false
  if (browsingAll.value) {
    const pack = PACKS.find((p) => p.id === w.packId)
    if (pack) {
      const idx = pack.words.findIndex((item) => item.id === w.id)
      openPack(pack, Math.max(0, idx), { resume: false })
    }
  } else {
    const idx = activeWords.value.findIndex((item) => item.packId === w.packId && item.id === w.id)
    if (idx >= 0) {
      startIndex.value = idx
      resumePayload.value = null
      studyNonce.value += 1
    }
  }
}

function onResumed({ index, total }) {
  showToast(`已回到上次位置 ${index}/${total}`)
}

// System back = one level up. Only home has no parent, so it exits (with a press-again guard).
let lastBackAt = 0

function handleNativeBack() {
  if (showSettings.value) {
    showSettings.value = false
    return
  }
  if (showWordList.value) {
    showWordList.value = false
    return
  }
  if (view.value === 'study') {
    view.value = 'home'
    return
  }
  const now = Date.now()
  if (now - lastBackAt < 2000) {
    exitApp()
    return
  }
  lastBackAt = now
  showToast('再按一次退出')
}

useBackButton(handleNativeBack)
</script>

<template>
  <div class="app-shell">
    <PackHome
      v-if="view === 'home'"
      @open-pack="openPack($event, 0)"
      @open-special="openSpecial"
      @open-settings="showSettings = true"
      @open-browse="openBrowseAll"
    />

    <FlashcardStudy
      v-else
      :key="studyMode + ':' + (activePack?.id || '') + ':' + startIndex + ':' + studyNonce"
      :title="studyTitle"
      :level="studyLevel"
      :words="activeWords"
      :initial-index="startIndex"
      :has-next-pack="hasNextPack"
      :resume-slot="currentResumeSlot"
      :resume-data="resumePayload"
      @back="view = 'home'"
      @open-list="openPackList"
      @next-pack="goNextPack"
      @resumed="onResumed"
      @toast="showToast"
    />

    <WordListSheet
      v-if="showWordList"
      :title="browsingAll ? '全部词库' : studyTitle"
      :words="browsingAll ? getAllFlatWords() : activeWords"
      @close="showWordList = false"
      @select-word="handleSelectWordFromList"
    />

    <SettingsSheet v-if="showSettings" @close="showSettings = false" />

    <transition name="toast">
      <div v-if="toast" class="app-toast">{{ toast }}</div>
    </transition>
  </div>
</template>
