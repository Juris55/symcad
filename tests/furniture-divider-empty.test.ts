import { expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'

it('an explicit empty divider layout removes the middle side', () => {
  const automatic = buildFurnitureProject('wardrobe', {})
  expect(automatic.parts.filter((part) => part.role === 'divider')).toHaveLength(1)
  const removed = buildFurnitureProject('wardrobe', { dividerLayout: [] })
  expect(removed.parts.filter((part) => part.role === 'divider')).toHaveLength(0)
})
