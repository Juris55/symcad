import { applyDimension, entityFieldValue, entityFields, measureDimension, setEntityField } from '../../sketch/edit'
import { entityBounds, pickEntity } from '../../sketch/geometry'
import type { SketchDimension, SketchEntity } from '../../sketch/types'
import { check, near, type SelfTestCase } from '../kit'

const entities: Record<string, SketchEntity> = {
  line: { id: 'e-line', kind: 'line', a: { x: -20, y: 0 }, b: { x: 20, y: 0 } },
  polyline: { id: 'e-poly', kind: 'polyline', points: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 20 }], closed: false },
  circle: { id: 'e-circle', kind: 'circle', center: { x: 0, y: 0 }, radius: 10 },
  arc: { id: 'e-arc', kind: 'arc', center: { x: 0, y: 0 }, radius: 12, startAngle: 0, endAngle: 90 },
  ellipse: { id: 'e-ellipse', kind: 'ellipse', center: { x: 0, y: 0 }, rx: 15, ry: 8, rotation: 0 },
  spline: { id: 'e-spline', kind: 'spline', points: [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }], closed: false },
  point: { id: 'e-point', kind: 'point', at: { x: 5, y: 5 } },
  text: { id: 'e-text', kind: 'text', at: { x: 0, y: 0 }, text: 'SymCad', height: 6 },
}

const sketchCases: SelfTestCase[] = [
  {
    group: 'Skice',
    name: 'Katram elementam ir rediģējami lauki',
    run: () => {
      const broken = Object.entries(entities).filter(([, entity]) => entityFields(entity).length === 0).map(([kind]) => kind)
      return check(broken.length === 0, `${Object.keys(entities).length} elementu veidi ar laukiem`, `bez laukiem: ${broken.join(', ')}`)
    },
  },
  {
    group: 'Skice',
    name: 'Katrs rediģējamais lauks maina elementu',
    run: () => {
      const dead: string[] = []
      for (const [kind, entity] of Object.entries(entities)) {
        for (const field of entityFields(entity)) {
          const before = entityFieldValue(entity, field)
          const target = field === 'angle' ? before + 15 : Math.max(1, before) * 1.3 + 1
          const updated = setEntityField(entity, field, target)
          if (!updated) { dead.push(`${kind}.${field} (noraidīts)`); continue }
          const after = entityFieldValue(updated, field)
          const expected = field === 'length' || field === 'x' || field === 'y' ? Math.abs(target) : target
          if (!near(after, expected, 0.5)) dead.push(`${kind}.${field}: ${before.toFixed(1)} → ${after.toFixed(1)} (gaidīts ${expected.toFixed(1)})`)
        }
      }
      return check(dead.length === 0, `${Object.keys(entities).length} elementu lauki mainās`, `neietekmē: ${dead.slice(0, 6).join('; ')}`)
    },
  },
  {
    group: 'Skice',
    name: 'Negatīvs/nenozīmīgs izmērs tiek noraidīts',
    run: () => {
      const line = entities.line
      const tiny = setEntityField(line, 'length', 0)
      const nan = setEntityField(line, 'length', Number.NaN)
      return check(tiny === null && nan === null, '0 un NaN garums netiek pieņemts', 'nederīga vērtība tika pieņemta')
    },
  },
  {
    group: 'Skice',
    name: 'Lineārais izmērs pārbūvē līniju',
    run: () => {
      const dimension: SketchDimension = {
        id: 'd-linear', kind: 'linear', value: 40,
        points: [{ x: -20, y: 0 }, { x: 20, y: 0 }],
        refs: [{ entity: 'e-line', anchor: 'a' }, { entity: 'e-line', anchor: 'b' }],
      }
      const result = applyDimension([entities.line], dimension, 60)
      const line = result.entities[0]
      if (line.kind !== 'line') throw new Error('līnija pārvērtās citā elementā')
      const length = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y)
      return check(near(length, 60, 0.5), `garums kļuva ${length.toFixed(1)} mm`)
    },
  },
  {
    group: 'Skice',
    name: 'Diametra izmērs pārbūvē apli',
    run: () => {
      const dimension: SketchDimension = {
        id: 'd-dia', kind: 'diameter', value: 20, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
        refs: [{ entity: 'e-circle', anchor: 'center' }],
      }
      const result = applyDimension([entities.circle], dimension, 50)
      const circle = result.entities[0]
      if (circle.kind !== 'circle') throw new Error('aplis pārvērtās citā elementā')
      return check(near(circle.radius, 25, 0.01), `rādiuss kļuva ${circle.radius} mm`)
    },
  },
  {
    group: 'Skice',
    name: 'Leņķa izmērs maina virzienu',
    run: () => {
      const dimension: SketchDimension = {
        id: 'd-angle', kind: 'angle', value: 0,
        points: [{ x: 0, y: 0 }, { x: 20, y: 0 }],
        refs: [{ entity: 'e-line', anchor: 'a' }, { entity: 'e-line', anchor: 'b' }],
      }
      const result = applyDimension([entities.line], dimension, 45)
      const line = result.entities[0]
      if (line.kind !== 'line') throw new Error('līnija pārvērtās citā elementā')
      const angle = (Math.atan2(line.b.y - line.a.y, line.b.x - line.a.x) * 180) / Math.PI
      return check(near(angle, 45, 1), `leņķis kļuva ${angle.toFixed(1)}°`)
    },
  },
  {
    group: 'Skice',
    name: 'Izmēra mērīšana no ģeometrijas',
    run: () => {
      const dimension: SketchDimension = {
        id: 'd-measure', kind: 'linear', value: 0,
        points: [{ x: 0, y: 0 }, { x: 0, y: 0 }],
        refs: [{ entity: 'e-line', anchor: 'a' }, { entity: 'e-line', anchor: 'b' }],
      }
      const measured = measureDimension(dimension, [entities.line])
      return check(near(measured.value, 40, 0.5), `izmērēts ${measured.value.toFixed(2)} mm`)
    },
  },
  {
    group: 'Skice',
    name: 'Teksta uzrakstu var atzīmēt pa visu uzrakstu',
    run: () => {
      // Before, only a spot near the insertion point picked the note, so the
      // colour buttons and Delete never appeared for the text that was drawn.
      const note = entities.text
      const box = entityBounds(note)
      const middle = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
      const farRight = { x: box.maxX - 0.5, y: box.minY + 0.5 }
      const inside = pickEntity(middle, [note], 1.5)
      const edge = pickEntity(farRight, [note], 1.5)
      const outside = pickEntity({ x: box.maxX + 40, y: box.minY - 40 }, [note], 1.5)
      const wide = box.maxX - box.minX
      return check(
        inside?.entity.id === note.id && edge?.entity.id === note.id && outside === null,
        `uzraksts ${wide.toFixed(1)} mm plats, klikšķis vidū un malā to atzīmē`,
        'uzrakstu var atzīmēt tikai pie ievades punkta',
      )
    },
  },
]

export default sketchCases
