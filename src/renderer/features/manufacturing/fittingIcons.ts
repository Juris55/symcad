import type { FittingKind } from './furnitureFittings'

/**
 * A drawing of every fitting type, for the hardware list.
 *
 * A shop orders "Blum 71B3550", not "a hinge", and the person at the bench has
 * to see at a glance what a row is: a cup hinge, a mounting plate, a runner, a
 * cam, a shelf pin. Each type therefore has its own small line drawing, drawn
 * from the same 48 mm box so a column of rows reads as one table. A shop's own
 * model keeps its photograph instead, and a row without an article still gets
 * the drawing of its type, so no line in the list is left blank.
 */
const FRAME = (body: string): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">'
  + '<rect x="0.5" y="0.5" width="47" height="47" rx="5" fill="#f8fafc" stroke="#e2e8f0"/>'
  + '<g fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
  + body
  + '</g></svg>'

const cupHinge = (radius: number, arm: string, soft: boolean): string =>
  `<circle cx="17" cy="27" r="${radius}"/>`
  + arm
  + (soft ? '<path d="M30 13a7 7 0 0 1 0 10"/>' : '')

/** One drawing per fitting type, keyed by the catalogue's own kinds. */
const GLYPHS: Record<FittingKind, string> = {
  // Hinges: the cup in the door, the arm to the plate.
  hingeSoft: cupHinge(7, '<path d="M24 27h10"/><path d="M34 20v14"/>', true),
  hinge: cupHinge(7, '<path d="M24 27h10"/><path d="M34 20v14"/>', false),
  hingeMini: cupHinge(4.5, '<path d="M22 27h12"/><path d="M34 21v12"/>', false),
  hingeAngle: cupHinge(6, '<path d="M23 27l10-9"/><path d="M33 18v9"/>', false),
  hingePlate: '<rect x="12" y="18" width="24" height="12" rx="2"/><circle cx="18" cy="24" r="1.6"/><circle cx="24" cy="24" r="1.6"/><circle cx="30" cy="24" r="1.6"/>',
  // Runners: a rail under a box; the concealed one is a closed housing.
  runnerBall: '<rect x="6" y="22" width="36" height="6" rx="3"/><circle cx="14" cy="25" r="1.6"/><circle cx="24" cy="25" r="1.6"/><circle cx="34" cy="25" r="1.6"/><path d="M10 32h28"/>',
  runnerConcealed: '<rect x="6" y="18" width="36" height="12" rx="3"/><path d="M12 24h24"/><path d="M10 34h28"/>',
  drawerSystem: '<rect x="8" y="12" width="32" height="24" rx="2"/><path d="M8 22h32"/><path d="M20 17h8"/>',
  lift: '<path d="M12 34V18a4 4 0 0 1 4-4h14"/><path d="M30 10l6 6-6 6"/><circle cx="14" cy="36" r="2"/>',
  // Connectors.
  connectorCam: '<circle cx="22" cy="24" r="9"/><path d="M18 24h8"/><path d="M34 20v8"/>',
  connectorCamDowel: '<circle cx="18" cy="24" r="7"/><path d="M15 24h6"/><path d="M30 21l6 6"/><path d="M36 21l-6 6"/>',
  connectorRafix: '<circle cx="22" cy="24" r="9"/><path d="M17 19l10 10"/><path d="M27 19l-10 10"/>',
  connectorPlate: '<rect x="10" y="16" width="20" height="16" rx="2"/><path d="M30 24h8"/><path d="M34 20v8"/>',
  connectorCorner: '<path d="M10 12v24h24"/><path d="M16 18v12h12"/><circle cx="22" cy="24" r="1.6"/>',
  connectorScrew: '<path d="M14 16h20"/><path d="M24 16v18"/><path d="M22 32l2 4 2-4"/><path d="M20 22h8"/><path d="M20 27h8"/>',
  dowel: '<rect x="8" y="20" width="32" height="9" rx="4"/><path d="M14 20v9"/><path d="M20 20v9"/><path d="M26 20v9"/>',
  shelfPin: '<path d="M6 32h36"/><path d="M24 16v16"/><circle cx="24" cy="14" r="3"/>',
  // Handles: bar across, bow, knob, and the L profile in section.
  handleBar: '<path d="M10 20h28"/><path d="M16 20v10"/><path d="M32 20v10"/><circle cx="16" cy="32" r="1.6"/><circle cx="32" cy="32" r="1.6"/>',
  handleBow: '<path d="M12 26c0-8 24-8 24 0"/><path d="M12 26v8"/><path d="M36 26v8"/>',
  handleKnob: '<circle cx="24" cy="20" r="7"/><path d="M24 27v9"/><path d="M18 38h12"/>',
  handleProfile: '<path d="M12 14v20h24"/><path d="M12 26h18"/><path d="M30 26v8"/>',
  rail: '<path d="M8 24h32"/><circle cx="8" cy="24" r="2.5"/><circle cx="40" cy="24" r="2.5"/>',
  railHolder: '<path d="M16 12h16v24H16z"/><circle cx="24" cy="18" r="1.8"/><circle cx="19" cy="28" r="1.8"/><circle cx="29" cy="28" r="1.8"/>',
  leg: '<path d="M18 10h12v16l-2 12h-8l-2-12z"/><path d="M17 38h14"/>',
  plinthCorner: '<path d="M10 14v22h22"/><path d="M16 20h10v10"/><circle cx="21" cy="25" r="1.6"/>',
  wallBracket: '<path d="M14 12v26"/><path d="M14 18h18"/><path d="M32 18v10"/><circle cx="14" cy="38" r="1.8"/>',
  slidingTop: '<rect x="6" y="18" width="36" height="6" rx="2"/><path d="M18 24v8"/><path d="M30 24v8"/><path d="M14 32h20"/>',
  slidingBottom: '<circle cx="18" cy="30" r="5"/><circle cx="32" cy="30" r="5"/><path d="M8 20h32"/>',
  slidingGuide: '<path d="M6 20h36"/><path d="M6 26h36"/><path d="M12 20v6"/><path d="M36 20v6"/>',
}

/** The drawing of a fitting type; a plain box when the type is unknown. */
export function fittingGlyph(kind: FittingKind | undefined): string {
  return FRAME((kind && GLYPHS[kind]) || '<rect x="13" y="13" width="22" height="22" rx="3"/><path d="M13 24h22"/>')
}
