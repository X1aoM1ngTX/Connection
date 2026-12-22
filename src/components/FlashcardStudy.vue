<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import {
  ArrowLeft,
  Volume2,
  VolumeX,
  Bookmark,
  Shuffle,
  Check,
  X,
  RotateCcw,
  AlertCircle,
  List,
  ChevronRight,
} from 'lucide-vue-next'
import { useAudio } from '../composables/useAudio'
import { useProgress } from '../composables/useProgress'

const props = defineProps({
  title: { type: String, required: true },
  level: { type: String, default: '' },
  words: { type: Array, required: true },
  initialIndex: { type: Number, default: 0 },
  hasNextPack: { type: Boolean, default: false },
  // Progress is persisted per slot so every pack keeps its own place
  resumeSlot: { type: String, default: '' },
  // Snapshot saved on the previous visit; null when the user picked a word from the list
  resumeData: { type: Object, default: null },
})

const emit = defineEmits(['back', 'open-list', 'next-pack', 'resumed', 'toast'])

const { playingKey, lastSource, play, stopAll } = useAudio()
const { state, getStatus, isStarred, toggleStar, markKnown, markLearning, saveResume, clearResume } =
  useProgress()

let uidSeq = 1
function tagItems(items) {
  return items.map((w) => ({ ...w, _uid: uidSeq++ }))
}

function wordKey(w) {
  return `${w.packId}:${w.id}`
}

