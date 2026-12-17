import { createElement } from 'react'
import { useAppStore, type IconColorMode, type IconThemeId } from '../store/useAppStore'
import type { LucideIcon } from 'lucide-react'
import type { IconCommandName, IconThemeAsset } from '../../shared/ipc'
import {
  Box, Circle, Crosshair, Cuboid, Eye, FilePlus2, FolderOpen, Grid2X2, Hand, Languages, Moon,
  Move3D, Rotate3D, Ruler, Save, Settings2, Sparkles, Sun, Trash2, Undo2, Redo2, ZoomIn, ZoomOut,
} from 'lucide-react'

// ---------------------------------------------------------------------------
// Bundled colorful icon pack ("SymCad Color") — raw SVG masters from the
// project-root `icon-themes/` folders (common, sketch, part, assembly, datum,
// layout). Fallback components are Lucide line icons ("SymCad Line").
// ---------------------------------------------------------------------------
import newIcon from '../../../icon-themes/common/new.svg?raw'
import openIcon from '../../../icon-themes/common/open.svg?raw'
import saveIcon from '../../../icon-themes/common/save.svg?raw'
import importIcon from '../../../icon-themes/common/import.svg?raw'
import exportIcon from '../../../icon-themes/common/export.svg?raw'
import printIcon from '../../../icon-themes/common/print.svg?raw'
import undoIcon from '../../../icon-themes/common/undo.svg?raw'
import redoIcon from '../../../icon-themes/common/redo.svg?raw'
import cutIcon from '../../../icon-themes/common/cut.svg?raw'
import copyIcon from '../../../icon-themes/common/copy.svg?raw'
import deleteIcon from '../../../icon-themes/common/delete.svg?raw'
import zoomInIcon from '../../../icon-themes/common/zoom_in.svg?raw'
import zoomOutIcon from '../../../icon-themes/common/zoom_out.svg?raw'
import visibilityIcon from '../../../icon-themes/common/visibility.svg?raw'
import panelLeftIcon from '../../../icon-themes/common/panel_left.svg?raw'
import panelRightIcon from '../../../icon-themes/common/panel_right.svg?raw'
import settingsIcon from '../../../icon-themes/common/settings.svg?raw'
import themeIcon from '../../../icon-themes/common/theme.svg?raw'
import templateIcon from '../../../icon-themes/common/template.svg?raw'
import playIcon from '../../../icon-themes/common/play.svg?raw'
import screenshotIcon from '../../../icon-themes/common/screenshot.svg?raw'
import measureCommonIcon from '../../../icon-themes/common/measure.svg?raw'
import gridIcon from '../../../icon-themes/common/grid.svg?raw'
import axesIcon from '../../../icon-themes/common/axes.svg?raw'
import homeIcon from '../../../icon-themes/common/home.svg?raw'
import folderIcon from '../../../icon-themes/common/folder.svg?raw'
import cubeIcon from '../../../icon-themes/common/cube.svg?raw'
import helpIcon from '../../../icon-themes/common/help.svg?raw'
import selectCommonIcon from '../../../icon-themes/common/select.svg?raw'
import exitIcon from '../../../icon-themes/common/exit.svg?raw'
import sketchIcon from '../../../icon-themes/sketch/rect.svg?raw'
import lineIcon from '../../../icon-themes/sketch/line.svg?raw'
import circleIcon from '../../../icon-themes/sketch/circle.svg?raw'
import circleCenterIcon from '../../../icon-themes/sketch/circle_center.svg?raw'
import circle3ptIcon from '../../../icon-themes/sketch/circle_3pt.svg?raw'
import arcIcon from '../../../icon-themes/sketch/arc.svg?raw'
import arcCenterIcon from '../../../icon-themes/sketch/arc_center.svg?raw'
import rectCenterIcon from '../../../icon-themes/sketch/rect_center.svg?raw'
import squareIcon from '../../../icon-themes/sketch/square.svg?raw'
import squareCenterIcon from '../../../icon-themes/sketch/square_center.svg?raw'
import polygonIcon from '../../../icon-themes/sketch/polygon.svg?raw'
import polygonCenterIcon from '../../../icon-themes/sketch/polygon_center.svg?raw'
import polylineIcon from '../../../icon-themes/sketch/polyline.svg?raw'
import pointIcon from '../../../icon-themes/sketch/point.svg?raw'
import slotIcon from '../../../icon-themes/sketch/slot.svg?raw'
import ellipseIcon from '../../../icon-themes/sketch/ellipse.svg?raw'
import splineIcon from '../../../icon-themes/sketch/spline.svg?raw'
import textIcon from '../../../icon-themes/sketch/text.svg?raw'
import gearIcon from '../../../icon-themes/sketch/gear.svg?raw'
import constructionIcon from '../../../icon-themes/sketch/construction.svg?raw'
import offsetIcon from '../../../icon-themes/sketch/offset.svg?raw'
import moveIcon from '../../../icon-themes/sketch/move.svg?raw'
import rotateIcon from '../../../icon-themes/sketch/rotate.svg?raw'
import trimIcon from '../../../icon-themes/sketch/trim.svg?raw'
import extendIcon from '../../../icon-themes/sketch/extend.svg?raw'
import breakIcon from '../../../icon-themes/sketch/break.svg?raw'
import filletAllIcon from '../../../icon-themes/sketch/fillet_all.svg?raw'
import dimLinearIcon from '../../../icon-themes/sketch/dim_linear.svg?raw'
import dimDiameterIcon from '../../../icon-themes/sketch/dim_diameter.svg?raw'
import dimRadiusIcon from '../../../icon-themes/sketch/dim_radius.svg?raw'
import dimAngleIcon from '../../../icon-themes/sketch/dim_angle.svg?raw'
import sketchArrayLinearIcon from '../../../icon-themes/sketch/array_linear.svg?raw'
import sketchArrayCircularIcon from '../../../icon-themes/sketch/array_circular.svg?raw'
import projectIcon from '../../../icon-themes/sketch/project.svg?raw'
import extrudeIcon from '../../../icon-themes/part/extrude.svg?raw'
import revolveIcon from '../../../icon-themes/part/revolve.svg?raw'
import sweepIcon from '../../../icon-themes/part/sweep.svg?raw'
import loftIcon from '../../../icon-themes/part/loft.svg?raw'
import boxIcon from '../../../icon-themes/part/box.svg?raw'
import cylinderIcon from '../../../icon-themes/part/cylinder.svg?raw'
import sphereIcon from '../../../icon-themes/part/sphere.svg?raw'
import coneIcon from '../../../icon-themes/part/cone.svg?raw'
import torusIcon from '../../../icon-themes/part/torus.svg?raw'
import prismIcon from '../../../icon-themes/part/prism.svg?raw'
import holeIcon from '../../../icon-themes/part/hole.svg?raw'
import threadIcon from '../../../icon-themes/part/thread.svg?raw'
import shellIcon from '../../../icon-themes/part/shell.svg?raw'
import thickenIcon from '../../../icon-themes/part/thicken.svg?raw'
import draftIcon from '../../../icon-themes/part/draft.svg?raw'
import filletIcon from '../../../icon-themes/part/fillet.svg?raw'
import chamferIcon from '../../../icon-themes/part/chamfer.svg?raw'
import mirrorIcon from '../../../icon-themes/part/mirror.svg?raw'
import booleanCutIcon from '../../../icon-themes/part/boolean_cut.svg?raw'
import booleanUnionIcon from '../../../icon-themes/part/boolean_union.svg?raw'
import booleanIntersectIcon from '../../../icon-themes/part/boolean_intersect.svg?raw'
import splitBodyIcon from '../../../icon-themes/part/split_body.svg?raw'
import trimSurfaceIcon from '../../../icon-themes/part/trim_surface.svg?raw'
import sectionIcon from '../../../icon-themes/part/section.svg?raw'
import aiIcon from '../../../icon-themes/part/ai.svg?raw'
import recogniseIcon from '../../../icon-themes/part/recognise.svg?raw'
import nutIcon from '../../../icon-themes/part/nut.svg?raw'
import screwIcon from '../../../icon-themes/part/screw.svg?raw'
import pulleyIcon from '../../../icon-themes/part/pulley.svg?raw'
import insertComponentIcon from '../../../icon-themes/assembly/insert_component.svg?raw'
import insertExistingIcon from '../../../icon-themes/assembly/insert_existing.svg?raw'
import jointIcon from '../../../icon-themes/assembly/joint.svg?raw'
import explodeIcon from '../../../icon-themes/assembly/explode.svg?raw'
import groundIcon from '../../../icon-themes/assembly/ground.svg?raw'
import interferenceIcon from '../../../icon-themes/assembly/interference.svg?raw'
import planeIcon from '../../../icon-themes/datum/plane.svg?raw'
import datumAxisIcon from '../../../icon-themes/datum/axis.svg?raw'
import datumPointIcon from '../../../icon-themes/datum/point.svg?raw'
import pickPlaneIcon from '../../../icon-themes/datum/sketch_pick_plane.svg?raw'
import viewCubeIcon from '../../../icon-themes/layout/view_cube.svg?raw'
import sheetIcon from '../../../icon-themes/layout/sheet.svg?raw'
import dxfIcon from '../../../icon-themes/layout/dxf.svg?raw'
import viewFrontIcon from '../../../icon-themes/layout/place_front.svg?raw'
import viewBackIcon from '../../../icon-themes/layout/place_back.svg?raw'
import viewLeftIcon from '../../../icon-themes/layout/place_left.svg?raw'
import viewRightIcon from '../../../icon-themes/layout/place_right.svg?raw'
import viewTopIcon from '../../../icon-themes/layout/place_top.svg?raw'
import viewBottomIcon from '../../../icon-themes/layout/place_bottom.svg?raw'
import viewIsoIcon from '../../../icon-themes/layout/place_iso.svg?raw'

