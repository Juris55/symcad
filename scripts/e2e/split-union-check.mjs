// Real-app check: Boolean union three separate boxes into one mesh with three
// shells, then press "Split into parts" in the Mesh ribbon. All three shells
// must become separate editable parts without opening the cutting dialog.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'

const port = Number(process.argv[2] ?? 9490)
let failures = 0
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 800))
  if (!ok) failures += 1
}

const setNumber = (client, property, value) => client.evaluate(`(() => {
  const input = document.querySelector('[data-property=${JSON.stringify(property)}] input')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  input.focus()
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  input.blur()
  return true
})()`)

const selectMesh = (client, id) => client.evaluate(`(() => {
  const row = document.querySelector('[data-mesh-id=' + JSON.stringify(${JSON.stringify(id)}) + '] .tree-mesh-name')
  if (!row) return false
  row.click()
  return true
})()`)

const setName = (client, name) => client.evaluate(`(() => {
  const input = document.querySelector('.property-section .property-name-input')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  input.focus()
  setter.call(input, ${JSON.stringify(name)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  input.blur()
  return true
})()`)

const meshState = (client) => client.evaluate('window.symcadDebugState?.() ?? []')

/** The checks below use Latvian labels, so pin the interface language. */
const setLanguage = async (client, language = 'lv') => {
  await client.evaluate(`(() => {
    try {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
    } catch { /* a broken store is replaced on the next write */ }
    localStorage.setItem('symcad-language', ${JSON.stringify(language)})
    return true
  })()`)
  await client.evaluate('location.reload()')
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready after language switch')
  await waitFor(() => client.evaluate("Boolean(document.querySelector('.start-screen'))"), 'start screen after language switch')
}

/** Tabs carry data-tab, so the test does not depend on translated labels. */
const openTab = async (client, tab, command) => {
  const clicked = await client.evaluate(`(() => {
    const button = document.querySelector('[data-tab=${tab}]')
    if (!button) return false
    button.click()
    return true
  })()`)
  if (!clicked) throw new Error(`workspace tab ${tab} not found`)
  await waitFor(() => client.evaluate(`Boolean(document.querySelector('[data-tab=${tab}].selected') && document.querySelector('[data-command=${command}]'))`), `tab ${tab} ready`)
}

const createBox = async (client) => {
  const before = await client.evaluate("document.querySelectorAll('.tree-row.tree-mesh[data-mesh-id]').length")
  await openTab(client, 'solid', 'primitiveBox')
  const opened = await client.evaluate(`(() => {
    const button = document.querySelector('[data-command=primitiveBox]')
    if (!button) return false
    button.click()
    return true
  })()`)
  if (!opened) throw new Error('Box command not found')
  await waitFor(() => client.evaluate("Boolean(document.querySelector('.part-builder-modal'))"), 'part builder open')
  const created = await client.evaluate(`(() => {
    const button = document.querySelector('.part-builder-modal [data-command=pbCreate]')
    if (!button) return false
    button.click()
    return true
  })()`)
  if (!created) throw new Error('Create part button not found')
  await waitFor(() => client.evaluate("!document.querySelector('.part-builder-modal')"), 'part builder closed')
  await waitFor(() => client.evaluate(`document.querySelectorAll('.tree-row.tree-mesh[data-mesh-id]').length > ${before}`), 'new box in tree')
}

