'use client'

import { APPROVAL_TASKS_MAX } from '@rerun/contracts'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { Input } from '@/components/ui/input'
import { TooltipDisabledReason } from '@/components/ui/tooltip'

// The only tasks a coworker asks approval for, saved as the field is left. Empty, it asks before
// anything important.
export function ApprovalTasksField({ value, onSave, disabledReason }: { value: string; onSave: (tasks: string) => void; disabledReason?: string }) {
    const t = useTranslations('agent.agentPanelTools.approvalTasks')
    const [draft, setDraft] = useState(value)
    const [saved, setSaved] = useState(value)
    // The stored value moved, a save rolled back included.
    if (saved !== value) {
        setSaved(value)
        setDraft(value)
    }
    const save = () => {
        const next = draft.trim()
        if (next !== value) onSave(next)
    }
    return (
        <label className="flex flex-col gap-2 px-1 py-1.5">
            <span className="text-sm">{t('label')}</span>
            <TooltipDisabledReason reason={disabledReason} className="block">
                <Input
                    value={draft}
                    onChange={event => setDraft(event.target.value)}
                    onBlur={save}
                    onKeyDown={event => {
                        if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur()
                    }}
                    placeholder={t('placeholder')}
                    maxLength={APPROVAL_TASKS_MAX}
                    disabled={!!disabledReason}
                />
            </TooltipDisabledReason>
            <span className="text-xs text-muted-foreground">{t('hint')}</span>
        </label>
    )
}
