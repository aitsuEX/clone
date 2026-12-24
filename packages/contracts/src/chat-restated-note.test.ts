import { describe, expect, it } from 'vitest'
import { restatedNoteIndex } from './chat-restated-note.js'

const text = (value: string) => ({ type: 'text', text: value })
const card = { type: 'tool-suggest_service', toolCallId: 'c1', state: 'output-available' }
const FIRST = "It's the Gmail inbox whose unread emails you want summarized. Neither the Rerun sign-in nor the Claude subscription matters here. When you connect Gmail, Google asks you to pick an account, so choose the one with the mail. You asked for ann@example.com earlier, so pick that one.\n\nI only get read access to the account you pick. I'll show the connect card again below. After it connects, I'll summarize the unread emails and ask what time you want the daily run, for example 8:00 in Asia/Calcutta."
const AGAIN = "Use the Gmail account that holds the mail you want summarized. That's ann@example.com, going by what you asked for earlier. The account you signed in to Rerun with and the one on your Claude subscription don't matter here.\n\nThe card below opens Google's account picker, where you choose that account. I only get access to the account you pick.\n\nOnce it's connected, I'll summarize the unread emails. Then tell me what time you want the daily run, for example 8:00 in Asia/Calcutta."

describe('restatedNoteIndex', () => {
    it('finds the answer a model wrote before its card and again after it', () => {
        expect(restatedNoteIndex([{ type: 'reasoning', text: 'Which one?' }, text(FIRST), card, text(AGAIN)])).toBe(1)
    })

    it.each([
        ['the closing message only points at the card', [text(FIRST), card, text('Approve the card below.')]],
        ['the closing message says something else', [text('Your sales fell nine percent in March, mostly returns.'), card, text('Which warehouse should receive tomorrow\'s delivery, north or south?')]],
        ['nothing follows the card yet', [text(FIRST), card]],
        ['the turn holds no card', [text(FIRST), { type: 'tool-web_search' }, text(AGAIN)]],
        ['nothing was written before the card', [card, text(AGAIN)]],
    ])('keeps every text when %s', (_, parts) => {
        expect(restatedNoteIndex(parts)).toBe(-1)
    })
})
