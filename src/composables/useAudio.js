import { ref } from 'vue'

const playingKey = ref('')
const lastSource = ref('') // 'offline' | 'tts' | 'error'
let currentAudio = null
let playToken = 0

function stopAll() {
  playToken += 1
  if (currentAudio) {
    try {
      currentAudio.onended = null
      currentAudio.onerror = null
      currentAudio.pause()
      currentAudio.currentTime = 0
    } catch {
      // ignore
    }
    currentAudio = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // ignore
    }
  }
  playingKey.value = ''
}

function speakWithWebSpeech(text, rate = 1.0, key = '', token = 0) {
  return new Promise((resolve) => {
    if (token !== playToken) {
      resolve(false)
      return
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      lastSource.value = 'error'
      if (playingKey.value === key) playingKey.value = ''
      resolve(false)
      return
    }
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'en-US'
    utter.rate = rate
    const voices = window.speechSynthesis.getVoices()
    const enVoice =
      voices.find((v) => v.lang === 'en-US' && /natural|google|aria|samantha/i.test(v.name)) ||
      voices.find((v) => v.lang.startsWith('en-US')) ||
      voices.find((v) => v.lang.startsWith('en'))
    if (enVoice) utter.voice = enVoice

    utter.onend = () => {
      if (token === playToken && playingKey.value === key) playingKey.value = ''
      resolve(true)
    }
    utter.onerror = () => {
      if (token === playToken) {
        if (playingKey.value === key) playingKey.value = ''
        lastSource.value = 'error'
      }
      resolve(false)
    }

    lastSource.value = 'tts'
    playingKey.value = key
    window.speechSynthesis.speak(utter)
  })
}

export function useAudio() {
  async function play({ packId, wordId, text, type = 'word', rate = 1.0 }) {
    stopAll()
    const token = playToken
    const key = `${packId}:${wordId}:${type}`
    const suffix = type === 'example' ? '_ex' : ''
    const url = `./audio/${packId}/${wordId}${suffix}.mp3?v=5`

    playingKey.value = key

    try {
      const audio = new Audio(url)
      audio.playbackRate = rate
      currentAudio = audio

      await new Promise((resolve, reject) => {
        audio.onended = () => {
          if (token === playToken && playingKey.value === key) playingKey.value = ''
          resolve()
        }
        audio.onerror = () => reject(new Error('offline mp3 missing'))
        audio
          .play()
          .then(() => {
            if (token === playToken) lastSource.value = 'offline'
          })
          .catch(reject)
      })
      return true
    } catch {
      if (token !== playToken) return false
      currentAudio = null
      return speakWithWebSpeech(text, rate, key, token)
    }
  }

  return {
    playingKey,
    lastSource,
    play,
    stopAll,
  }
}