function shuffleArray(items) {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function buildInitialQueue(items, initialIdx = 0) {
  const tagged = tagItems(items)
  if (!state.settings.shuffleMode) {
    return {
      list: tagged,
      startCursor: Math.min(initialIdx, Math.max(0, tagged.length - 1)),
    }
  }
  if (initialIdx > 0 && initialIdx < tagged.length) {
    const picked = tagged[initialIdx]
    const rest = tagged.filter((_, idx) => idx !== initialIdx)
    return { list: [picked, ...shuffleArray(rest)], startCursor: 0 }
  }
  return { list: shuffleArray(tagged), startCursor: 0 }
}

// Rebuild the deck exactly as it was left: same order, retry cards, cursor and session tallies.
// Words that no longer exist (pack edited since) are dropped and the cursor shifted back.
function buildResumedQueue(data) {
  if (!data || !Array.isArray(data.queue) || !data.queue.length) return null
  const index = new Map(props.words.map((w) => [wordKey(w), w]))
  const retryAt = new Set(Array.isArray(data.retries) ? data.retries : [])
  const list = []
  let cursor = Number.isInteger(data.cursor) ? data.cursor : 0
  data.queue.forEach((key, i) => {
    const w = index.get(key)
    if (!w) {
      if (i < cursor) cursor -= 1
      return
    }
    list.push({ ...w, _uid: uidSeq++, ...(retryAt.has(i) ? { _retry: true } : {}) })
  })
  if (!list.length) return null
  cursor = Math.max(0, Math.min(cursor, list.length - 1))
  const missedItems = (Array.isArray(data.missedKeys) ? data.missedKeys : [])
    .map((k) => index.get(k))
    .filter(Boolean)
  return {
    list,
    cursor,
    known: Number.isInteger(data.known) ? data.known : 0,
    missed: Number.isInteger(data.missed) ? data.missed : 0,
    missedItems,
  }
}

const initData = buildInitialQueue(props.words, props.initialIndex)
const resumed = props.resumeSlot ? buildResumedQueue(props.resumeData) : null
if (props.resumeSlot && !resumed) clearResume(props.resumeSlot)

const queue = ref(resumed ? resumed.list : initData.list)
const cursor = ref(resumed ? resumed.cursor : initData.startCursor)
const revealed = ref(false)
const sessionKnown = ref(resumed ? resumed.known : 0)
const sessionMissed = ref(resumed ? resumed.missed : 0)
const missedItems = ref(resumed ? resumed.missedItems : [])
const isComplete = ref(false)

function persistResume() {
  if (!props.resumeSlot) return
  // Nothing to come back to: finished, or never left the first card without marking any
  if (
    isComplete.value ||
    !queue.value.length ||
    (cursor.value === 0 && !sessionKnown.value && !sessionMissed.value)
  ) {
    clearResume(props.resumeSlot)
    return
  }
  saveResume(props.resumeSlot, {
    queue: queue.value.map(wordKey),
    retries: queue.value.flatMap((w, i) => (w._retry ? [i] : [])),
    cursor: cursor.value,
    known: sessionKnown.value,
    missed: sessionMissed.value,
    missedKeys: missedItems.value.map(wordKey),
  })
}

watch(
  // queue identity changes on shuffle / restart; a retry card is spliced in right before
  // the cursor moves, so a shallow source is enough
  [() => queue.value, cursor, sessionKnown, sessionMissed, isComplete],
  persistResume
)

// Directional exit + opposite-side enter transition state
// leavingCard stays mounted in absolute layer and flies off to exitDir ('left' | 'right')
// while the incoming card slides cleanly in from the opposite side ('right' | 'left')
const leavingCard = ref(null) // { item, revealed, startX, dir, flying }
const enterPhase = ref('') // '' | 'from-right' | 'from-left' | 'settled'
const isFinishing = ref(false)
let animTimer = null

// Touch / drag state for active card
const dragX = ref(0)
const dragging = ref(false)
let startX = 0
let startY = 0
let gestureLocked = ''
let justSwiped = false

const current = computed(() => queue.value[cursor.value] || null)
const nextPreview = computed(() =>
  cursor.value + 1 < queue.value.length ? queue.value[cursor.value + 1] : null
)

const progressText = computed(() =>
  isComplete.value
    ? `${queue.value.length} / ${queue.value.length}`
    : `${cursor.value + 1} / ${queue.value.length}`
)
const progressPct = computed(() => {
  if (!queue.value.length) return 0
  if (isComplete.value) return 100
  return Math.round((cursor.value / queue.value.length) * 100)
})

const wordPlayKey = computed(() =>
  current.value ? `${current.value.packId}:${current.value.id}:word` : ''
)
const exPlayKey = computed(() =>
  current.value ? `${current.value.packId}:${current.value.id}:example` : ''
)
const starredNow = computed(() =>
  current.value ? isStarred(current.value.packId, current.value.id) : false
)

const currentStatus = computed(() =>
  current.value ? getStatus(current.value.packId, current.value.id) : 'new'
)
const canGoPrev = computed(() => cursor.value > 0)
const canGoNext = computed(() => cursor.value + 1 < queue.value.length)

const swipeHint = computed(() => {
  if (dragX.value < -52 && canGoNext.value) return 'next'
  if (dragX.value > 52 && canGoPrev.value) return 'prev'
  return ''
})

function playCurrentWord() {
  if (!current.value) return
  play({
    packId: current.value.packId,
    wordId: current.value.id,
    text: current.value.ttsText || current.value.word,
    type: 'word',
    rate: state.settings.speechRate,
  })
}

function playCurrentExample() {
  if (!current.value || !current.value.example) return
  play({
    packId: current.value.packId,
    wordId: current.value.id,
    text: current.value.exampleTts || current.value.example,
    type: 'example',
    rate: state.settings.speechRate,
  })
}

function toggleAutoPlay() {
  state.settings.autoPlay = !state.settings.autoPlay
  if (state.settings.autoPlay) {
    playCurrentWord()
  } else {
    stopAll()
  }
}

function toggleShuffleMode() {
  state.settings.shuffleMode = !state.settings.shuffleMode

  if (isComplete.value || !queue.value.length) return

  const done = queue.value.slice(0, cursor.value + 1)
  const remaining = queue.value.slice(cursor.value + 1)
  if (!remaining.length) return

  if (state.settings.shuffleMode) {
    queue.value = [...done, ...shuffleArray(remaining)]
  } else {
    // Restore remaining cards to their original pack order
    const orderMap = new Map(
      props.words.map((w, idx) => [`${w.packId}:${w.id}`, idx])
    )
    const sorted = [...remaining].sort((a, b) => {
      const ia = orderMap.get(`${a.packId}:${a.id}`) ?? Number.MAX_SAFE_INTEGER
      const ib = orderMap.get(`${b.packId}:${b.id}`) ?? Number.MAX_SAFE_INTEGER
      return ia - ib
    })
    queue.value = [...done, ...sorted]
  }
}

function navigate(direction) {
  if (!current.value || isComplete.value || isFinishing.value) return
  if (direction === 'next' && !canGoNext.value) {
    dragX.value = 0
    return
  }
  if (direction === 'prev' && !canGoPrev.value) {
    dragX.value = 0
    return
  }

  const item = current.value
  const wasRevealed = revealed.value
  const releaseX = dragX.value

  // Swipe left (next)  -> old card exits LEFT,  new card enters from RIGHT
  // Swipe right (prev) -> old card exits RIGHT, previous card enters from LEFT
  const exitDir = direction === 'next' ? 'left' : 'right'
  const enterFrom = exitDir === 'left' ? 'from-right' : 'from-left'

  clearTimeout(animTimer)
  leavingCard.value = {
    item,
    revealed: wasRevealed,
    startX: releaseX,
    dir: exitDir,
    badge: direction === 'next' ? '下一张' : '上一张',
    badgeType: 'nav',
    flying: false,
  }

  dragX.value = 0
  dragging.value = false
  revealed.value = false
  enterPhase.value = enterFrom

  cursor.value += direction === 'next' ? 1 : -1

  nextTick(() => {
    requestAnimationFrame(() => {
      if (leavingCard.value) {
        leavingCard.value = { ...leavingCard.value, flying: true }
      }
      enterPhase.value = 'settled'
    })
  })

  animTimer = setTimeout(() => {
    leavingCard.value = null
    enterPhase.value = ''
  }, 300)
}

function advance(action) {
  if (!current.value || isComplete.value || isFinishing.value) return
  const item = current.value
  const wasRevealed = revealed.value
  const releaseX = dragX.value

  // Button action genuinely marks the word as known / learning
  const exitDir = action === 'learning' ? 'left' : 'right'
  const enterFrom = exitDir === 'left' ? 'from-right' : 'from-left'

  if (action === 'known') {
    markKnown(item.packId, item.id)
    sessionKnown.value += 1
  } else {
    markLearning(item.packId, item.id)
    sessionMissed.value += 1
    if (!missedItems.value.some((w) => w.packId === item.packId && w.id === item.id)) {
      missedItems.value.push({ ...item })
    }
    const insertAt = Math.min(queue.value.length, cursor.value + 4)
    if (queue.value.length < props.words.length + 12) {
      queue.value.splice(insertAt, 0, { ...item, _retry: true, _uid: uidSeq++ })
    }
  }

  // Snapshot outgoing card so it continues flying off smoothly from releaseX
  clearTimeout(animTimer)
  leavingCard.value = {
    item,
    revealed: wasRevealed,
    startX: releaseX,
    dir: exitDir,
    badge: action === 'known' ? '记住了' : '未记住',
    badgeType: action === 'known' ? 'known' : 'learning',
    flying: false,
  }

  // Reset active gesture immediately and prepare incoming card off-screen on opposite side
  dragX.value = 0
  dragging.value = false
  revealed.value = false
  enterPhase.value = enterFrom

  const finishing = cursor.value + 1 >= queue.value.length
  isFinishing.value = finishing
  if (finishing) {
    stopAll()
  } else {
    cursor.value += 1
  }

  nextTick(() => {
    requestAnimationFrame(() => {
      if (leavingCard.value) {
        leavingCard.value = { ...leavingCard.value, flying: true }
      }
      if (!finishing) {
        enterPhase.value = 'settled'
      }
    })
  })

  animTimer = setTimeout(() => {
    leavingCard.value = null
    enterPhase.value = ''
    if (finishing) {
      isFinishing.value = false
      isComplete.value = true
    }
  }, 300)
}

function retryMissed() {
  if (!missedItems.value.length) {
    restartAll()
    return
  }
  clearTimeout(animTimer)
  leavingCard.value = null
  enterPhase.value = ''
  const nextInit = buildInitialQueue(missedItems.value, 0)
  queue.value = nextInit.list
  missedItems.value = []
  cursor.value = nextInit.startCursor
  revealed.value = false
  isComplete.value = false
  sessionKnown.value = 0
  sessionMissed.value = 0
}

function restartAll() {
  clearTimeout(animTimer)
  leavingCard.value = null
  enterPhase.value = ''
  const nextInit = buildInitialQueue(props.words, 0)
  queue.value = nextInit.list
  missedItems.value = []
  cursor.value = nextInit.startCursor
  revealed.value = false
  isComplete.value = false
  sessionKnown.value = 0
  sessionMissed.value = 0
}

// Two-tap confirm before throwing away the current round, same pattern as SettingsSheet reset
const confirmRestart = ref(false)
let restartTimer = null

function handleRestart() {
  if (isComplete.value) return
  if (!confirmRestart.value) {
    confirmRestart.value = true
    clearTimeout(restartTimer)
    restartTimer = setTimeout(() => {
      confirmRestart.value = false
    }, 2500)
    return
  }
  clearTimeout(restartTimer)
  confirmRestart.value = false
  restartAll()
  emit('toast', '已从头开始')
}

// Touch handlers
function onTouchStart(e) {
  if (isComplete.value || e.touches.length !== 1) return
  startX = e.touches[0].clientX
  startY = e.touches[0].clientY
  dragging.value = true
  gestureLocked = ''
}

function onTouchMove(e) {
  if (!dragging.value || e.touches.length !== 1) return
  const dx = e.touches[0].clientX - startX
  const dy = e.touches[0].clientY - startY

  if (!gestureLocked) {
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      gestureLocked = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'horizontal' : 'vertical'
    }
  }
  if (gestureLocked === 'horizontal') {
    // Gentle rubber-band resistance at deck edges
    if ((dx > 0 && !canGoPrev.value) || (dx < 0 && !canGoNext.value)) {
      dragX.value = dx * 0.25
    } else {
      dragX.value = dx
    }
  }
}

