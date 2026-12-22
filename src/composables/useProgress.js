import { reactive, computed, watch } from 'vue'
import { PACKS, getWordKey } from '../data/packs'

const STORAGE_KEY = 'connection_cs_words_v1'

function todayStr() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function defaultState() {
  return {
    // key -> 'known' | 'learning'
    status: {},
    // array of wordKeys
    starred: [],
    // slot ('pack:<id>' | 'learning' | 'starred') -> last left-off deck snapshot
    resume: {},
    stats: {
      date: todayStr(),
      todayCount: 0,
      totalReviews: 0,
      streak: 0,
      lastActiveDate: '',
    },
    settings: {
      autoPlay: true,
      shuffleMode: false,
      speechRate: 1.0,
      showCodeOnFront: true,
      showPhoneticOnFront: true,
    },
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw)
    const base = defaultState()
    return {
      status: parsed.status || {},
      starred: Array.isArray(parsed.starred) ? parsed.starred : [],
      resume:
        parsed.resume && typeof parsed.resume === 'object' && !Array.isArray(parsed.resume)
          ? parsed.resume
          : {},
      stats: { ...base.stats, ...(parsed.stats || {}) },
      settings: { ...base.settings, ...(parsed.settings || {}) },
    }
  } catch {
    return defaultState()
  }
}

const state = reactive(loadState())

// Reset today's counter if calendar date changed
function ensureDateRoll() {
  const today = todayStr()
  if (state.stats.date !== today) {
    state.stats.date = today
    state.stats.todayCount = 0
  }
}
ensureDateRoll()

watch(
  state,
  (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(val))
    } catch {
      // storage quota full or unavailable
    }
  },
  { deep: true }
)

function bumpReview() {
  ensureDateRoll()
  const today = todayStr()
  if (state.stats.lastActiveDate !== today) {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(yesterday.getDate()).padStart(2, '0')}`
    state.stats.streak = state.stats.lastActiveDate === yStr ? state.stats.streak + 1 : 1
    state.stats.lastActiveDate = today
  }
  state.stats.todayCount += 1
  state.stats.totalReviews += 1
}

export function useProgress() {
  const totalWords = computed(() => PACKS.reduce((sum, p) => sum + p.words.length, 0))

  const knownCount = computed(
    () =>
      PACKS.reduce(
        (sum, p) =>
          sum + p.words.filter((w) => state.status[getWordKey(p.id, w.id)] === 'known').length,
        0
      )
  )

  const learningCount = computed(
    () =>
      PACKS.reduce(
        (sum, p) =>
          sum + p.words.filter((w) => state.status[getWordKey(p.id, w.id)] === 'learning').length,
        0
      )
  )

  const starredCount = computed(() => state.starred.length)

  function getStatus(packId, wordId) {
    return state.status[getWordKey(packId, wordId)] || 'new'
  }

  function isStarred(packId, wordId) {
    return state.starred.includes(getWordKey(packId, wordId))
  }

  function toggleStar(packId, wordId) {
    const key = getWordKey(packId, wordId)
    const idx = state.starred.indexOf(key)
    if (idx === -1) {
      state.starred.push(key)
    } else {
      state.starred.splice(idx, 1)
    }
  }

  function markKnown(packId, wordId) {
    state.status[getWordKey(packId, wordId)] = 'known'
    bumpReview()
  }

  function markLearning(packId, wordId) {
    state.status[getWordKey(packId, wordId)] = 'learning'
    bumpReview()
  }

  function getPackStats(pack) {
    let known = 0
    let learning = 0
    for (const w of pack.words) {
      const s = getStatus(pack.id, w.id)
      if (s === 'known') known += 1
      else if (s === 'learning') learning += 1
    }
    const total = pack.words.length
    return {
      total,
      known,
      learning,
      fresh: total - known - learning,
      pct: total ? Math.round((known / total) * 100) : 0,
    }
  }

  function getAllFlatWords() {
    const list = []
    for (const pack of PACKS) {
      for (const word of pack.words) {
        list.push({
          ...word,
          packId: pack.id,
          packLevel: pack.level,
          packTitle: pack.title,
          packAccent: pack.accent,
        })
      }
    }
    return list
  }

  function getResume(slot) {
    return (slot && state.resume[slot]) || null
  }

  function saveResume(slot, data) {
    if (!slot) return
    state.resume[slot] = { ...data, updatedAt: Date.now() }
  }

  function clearResume(slot) {
    if (slot && Object.prototype.hasOwnProperty.call(state.resume, slot)) {
      delete state.resume[slot]
    }
  }

  function resetAll() {
    const fresh = defaultState()
    state.status = {}
    state.starred = []
    state.resume = {}
    state.stats = fresh.stats
  }

  return {
    state,
    totalWords,
    knownCount,
    learningCount,
    starredCount,
    getStatus,
    isStarred,
    toggleStar,
    markKnown,
    markLearning,
    getPackStats,
    getAllFlatWords,
    getResume,
    saveResume,
    clearResume,
    resetAll,
  }
}