export type CommandIconName = IconCommandName
export type IconRole = 'file' | 'sketch' | 'solid' | 'inspect' | 'view' | 'settings' | 'assembly' | 'ai'
export type FallbackIcon = LucideIcon
export interface IconThemeLike { id: string; label: string; icons: Partial<Record<CommandIconName, FallbackIcon>> }

type IconSource = Partial<Record<CommandIconName, string>>

const neutralize = (svg: string) => svg
  .replaceAll('#0b1e23', 'currentColor')
  .replaceAll('white', 'currentColor')
  .replaceAll('stroke="black"', 'stroke="currentColor"')
  .replaceAll('fill="black"', 'fill="currentColor"')

/** Colorful master artwork for the bundled "SymCad Color" icon theme. */
// One distinct colourful icon per ribbon button (generated SVG masters).
const uiIconModules = import.meta.glob('../../../icon-themes/ui/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
const uiIcons: IconSource = Object.fromEntries(
  Object.entries(uiIconModules).map(([file, markup]) => [file.split('/').pop()!.replace(/\.svg$/, ''), neutralize(markup)]),
)

const bundledColorIcons: IconSource = {
  new: neutralize(newIcon), open: neutralize(openIcon), save: neutralize(saveIcon),
  import: neutralize(importIcon), export: neutralize(exportIcon), print: neutralize(printIcon),
  undo: neutralize(undoIcon), redo: neutralize(redoIcon), cut: neutralize(cutIcon),
  copy: neutralize(copyIcon), delete: neutralize(deleteIcon), erase: neutralize(deleteIcon),
  zoomIn: neutralize(zoomInIcon), zoomOut: neutralize(zoomOutIcon),
  visibility: neutralize(visibilityIcon), panelLeft: neutralize(panelLeftIcon), panelRight: neutralize(panelRightIcon),
  settings: neutralize(settingsIcon), theme: neutralize(themeIcon), template: neutralize(templateIcon),
  play: neutralize(playIcon), screenshot: neutralize(screenshotIcon),   measure: neutralize(measureCommonIcon), measureSize: neutralize(measureCommonIcon),
  grid: neutralize(gridIcon), axes: neutralize(axesIcon), home: neutralize(homeIcon),
  folder: neutralize(folderIcon), cube: neutralize(cubeIcon), help: neutralize(helpIcon),
  select: neutralize(selectCommonIcon), exit: neutralize(exitIcon),
  sketch: sketchIcon,
  line: lineIcon, circle: circleIcon, circleCenter: circleCenterIcon, circle3pt: circle3ptIcon,
  arc: arcIcon, arcCenter: arcCenterIcon, rect: sketchIcon, rectCenter: rectCenterIcon,
  square: squareIcon, squareCenter: squareCenterIcon, polygon: polygonIcon, polygonCenter: polygonCenterIcon,
  polyline: polylineIcon, point: pointIcon, slot: slotIcon, ellipse: ellipseIcon, spline: splineIcon,
  text: textIcon, gear: gearIcon, construction: constructionIcon, offset: offsetIcon,
  move: moveIcon, rotate: rotateIcon,
  trim: trimIcon, extend: extendIcon, break: breakIcon,
  filletAll: filletAllIcon,
  dimLinear: dimLinearIcon, dimDiameter: dimDiameterIcon, dimRadius: dimRadiusIcon, dimAngle: dimAngleIcon,
  arrayLinear: sketchArrayLinearIcon, arrayCircular: sketchArrayCircularIcon, project: projectIcon,
  extrude: extrudeIcon, revolve: revolveIcon, sweep: sweepIcon, loft: loftIcon, box: boxIcon,
  cylinder: cylinderIcon, sphere: sphereIcon, cone: coneIcon, torus: torusIcon, prism: prismIcon,
  hole: holeIcon, thread: threadIcon, shell: shellIcon, thicken: thickenIcon, draft: draftIcon,
  fillet: filletIcon, chamfer: chamferIcon, mirror: mirrorIcon,
  booleanCut: booleanCutIcon, booleanUnion: booleanUnionIcon, booleanIntersect: booleanIntersectIcon,
  splitBody: splitBodyIcon, splitMeshParts: splitBodyIcon, trimSurface: trimSurfaceIcon, section: sectionIcon, ai: aiIcon, recognise: recogniseIcon,
  nut: nutIcon, screw: screwIcon, pulley: pulleyIcon,
  insertComponent: insertComponentIcon, insertExisting: insertExistingIcon, joint: jointIcon,
  explode: explodeIcon, ground: groundIcon, interference: interferenceIcon,
  plane: planeIcon, datumAxis: datumAxisIcon, datumPoint: datumPointIcon, pickPlane: pickPlaneIcon,
  viewCube: viewCubeIcon, sheet: sheetIcon, dxf: dxfIcon,
  viewFront: viewFrontIcon, viewBack: viewBackIcon, viewLeft: viewLeftIcon, viewRight: viewRightIcon,
  viewTop: viewTopIcon, viewBottom: viewBottomIcon, viewIso: viewIsoIcon,
  ...uiIcons,
}

const loadedThemeIcons = new Map<IconThemeId, IconSource>()
const loadedThemeLabels = new Map<string, string>()
const commandIconNames = new Set<CommandIconName>(Object.keys(bundledColorIcons) as CommandIconName[])
const allowedSvgTags = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g', 'title', 'tspan', 'defs', 'clipPath', 'mask', 'ellipse', 'text'])
const allowedSvgAttributes = new Set(['xmlns', 'viewBox', 'width', 'height', 'x', 'y', 'cx', 'cy', 'r', 'rx', 'ry', 'd', 'points', 'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'opacity', 'transform', 'id', 'version', 'preserveAspectRatio', 'font-size', 'font-family', 'text-anchor', 'dominant-baseline'])

export function registerIconThemeAssets(themes: IconThemeAsset[]) {
  for (const theme of themes) {
    const validIcons: IconSource = {}
    for (const [name, markup] of Object.entries(theme.icons)) {
      if (!commandIconNames.has(name as CommandIconName) || typeof markup !== 'string' || markup.length > 128 * 1024) continue
      const sanitized = sanitizeIconSvg(markup)
      if (sanitized) validIcons[name as CommandIconName] = sanitized
    }
    if (Object.keys(validIcons).length) {
      loadedThemeIcons.set(theme.id, validIcons)
      loadedThemeLabels.set(theme.id, theme.label)
    }
  }
}

function sanitizeIconSvg(svg: string): string | undefined {
  if (!/^\s*(?:<\?xml[^>]*>\s*)?<svg\b/i.test(svg) || /<!DOCTYPE|<!ENTITY/i.test(svg)) return undefined
  if (/<(?:script|foreignObject|iframe|object|embed|image|use|animate|set)\b|\bon[a-z]+\s*=|(?:href|src)\s*=|\bstyle\s*=|url\s*\(/i.test(svg)) return undefined
  const stripped = svg.replace(/<\/?([A-Za-z][\w:-]*)(?:\s+([^<>]*?))?\s*\/?>/g, (_tag, name: string, attributes: string | undefined) => {
    if (!allowedSvgTags.has(name)) return '\u0000'
    if (!attributes) return ''
    const invalid = attributes.replace(/([\w:-]+)\s*=\s*("[^"]*"|'[^']*')/g, (_attribute, attributeName: string) => allowedSvgAttributes.has(attributeName) ? '' : '\u0000')
    return invalid.trim() ? '\u0000' : ''
  })
  return stripped.includes('\u0000') || /[<>]/.test(stripped) ? undefined : svg
}

export function listLoadedIconThemes(): { id: string; label: string }[] {
  return [{ id: 'symcad', label: 'SymCad Color' }, ...[...loadedThemeLabels].map(([id, label]) => ({ id, label }))]
}

const roleProperties: Record<IconRole, string> = {
  file: '--icon-file', sketch: '--icon-sketch', solid: '--icon-solid', inspect: '--icon-inspect',
  view: '--icon-view', settings: '--icon-settings', assembly: '--icon-assembly', ai: '--icon-ai',
}
const fallbackColor = '#388ed6'
const neutralIconColors = new Set([
  '#000000', '#0b1e23', '#0b1521', '#0c1522', '#081221', '#34465b', '#0f222f', '#1b2430',
  '#ffffff', '#fafbf9', '#e2e8ef', '#d9d9d9', '#d1d1d1', '#b2b2b2', '#9aa7b5', '#9aa4b2', '#b6c1cf', '#d3dbe6',
  '#8798aa', '#8492a5', '#888a85', '#d3d7cf', '#babdb6', '#666666', '#59636f', '#505050',
  '#555753', '#2e3436', '#eeeeec', '#dde0dd', '#e6ecf4', '#e8eef7', '#eaf4ff', '#eeeeee',
])

export function iconColorFor(role: IconRole, mode: IconColorMode, color: string) {
  const safeColor = /^#[0-9a-f]{6}$/i.test(color) ? color : fallbackColor
  const property = mode === 'custom' ? '--icon-custom' : roleProperties[role]
  return typeof document === 'undefined' ? (mode === 'custom' ? safeColor : fallbackColor) : getComputedStyle(document.documentElement).getPropertyValue(property).trim() || safeColor
}

export function iconMarkup(name: CommandIconName, role: IconRole, mode: IconColorMode, color: string, themeId: IconThemeId) {
  const markup = themeId === 'symcad' ? bundledColorIcons[name] : loadedThemeIcons.get(themeId)?.[name]
  if (!markup) return undefined
  const accent = iconColorFor(role, mode, color)
  let coloredMarkup = markup
    .replaceAll('#18F2F2', accent)
    .replaceAll('#D9D9D9', 'currentColor')
    .replaceAll('#34465b', 'currentColor')
    .replaceAll('stroke="black"', 'stroke="currentColor"')
    .replaceAll('fill="black"', 'fill="currentColor"')
    .replaceAll('fill="white"', 'fill="currentColor"')
  if (mode === 'custom') {
    coloredMarkup = coloredMarkup.replace(/#[0-9a-f]{6}\b/gi, (value) => neutralIconColors.has(value.toLowerCase()) ? value : accent)
  }
  return coloredMarkup
}

export function CommandGlyph({ name, fallback: Fallback, role, size = 17 }: { name: CommandIconName; fallback: FallbackIcon; role: IconRole; size?: number }) {
  const enabled = useAppStore((state) => state.iconsEnabled)
  const theme = useAppStore((state) => state.iconTheme)
  const mode = useAppStore((state) => state.iconColorMode)
  const color = useAppStore((state) => state.iconColor)
  if (!enabled) return null
  const style = { width: size, height: size, flex: 'none' as const }
  const markup = theme === 'lucide' ? undefined : iconMarkup(name, role, mode, color, theme)
  if (markup) return createElement('span', { 'aria-hidden': true, className: 'command-glyph', style, dangerouslySetInnerHTML: { __html: markup } })
  return createElement(Fallback, { 'aria-hidden': true, size, strokeWidth: 1.7, style: { ...style, color: iconColorFor(role, mode, color) } })
}

/** Catalogue of Lucide fallbacks, used when the active theme has no artwork. */
export const defaultFallbacks: Partial<Record<CommandIconName, FallbackIcon>> = {
  new: FilePlus2, open: FolderOpen, save: Save, undo: Undo2, redo: Redo2,
  zoomIn: ZoomIn, zoomOut: ZoomOut, settings: Settings2, grid: Grid2X2, axes: Crosshair,
  measure: Ruler, view: Cuboid, cube: Cuboid, box: Box, extrude: Box, sketch: Circle, circle: Circle,
  move: Move3D, rotate: Rotate3D, mirror: Cuboid, booleanCut: Cuboid,
  viewIso: Cuboid, viewFront: Cuboid, viewTop: Cuboid,
  ai: (Sparkles as FallbackIcon), visibility: Eye, delete: (Trash2 as FallbackIcon),
  language: (Languages as FallbackIcon), light: (Sun as FallbackIcon), dark: (Moon as FallbackIcon), pan: (Hand as FallbackIcon),
}