function onTouchEnd() {
  if (!dragging.value) return
  dragging.value = false
  if (gestureLocked === 'horizontal') {
    justSwiped = true
    setTimeout(() => {
      justSwiped = false
    }, 220)
    if (dragX.value < -78 && canGoNext.value) {
      navigate('next')
    } else if (dragX.value > 78 && canGoPrev.value) {
      navigate('prev')
    } else {
      dragX.value = 0
    }
  } else {
    dragX.value = 0
  }
  gestureLocked = ''
}

function onCardClick() {
  if (justSwiped) return
  revealed.value = !revealed.value
}

// Desktop keyboard shortcuts: arrows browse cards without marking status
function onKeyDown(e) {
  if (isComplete.value) return
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
  if (e.code === 'ArrowLeft') {
    e.preventDefault()
    navigate('prev')
  } else if (e.code === 'ArrowRight') {
    e.preventDefault()
    navigate('next')
  } else if (e.code === 'Space') {
    e.preventDefault()
    revealed.value = !revealed.value
  } else if (e.key === 'r' || e.key === 'R') {
    playCurrentWord()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  if (resumed) emit('resumed', { index: cursor.value + 1, total: queue.value.length })
})

onBeforeUnmount(() => {
  clearTimeout(animTimer)
  clearTimeout(restartTimer)
  window.removeEventListener('keydown', onKeyDown)
  stopAll()
})

