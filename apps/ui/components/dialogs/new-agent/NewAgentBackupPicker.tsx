'use client'

import { RERUN_CONNECTION_ID, type BoxDefaultModel, type PinnedModel } from '@rerun/contracts'
import { useTranslations } from 'next-intl'

import { useBrand } from '@/components/brand/BrandProvider'
import { backupModelsLeft } from '@/components/connections/BackupsGroup'
import { DefaultModelPicker, pickKey } from '@/components/connections/DefaultModelPicker'
import { Button } from '@/components/ui/button'
import { useRerunCredit } from '@/hooks/useRerunCredit'
import { useWorkspaceConnections } from '@/hooks/useWorkspaceConnections'
import { effectiveDefault, modelName } from '@/lib/engine/ai-sources'
import { ProviderIcon } from '@/lib/engine/provider-icons'
import { ChevronDownIcon, XIcon } from '@/lib/icons'

// Where a new coworker goes once its model runs out. Nothing picked, it follows the workspace's own
// backups; the rest of its order is set in its settings.
export function NewAgentBackupPicker({ model, value, onChange }: { model: PinnedModel | null; value: BoxDefaultModel | null; onChange: (backup: BoxDefaultModel | null) => void }) {
    const t = useTranslations('dialogs.newCoworker')
    const { name: brandName } = useBrand()
    const credit = useRerunCredit()
    const { connections, boxDefault, loading } = useWorkspaceConnections()
    const taken = new Set([pickKey(model ?? effectiveDefault(boxDefault))])
    const none = !value && !backupModelsLeft(connections, credit, taken)
    const provider = connections.find(connection => connection.id === value?.connectionId)?.provider
    return (
        <span className="flex min-w-0 items-center">
            <DefaultModelPicker connections={connections.filter(connection => connection.id !== RERUN_CONNECTION_ID)} current={value ?? undefined} exclude={taken} credit={credit} onPick={onChange}>
                <Button type="button" variant="ghost" disabled={loading || none} aria-label={t('backupLabel')} className="h-8 min-w-0 shrink gap-1.5">
                    {provider && <ProviderIcon provider={provider} className="size-3.5 shrink-0" />}
                    <span className="truncate">{value ? modelName(value.connectionId, value.model, brandName, connections) : t('backupWorkspace')}</span>
                    <ChevronDownIcon className="size-3 shrink-0 opacity-60" />
                </Button>
            </DefaultModelPicker>
            {value && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label={t('backupRemove')} title={t('backupRemove')} onClick={() => onChange(null)}>
                    <XIcon className="size-3.5" />
                </Button>
            )}
        </span>
    )
}
