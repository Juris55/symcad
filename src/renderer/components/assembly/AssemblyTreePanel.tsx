import { useMemo, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, ChevronDown, ChevronRight, Eye, EyeOff, Layers3, Pencil } from 'lucide-react'
import type { ImportedMesh } from '../../store/useToolStore'
import { buildAssemblyTree, type AssemblyTreeGroup } from '../../features/assembly/tree'

interface AssemblyTreePanelProps {
  meshes: ImportedMesh[]
  selectedId: string | null
  documentName?: string
  /** Components hidden for a moment by Alt in mate mode. */
  altHidden?: string[]
  onSelect: (id: string) => void
  onToggleVisible: (id: string) => void
  /** Rename one subassembly. */
  onRenameSubassembly: (id: string, name: string) => void
  /** Move one component into a subassembly, or to the root when `groupId` is null. */
  onMoveComponent: (id: string, groupId: string | null) => void
  /** Nest one subassembly inside another, or move it to the root when `parentId` is null. */
  onMoveSubassembly: (id: string, parentId: string | null) => void
}

/**
 * Visible assembly tree: one root node for the assembly, then the components
 * and the nested subassemblies (each with its own components). Subassemblies
 * are the groups the assembly tools store on each mesh, so the tree always
 * matches the model and does not keep a second copy of the structure.
 */