// NOTE: no watcher on `props.words`. learning / starred lists are recomputed as words get
// marked, so `words` shrinks mid-round; the deck is a snapshot of when the round started and
// must stay put, otherwise every "known" would reset to card 1 and wipe the session tallies.
// Re-decks (next pack, list jump) happen through the component `key` in App.vue instead.

watch(
  () => current.value?._uid,
  () => {
    if (current.value && !isComplete.value && state.settings.autoPlay) {
      setTimeout(() => {
        if (!isComplete.value && state.settings.autoPlay) playCurrentWord()
      }, 180)
    }
  },
  { immediate: true }
)

const activeCardStyle = computed(() => {
  if (enterPhase.value === 'from-right') {
    return {
      transform: 'translate3d(105%, 0, 0) scale(0.97)',
      opacity: 0.25,
      transition: 'none',
    }
  }
  if (enterPhase.value === 'from-left') {
    return {
      transform: 'translate3d(-105%, 0, 0) scale(0.97)',
      opacity: 0.25,
      transition: 'none',
    }
  }
  if (enterPhase.value === 'settled') {
    return {
      transform: 'translate3d(0, 0, 0) scale(1)',
      opacity: 1,
      transition:
        'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease',
    }
  }
  if (dragX.value !== 0) {
    const rot = Math.max(-9, Math.min(9, dragX.value / 24))
    return {
      transform: `translate3d(${dragX.value}px, 0, 0) rotate(${rot}deg)`,
      transition: dragging.value
        ? 'none'
        : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
    }
  }
  return {
    transform: 'translate3d(0, 0, 0)',
    transition: dragging.value
      ? 'none'
      : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
  }
})

