import { describe, expect, it } from 'vitest'

import type { PromptContext } from '../context.js'
import { askingTheUserSection } from './asking-the-user.js'

const sectionWith = (approvalTasks: string, requestApproval = true) => askingTheUserSection({ kind: 'coworker', agent: { config: { approvalTasks } }, tools: { askUser: true, requestApproval } } as unknown as PromptContext)

describe('the approvals a coworker asks for', () => {
    it('asks before anything consequential when no task was named', () => {
        expect(sectionWith('')).toContain('request_approval before a consequential or irreversible action')
    })

    it('asks only before the tasks named', () => {
        const text = sectionWith('publishing a post')
        expect(text).toContain('for these tasks only: "publishing a post"')
        expect(text).not.toContain('before a consequential')
    })

    it('lets the person stop the questions of a chat, for the tasks named too', () => {
        const text = sectionWith('publishing a post')
        expect(text).toContain('until whoever answers your approvals tells you to stop asking in this chat')
        expect(text).not.toContain('Always ask')
    })

    it('says nothing of them once approvals are switched off', () => {
        expect(sectionWith('publishing a post', false)).not.toContain('publishing a post')
    })
})
