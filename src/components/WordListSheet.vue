<script setup>
import { ref, computed, watch } from 'vue'
import { X, Volume2, Bookmark, Search } from 'lucide-vue-next'
import { useAudio } from '../composables/useAudio'
import { useProgress } from '../composables/useProgress'

const props = defineProps({
  title: { type: String, default: '全部词库' },
  words: { type: Array, required: true },
  allowJump: { type: Boolean, default: true },
})

const emit = defineEmits(['close', 'select-word'])

const { playingKey, play } = useAudio()
const { state, getStatus, isStarred, toggleStar } = useProgress()

const filter = ref('all')
const query = ref('')
const displayLimit = ref(120)

watch([filter, query], () => {
  displayLimit.value = 120
})

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return props.words.filter((w) => {
    const status = getStatus(w.packId, w.id)
    const star = isStarred(w.packId, w.id)
    if (filter.value === 'learning' && status !== 'learning') return false
    if (filter.value === 'known' && status !== 'known') return false
    if (filter.value === 'starred' && !star) return false
    if (!q) return true
    return (
      w.word.toLowerCase().includes(q) ||
      (w.meaning && w.meaning.toLowerCase().includes(q)) ||
      (w.packTitle && w.packTitle.toLowerCase().includes(q))
    )
  })
})

const visibleWords = computed(() => filtered.value.slice(0, displayLimit.value))
const remainingCount = computed(() => Math.max(0, filtered.value.length - visibleWords.value.length))

function speak(w) {
  play({
    packId: w.packId,
    wordId: w.id,
    text: w.ttsText || w.word,
    type: 'word',
    rate: state.settings.speechRate,
  })
}

function statusLabel(w) {
  const s = getStatus(w.packId, w.id)
  if (s === 'known') return '已掌握'
  if (s === 'learning') return '待复习'
  return ''
}
</script>

<template>
  <transition name="fade">
    <div class="sheet-backdrop" @click.self="emit('close')">
      <div class="sheet-panel">
        <div class="sheet-header">
          <h3 class="sheet-title num">{{ title }} · {{ filtered.length }}</h3>
          <button class="icon-btn" @click="emit('close')">
            <X :size="18" :stroke-width="1.5" />
          </button>
        </div>

        <div class="sheet-controls">
          <div class="search-box">
            <Search :size="15" :stroke-width="1.5" class="search-icon" />
            <input
              v-model="query"
              type="text"
              placeholder="搜索单词或释义..."
              class="search-input"
            />
          </div>
          <div class="filter-tabs">
            <button :class="{ active: filter === 'all' }" @click="filter = 'all'">全部</button>
            <button :class="{ active: filter === 'learning' }" @click="filter = 'learning'">待复习</button>
            <button :class="{ active: filter === 'starred' }" @click="filter = 'starred'">标星</button>
            <button :class="{ active: filter === 'known' }" @click="filter = 'known'">已掌握</button>
          </div>
        </div>

        <div class="word-rows">
          <div v-if="!filtered.length" class="empty">无匹配单词</div>
          <div
            v-for="w in visibleWords"
            :key="w.packId + ':' + w.id"
            class="row"
            @click="allowJump ? emit('select-word', w) : speak(w)"
          >
            <button
              class="row-audio"
              :class="{ playing: playingKey === `${w.packId}:${w.id}:word` }"
              @click.stop="speak(w)"
            >
              <span v-if="playingKey === `${w.packId}:${w.id}:word`" class="pulse-bar">
                <span></span><span></span><span></span>
              </span>
              <Volume2 v-else :size="15" :stroke-width="1.5" />
            </button>

            <div class="row-main">
              <div class="row-top">
                <span class="row-word mono">{{ w.word }}</span>
                <span v-if="w.packLevel" class="row-lvl mono num">{{ w.packLevel }}</span>
                <span
                  v-if="statusLabel(w)"
                  class="row-status"
                  :class="getStatus(w.packId, w.id)"
                >
                  {{ statusLabel(w) }}
                </span>
              </div>
              <div class="row-meaning">{{ w.meaning }}</div>
            </div>

            <button
              class="row-star"
              :class="{ active: isStarred(w.packId, w.id) }"
              @click.stop="toggleStar(w.packId, w.id)"
            >
              <Bookmark
                :size="16"
                :stroke-width="1.5"
                :fill="isStarred(w.packId, w.id) ? 'currentColor' : 'none'"
              />
            </button>
          </div>
          <button
            v-if="remainingCount > 0"
            class="load-more-btn num"
            @click="displayLimit += 120"
          >
            加载更多（剩余 {{ remainingCount }} 词）
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.sheet-controls {
  padding: 12px 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-bottom: 1px solid var(--hairline);
}

.search-box {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 12px;
  color: var(--text-muted);
}

.search-input {
  width: 100%;
  height: 38px;
  border-radius: var(--r-sm);
  background: var(--bg);
  border: 1px solid var(--hairline);
  padding: 0 12px 0 36px;
  color: var(--text);
  font-size: 13px;
  outline: none;
}

.search-input:focus {
  border-color: var(--accent);
}

.filter-tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.filter-tabs button {
  height: 32px;
  border-radius: var(--r-xs);
  font-size: 12px;
  color: var(--text-secondary);
  background: var(--surface-elevated);
}

.filter-tabs button.active {
  color: var(--accent);
  background: var(--accent-soft);
  font-weight: 500;
}

.word-rows {
  flex: 1;
  overflow-y: auto;
  padding: 4px 16px 20px;
}

.empty {
  text-align: center;
  color: var(--text-muted);
  padding: 40px 0;
  font-size: 13px;
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 4px;
  border-bottom: 1px solid var(--hairline);
}

.row:last-child {
  border-bottom: none;
}

.row-audio {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  background: var(--surface-elevated);
}

.row-audio.playing {
  color: var(--accent);
  background: var(--accent-soft);
}

.row-main {
  flex: 1;
  min-width: 0;
}

.row-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.row-word {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.row-lvl {
  font-size: 10px;
  color: var(--text-muted);
}

.row-status {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
}

.row-status.known {
  color: var(--positive);
  background: var(--positive-soft);
}

.row-status.learning {
  color: var(--negative);
  background: var(--negative-soft);
}

.row-meaning {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}

.row-star {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  flex-shrink: 0;
}

.row-star.active {
  color: var(--warning);
}

.load-more-btn {
  width: 100%;
  height: 40px;
  margin-top: 8px;
  border-radius: var(--r-sm);
  background: var(--surface-elevated);
  color: var(--text-secondary);
  font-size: 13px;
}

.load-more-btn:active {
  background: var(--surface-hover);
  color: var(--text);
}
</style>