const leavingCardStyle = computed(() => {
  if (!leavingCard.value) return {}
  const { startX: sx, dir, flying } = leavingCard.value
  const startRot = Math.max(-9, Math.min(9, sx / 24))
  if (!flying) {
    return {
      transform: `translate3d(${sx}px, 0, 0) rotate(${startRot}deg)`,
      opacity: 1,
      transition: 'none',
    }
  }
  const targetX = dir === 'left' ? '-120%' : '120%'
  const targetRot = dir === 'left' ? -10 : 10
  return {
    transform: `translate3d(${targetX}, 10px, 0) rotate(${targetRot}deg)`,
    opacity: 0,
    transition:
      'transform 0.28s cubic-bezier(0.32, 0, 0.67, 0), opacity 0.24s ease',
  }
})

const audioSourceLabel = computed(() => {
  if (lastSource.value === 'offline') return '离线音频'
  if (lastSource.value === 'tts') return '系统朗读'
  return ''
})
</script>

<template>
  <div class="study">
    <!-- Top Header -->
    <header class="study-top">
      <button class="icon-btn" title="返回" @click="emit('back')">
        <ArrowLeft :size="20" :stroke-width="1.5" />
      </button>
      <div class="study-meta">
        <div class="study-title-line">
          <span v-if="level" class="mini-level mono num">{{ level }}</span>
          <span class="study-title">{{ title }}</span>
        </div>
        <div class="study-counter num">
          {{ progressText }} · {{ state.settings.shuffleMode ? '随机' : '顺序' }}
        </div>
      </div>
      <div class="study-tools">
        <button
          class="icon-btn"
          :class="{ active: state.settings.autoPlay }"
          title="切卡自动发音"
          @click="toggleAutoPlay"
        >
          <Volume2 v-if="state.settings.autoPlay" :size="18" :stroke-width="1.5" />
          <VolumeX v-else :size="18" :stroke-width="1.5" />
        </button>
        <button
          class="icon-btn"
          :class="{ active: state.settings.shuffleMode }"
          :title="state.settings.shuffleMode ? '关闭随机模式' : '开启随机模式'"
          :aria-pressed="state.settings.shuffleMode"
          @click="toggleShuffleMode"
        >
          <Shuffle :size="17" :stroke-width="1.5" />
        </button>
        <button class="icon-btn" title="词表" @click="emit('open-list')">
          <List :size="18" :stroke-width="1.5" />
        </button>
        <button
          v-if="!isComplete"
          class="icon-btn"
          :class="{ active: confirmRestart }"
          :title="confirmRestart ? '再点一次确认重新开始' : '重新开始本轮'"
          @click="handleRestart"
        >
          <RotateCcw :size="17" :stroke-width="1.5" />
        </button>
      </div>
    </header>

    <!-- Thin progress track -->
    <div class="study-progress">
      <div class="study-progress-fill" :style="{ width: progressPct + '%' }"></div>
    </div>

    <!-- Complete Summary -->
    <main v-if="isComplete" class="complete-wrap">
      <div class="complete-card">
        <h2>本轮已完成</h2>
        <p class="complete-sub">已记录掌握状态，卡壳词可随时再刷。</p>

        <div class="complete-stats">
          <div class="c-stat">
            <span class="c-num positive num">{{ sessionKnown }}</span>
            <span class="c-lbl">记住了</span>
          </div>
          <div class="c-stat">
            <span class="c-num negative num">{{ sessionMissed }}</span>
            <span class="c-lbl">未记住</span>
          </div>
        </div>

        <div class="complete-actions">
          <button v-if="missedItems.length" class="btn primary" @click="retryMissed">
            <RotateCcw :size="16" :stroke-width="1.5" />
            复习 {{ missedItems.length }} 个未记住词
          </button>
          <button v-if="hasNextPack" class="btn solid" @click="emit('next-pack')">
            进入下一阶段
            <ChevronRight :size="16" :stroke-width="1.5" />
          </button>
          <button class="btn secondary" @click="restartAll">重新开始</button>
          <button class="btn ghost" @click="emit('back')">返回首页</button>
        </div>
      </div>
    </main>

    <!-- Card Deck Stage -->
    <main v-else class="stage">
      <div class="deck">
        <!-- Subtle background ghost card for depth during drag -->
        <div
          v-if="nextPreview && !leavingCard"
          class="card card-ghost"
          aria-hidden="true"
        ></div>

        <!-- Incoming / Active Card (brand new element keyed by _uid) -->
        <article
          v-if="current && !isFinishing"
          :key="current._uid"
          class="card card-active"
          :class="{ 'is-revealed': revealed }"
          :style="activeCardStyle"
          @touchstart.passive="onTouchStart"
          @touchmove.passive="onTouchMove"
          @touchend="onTouchEnd"
          @click="onCardClick"
        >
          <div v-if="swipeHint === 'next'" class="swipe-badge nav-right">下一张</div>
          <div v-if="swipeHint === 'prev'" class="swipe-badge nav-left">上一张</div>

          <div class="card-head">
            <div class="card-tags">
              <span class="tag mono">{{ current.pos || 'term' }}</span>
              <span v-if="currentStatus === 'known'" class="tag status-known">已记住</span>
              <span v-else-if="currentStatus === 'learning'" class="tag status-learning">待复习</span>
              <span v-if="current._retry" class="tag retry">回炉复习</span>
            </div>
            <span v-if="audioSourceLabel" class="source-tag">{{ audioSourceLabel }}</span>
          </div>

          <div class="word-zone">
            <button class="word-btn" @click.stop="playCurrentWord">
              <span class="word-text mono">{{ current.word }}</span>
            </button>

            <button
              class="speak-pill"
              :class="{ playing: playingKey === wordPlayKey }"
              @click.stop="playCurrentWord"
            >
              <span v-if="playingKey === wordPlayKey" class="pulse-bar">
                <span></span><span></span><span></span>
              </span>
              <Volume2 v-else :size="15" :stroke-width="1.5" />
              <span v-if="state.settings.showPhoneticOnFront && current.phonetic" class="phonetic">
                {{ current.phonetic }}
              </span>
              <span v-else class="phonetic">点击听发音</span>
            </button>

            <div
              v-if="current.code && (state.settings.showCodeOnFront || revealed)"
              class="code-snippet mono"
            >
              {{ current.code }}
            </div>
          </div>

          <div v-if="revealed" class="detail-zone" @click.stop>
            <div class="detail-block">
              <div class="detail-label">核心释义</div>
              <div class="meaning-text">{{ current.meaning }}</div>
            </div>

            <div v-if="current.pitfall" class="pitfall-block">
              <AlertCircle :size="15" :stroke-width="1.5" class="pitfall-ico" />
              <div class="pitfall-text">
                <span class="pitfall-lead">发音提示：</span>{{ current.pitfall }}
              </div>
            </div>

            <div v-if="current.etymology" class="detail-block subtle">
              <div class="detail-label">词源与引申</div>
              <p class="etymology-text">{{ current.etymology }}</p>
            </div>

            <button
              v-if="current.example"
              class="example-block"
              :class="{ playing: playingKey === exPlayKey }"
              @click="playCurrentExample"
            >
              <div class="example-top">
                <span class="detail-label">工程例句</span>
                <span class="ex-play">
                  <span v-if="playingKey === exPlayKey" class="pulse-bar">
                    <span></span><span></span><span></span>
                  </span>
                  <Volume2 v-else :size="13" :stroke-width="1.5" />
                  听例句
                </span>
              </div>
              <div class="example-en">{{ current.example }}</div>
              <div class="example-zh">{{ current.exampleZh }}</div>
            </button>
          </div>

          <div v-else class="tap-hint">
            <span>点击翻面查看释义与详情</span>
            <span class="sub">左滑下一张 · 右滑上一张 · 点底部按钮标记掌握</span>
          </div>
        </article>

        <!-- Outgoing Flying Card Snapshot -->
        <article
          v-if="leavingCard"
          :key="'leave-' + leavingCard.item._uid"
          class="card card-leaving"
          :class="{ 'is-revealed': leavingCard.revealed }"
          :style="leavingCardStyle"
          aria-hidden="true"
        >
          <div
            class="swipe-badge"
            :class="
              leavingCard.badgeType === 'known'
                ? 'known'
                : leavingCard.badgeType === 'learning'
                ? 'learning'
                : leavingCard.dir === 'left'
                ? 'nav-right'
                : 'nav-left'
            "
          >
            {{ leavingCard.badge }}
          </div>

          <div class="card-head">
            <div class="card-tags">
              <span class="tag mono">{{ leavingCard.item.pos || 'term' }}</span>
            </div>
          </div>

          <div class="word-zone">
            <div class="word-btn">
              <span class="word-text mono">{{ leavingCard.item.word }}</span>
            </div>
            <div class="speak-pill">
              <Volume2 :size="15" :stroke-width="1.5" />
              <span class="phonetic">{{ leavingCard.item.phonetic || '点击听发音' }}</span>
            </div>
            <div
              v-if="leavingCard.item.code && (state.settings.showCodeOnFront || leavingCard.revealed)"
              class="code-snippet mono"
            >
              {{ leavingCard.item.code }}
            </div>
          </div>

          <div v-if="leavingCard.revealed" class="detail-zone">
            <div class="detail-block">
              <div class="detail-label">核心释义</div>
              <div class="meaning-text">{{ leavingCard.item.meaning }}</div>
            </div>
          </div>
        </article>
      </div>
    </main>

    <!-- Equal-height Bottom Thumb Bar -->
    <footer v-if="!isComplete && current" class="controls">
      <button class="ctrl-btn" @click="advance('learning')">
        <X :size="20" :stroke-width="1.6" />
        <span>未记住</span>
      </button>

      <button
        class="ctrl-btn star"
        :class="{ active: starredNow }"
        @click="toggleStar(current.packId, current.id)"
      >
        <Bookmark
          :size="18"
          :stroke-width="1.5"
          :fill="starredNow ? 'currentColor' : 'none'"
        />
        <span>{{ starredNow ? '已标星' : '标星' }}</span>
      </button>

      <button class="ctrl-btn primary" @click="advance('known')">
        <Check :size="20" :stroke-width="1.6" />
        <span>记住了</span>
      </button>
    </footer>
  </div>
