import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

process.env.RERUN_DATA_DIR = mkdtempSync(resolve(tmpdir(), 'rerun-posts-tool-'))
process.env.RERUN_API_KEY = ''

const { describe, expect, it } = await import('vitest')
const { postTools, similarity } = await import('./posts.js')

const toolsOf = (name: string) => postTools({ agent: { id: name, config: { name } } } as any)

async function run(name: string, args: Record<string, unknown>, coworker = 'writer'): Promise<any> {
    const tool = toolsOf(coworker)[name] as any
    return tool.execute(tool.inputSchema.parse(args), { toolCallId: 'c', messages: [] })
}

const POST = 'Fresh coffee every morning at our new shop on Hill Road, come and say hello'

describe('similarity', () => {
    it('is 1 for the same text whatever its case, and 0 for texts sharing no word', () => {
        expect(similarity(' Hello World ', 'hello world')).toBe(1)
        expect(similarity('buy one get one', 'monsoon sale starts today')).toBe(0)
        expect(similarity('!!!', '???')).toBe(0)
    })

    it('sees a post pasted inside a longer one', () => {
        const longer = `${POST}. Meanwhile we also hired three people, painted the walls, moved the plants, changed the menu, printed new cards and rested a whole week by the sea`
        expect(similarity(POST, longer)).toBe(1)
    })

    it('reads words outside the Latin alphabet, vowel signs included', () => {
        expect(similarity('आज की ताज़ा कॉफी', 'आज की ताज़ा चाय')).toBeGreaterThan(0.5)
    })
})

describe('the published posts of a client', () => {
    it('says when there is nothing to compare with', async () => {
        expect(await run('check_similar_posts', { client: 'Acme', text: POST })).toMatchObject({ similarPercent: 0, tooSimilar: false, note: expect.stringContaining('nothing was compared') })
    })

    it('flags a near copy for the same client, from any coworker, and leaves the others alone', async () => {
        expect(await run('save_published_post', { client: 'Acme', text: POST })).toBe('Saved.')
        expect(await run('save_published_post', { client: 'acme', text: POST }, 'editor')).toBe('Already saved.')
        const near = POST.replace('say hello', 'say hi')
        expect(await run('check_similar_posts', { client: 'ACME', text: near }, 'editor')).toMatchObject({ tooSimilar: true, closestPost: POST })
        expect(await run('check_similar_posts', { client: 'Acme', text: 'Our bakery closes on Sunday for repairs' })).toMatchObject({ tooSimilar: false })
        expect(await run('check_similar_posts', { client: 'Other', text: POST })).toMatchObject({ similarPercent: 0 })
    })
})
