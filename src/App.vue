<script setup>
import { ref, computed } from 'vue'
import PackHome from './components/PackHome.vue'
import FlashcardStudy from './components/FlashcardStudy.vue'
import WordListSheet from './components/WordListSheet.vue'
import SettingsSheet from './components/SettingsSheet.vue'
import { PACKS } from './data/packs'
import { useProgress } from './composables/useProgress'

const { getStatus, isStarred, getAllFlatWords } = useProgress()

const view = ref('home') // 'home' | 'study'
const activePack = ref(null)
const studyMode = ref('pack') // 'pack' | 'learning' | 'starred'
const startIndex = ref(0)

const showSettings = ref(false)
const showWordList = ref(false)
const browsingAll = ref(false)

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

function openPack(pack, wordIndex = 0) {
  studyMode.value = 'pack'
  activePack.value = pack
  startIndex.value = wordIndex
  view.value = 'study'
}

function openSpecial(mode) {
  studyMode.value = mode
  activePack.value = null
  startIndex.value = 0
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
      openPack(pack, Math.max(0, idx))
    }
  } else {
    const idx = activeWords.value.findIndex((item) => item.packId === w.packId && item.id === w.id)
    if (idx >= 0) {
      startIndex.value = idx
      if (studyMode.value === 'pack' && activePack.value) {
        activePack.value = { ...activePack.value }
      }
    }
  }
}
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
      :key="studyMode + ':' + (activePack?.id || '') + ':' + startIndex"
      :title="studyTitle"
      :level="studyLevel"
      :words="activeWords"
      :initial-index="startIndex"
      :has-next-pack="hasNextPack"
      @back="view = 'home'"
      @open-list="openPackList"
      @next-pack="goNextPack"
    />

    <WordListSheet
      v-if="showWordList"
      :title="browsingAll ? '全部词库' : studyTitle"
      :words="browsingAll ? getAllFlatWords() : activeWords"
      @close="showWordList = false"
      @select-word="handleSelectWordFromList"
    />

    <SettingsSheet v-if="showSettings" @close="showSettings = false" />
  </div>
</template>