let client
let child
try {
  const app = await launch(port, `split-union-${Date.now()}`)
  client = app.client
  child = app.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await waitFor(() => client.evaluate("Boolean(document.querySelector('.start-screen'))"), 'start screen ready')
  await setLanguage(client, 'lv')
  check(await client.evaluate("Boolean(document.querySelector('.start-screen'))"), 'start screen is shown')
  await client.evaluate("document.querySelector('[data-action=back]')?.click()")
  await waitFor(() => client.evaluate("!document.querySelector('.start-screen')"), 'workspace shown')

  await createBox(client)
  const first = await client.evaluate('window.symcadDebugState?.()?.length ?? 0')
  check(first === 1, 'first box created', first)

  await createBox(client)
  const two = await client.evaluate('window.symcadDebugState?.() ?? []')
  check(two.length === 2, 'second box created', two.map((mesh) => mesh.name))
  const moved = await setNumber(client, 'position-x', 100)
  check(moved, 'second box moved 100 mm on X')
  const movedState = await waitFor(async () => {
    const rows = await client.evaluate('window.symcadDebugState?.() ?? []')
    return rows.length === 2 && Math.abs(rows[1].position[0] - 4) < 0.01 ? rows : false
  }, 'second box position applied', 5000).catch(() => false)
  check(Boolean(movedState), 'second box position is 100 mm', movedState?.map((mesh) => mesh.position))

  await createBox(client)
  const three = await client.evaluate('window.symcadDebugState?.() ?? []')
  check(three.length === 3, 'third box created', three.map((mesh) => mesh.name))
  const movedThird = await setNumber(client, 'position-x', 200)
  check(movedThird, 'third box moved 200 mm on X')
  const movedThirdState = await waitFor(async () => {
    const rows = await client.evaluate('window.symcadDebugState?.() ?? []')
    return rows.length === 3 && Math.abs(rows[2].position[0] - 8) < 0.01 ? rows : false
  }, 'third box position applied', 5000).catch(() => false)
  check(Boolean(movedThirdState), 'third box position is 200 mm', movedThirdState?.map((mesh) => mesh.position))

  const separated = await client.evaluate(`(() => {
    const rows = window.symcadDebugState?.() ?? []
    const boxes = rows.map((mesh) => {
      const min = mesh.min.map((value, index) => value * mesh.scale[index] + mesh.position[index])
      const max = mesh.min.map((value, index) => (value + mesh.size[index]) * mesh.scale[index] + mesh.position[index])
      return { name: mesh.name, min, max }
    }).sort((a, b) => a.min[0] - b.min[0])
    return { boxes, gaps: boxes.slice(1).map((box, index) => box.min[0] - boxes[index].max[0]) }
  })()`)
  check(separated.boxes.length === 3 && separated.gaps.every((gap) => gap > 0.1), 'three boxes are separate before union', separated)
  if (!(separated.boxes.length === 3 && separated.gaps.every((gap) => gap > 0.1))) throw new Error('boxes are not separate; stop before union')

  await openTab(client, 'solid', 'booleanUnion')
  check(await client.evaluate("Boolean(document.querySelector('[data-command=booleanUnion]'))"), 'Combine join button is present')
  await client.evaluate("document.querySelector('[data-command=booleanUnion]')?.click()")
  const united = await waitFor(
    async () => (await client.evaluate('window.symcadDebugState?.()?.length ?? 0')) === 1,
    'Boolean union finished',
    120000,
  ).catch(() => false)
  check(united, 'Boolean union leaves one mesh with three shells')
  const unionId = await client.evaluate('window.symcadDebugState?.()?.[0]?.id ?? null')
  const unionToast = await client.evaluate("[...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-1)[0] ?? ''")
  check(unionToast === 'Ģeometrija apvienota: Apvienot', 'union reports the exact success message', unionToast)
  const unionTree = await client.evaluate("[...document.querySelectorAll('.tree-row.tree-mesh[data-mesh-id]')].map((row) => row.dataset.meshId)")
  check(unionTree.length === 1 && unionTree[0] === unionId, 'union leaves one mesh row in the tree', unionTree)
  const unionShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-union-before.png'), Buffer.from(unionShot.data, 'base64'))

  await openTab(client, 'mesh', 'splitMeshParts')
  check(await client.evaluate("Boolean(document.querySelector('[data-command=splitMeshParts]'))"), 'Split into parts button is present')
  await client.evaluate("document.querySelector('[data-command=splitMeshParts]')?.click()")
  const split = await waitFor(
    async () => (await client.evaluate('window.symcadDebugState?.()?.length ?? 0')) === 3,
    'split finished',
    120000,
  ).catch(() => false)
  check(split, 'Split into parts creates three shells')
  await waitFor(() => client.evaluate("document.querySelectorAll('.tree-row.tree-mesh[data-mesh-id]').length === 3"), 'three tree rows')

  const result = await client.evaluate(`(() => {
    const rows = window.symcadDebugState?.() ?? []
    const parts = rows.map((mesh) => {
      const min = mesh.min.map((value, index) => value * mesh.scale[index] + mesh.position[index])
      const max = mesh.min.map((value, index) => (value + mesh.size[index]) * mesh.scale[index] + mesh.position[index])
      return { id: mesh.id, name: mesh.name, min, max, size: mesh.size, position: mesh.position, rotation: mesh.rotation, vertices: mesh.vertices }
    }).sort((a, b) => a.min[0] - b.min[0])
    return {
      names: parts.map((part) => part.name),
      parts,
      tree: [...document.querySelectorAll('.tree-row.tree-mesh[data-mesh-id]')].map((row) => ({
        id: row.dataset.meshId ?? '',
        name: row.querySelector('.tree-mesh-name')?.innerText.trim() ?? '',
      })),
      gaps: parts.slice(1).map((part, index) => part.min[0] - parts[index].max[0]),
      dialog: Boolean(document.querySelector('[data-split-apply]')),
      toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-1)[0] ?? '',
    }
  })()`)
  check(result.names.length === 3, 'split returns three parts', result.names)
  check(!result.dialog, 'cut dialog did not open for separate shells')
  check(result.gaps.length === 2 && result.gaps.every((gap) => gap > 0.1), 'the three result parts are separate', result)
  check(result.toast === 'Modelis sadalīts 3 daļās', 'split reports the exact success message', result.toast)
  check(result.tree.length === 3, 'tree has exactly three mesh rows', result.tree)
  const treeIds = result.tree.map((row) => row.id).sort()
  const partIds = result.parts.map((part) => part.id).sort()
  check(treeIds.length === 3 && treeIds.every((id, index) => id === partIds[index]), 'tree rows match the three new parts', result.tree)
  check(result.tree.every((row) => result.parts.some((part) => part.id === row.id && part.name === row.name)), 'tree row names match the parts', result.tree)
  check(!result.tree.some((row) => row.id === unionId), 'original union mesh is gone from the tree', result.tree)
  check(result.parts.every((part) => part.vertices >= 3), 'all parts have vertex geometry', result.parts.map((part) => part.vertices))
  check(result.parts.every((part) => Array.isArray(part.size) && part.size.every((value) => Number.isFinite(value) && value > 0)), 'all parts have a non-zero size', result.parts.map((part) => part.size))
  check(new Set(result.parts.map((part) => part.id)).size === 3, 'all parts have separate ids', result.parts.map((part) => part.id))
  check(!result.parts.some((part) => part.id === unionId), 'the union mesh is replaced by the three parts', unionId)

  const parts = result.parts
  const axes = ['x', 'y', 'z']
  const editedNames = ['Test part A', 'Test part B', 'Test part C']

  // Each part must be selectable and movable on its own. The other two parts
  // must keep their positions.
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index]
    const axis = axes[index]
    const axisIndex = index
    const selected = await selectMesh(client, part.id)
    const panel = await waitFor(async () => {
      const shown = await client.evaluate(`(() => ({
        chosen: document.querySelectorAll('.tree-mesh.chosen').length,
        card: document.querySelector('.object-card strong')?.innerText ?? '',
        name: document.querySelector('.property-section .property-name-input')?.value ?? '',
      }))()`)
      return shown.chosen === 1 && shown.card === part.name ? shown : false
    }, `part ${index + 1} selected`, 5000).catch(() => false)
    check(selected && Boolean(panel), `part ${index + 1} can be selected`, panel)

    const before = await meshState(client)
    const beforeById = new Map(before.map((row) => [row.id, row.position]))
    const value = await client.evaluate(`Number(document.querySelector('[data-property=position-${axis}] input')?.value ?? 0)`)
    const movedPart = await setNumber(client, `position-${axis}`, value + 10)
    const state = await waitFor(async () => {
      const rows = await meshState(client)
      const target = rows.find((row) => row.id === part.id)
      const start = beforeById.get(part.id)
      if (!target || !start) return false
      const movedEnough = Math.abs(target.position[axisIndex] - start[axisIndex]) > 0.01
      const othersStill = rows.filter((row) => row.id !== part.id).every((row) => {
        const otherStart = beforeById.get(row.id)
        return otherStart && row.position.every((position, otherAxis) => Math.abs(position - otherStart[otherAxis]) < 0.001)
      })
      return movedEnough && othersStill ? rows : false
    }, `part ${index + 1} moved on ${axis.toUpperCase()}`, 5000).catch(() => false)
    check(movedPart && Boolean(state), `part ${index + 1} moves on ${axis.toUpperCase()}`, state)
    const afterPanel = await client.evaluate(`(() => ({
      chosen: document.querySelectorAll('.tree-mesh.chosen').length,
      card: document.querySelector('.object-card strong')?.innerText ?? '',
    }))()`)
    check(
      Boolean(state) && afterPanel.chosen === 1 && afterPanel.card === part.name,
      `part ${index + 1} stays selected after moving`,
      afterPanel,
    )
  }

  // Rename all three parts. The other names must not change.
  const expectedNames = new Map(parts.map((part) => [part.id, part.name]))
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index]
    const newName = editedNames[index]
    await selectMesh(client, part.id)
    await waitFor(() => client.evaluate("document.querySelector('.object-card strong')?.innerText === " + JSON.stringify(part.name)), `part ${index + 1} reselected`, 5000)
    const renamed = await setName(client, newName)
    expectedNames.set(part.id, newName)
    const state = await waitFor(async () => {
      const rows = await meshState(client)
      return rows.length === 3 && rows.every((row) => row.name === expectedNames.get(row.id)) ? rows : false
    }, `part ${index + 1} renamed`, 5000).catch(() => false)
    check(renamed && Boolean(state), `part ${index + 1} can be renamed`, state?.find((row) => row.id === part.id)?.name)
    check(Boolean(state), `other part names stay unchanged after renaming part ${index + 1}`, state?.map((row) => row.name))
  }

  await selectMesh(client, parts[0].id)
  await waitFor(() => client.evaluate("document.querySelector('.object-card strong')?.innerText === " + JSON.stringify(editedNames[0])), 'first part selected for rotation', 5000)
  const rotA = await client.evaluate("Number(document.querySelector('[data-property=rotation-y] input')?.value ?? 0)")
  const rotatedA = await setNumber(client, 'rotation-y', rotA + 15)
  const stateRotA = await waitFor(async () => {
    const rows = await meshState(client)
    const a = rows.find((row) => row.id === parts[0].id)
    const others = rows.filter((row) => row.id !== parts[0].id)
    return a
      && Math.abs(a.rotation[1] - (parts[0].rotation[1] + 15)) < 0.01
      && others.every((row) => {
        const original = parts.find((part) => part.id === row.id)
        return original && Math.abs(row.rotation[1] - original.rotation[1]) < 0.01
      })
      ? rows
      : false
  }, 'first part rotated', 5000).catch(() => false)
  check(rotatedA && Boolean(stateRotA), 'first part can be rotated', stateRotA?.find((row) => row.id === parts[0].id)?.rotation)
  check(Boolean(stateRotA), 'other part rotations stay unchanged', stateRotA?.filter((row) => row.id !== parts[0].id).map((row) => row.rotation))

  const treeRows = await client.evaluate("[...document.querySelectorAll('.tree-row.tree-mesh[data-mesh-id]')].map((row) => ({ id: row.dataset.meshId, name: row.querySelector('.tree-mesh-name')?.innerText.trim() ?? '' }))")
  check(treeRows.length === 3 && editedNames.every((name) => treeRows.some((row) => row.name === name)), 'tree shows all three edited parts', treeRows)
  check(treeRows.every((row) => parts.some((part) => part.id === row.id)), 'tree still has only the three split parts', treeRows)

  const afterShot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'split-union-after.png'), Buffer.from(afterShot.data, 'base64'))
} catch (error) {
  log('CHECK FAILED', String(error?.stack ?? error).slice(0, 2000))
  failures += 1
} finally {
  try { await client?.evaluate('window.close()') } catch { /* ignore */ }
  if (child) await exitChild(child, 6000)
  killApp(port)
  log(failures ? `${failures} FAILED` : 'ALL PASS')
  process.exit(failures ? 1 : 0)
}
