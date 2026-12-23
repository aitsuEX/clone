// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CoworkerBackupsProps } from './CoworkerBackups'

vi.mock('@/supabase/client', () => ({ createClient: () => ({}), supabase: {} }))

const { CoworkerBackups } = await import('./CoworkerBackups')

const CLAUDE = { connectionId: 'claude-1', model: 'claude-opus-5-5' }
const GEMINI = { connectionId: 'google-1', model: 'gemini-4-pro' }
const connection = (id: string, provider: string, model: string, connected = true) => ({ id, provider, name: id, connected, models: [model], extraModels: [], providerModels: null, discoveredModels: null, cliModels: null })

let container: HTMLDivElement
let root: Root

beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
})

afterEach(() => {
    act(() => root.unmount())
    container.remove()
})

function render(props: Partial<CoworkerBackupsProps> = {}) {
    const all = { connections: [connection('claude-1', 'claude', CLAUDE.model), connection('google-1', 'google', GEMINI.model)], workspace: { backups: [GEMINI], rerunCreditLastResort: false }, own: [GEMINI], main: CLAUDE, credit: {}, onChange: vi.fn(), onSwapMain: vi.fn(), ...props } as unknown as CoworkerBackupsProps
    act(() => root.render(createElement(CoworkerBackups, all)))
    return all
}

const arrows = () => [...container.querySelectorAll<HTMLButtonElement>('li button')]

describe('CoworkerBackups', () => {
    it('makes the first backup the main model, from either arrow', () => {
        const props = render()
        const [mainDown, backupUp] = arrows()
        act(() => mainDown.click())
        act(() => backupUp.click())
        expect(props.onSwapMain).toHaveBeenCalledTimes(2)
        expect(props.onChange).not.toHaveBeenCalled()
    })

    it('keeps the main model over a backup that cannot run', () => {
        render({ connections: [connection('claude-1', 'claude', CLAUDE.model)] as never })
        expect(arrows()[0].disabled).toBe(true)
        expect(arrows()[1].disabled).toBe(true)
    })

    it('moves nothing while it follows the workspace', () => {
        render({ own: null })
        expect(arrows()).toHaveLength(0)
    })
})
