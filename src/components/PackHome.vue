<script setup>
import { computed } from 'vue'
import { ChevronRight, Settings, BookOpen, RotateCcw, Bookmark } from 'lucide-vue-next'
import { PACKS } from '../data/packs'
import { useProgress } from '../composables/useProgress'

const emit = defineEmits(['open-pack', 'open-special', 'open-settings', 'open-browse'])

const { state, totalWords, knownCount, learningCount, starredCount, getPackStats, getResume } =
  useProgress()

const dailyGoal = 20
const dailyPct = computed(() => Math.min(100, Math.round((state.stats.todayCount / dailyGoal) * 100)))
const overallPct = computed(() =>
  totalWords.value ? Math.round((knownCount.value / totalWords.value) * 100) : 0
)

// packId -> "cursor/total" for packs left mid-round; first-card-only snapshots don't count
const resumeByPack = computed(() => {
  const map = {}
  for (const pack of PACKS) {
    const r = getResume(`pack:${pack.id}`)
    if (r && r.cursor && Array.isArray(r.queue) && r.queue.length) {
      map[pack.id] = `${r.cursor + 1}/${r.queue.length}`
    }
  }
  return map
})

const groupedPacks = computed(() => {
  const groups = []
  for (const pack of PACKS) {
    const name = pack.stage || '词库'
    let group = groups.find((g) => g.name === name)
    if (!group) {
      group = { name, items: [] }
      groups.push(group)
    }
    group.items.push(pack)
  }
  return groups
})
</script>

<template>
  <div class="home">
    <!-- Minimal Header -->
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark mono">&lt;/&gt;</div>
        <h1 class="brand-name">Connection</h1>
      </div>
      <div class="topbar-actions">
        <button class="icon-btn" title="全部词库" @click="emit('open-browse')">
          <BookOpen :size="18" :stroke-width="1.5" />
        </button>
        <button class="icon-btn" title="设置" @click="emit('open-settings')">
          <Settings :size="18" :stroke-width="1.5" />
        </button>
      </div>
    </header>

    <!-- Overview Card (neutral surface, no border cage, hatched target track) -->
    <section class="overview-card">
      <div class="overview-head">
        <div>
          <div class="eyebrow">今日进度</div>
          <div class="kpi-row num">
            <span class="kpi-main">{{ state.stats.todayCount }}</span>
            <span class="kpi-goal">/ {{ dailyGoal }}</span>
          </div>
        </div>
        <div class="overview-meta">
          <div class="meta-item">
            <span class="meta-label">已掌握</span>
            <span class="meta-val num">{{ knownCount }} / {{ totalWords }}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">连续</span>
            <span class="meta-val num">{{ state.stats.streak }} 天</span>
          </div>
        </div>
      </div>

      <div class="hatch-track">
        <div class="hatch-fill" :style="{ width: dailyPct + '%' }"></div>
      </div>

      <div class="overview-foot">
        <span class="foot-item">
          <span class="dot"></span>
          总掌握度 <span class="num">{{ overallPct }}%</span>
        </span>
        <span class="foot-item">
          {{ state.settings.autoPlay ? '自动发音' : '手动点击发音' }}
        </span>
      </div>
    </section>

    <!-- Equal-width Quick Review Row -->
    <section class="quick-grid">
      <button
        class="quick-card"
        :disabled="learningCount === 0"
        @click="emit('open-special', 'learning')"
      >
        <div class="quick-head">
          <RotateCcw :size="16" :stroke-width="1.5" class="quick-ico" />
          <span class="quick-label">待复习</span>
        </div>
        <div class="quick-count num">{{ learningCount }}</div>
      </button>

      <button
        class="quick-card"
        :disabled="starredCount === 0"
        @click="emit('open-special', 'starred')"
      >
        <div class="quick-head">
          <Bookmark :size="16" :stroke-width="1.5" class="quick-ico" />
          <span class="quick-label">星标词</span>
        </div>
        <div class="quick-count num">{{ starredCount }}</div>
      </button>
    </section>

    <!-- Progression Roadmap (grouped by university curriculum stage) -->
    <section class="section">
      <div class="section-head">
        <h2>词库路线</h2>
        <span class="section-meta num">{{ totalWords }} 词 · 离线可用</span>
      </div>

      <div class="stages">
        <div v-for="group in groupedPacks" :key="group.name" class="stage-group">
          <div class="stage-label">{{ group.name }}</div>
          <div class="pack-list">
            <button
              v-for="pack in group.items"
              :key="pack.id"
              class="pack-row"
              @click="emit('open-pack', pack)"
            >
              <div class="pack-level mono num">{{ pack.level }}</div>
              <div class="pack-body">
                <div class="pack-top">
                  <span class="pack-title">{{ pack.title }}</span>
                  <span class="pack-count num">
                    {{ getPackStats(pack).known }}/{{ getPackStats(pack).total }}
                  </span>
                </div>
                <div class="pack-sub-row">
                  <span class="pack-sub">{{ pack.subtitle }}</span>
                  <span v-if="resumeByPack[pack.id]" class="pack-resume mono num">
                    继续 {{ resumeByPack[pack.id] }}
                  </span>
                </div>
                <div class="hatch-track pack-track">
                  <div
                    class="hatch-fill"
                    :class="{ completed: getPackStats(pack).pct === 100 }"
                    :style="{ width: getPackStats(pack).pct + '%' }"
                  ></div>
                </div>
              </div>
              <ChevronRight :size="16" :stroke-width="1.5" class="pack-chevron" />
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.home {
  padding: 16px 20px 44px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-mark {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--surface-elevated);
  color: var(--text);
  font-size: 11px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}

