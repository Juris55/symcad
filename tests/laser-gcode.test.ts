import { describe, expect, it } from 'vitest'
import { parseLaserGcode } from '../src/renderer/features/manufacturing/laserGcode'

const options = { material: 'steel', thickness: 2, powerScale: 1000 as const, kerf: 0.2 }

describe('laser G-code reader', () => {
  it('reads a small cut program with beam control', () => {
    const program = parseLaserGcode([
      '; test',
      'G21 G90',
      'G0 X0 Y0',
      'M4 S500',
      'G1 X10 Y0 F1000',
      'G1 X10 Y10',
      'M5',
      'G0 X0 Y0',
    ].join('\n'), options)
    expect(program).not.toBeNull()
    expect(program!.job.ops).toHaveLength(1)
    expect(program!.job.ops[0].points).toEqual([[0, 0], [10, 0], [10, 10]])
    expect(program!.job.ops[0].powerPct).toBeCloseTo(50, 5)
    expect(program!.job.ops[0].speed).toBe(1000)
    expect(program!.job.stats.cutLength).toBeCloseTo(20, 3)
    expect(program!.motions).toBe(3)
  })

  it('reads relative moves and inch units', () => {
    const program = parseLaserGcode('G20 G91\nM3 S1000\nG1 X1 Y0 F10\nG1 X0 Y1', options)
    expect(program!.job.ops[0].points[1][0]).toBeCloseTo(25.4, 3)
    expect(program!.job.ops[0].points[2][1]).toBeCloseTo(25.4, 3)
    expect(program!.job.ops[0].speed).toBeCloseTo(254, 3)
  })

  it('linearises an arc into a cut path', () => {
    const program = parseLaserGcode('G21 G90\nM4 S1000\nG0 X0 Y0\nG2 X10 Y0 I5 J0 F500', options)
    const points = program!.job.ops[0].points
    expect(points.length).toBeGreaterThan(10)
    expect(Math.hypot(points[points.length - 1][0] - 10, points[points.length - 1][1])).toBeLessThan(0.01)
    // The half circle has length pi * 5.
    expect(program!.job.stats.cutLength).toBeGreaterThan(14)
    expect(program!.job.stats.cutLength).toBeLessThan(17)
  })

  it('rejects a file without laser motion', () => {
    expect(parseLaserGcode('G21\nG0 X10 Y10\nM5', options)).toBeNull()
  })

  it('splits a path when the laser is switched off', () => {
    const program = parseLaserGcode('M4 S500\nG1 X10 Y0\nM5\nG0 X10 Y10\nM4 S500\nG1 X20 Y10', options)
    expect(program!.job.ops).toHaveLength(2)
  })
})
