import { Mesh, Raycaster, Vector3 } from 'three'
import { BOLT_HEAD_STYLES, GENERATED_DEFAULTS, GENERATED_PARAM_KEYS, buildGeneratedPart, type GeneratedPartKind } from '../../geometry/standardParts'
import { DRAWING_PARTS } from '../../geometry/drawingParts'
import { buildMountingPlate } from '../../geometry/operations'
import { COLOR_SWATCHES, MATERIALS, materialPreset } from '../../geometry/materials'
import { defaultPart, updatePartDimension } from '../../geometry/model'
import { applyMeshFeature } from '../../solid/features'
import { box, changed, check, featureOptions, volumeOf, type SelfTestCase } from '../kit'

const kinds = Object.keys(GENERATED_DEFAULTS) as GeneratedPartKind[]

/**
 * Parameters that only exist for one variant of a part: a helical gear angle
 * does nothing on a spur gear, and pulley teeth only matter for a timing pulley.
 * They are checked separately, with the variant that uses them switched on.
 */
const typeSpecific = new Set(['helixAngle', 'rackHeight', 'rim', 'teeth', 'pitch', 'grooves', 'crown', 'sides'])

/** Printed-box parameters that only change the lid; the body ignores them. */
const printedBoxPartParams: Record<string, string> = {
  length: 'body', width: 'body', height: 'body', wall: 'body', floor: 'body', cornerRadius: 'body',
  boxLobeExtra: 'body', boxLobeLength: 'body', boxLobeBlend: 'body', boxLobeEdgeHeight: 'body',
  boxLobeCrown: 'body', boxLobeBlendHeight: 'body',
  boxProbeWidth: 'body', boxProbeHeight: 'body', boxProbeInset: 'body', boxProbeZ: 'body',
  boxProbeLength: 'body', boxProbeBend: 'body',
  boxWireHole: 'body', boxWireHeight: 'body',
  boxPowerHole: 'body', boxPowerOffset: 'body', boxPowerHeight: 'body',
  boxScrewHole: 'body', boxScrewHeight: 'body',
  lidThickness: 'lid', lipHeight: 'lid', boxLipInset: 'lid', boxLipThickness: 'lid',
  boxClipWidth: 'lid', boxClipThickness: 'lid', boxClipDrop: 'lid', boxClipHole: 'lid',
  boxButtonHole: 'lid', boxButtonInset: 'lid',
}

/** Microphone parameters that belong to one of the other microphone parts. */
const microphonePartParams: Record<string, string> = {
  popDiameter: 'popFilter', popLength: 'popFilter', foamDiameter: 'popFilter',
  popSleeveWall: 'popFilter', popSlitWidth: 'popFilter', windowCorner: 'popFilter',
  slotCount: 'popFilter', slotWidth: 'popFilter', slotLength: 'popFilter',
  foamLength: 'foam', capsuleHeight: 'capsule',
  tripodLength: 'tripod', adapterDiameter: 'tripod', adapterBore: 'tripod', adapterSlitWidth: 'tripod',
  bossDiameter: 'tripod', bossLength: 'tripod',
  threadDiameter: 'tripod', threadDepth: 'tripod', threadPitch: 'tripod',
}

/** Canister cap parameters that only belong to the breakaway support ring. */
const capPartParams: Record<string, string> = {
  capSupportWall: 'support', capSupportSlots: 'support', capSupportSlotWidth: 'support',
}