export default function AssemblyTreePanel({
  meshes,
  selectedId,
  documentName,
  altHidden,
  onSelect,
  onToggleVisible,
  onRenameSubassembly,
  onMoveComponent,
  onMoveSubassembly,
}: AssemblyTreePanelProps) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const cancelBlur = useRef(false)

  const startRename = (id: string, name: string) => {
    cancelBlur.current = false
    setEditingId(id)
    setEditingName(name)
  }

  const commitRename = (id: string) => {
    if (cancelBlur.current) {
      cancelBlur.current = false
      setEditingId(null)
      return
    }
    const trimmed = editingName.trim()
    if (trimmed && trimmed !== meshes.find((mesh) => mesh.assemblyInfo?.subassembly?.id === id)?.assemblyInfo?.subassembly?.name) {
      onRenameSubassembly(id, trimmed)
    }
    setEditingId(null)
  }

  const toggle = (key: string) => setCollapsed((previous) => {
    const next = new Set(previous)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  const { direct, groups } = useMemo(() => buildAssemblyTree(meshes), [meshes])

  const label = (mesh: ImportedMesh) => {
    const base = mesh.labelKey ? t(mesh.labelKey, { defaultValue: mesh.name }) : mesh.name
    return mesh.detail ? `${base} · ${mesh.detail}` : base
  }

  const dragPayload = (event: DragEvent, payload: string) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', payload)
    event.stopPropagation()
  }

  const dropProps = (targetKey: string, onDropPayload: (payload: string) => void) => ({
    onDragOver: (event: DragEvent) => {
      event.preventDefault()
      event.stopPropagation()
      event.dataTransfer.dropEffect = 'move'
      setDropTarget(targetKey)
    },
    onDragLeave: () => setDropTarget((current) => (current === targetKey ? null : current)),
    onDrop: (event: DragEvent) => {
      event.preventDefault()
      event.stopPropagation()
      setDropTarget(null)
      const payload = event.dataTransfer.getData('text/plain')
      if (payload) onDropPayload(payload)
    },
  })

  /** Drop a component or a subassembly into `groupId`, or to the root when null. */
  const handleDrop = (payload: string, groupId: string | null) => {
    if (payload.startsWith('mesh:')) {
      onMoveComponent(payload.slice(5), groupId)
      return
    }
    if (!payload.startsWith('group:')) return
    const draggedId = payload.slice(6)
    if (draggedId !== groupId) onMoveSubassembly(draggedId, groupId)
  }

  const componentRow = (mesh: ImportedMesh, level: number) => {
    const hiddenByAlt = altHidden?.includes(mesh.id) ?? false
    const inSubassembly = Boolean(mesh.assemblyInfo?.subassembly)
    return (
      <div
        key={mesh.id}
        className={`asm-tree-row tree-mesh asm-tree-level-${Math.min(level, 6)}${selectedId === mesh.id ? ' chosen' : ''}${inSubassembly ? ' tree-subassembly-member' : ''}${hiddenByAlt ? ' alt-hidden' : ''}${dropTarget === `mesh:${mesh.id}` ? ' drop-target' : ''}`}
        data-assembly-component={mesh.id}
        data-mesh-id={mesh.id}
        data-alt-hidden={hiddenByAlt ? 'true' : undefined}
        data-flexible={mesh.assemblyInfo?.flexible ? 'true' : undefined}
        data-magnetic-target={mesh.assemblyInfo?.magnetic?.targetId ?? undefined}
        draggable
        onDragStart={(event) => dragPayload(event, `mesh:${mesh.id}`)}
      >
        <button type="button" className="asm-tree-node-btn tree-mesh-name" title={label(mesh)} onClick={() => onSelect(mesh.id)}>
          <Box size={13} className="tree-icon-cyan" />
          <span className="asm-tree-name">{label(mesh)}</span>
          {mesh.assemblyInfo?.flexible && <span className="asm-tree-mark" data-flex-marker title={t('ui.asm_flexible_label')}>≈</span>}
          {mesh.assemblyInfo?.magnetic && <span className="asm-tree-mark" data-magnetic-marker title={t('ui.asm_magnetic_mark')}>⇄</span>}
        </button>
        <button
          type="button"
          className="asm-tree-eye"
          title={t('ui.props_visible')}
          aria-label={t('ui.props_visible')}
          onClick={() => onToggleVisible(mesh.id)}
        >
          {mesh.visible ? <Eye size={12} /> : <EyeOff size={12} />}
        </button>
      </div>
    )
  }

  const groupRows = (group: AssemblyTreeGroup<ImportedMesh>, level: number) => {
    const groupCollapsed = collapsed.has(group.id)
    const count = group.members.length + group.groups.reduce((total, child) => total + countMembers(child), 0)
    return (
      <div
        key={group.id}
        className="asm-tree-group"
        data-subassembly-id={group.id}
        data-subassembly-name={group.name}
        data-subassembly-parent={group.parentId ?? ''}
        {...dropProps(`group:${group.id}`, (payload) => handleDrop(payload, group.id))}
      >
        <div
          className={`asm-tree-row asm-tree-level-${Math.min(level, 6)} asm-tree-group-row${dropTarget === `group:${group.id}` ? ' drop-target' : ''}`}
          draggable
          onDragStart={(event) => dragPayload(event, `group:${group.id}`)}
        >
          {editingId === group.id ? (
            <div className="asm-tree-node-btn asm-tree-rename-wrap">
              {groupCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
              <Layers3 size={14} className="tree-icon-cyan" />
              <input
                className="asm-tree-rename"
                data-subassembly-rename-input={group.id}
                value={editingName}
                autoFocus
                aria-label={t('ui.asm_tree_rename')}
                onPointerDown={(event) => event.stopPropagation()}
                onDragStart={(event) => event.preventDefault()}
                onChange={(event) => setEditingName(event.currentTarget.value)}
                onBlur={() => commitRename(group.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    event.currentTarget.blur()
                  } else if (event.key === 'Escape') {
                    event.preventDefault()
                    event.stopPropagation()
                    cancelBlur.current = true
                    event.currentTarget.blur()
                  }
                }}
              />
            </div>
          ) : (
            <>
              <button
                type="button"
                className="asm-tree-node-btn"
                title={t('ui.asm_sub_label')}
                aria-expanded={!groupCollapsed}
                onClick={() => toggle(group.id)}
              >
                {groupCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                <Layers3 size={14} className="tree-icon-cyan" />
                <span className="asm-tree-name">{group.name}</span>
              </button>
              <button
                type="button"
                className="asm-tree-eye"
                data-subassembly-rename={group.id}
                title={t('ui.asm_tree_rename')}
                aria-label={t('ui.asm_tree_rename')}
                onClick={() => startRename(group.id, group.name)}
              >
                <Pencil size={11} />
              </button>
            </>
          )}
          <span className="asm-tree-count">{count}</span>
        </div>
        {!groupCollapsed && (
          <>
            {group.members.map((mesh) => componentRow(mesh, level + 1))}
            {group.groups.map((child) => groupRows(child, level + 1))}
          </>
        )}
      </div>
    )
  }

  const rootCollapsed = collapsed.has('root')
  const rootName = documentName || t('ui.asm_tree_root')

  return (
    <section className="assembly-tree-panel" data-assembly-tree>
      <div className="assembly-tree-card">
        <div className="assembly-tree-heading">
          <span>{t('ui.asm_tree_title')}</span>
          <span className="tree-count">{meshes.length}</span>
        </div>
        {meshes.length === 0 ? (
          <div className="tree-empty" data-assembly-tree-empty>{t('ui.asm_tree_empty')}</div>
        ) : (
          <div className="asm-tree-root">
            <div
              className={`asm-tree-row asm-tree-root-row${dropTarget === 'root' ? ' drop-target' : ''}`}
              {...dropProps('root', (payload) => handleDrop(payload, null))}
            >
              <button
                type="button"
                className="asm-tree-node-btn"
                aria-expanded={!rootCollapsed}
                onClick={() => toggle('root')}
              >
                {rootCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                <Layers3 size={14} className="tree-icon-cyan" />
                <span className="asm-tree-name">{rootName}</span>
              </button>
              <span className="asm-tree-count">{meshes.length}</span>
            </div>
            {!rootCollapsed && (
              <>
                {direct.map((mesh) => componentRow(mesh, 1))}
                {groups.map((group) => groupRows(group, 1))}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function countMembers(group: AssemblyTreeGroup<ImportedMesh>): number {
  return group.members.length + group.groups.reduce((total, child) => total + countMembers(child), 0)
}
