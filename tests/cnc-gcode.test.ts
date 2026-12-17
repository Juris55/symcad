import { describe, expect, it } from 'vitest'
import { nestContourJob, parseCncGcode } from '../src/renderer/features/manufacturing/cncGcode'
import { toGcode } from '../src/renderer/features/manufacturing/cam'

describe('CNC G-code reader', () => {
  it('reads a milling program with spindle, plunge and contour', () => {
    const program = parseCncGcode([
      'G21 G90',
      'G0 Z5',
      'M3 S12000',
      'G0 X0 Y0',
      'G1 Z-1.5 F600',
      'G1 X50 Y0',
      'G1 X50 Y40',
      'G1 X0 Y40',
      'G1 X0 Y0',
      'G0 Z5',
      'M5',
    ].join('\n'), { toolId: 'd6', materialId: 'aluminum' })
    expect(program).not.toBeNull()
    expect(program!.job.ops).toHaveLength(1)
    expect(program!.job.rpm).toBe(12000)
    expect(program!.job.feed).toBe(600)
    expect(program!.job.stats.cutLength).toBeGreaterThan(185)
    expect(program!.job.stats.cutLength).toBeLessThan(190)
    expect(program!.job.stock.bottom).toBe(-1.5)
  })

  it('reads relative moves and inch units', () => {
    const program = parseCncGcode('G20 G91\nM3 S10000\nG1 Z-0.1 F10\nG1 X1 Y0\nG1 X0 Y1', {})
    expect(program!.job.ops[0].moves[1].x).toBeCloseTo(25.4, 3)
    expect(program!.job.ops[0].moves[2].y).toBeCloseTo(25.4, 3)
    expect(program!.job.feed).toBeCloseTo(254, 3)
  })

  it('linearises an arc', () => {
    const program = parseCncGcode('G21 G90\nM3 S10000\nG1 Z-2 F500\nG0 X0 Y0\nG2 X10 Y0 I5 J0', {})
    const moves = program!.job.ops[0].moves
    expect(moves.length).toBeGreaterThan(10)
    expect(Math.hypot(moves[moves.length - 1].x - 10, moves[moves.length - 1].y)).toBeLessThan(0.01)
  })

  it('rejects a file without motion', () => {
    expect(parseCncGcode('G21 G90\nM5\nM30', {})).toBeNull()
  })

  it('builds a nest contour program with Z passes', () => {
    const job = nestContourJob(
      [{ x: 10, y: 10, width: 100, depth: 50, name: 'plate' }],
      { id: 'sheet', width: 300, depth: 200, material: 'steel', thickness: 3 },
      { toolId: 'd6', materialId: 'steel', post: 'grbl', stepdown: 1 },
    )
    expect(job.ops).toHaveLength(1)
    expect(job.stock.bottom).toBe(-3)
    expect(job.ops[0].moves.some((move) => move.z === -1)).toBe(true)
    expect(job.ops[0].moves.some((move) => move.z === -3)).toBe(true)
    const gcode = toGcode(job, 'grbl', 'nesting')
    expect(gcode.text).toContain('G1')
    expect(gcode.text).toContain('Z-3.000')
  })
})
