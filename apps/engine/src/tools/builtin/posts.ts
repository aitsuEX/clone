import { tool, type ToolSet } from 'ai'
import { z } from 'zod'
import { getSharedDb, recordTableOwnership } from '../../db/sharedDb.js'
import { nowIso } from '../../lib/ids.js'
import type { RunContext } from '../../runtime/context.js'

// A post whose closest match reaches this share is a repeat.
export const TOO_SIMILAR_PERCENT = 60

// An ordinary table of the shared database: the people of the workspace read and correct it in Data.
const CREATE_POSTS = 'CREATE TABLE IF NOT EXISTS published_posts (id INTEGER PRIMARY KEY, client TEXT NOT NULL, text TEXT NOT NULL, saved_by TEXT NOT NULL, saved_at TEXT NOT NULL)'

const POST_FIELDS = {
    client: z.string().trim().min(1).max(200).describe('The client or brand the post is for, spelled the same way every time.'),
    text: z.string().trim().min(1).max(20_000).describe('The full text of the post.'),
}

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []

function counted(items: string[]): Map<string, number> {
    const counts = new Map<string, number>()
    for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1)
    return counts
}

const total = (counts: Map<string, number>): number => [...counts.values()].reduce((sum, count) => sum + count, 0)
const shared = (a: Map<string, number>, b: Map<string, number>): number => [...a].reduce((sum, [item, count]) => sum + Math.min(count, b.get(item) ?? 0), 0)

function gramsOf(text: string) {
    const words = wordsOf(text)
    return { words: counted(words), pairs: counted(words.slice(1).map((word, index) => `${words[index]} ${word}`)) }
}

// From 0 to 1. shortcut: compares wording, not meaning; use embeddings if paraphrases slip through.
export function similarity(a: string, b: string): number {
    if (a.trim().toLowerCase() === b.trim().toLowerCase()) return 1
    const [left, right] = [gramsOf(a), gramsOf(b)]
    const size = total(left.words) + total(left.pairs) + total(right.words) + total(right.pairs)
    if (size === 0) return 0
    const samePairs = shared(left.pairs, right.pairs)
    const dice = (2 * (shared(left.words, right.words) + samePairs)) / size
    // A post pasted inside a longer one scores low on dice, so what the shorter one repeats counts too.
    const shorter = Math.min(total(left.pairs), total(right.pairs))
    return Math.max(dice, shorter >= 7 ? samePairs / shorter : 0)
}

async function postsDb(coworker: string) {
    const client = await getSharedDb()
    await client.execute(CREATE_POSTS)
    await recordTableOwnership(client, [CREATE_POSTS], coworker)
    return client
}

async function closestPost(coworker: string, clientName: string, text: string): Promise<{ percent: number; text: string } | null> {
    const db = await postsDb(coworker)
    const { rows } = await db.execute({ sql: 'SELECT text FROM published_posts WHERE client = ? COLLATE NOCASE', args: [clientName] })
    return rows.reduce<{ percent: number; text: string } | null>((best, row) => {
        const percent = Math.round(similarity(text, String(row.text)) * 100)
        return best && best.percent >= percent ? best : { percent, text: String(row.text) }
    }, null)
}

export function postTools(ctx: RunContext): ToolSet {
    const coworker = ctx.agent.config.name
    return {
        check_similar_posts: tool({
            description: `Compare a draft post or caption with the posts this workspace already published for a client. Call it before you publish a post, or hand one over to be published. When tooSimilar is true (${TOO_SIMILAR_PERCENT}% or more), do not post it: rewrite it and check again. It saves nothing.`,
            inputSchema: z.object(POST_FIELDS),
            execute: async ({ client, text }) => {
                try {
                    const closest = await closestPost(coworker, client, text)
                    if (!closest) return { similarPercent: 0, tooSimilar: false, note: `No published post is saved for "${client}" yet, so nothing was compared.` }
                    return { similarPercent: closest.percent, tooSimilar: closest.percent >= TOO_SIMILAR_PERCENT, closestPost: closest.text }
                } catch (e) {
                    return `The check failed, so do not treat the post as checked: ${(e as Error).message}`
                }
            },
        }),
        save_published_post: tool({
            description: 'Keep a post once it is really published, so later drafts are compared with it. Never save a draft, nor a post nobody published yet. This publishes nothing.',
            inputSchema: z.object(POST_FIELDS),
            execute: async ({ client, text }) => {
                try {
                    const db = await postsDb(coworker)
                    const { rowsAffected } = await db.execute({
                        sql: 'INSERT INTO published_posts (client, text, saved_by, saved_at) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM published_posts WHERE client = ? COLLATE NOCASE AND text = ?)',
                        args: [client, text, coworker, nowIso(), client, text],
                    })
                    return rowsAffected > 0 ? 'Saved.' : 'Already saved.'
                } catch (e) {
                    return `Not saved: ${(e as Error).message}`
                }
            },
        }),
    }
}