.brand-name {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--text);
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

/* Overview card */
.overview-card {
  background: var(--surface);
  border-radius: var(--r-lg);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.overview-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.eyebrow {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
}

.kpi-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-top: 4px;
}

.kpi-main {
  font-size: 36px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.03em;
  color: var(--text);
}

.kpi-goal {
  font-size: 15px;
  font-weight: 500;
  color: var(--text-muted);
}

.overview-meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: right;
}

.meta-item {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 8px;
  font-size: 12px;
}

.meta-label {
  color: var(--text-muted);
}

.meta-val {
  color: var(--text);
  font-weight: 500;
}

.overview-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted);
}

.foot-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}

/* Quick review equal columns */
.quick-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.quick-card {
  background: var(--surface);
  border-radius: var(--r-md);
  padding: 16px;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: background 0.15s;
}

.quick-card:not(:disabled):active {
  background: var(--surface-hover);
}

.quick-head {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
}

.quick-ico {
  color: var(--text-muted);
}

.quick-label {
  font-size: 13px;
  font-weight: 500;
}

.quick-count {
  font-size: 24px;
  font-weight: 600;
  line-height: 1.1;
  color: var(--text);
}

/* Progression section */
.section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 4px 2px 0;
}

.section-head h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.section-meta {
  font-size: 12px;
  color: var(--text-muted);
}

.stages {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.stage-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stage-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
  padding: 0 4px;
  letter-spacing: 0.04em;
}

.pack-list {
  background: var(--surface);
  border-radius: var(--r-lg);
  overflow: hidden;
}

.pack-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  text-align: left;
  border-bottom: 1px solid var(--hairline);
  transition: background 0.15s;
}

.pack-row:last-child {
  border-bottom: none;
}

.pack-row:active {
  background: var(--surface-hover);
}

.pack-level {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--surface-elevated);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pack-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pack-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.pack-title {
  font-size: 15px;
  font-weight: 500;
  color: var(--text);
}

.pack-count {
  font-size: 12px;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.pack-sub-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.pack-sub {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pack-resume {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 1px 6px;
  border-radius: var(--r-xs);
}

.pack-track {
  height: 4px;
}

.hatch-fill.completed {
  background: var(--positive);
}

.pack-chevron {
  color: var(--text-muted);
  flex-shrink: 0;
}
</style>
