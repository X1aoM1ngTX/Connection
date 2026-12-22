import p_cs_intro from './packs/01-cs-intro.json'
import p_ui_operations from './packs/02-ui-operations.json'
import p_c_lowlevel from './packs/03-c-lowlevel.json'
import p_java_oop from './packs/04-java-oop.json'
import p_git_collab from './packs/05-git-collab.json'
import p_dsa from './packs/06-dsa.json'
import p_os_arch from './packs/07-os-arch.json'
import p_networking_web from './packs/08-networking-web.json'
import p_databases from './packs/09-databases.json'
import p_workplace_interview from './packs/10-workplace-interview.json'
import p_doc_verbs from './packs/11a-doc-verbs.json'
import p_doc_modifiers from './packs/11c-doc-modifiers.json'
import p_doc_nouns_1 from './packs/12a-doc-nouns-1.json'
import p_doc_nouns_2 from './packs/12b-doc-nouns-2.json'
import p_cloud_security from './packs/13-cloud-security.json'
import p_deep_learning_llm from './packs/14-deep-learning-llm.json'
import p_industry_jargon from './packs/15-industry-jargon.json'
import p_confusable_pronunciation from './packs/16-confusable-pronunciation.json'

export const PACKS = [
  p_cs_intro,
  p_ui_operations,
  p_c_lowlevel,
  p_java_oop,
  p_git_collab,
  p_dsa,
  p_os_arch,
  p_networking_web,
  p_databases,
  p_workplace_interview,
  p_doc_verbs,
  p_doc_modifiers,
  p_doc_nouns_1,
  p_doc_nouns_2,
  p_cloud_security,
  p_deep_learning_llm,
  p_industry_jargon,
  p_confusable_pronunciation,
]

export function getWordKey(packId, wordId) {
  return `${packId}:${wordId}`
}

export function getPackById(packId) {
  return PACKS.find((p) => p.id === packId) || PACKS[0]
}