</template>

<style scoped>
.study {
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100dvh;
  background: var(--bg);
  overflow: hidden;
}

.study-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 12px 8px;
  gap: 8px;
  flex-shrink: 0;
}

.study-meta {
  flex: 1;
  min-width: 0;
  text-align: center;
}

.study-title-line {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
}

.mini-level {
  font-size: 11px;
  font-weight: 600;
  color: var(--accent);
}

.study-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.study-counter {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 2px;
}

.study-tools {
  display: flex;
  align-items: center;
  gap: 2px;
}

.study-progress {
  height: 2px;
  background: var(--surface-elevated);
  width: 100%;
  flex-shrink: 0;
}

.study-progress-fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.25s ease;
}

/* Stage clips leaving & entering cards cleanly */
.stage {
  flex: 1;
  min-height: 0;
  padding: 16px 20px 12px;
  display: flex;
  overflow: hidden;
}

.deck {
  position: relative;
  flex: 1;
  width: 100%;
  min-height: 0;
}

.card {
  position: absolute;
  inset: 0;
  background: var(--surface);
  border-radius: var(--r-lg);
  padding: 20px;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  will-change: transform, opacity;
  backface-visibility: hidden;
}

.card-ghost {
  background: #101012;
  transform: scale(0.96) translateY(8px);
  opacity: 0.7;
  pointer-events: none;
  z-index: 1;
}