/** Tripod parameters that belong to one of the other tripod parts. */
const tripodPartParams: Record<string, string> = {
  legCount: 'housing', housingDiameter: 'housing', housingLength: 'housing', housingWall: 'housing',
  housingFloor: 'housing', hubDiameter: 'housing', bodySlotWidth: 'housing', bodySlotBottom: 'housing',
  hingeLugDiameter: 'housing', hingePinDiameter: 'housing', hingeGap: 'housing',
  legLength: 'leg', legWidth: 'leg', legThickness: 'leg', legRibWidth: 'leg', legRibHeight: 'leg',
  footDiameter: 'foot', footSocketDiameter: 'foot', footSocketWidth: 'foot',
  pinDiameter: 'pin', pinLength: 'pin', pinTabWidth: 'pin', pinTabThickness: 'pin', pinTabLength: 'pin',
  pinBoreDiameter: 'pin', pinBoreBottom: 'pin', pinLockHole: 'pin', pinLockHeight: 'pin', pinPocketWidth: 'pin',
  headWidth: 'head', headDepth: 'head', headBlockHeight: 'head', headPlateThickness: 'head',
  headEarWidth: 'head', headEarGap: 'head', headHingeHeight: 'head', headScrewHole: 'head',
  mountThickness: 'screwMount', mountWallHeight: 'screwMount', mountWallRadius: 'screwMount',
  mountCenterHole: 'screwMount', mountScrewHole: 'screwMount',
  threadDiameter: 'screw', threadLength: 'screw', threadPitch: 'screw',
  knobDiameter: 'screw', knobThickness: 'screw', knobTeeth: 'screw', knobToothDepth: 'screw', boltCenterHole: 'screw',
}

