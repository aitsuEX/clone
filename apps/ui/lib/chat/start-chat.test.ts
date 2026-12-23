import { HITL_CANCELLED, serializeApprovalDecisions } from '@rerun/contracts'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ chat: vi.fn(), recordAudit: vi.fn(async () => {}) }))
vi.mock('@/lib/engine/client', () => ({ chat: mocks.chat }))
vi.mock('@/lib/brand/connection', () => ({ offersTeamRequests: vi.fn(async () => false) }))
vi.mock('@/lib/webhooks/hub-events', () => ({ emitReplyWebhook: vi.fn(async () => {}) }))
vi.mock('@/app/api/_services/audit.service', () => ({ recordAudit: mocks.recordAudit }))

const { startChat } = await import('./start-chat')

const conn = { baseUrl: 'http://engine', apiKey: null, workspaceId: 7 }
const decisions = serializeApprovalDecisions([
    { action: 'Send the November invoice to Northwind', decision: 'approved' },
    { action: 'Delete 312 rows from Leads', decision: 'declined' },
])

beforeEach(() => {
    vi.clearAllMocks()
    mocks.chat.mockResolvedValue(new Response('ok'))
})

describe('an answer to a card', () => {
    it('keeps one line per action, approved or denied, signed by the member', async () => {
        await startChat(conn, 'eng-nova', { message: decisions, author: { id: 'u1' } }, null)
        expect(mocks.recordAudit).toHaveBeenCalledTimes(2)
        expect(mocks.recordAudit).toHaveBeenCalledWith(7, { kind: 'member', userId: 'u1' }, { action: 'actionApproved', target: 'Send the November invoice to Northwind', about: { engineAgentId: 'eng-nova' } })
        expect(mocks.recordAudit).toHaveBeenCalledWith(7, { kind: 'member', userId: 'u1' }, { action: 'actionDenied', target: 'Delete 312 rows from Leads', about: { engineAgentId: 'eng-nova' } })
    })

    it('signs one sent through the API, with no author, by whoever the key acts for', async () => {
        const by = { kind: 'apiKey', keyId: 'k1', name: 'Zapier' } as const
        await startChat(conn, 'eng-nova', { message: decisions, source: 'api' }, null, by)
        expect(mocks.recordAudit).toHaveBeenCalledWith(7, by, expect.objectContaining({ action: 'actionApproved' }))
    })

    it('keeps a task a member gave, without what they wrote', async () => {
        await startChat(conn, 'eng-nova', { message: 'Write three captions', author: { id: 'u1' } }, null)
        expect(mocks.recordAudit.mock.calls).toEqual([[7, { kind: 'member', userId: 'u1' }, { action: 'taskStarted', about: { engineAgentId: 'eng-nova' } }]])
    })

    it('reads the approval that also stops the questions of this chat', async () => {
        const rest = serializeApprovalDecisions([{ action: 'Post it', decision: 'approved' }], { restOfChat: true })
        expect(rest).toContain('Do not ask for my approval again in this chat')
        await startChat(conn, 'eng-nova', { message: rest, author: { id: 'u1' } }, null)
        expect(mocks.recordAudit.mock.calls).toEqual([[7, { kind: 'member', userId: 'u1' }, { action: 'actionApproved', target: 'Post it', about: { engineAgentId: 'eng-nova' } }]])
    })

    it('writes nothing for an answer to a question, nor for a message the engine refused', async () => {
        await startChat(conn, 'eng-nova', { message: HITL_CANCELLED.question, author: { id: 'u1' } }, null)
        mocks.chat.mockResolvedValue(new Response('busy', { status: 500 }))
        await startChat(conn, 'eng-nova', { message: decisions, author: { id: 'u1' } }, null)
        expect(mocks.recordAudit).not.toHaveBeenCalled()
    })
})