.card-active {
  z-index: 2;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.32);
}

.card-leaving {
  z-index: 3;
  pointer-events: none;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.44);
}

.swipe-badge {
  position: absolute;
  top: 20px;
  padding: 4px 10px;
  border-radius: var(--r-xs);
  font-size: 12px;
  font-weight: 600;
  z-index: 5;
  pointer-events: none;
}

.swipe-badge.known {
  right: 20px;
  color: var(--positive);
  background: var(--positive-soft);
}

.swipe-badge.learning {
  left: 20px;
  color: var(--negative);
  background: var(--negative-soft);
}

.swipe-badge.nav-right {
  right: 20px;
  color: var(--text-secondary);
  background: var(--surface-elevated);
}

.swipe-badge.nav-left {
  left: 20px;
  color: var(--text-secondary);
  background: var(--surface-elevated);
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.card-tags {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tag {
  font-size: 11px;
  color: var(--text-secondary);
  background: var(--surface-elevated);
  padding: 3px 8px;
  border-radius: var(--r-xs);
}

.tag.retry {
  color: var(--warning);
  background: var(--warning-soft);
}

.tag.status-known {
  color: var(--positive);
  background: var(--positive-soft);
}

.tag.status-learning {
  color: var(--negative);
  background: var(--negative-soft);
}

.source-tag {
  font-size: 11px;
  color: var(--text-muted);
}

.word-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 40px 4px 20px;
  gap: 12px;
}

.card.is-revealed .word-zone {
  padding: 20px 4px 16px;
  border-bottom: 1px solid var(--hairline);
}

.word-btn {
  max-width: 100%;
  padding: 4px 8px;
  border-radius: var(--r-sm);
}

.word-btn:active {
  background: var(--surface-elevated);
}

.word-text {
  font-size: clamp(28px, 8vw, 38px);
  font-weight: 600;
  color: var(--text);
  letter-spacing: -0.02em;
  word-break: break-word;
}

.speak-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 14px;
  border-radius: var(--r-pill);
  background: var(--surface-elevated);
  color: var(--text-secondary);
  font-size: 13px;
  transition: background 0.15s, color 0.15s;
}

