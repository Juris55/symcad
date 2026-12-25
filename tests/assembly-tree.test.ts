import { describe, expect, it } from 'vitest'
import { buildAssemblyTree, isDescendantGroup, type TreeMesh } from '../src/renderer/features/assembly/tree'

const mesh = (id: string, subassembly?: { id: string; name: string; parentId?: string }): TreeMesh => ({
  id,
  assemblyInfo: subassembly ? { subassembly } : undefined,
})

describe('assembly tree', () => {
  it('groups direct components and top-level subassemblies', () => {
    const tree = buildAssemblyTree([
      mesh('a'),
      mesh('b', { id: 's1', name: 'Wheels' }),
      mesh('c', { id: 's1', name: 'Wheels' }),
      mesh('d', { id: 's2', name: 'Body' }),
    ])
    expect(tree.direct.map((entry) => entry.id)).toEqual(['a'])
    expect(tree.groups.map((group) => group.id)).toEqual(['s1', 's2'])
    expect(tree.groups[0].members.map((entry) => entry.id)).toEqual(['b', 'c'])
  })

  it('nests subassemblies under their parent and keeps order', () => {
    const tree = buildAssemblyTree([
      mesh('bolt', { id: 'fasteners', name: 'Fasteners', parentId: 'wheel' }),
      mesh('tyre', { id: 'wheel', name: 'Wheel assembly' }),
      mesh('frame', { id: 'chassis', name: 'Chassis' }),
    ])
    expect(tree.groups.map((group) => group.id)).toEqual(['wheel', 'chassis'])
    expect(tree.groups[0].groups.map((group) => group.id)).toEqual(['fasteners'])
    expect(tree.groups[0].groups[0].members.map((entry) => entry.id)).toEqual(['bolt'])
  })

  it('puts groups with a missing or circular parent at the top level', () => {
    const missing = buildAssemblyTree([mesh('x', { id: 'child', name: 'Child', parentId: 'ghost' })])
    expect(missing.groups.map((group) => group.id)).toEqual(['child'])
    const cycle = buildAssemblyTree([
      mesh('x', { id: 'one', name: 'One', parentId: 'two' }),
      mesh('y', { id: 'two', name: 'Two', parentId: 'one' }),
    ])
    expect(cycle.groups.map((group) => group.id).sort()).toEqual(['one', 'two'])
  })

  it('detects moves that would make a subassembly cycle', () => {
    const meshes = [
      mesh('bolt', { id: 'fasteners', name: 'Fasteners', parentId: 'wheel' }),
      mesh('tyre', { id: 'wheel', name: 'Wheel' }),
      mesh('frame', { id: 'chassis', name: 'Chassis' }),
    ]
    expect(isDescendantGroup(meshes, 'wheel', 'fasteners')).toBe(true)
    expect(isDescendantGroup(meshes, 'wheel', 'wheel')).toBe(true)
    expect(isDescendantGroup(meshes, 'fasteners', 'wheel')).toBe(false)
    expect(isDescendantGroup(meshes, 'chassis', 'fasteners')).toBe(false)
  })
})
