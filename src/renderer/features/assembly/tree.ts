import type { AssemblySubassembly } from './tools'

/** Minimal mesh shape the assembly tree needs. */
export interface TreeMesh {
  id: string
  assemblyInfo?: { subassembly?: AssemblySubassembly }
}

export interface AssemblyTreeGroup<T extends TreeMesh = TreeMesh> {
  id: string
  name: string
  parentId?: string
  members: T[]
  groups: AssemblyTreeGroup<T>[]
}

export interface AssemblyTree<T extends TreeMesh = TreeMesh> {
  /** Components outside any subassembly. */
  direct: T[]
  /** Top-level subassemblies, each with nested subassemblies. */
  groups: AssemblyTreeGroup<T>[]
}

/**
 * Build the nested assembly tree from the subassembly links stored on meshes.
 * A group nests under `subassembly.parentId` when that group exists; a missing
 * or circular parent falls back to the top level so no group disappears.
 */
export function buildAssemblyTree<T extends TreeMesh>(meshes: T[]): AssemblyTree<T> {
  const groups = new Map<string, AssemblyTreeGroup<T>>()
  const order: string[] = []
  const direct: T[] = []
  for (const mesh of meshes) {
    const subassembly = mesh.assemblyInfo?.subassembly
    if (!subassembly) {
      direct.push(mesh)
      continue
    }
    let group = groups.get(subassembly.id)
    if (!group) {
      group = {
        id: subassembly.id,
        name: subassembly.name,
        parentId: subassembly.parentId,
        members: [],
        groups: [],
      }
      groups.set(subassembly.id, group)
      order.push(subassembly.id)
    }
    group.members.push(mesh)
  }
  const root: AssemblyTreeGroup<T>[] = []
  const attached = new Set<string>()
  const attach = (group: AssemblyTreeGroup<T>) => {
    if (attached.has(group.id)) return
    const parentId = group.parentId
    if (parentId && parentId !== group.id) {
      // Walk the parent chain: a cycle makes this group a top-level group.
      const seen = new Set<string>([group.id])
      let cursor: string | undefined = parentId
      let cycle = false
      while (cursor) {
        if (seen.has(cursor)) {
          cycle = true
          break
        }
        seen.add(cursor)
        cursor = groups.get(cursor)?.parentId
      }
      const parent = groups.get(parentId)
      if (!cycle && parent) {
        attach(parent)
        parent.groups.push(group)
        attached.add(group.id)
        return
      }
    }
    attached.add(group.id)
    root.push(group)
  }
  for (const id of order) {
    const group = groups.get(id)
    if (group) attach(group)
  }
  return { direct, groups: root }
}

/** Copy a subassembly with its parent set or cleared. */
export function withAssemblyParent(subassembly: AssemblySubassembly, parentId: string | null): AssemblySubassembly {
  const next = { ...subassembly }
  if (parentId) next.parentId = parentId
  else delete next.parentId
  return next
}

/** True when `candidateParent` is `groupId` or sits below it (a move would make a cycle). */
export function isDescendantGroup<T extends TreeMesh>(meshes: T[], groupId: string, candidateParent: string): boolean {
  const parentOf = new Map<string, string | undefined>()
  for (const mesh of meshes) {
    const subassembly = mesh.assemblyInfo?.subassembly
    if (subassembly && !parentOf.has(subassembly.id)) parentOf.set(subassembly.id, subassembly.parentId)
  }
  let cursor: string | undefined = candidateParent
  const seen = new Set<string>()
  while (cursor) {
    if (cursor === groupId) return true
    if (seen.has(cursor)) return false
    seen.add(cursor)
    cursor = parentOf.get(cursor)
  }
  return false
}
