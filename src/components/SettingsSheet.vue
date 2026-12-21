<script setup>
import { ref } from 'vue'
import { X, Trash2 } from 'lucide-vue-next'
import { useProgress } from '../composables/useProgress'

const emit = defineEmits(['close'])
const { state, resetAll } = useProgress()

const rates = [0.75, 0.9, 1.0, 1.15]
const confirmReset = ref(false)

function handleReset() {
  if (!confirmReset.value) {
    confirmReset.value = true
    return
  }
  resetAll()
  confirmReset.value = false
  emit('close')
}
</script>

<template>
  <transition name="fade">
    <div class="sheet-backdrop" @click.self="emit('close')">
      <div class="sheet-panel">
        <div class="sheet-header">
          <h3 class="sheet-title">设置</h3>
          <button class="icon-btn" @click="emit('close')">
            <X :size="18" :stroke-width="1.5" />
          </button>
        </div>

        <div class="settings-body">
          <label class="setting-row">
            <div>
              <div class="s-title">切卡自动发音</div>
              <div class="s-sub">切换到新卡片时自动播放一次读音</div>
            </div>
            <input v-model="state.settings.autoPlay" type="checkbox" class="toggle" />
          </label>

          <label class="setting-row">
            <div>
              <div class="s-title">正面显示音标</div>
              <div class="s-sub">关闭后仅显示单词，先听再看音标</div>
            </div>
            <input v-model="state.settings.showPhoneticOnFront" type="checkbox" class="toggle" />
          </label>

          <label class="setting-row">
            <div>
              <div class="s-title">正面显示代码上下文</div>
              <div class="s-sub">保留一行简短代码或场景提示</div>
            </div>
            <input v-model="state.settings.showCodeOnFront" type="checkbox" class="toggle" />
          </label>

          <div class="setting-block">
            <div class="s-title">播放倍速</div>
            <div class="rate-row">
              <button
                v-for="r in rates"
                :key="r"
                class="rate-btn num"
                :class="{ active: state.settings.speechRate === r }"
                @click="state.settings.speechRate = r"
              >
                {{ r }}x
              </button>
            </div>
          </div>

          <div class="info-note">
            优先使用内置离线 MP3 音频；若某词音频缺失，自动回退至设备系统英文朗读。
          </div>

          <button class="reset-btn" :class="{ danger: confirmReset }" @click="handleReset">
            <Trash2 :size="15" :stroke-width="1.5" />
            <span>{{ confirmReset ? '再次点击确认清空进度' : '清空学习进度' }}</span>
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.settings-body {
  padding: 12px 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--hairline);
  cursor: pointer;
}

.s-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--text);
}

.s-sub {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.toggle {
  appearance: none;
  width: 40px;
  height: 22px;
  border-radius: var(--r-pill);
  background: var(--surface-hover);
  position: relative;
  flex-shrink: 0;
  cursor: pointer;
  transition: background 0.16s;
}

.toggle::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--text-secondary);
  transition: transform 0.16s, background 0.16s;
}

.toggle:checked {
  background: var(--accent);
}

.toggle:checked::after {
  transform: translateX(18px);
  background: var(--accent-ink);
}

.setting-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rate-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.rate-btn {
  height: 36px;
  border-radius: var(--r-xs);
  background: var(--surface-elevated);
  color: var(--text-secondary);
  font-size: 13px;
}

.rate-btn.active {
  color: var(--accent);
  background: var(--accent-soft);
  font-weight: 600;
}

.info-note {
  font-size: 12px;
  color: var(--text-muted);
  background: var(--surface-elevated);
  border-radius: var(--r-sm);
  padding: 12px;
  line-height: 1.5;
}

.reset-btn {
  height: 44px;
  border-radius: var(--r-sm);
  background: var(--surface-elevated);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
}

.reset-btn.danger {
  color: var(--negative);
  background: var(--negative-soft);
  font-weight: 500;
}
</style>
