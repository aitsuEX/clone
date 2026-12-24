import { hitlKindOf } from './chat-hitl.js'
import { toolNameOf } from './chat-tool-name.js'

const wordsOf = (text: string): Set<string> => new Set(text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])

// A model that calls its card first writes its message after it. When it also wrote one before the
// card and the chat showed it, the user reads the answer twice: this is the index of that first
// version, to fold into the steps, or -1. A text the closing message does not say again stays.
export function restatedNoteIndex(parts: readonly { type: string; text?: string; toolName?: string }[]): number {
    const card = parts.findLastIndex(part => part.type !== 'text' && hitlKindOf(toolNameOf(part)) !== null)
    const note = card < 0 ? -1 : parts.slice(0, card).findLastIndex(part => part.type === 'text' && !!part.text?.trim())
    if (note < 0) return -1
    const first = wordsOf(parts[note].text ?? '')
    const second = wordsOf(parts.slice(card + 1).map(part => (part.type === 'text' ? (part.text ?? '') : '')).join(' '))
    // shortcut: compares words, not meaning; a language written without spaces rarely matches and keeps both.
    const repeated = [...second].filter(word => first.has(word)).length
    return second.size * 2 >= first.size && repeated * 2 >= second.size && second.size > 0 ? note : -1
}