const partCases: SelfTestCase[] = [
  {
    group: 'Standarta detaļas',
    name: 'Katrs detaļas veids uzbūvējas',
    run: () => {
      const broken: string[] = []
      for (const kind of kinds) {
        try {
          const geometry = buildGeneratedPart(kind)
          if (!(volumeOf(geometry) > 0.01)) broken.push(kind)
        } catch {
          broken.push(kind)
        }
      }
      return check(broken.length === 0, `${kinds.length} detaļu veidi uzbūvējās`, `neizdevās: ${broken.join(', ')}`)
    },
  },
  {
    group: 'Standarta detaļas',
    name: 'Katrs parametrs maina detaļu',
    run: () => {
      const dead: string[] = []
      let checked = 0
      for (const kind of kinds) {
        // Drawing parts are real CSG models; rebuilding every parameter of the
        // flywheel housing alone takes seconds. Their dimensional coverage is
        // in partCases/drawing tests, so the quick self-test samples the
        // lightweight generator families instead of freezing the window.
        if ((DRAWING_PARTS as readonly string[]).includes(kind)) continue
        const base = buildGeneratedPart(kind)
        for (const key of GENERATED_PARAM_KEYS[kind]) {
          if (typeSpecific.has(key)) continue
          const onLid = kind === 'printedBox' && printedBoxPartParams[key] === 'lid'
          const microphonePart = kind === 'printedMicrophone' ? (microphonePartParams[key] ?? 'body') : undefined
          const tripodPart = kind === 'printedTripod' ? (tripodPartParams[key] ?? 'housing') : undefined
          const capPart = kind === 'printedCap' ? (capPartParams[key] ?? 'body') : undefined
          const meta: Record<string, string> = onLid ? { part: 'lid' } : microphonePart ? { part: microphonePart } : tripodPart ? { part: tripodPart } : capPart ? { part: capPart } : {}
          const reference = onLid || (microphonePart && microphonePart !== 'body') || (tripodPart && tripodPart !== 'housing') || (capPart && capPart !== 'body')
            ? buildGeneratedPart(kind, {}, meta)
            : base
          const value = Number((GENERATED_DEFAULTS[kind] as Record<string, number>)[key])
          // A zero default needs an absolute bump; 0 × 1.25 would stay zero.
          // Hole count is snapped to 2 or 4, so 2 × 1.25 would remain 2.
          const params = { [key]: key === 'holeCount' ? (value < 4 ? 4 : 2) : value > 0.01 ? value * 1.25 : 10 }
          const edited = buildGeneratedPart(kind, params, meta)
          checked += 1
          if (!changed(reference, edited)) dead.push(`${kind}.${key}`)
        }
      }
      return check(dead.length === 0, `${checked} parametri maina ģeometriju`, `parametrs neietekmē detaļu: ${dead.slice(0, 10).join(', ')}`)
    },
  },
  {
    group: 'Standarta detaļas',
    name: 'Katra skrūves galviņa uzbūvējas un atšķiras',
    run: () => {
      const headBase = Number(GENERATED_DEFAULTS.bolt.length)
      const silhouettes = new Map<string, string>()
      const broken: string[] = []
      for (const style of BOLT_HEAD_STYLES) {
        try {
          const geometry = buildGeneratedPart('bolt', {}, { head: style })
          // Shoot a ray straight down 0.5 mm beside the axis. A driven head
          // answers from the bottom of its socket; a solid head from its crown.
          const mesh = new Mesh(geometry)
          mesh.updateMatrixWorld(true)
          const raycaster = new Raycaster(new Vector3(0.5, 200, 0), new Vector3(0, -1, 0))
          const hits = raycaster.intersectObject(mesh, false)
          const crown = hits.length ? hits[0].point.y : 0
          const driven = style === 'socket' || style === 'torx' || style === 'phillips' || style === 'slotted'
          if (driven && !(crown < headBase + 4)) broken.push(`${style}: nav iegremdējuma`)
          if (!driven && style !== 'none' && !(crown > headBase + 4.5)) broken.push(`${style}: virsma nav cieta`)
          silhouettes.set(style, `${geometry.getAttribute('position').count}/${crown.toFixed(2)}`)
        } catch {
          broken.push(`${style}: neuzbūvējās`)
        }
      }
      const distinct = new Set(silhouettes.values()).size
      return check(
        broken.length === 0 && distinct === BOLT_HEAD_STYLES.length,
        `${BOLT_HEAD_STYLES.length} galviņu veidi, visi atšķirīgi`,
        `problēmas: ${broken.join(', ') || `${distinct} atšķirīgas no ${BOLT_HEAD_STYLES.length}`}`,
      )
    },
  },
  {
    group: 'Standarta detaļas',
    name: 'Tipa parametri maina attiecīgo detaļas variantu',
    run: () => {
      const cases: Array<{ label: string; base: ReturnType<typeof buildGeneratedPart>; edited: ReturnType<typeof buildGeneratedPart> }> = [
        { label: 'gear.helixAngle', base: buildGeneratedPart('gear', { helixAngle: 10 }, { type: 'helical' }), edited: buildGeneratedPart('gear', { helixAngle: 30 }, { type: 'helical' }) },
        { label: 'gear.rackHeight', base: buildGeneratedPart('gear', { rackHeight: 8 }, { type: 'rack' }), edited: buildGeneratedPart('gear', { rackHeight: 20 }, { type: 'rack' }) },
        { label: 'pulley.teeth', base: buildGeneratedPart('pulley', { teeth: 20 }, { type: 'timing' }), edited: buildGeneratedPart('pulley', { teeth: 32 }, { type: 'timing' }) },
        { label: 'pulley.pitch', base: buildGeneratedPart('pulley', { pitch: 5 }, { type: 'timing' }), edited: buildGeneratedPart('pulley', { pitch: 8 }, { type: 'timing' }) },
        { label: 'pulley.grooves', base: buildGeneratedPart('pulley', { grooves: 1 }, { type: 'multi' }), edited: buildGeneratedPart('pulley', { grooves: 3 }, { type: 'multi' }) },
        { label: 'pulley.crown', base: buildGeneratedPart('pulley', { crown: 0.6 }, { type: 'flat' }), edited: buildGeneratedPart('pulley', { crown: 3 }, { type: 'flat' }) },
        { label: 'gear.rim (internal)', base: buildGeneratedPart('gear', { rim: 4 }, { type: 'internal' }), edited: buildGeneratedPart('gear', { rim: 12 }, { type: 'internal' }) },
      ]
      const dead = cases.filter((entry) => !changed(entry.base, entry.edited)).map((entry) => entry.label)
      return check(dead.length === 0, `${cases.length} tipa parametri darbojas`, `neietekmē variantu: ${dead.join(', ')}`)
    },
  },
  {
    group: 'Standarta detaļas',
    name: 'Malu noapaļojums no detaļas meta',
    run: () => {
      const plain = buildGeneratedPart('box')
      const rounded = buildGeneratedPart('box', {}, { edge: '6', edgeRound: '1' })
      const chamfered = buildGeneratedPart('box', {}, { edge: '6', edgeRound: '0' })
      check(changed(plain, rounded), 'noapaļojums maina kasti')
      check(changed(plain, chamfered), 'sķautne maina kasti')
      return check(changed(rounded, chamfered), 'noapaļojums un sķautne atšķiras')
    },
  },
  {
    group: 'Standarta detaļas',
    name: 'Parametriskā plāksne seko izmēriem',
    run: () => {
      const small = buildMountingPlate(defaultPart)
      const bigger = buildMountingPlate(updatePartDimension(defaultPart, 'width', defaultPart.width + 20))
      const boxA = small.children.length
      const boxB = bigger.children.length
      check(boxA > 0 && boxB > 0, `plāksne ar ${boxA} daļām uzbūvējās`)
      return check(boxA === boxB, 'platumu maiņa nemaina detaļu skaitu')
    },
  },
  {
    group: 'Izskats',
    name: 'Materiālu presetes',
    run: () => {
      const missing = MATERIALS.filter((material) => materialPreset(material.id).id !== material.id)
      check(MATERIALS.length >= 5, `${MATERIALS.length} materiāli`)
      const fallback = materialPreset('nepazīstams')
      return check(missing.length === 0 && !!fallback.id, 'visi materiāli atpazīstami, nezināms krīt uz noklusējumu', `trūkst: ${missing.map((m) => m.id).join(', ')}`)
    },
  },
  {
    group: 'Izskats',
    name: 'Krāsu palete',
    run: () => {
      const invalid = COLOR_SWATCHES.filter((swatch) => !/^#[0-9a-f]{6}$/i.test(typeof swatch === 'string' ? swatch : String(swatch)))
      return check(COLOR_SWATCHES.length >= 8 && invalid.length === 0, `${COLOR_SWATCHES.length} krāsas, visas derīgas`, `nederīgas: ${invalid.join(', ')}`)
    },
  },
  {
    group: 'Cietvielas',
    name: 'Visu veidu caurumi',
    run: () => {
      const results: string[] = []
      for (const holeType of ['simple', 'counterbore', 'countersink'] as const) {
        const result = applyMeshFeature(box(), 'hole', featureOptions({ size: 8, holeType, through: true }))
        check(!!result.geometry, `caurums ${holeType} izveidojās`)
        results.push(`${holeType}: ${volumeOf(result.geometry!).toFixed(0)} mm³`)
      }
      return results.join(' · ')
    },
  },
  {
    group: 'Cietvielas',
    name: 'Biezuma pievienošana (thicken)',
    run: () => {
      const base = box()
      const result = applyMeshFeature(base.clone(), 'thicken', featureOptions({ size: 2 }))
      check(!!result.geometry, 'biezums izveidojās')
      return check(volumeOf(result.geometry!) > volumeOf(base), `tilpums ${volumeOf(base).toFixed(0)} → ${volumeOf(result.geometry!).toFixed(0)} mm³`)
    },
  },
  {
    group: 'Cietvielas',
    name: 'Slīpums visai detaļai',
    run: () => {
      const result = applyMeshFeature(box(), 'draft', featureOptions({ draftFaces: ['all'], angle: 8 }))
      check(!!result.geometry, 'slīpums izveidojās')
      return check(volumeOf(result.geometry!) < volumeOf(box()), 'detaļa sašaurinājās uz augšu')
    },
  },
]

export default partCases
