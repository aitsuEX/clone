import { workspaceActor, type Actor } from '@/app/api/_auth/access'
import { assertPermission } from '@/app/api/_auth/permissions'
import { getWorkspaceConnection } from '@/app/api/_services/workspace-engine.service'
import { getAgent, listAuditEvents } from '@/lib/engine/client'
import { AUDIT_CATEGORIES, auditCategoryOf, type AuditCategory, type AuditEvent } from '@rerun/contracts'
import { z } from 'zod'
import { resolveAgentTarget } from './chat.service'
import { dispatchAccountTool } from './mcp-account.service'

const TEAM_READS = {
    team_status: 'get_team_status',
    team_list_schedules: 'list_schedules',
    team_list_triggers: 'list_triggers',
    team_list_runs: 'list_runs',
    team_get_run: 'get_run',
} as const

const MEMBER_RECORD = 'read_member_record'

type TeamTool = keyof typeof TEAM_READS | typeof MEMBER_RECORD

export function isTeamHubTool(name: string): name is TeamTool {
    return name === MEMBER_RECORD || Object.hasOwn(TEAM_READS, name)
}

const recordArgs = z.object({
    days: z.number().int().min(1).max(365).default(30),
    person: z.string().trim().toLowerCase().optional(),
    kind: z.enum(AUDIT_CATEGORIES as [AuditCategory, ...AuditCategory[]]).optional(),
    limit: z.number().int().min(1).max(200).default(50),
})

// The audit log, for the person a run speaks for and only when their role opens it: a routine speaks for nobody.
async function readMemberRecord(actor: Actor, args: Record<string, unknown>): Promise<unknown> {
    if (actor.kind !== 'user') throw new Error('The audit log is only read for a person: ask again in a conversation with a member whose role opens it.')
    await assertPermission(actor, 'workspace.audit')
    const { days, person, kind, limit } = recordArgs.parse(args)
    const to = new Date()
    const { events } = await listAuditEvents(await getWorkspaceConnection(actor.workspaceId), { from: new Date(to.getTime() - days * 86_400_000).toISOString(), to: to.toISOString() })
    const by = ({ actor: who }: AuditEvent) => [who.kind === 'rerun' ? '' : who.name, who.kind === 'member' ? who.email : ''].join(' ').toLowerCase()
    const kept = events.filter(event => (!kind || auditCategoryOf(event) === kind) && (!person || by(event).includes(person)))
    return {
        total: kept.length,
        entries: kept.slice(0, limit).map(event => ({ at: event.at, who: event.actor.kind === 'rerun' ? 'system' : event.actor.name, whoIs: event.actor.kind, did: event.action, target: event.target, before: event.before, after: event.after, box: event.box })),
    }
}

async function assertTeamSwitchedOn(callerAgentId: string, actor: Actor): Promise<void> {
    const { conn, engineAgentId } = await resolveAgentTarget(callerAgentId, 'use', actor)
    const { config } = await getAgent(conn, engineAgentId)
    if (!config.tools.team) throw new Error('Reading other coworkers is switched off for this coworker.')
}

// A trigger URL carries its secret: a coworker that reads it could fire the other one.
function withoutTriggerUrls(result: unknown): unknown {
    const { triggers } = result as { triggers: Array<Record<string, unknown>> }
    return { triggers: triggers.map(({ url: _url, ...trigger }) => trigger) }
}

// `actor` is the workspace for a coworker of the box, and the member a foreman's turn speaks for, who
// reads only the Boxes they see.
export async function dispatchTeamHubTool(callerAgentId: string, workspaceId: number, name: TeamTool, args: Record<string, unknown>, actor: Actor = workspaceActor(workspaceId)): Promise<unknown> {
    await assertTeamSwitchedOn(callerAgentId, actor)
    if (name === MEMBER_RECORD) return readMemberRecord(actor, args)
    const result = await dispatchAccountTool(actor, TEAM_READS[name], args)
    return name === 'team_list_triggers' ? withoutTriggerUrls(result) : result
}
