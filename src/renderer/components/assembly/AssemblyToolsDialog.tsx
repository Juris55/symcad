import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Copy, Layers3, Scissors, X } from 'lucide-react'
import type { ImportedMesh } from '../../store/useToolStore'
import type { AssemblyAxis } from '../../features/assembly/tools'

export type AssemblyDialogMode = 'mirror' | 'subassembly' | 'dissolve'

interface AssemblyToolsDialogProps {
  mode: AssemblyDialogMode
  meshes: ImportedMesh[]
  selectedMeshId: string | null
  onClose: () => void
  onMirror: (axis: AssemblyAxis) => void
  onFormSubassembly: (name: string, ids: string[]) => void
  onDissolveSubassemblies: (ids: string[]) => void
}

/**
 * One small dialog for the assembly tools that need a choice: mirror plane,
 * the components of a new subassembly, or the subassemblies to dissolve.
 */
export default function AssemblyToolsDialog({
  mode, meshes, selectedMeshId, onClose, onMirror, onFormSubassembly, onDissolveSubassemblies,
}: AssemblyToolsDialogProps) {
  const { t } = useTranslation()
  const subassemblies = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; count: number }>()
    for (const mesh of meshes) {
      const sub = mesh.assemblyInfo?.subassembly
      if (!sub) continue
      const entry = seen.get(sub.id) ?? { id: sub.id, name: sub.name, count: 0 }
      entry.count += 1
      seen.set(sub.id, entry)
    }
    return [...seen.values()]
  }, [meshes])

  const labelFor = (mesh: ImportedMesh) => (mesh.labelKey ? t(mesh.labelKey, { defaultValue: mesh.name }) : mesh.name)
  const [axis, setAxis] = useState<AssemblyAxis>('x')
  const [checkedParts, setCheckedParts] = useState<Set<string>>(() => new Set(selectedMeshId ? [selectedMeshId] : []))
  const [checkedSubs, setCheckedSubs] = useState<Set<string>>(() => {
    const selectedSub = meshes.find((mesh) => mesh.id === selectedMeshId)?.assemblyInfo?.subassembly?.id
    return new Set(selectedSub ? [selectedSub] : [])
  })
  const [subName, setSubName] = useState(() => t('ui.asm_sub_default_name', { n: subassemblies.length + 1 }))

  const title = mode === 'mirror' ? t('ui.asm_mirror_title') : mode === 'subassembly' ? t('ui.asm_sub_form_title') : t('ui.asm_sub_dissolve_title')
  const note = mode === 'mirror' ? t('ui.asm_mirror_note') : mode === 'subassembly' ? t('ui.asm_sub_form_note') : t('ui.asm_sub_dissolve_note')
  const Icon = mode === 'mirror' ? Copy : mode === 'dissolve' ? Scissors : Layers3

  const togglePart = (id: string) => {
    setCheckedParts((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSub = (id: string) => {
    setCheckedSubs((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const canApply = mode === 'mirror'
    ? Boolean(selectedMeshId)
    : mode === 'subassembly'
      ? checkedParts.size > 0
      : checkedSubs.size > 0

  const apply = () => {
    if (!canApply) return
    if (mode === 'mirror') onMirror(axis)
    else if (mode === 'subassembly') onFormSubassembly(subName, [...checkedParts])
    else onDissolveSubassemblies([...checkedSubs])
  }

  const selectedMesh = meshes.find((mesh) => mesh.id === selectedMeshId) ?? null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="settings-modal text-on-body-modal assembly-tools-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-assembly-dialog={mode}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span className="settings-icon"><Icon size={18} /></span>
            <div><strong>{title}</strong><small>{note}</small></div>
          </div>
          <button type="button" aria-label={t('ui.asm_tools_close')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="text-on-body-body">
          {mode === 'mirror' && (
            <>
              {!selectedMesh && <small className="text-on-body-hint" data-assembly-empty>{t('ui.asm_need_selection')}</small>}
              <div className="solid-feature-choice">
                <span>{t('ui.asm_mirror_plane')}</span>
                <div className="solid-feature-segment">
                  {(['x', 'y', 'z'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      data-mirror-axis={value}
                      className={axis === value ? 'on' : ''}
                      onClick={() => setAxis(value)}
                    >{value.toUpperCase()}</button>
                  ))}
                </div>
              </div>
            </>
          )}

          {mode === 'subassembly' && (
            <>
              <label className="solid-feature-field">
                <span>{t('ui.asm_sub_name')}</span>
                <input data-sub-name value={subName} onChange={(event) => setSubName(event.currentTarget.value)} />
              </label>
              <div data-sub-parts style={{ display: 'grid', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                {meshes.map((mesh) => (
                  <label key={mesh.id} data-sub-part={mesh.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" checked={checkedParts.has(mesh.id)} onChange={() => togglePart(mesh.id)} />
                    <span>{labelFor(mesh)}</span>
                  </label>
                ))}
              </div>
              {checkedParts.size === 0 && <small className="text-on-body-hint">{t('ui.asm_sub_select')}</small>}
            </>
          )}

          {mode === 'dissolve' && (
            <>
              {subassemblies.length === 0 && <small className="text-on-body-hint" data-assembly-empty>{t('ui.asm_sub_none')}</small>}
              <div data-sub-list style={{ display: 'grid', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                {subassemblies.map((sub) => (
                  <label key={sub.id} data-sub-dissolve={sub.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" checked={checkedSubs.has(sub.id)} onChange={() => toggleSub(sub.id)} />
                    <span>{sub.name}</span>
                    <small className="text-on-body-hint">{sub.count}</small>
                  </label>
                ))}
              </div>
              {subassemblies.length > 0 && checkedSubs.size === 0 && <small className="text-on-body-hint">{t('ui.asm_sub_select')}</small>}
            </>
          )}
        </div>
        <footer>
          <span>SymCad</span>
          <button type="button" onClick={onClose}>{t('ui.asm_tools_close')}</button>
          <button type="button" className="primary" data-assembly-apply disabled={!canApply} onClick={apply}>
            {mode === 'mirror' ? t('ui.asm_mirror_apply') : mode === 'subassembly' ? t('ui.asm_sub_form_apply') : t('ui.asm_sub_dissolve_apply')}
          </button>
        </footer>
      </section>
    </div>
  )
}