.speak-pill:active {
  background: var(--surface-hover);
}

.speak-pill.playing {
  background: var(--accent-soft);
  color: var(--accent);
}

.phonetic {
  font-family: var(--font-sans);
  color: var(--text);
  font-size: 13px;
}

.speak-pill.playing .phonetic {
  color: var(--accent);
}

.code-snippet {
  margin-top: 4px;
  max-width: 100%;
  background: var(--bg);
  border-radius: var(--r-sm);
  padding: 10px 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
  text-align: left;
}

.detail-zone {
  padding-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  animation: detailIn 0.18s ease;
}

@keyframes detailIn {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.detail-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-block.subtle {
  background: var(--surface-elevated);
  border-radius: var(--r-md);
  padding: 12px;
}

.detail-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}

.meaning-text {
  font-size: 16px;
  font-weight: 600;
  color: var(--text);
  line-height: 1.45;
}

.pitfall-block {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  background: var(--warning-soft);
  border-radius: var(--r-md);
  padding: 10px 12px;
  font-size: 13px;
  color: #fde68a;
  line-height: 1.45;
}

.pitfall-ico {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--warning);
}

.pitfall-lead {
  font-weight: 600;
}

.etymology-text {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.55;
}

.example-block {
  width: 100%;
  text-align: left;
  background: var(--surface-elevated);
  border-radius: var(--r-md);
  padding: 12px;
  transition: background 0.15s;
}

.example-block:active,
.example-block.playing {
  background: var(--accent-soft);
}

.example-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.ex-play {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--accent);
}

.example-en {
  font-size: 13.5px;
  color: var(--text);
  line-height: 1.45;
}

.example-zh {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-muted);
}

.tap-hint {
  margin-top: auto;
  padding-top: 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--text-muted);
}

.tap-hint .sub {
  font-size: 11px;
  opacity: 0.72;
}

/* Bottom Controls */
.controls {
  display: grid;
  grid-template-columns: 1fr 0.75fr 1fr;
  gap: 12px;
  padding: 12px 20px 20px;
  flex-shrink: 0;
}

.ctrl-btn {
  height: 56px;
  border-radius: var(--r-md);
  background: var(--surface);
  color: var(--text-secondary);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 12px;
  font-weight: 500;
  transition: background 0.15s, color 0.15s, transform 0.1s;
}

.ctrl-btn:active {
  transform: scale(0.96);
  background: var(--surface-hover);
}

.ctrl-btn.primary {
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 600;
}

.ctrl-btn.primary:active {
  background: #4f94ee;
}

.ctrl-btn.star.active {
  color: var(--warning);
  background: var(--warning-soft);
}

/* Complete Screen */
.complete-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.complete-card {
  width: 100%;
  background: var(--surface);
  border-radius: var(--r-lg);
  padding: 28px 20px 20px;
  text-align: center;
}

.complete-card h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.complete-sub {
  margin: 6px 0 20px;
  font-size: 13px;
  color: var(--text-secondary);
}

.complete-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 20px;
}

.c-stat {
  background: var(--surface-elevated);
  border-radius: var(--r-md);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.c-num {
  font-size: 28px;
  font-weight: 600;
  line-height: 1;
}
.c-num.positive {
  color: var(--positive);
}
.c-num.negative {
  color: var(--negative);
}
.c-lbl {
  font-size: 12px;
  color: var(--text-muted);
}

.complete-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn {
  height: 44px;
  border-radius: var(--r-sm);
  font-size: 14px;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.btn.primary {
  background: var(--accent-soft);
  color: var(--accent);
}

.btn.solid {
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 600;
}

.btn.secondary {
  background: var(--surface-elevated);
  color: var(--text);
}

.btn.ghost {
  color: var(--text-secondary);
}
</style>
