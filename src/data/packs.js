import cKeywords from './packs/01-c-keywords.json'
import javaCore from './packs/02-java-core.json'
import dataStructures from './packs/03-data-structures.json'
import computerNetworks from './packs/04-computer-networks.json'
import computerOrg from './packs/05-computer-org.json'
import aiAndJargon from './packs/06-ai-and-jargon.json'

export const PACKS = [
  cKeywords,
  javaCore,
  dataStructures,
  computerNetworks,
  computerOrg,
  aiAndJargon,
]

export function getWordKey(packId, wordId) {
  return `${packId}:${wordId}`
}

export function getPackById(packId) {
  return PACKS.find((p) => p.id === packId) || PACKS[0]
}
