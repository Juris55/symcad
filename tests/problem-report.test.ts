import { describe, expect, it } from 'vitest'
import {
  buildMachineInfo,
  buildReportText,
  classifyDeliveryError,
  classifyDeliveryResponse,
  reportGroupUrl,
  reportStamp,
  safeReportFileName,
  SUPPORT_WHATSAPP_URL,
  type MachineInfoInput,
  type ProblemReportRequest,
} from '../src/shared/problemReport'

const machine: MachineInfoInput = {
  osType: 'Windows_NT',
  osRelease: '10.0.22631',
  osVersion: 'Windows 11 Pro',
  arch: 'x64',
  cpus: ['AMD Ryzen 7'],
  totalMemoryMb: 32768,
  freeMemoryMb: 16384,
  electron: '38.2.2',
  chrome: '140.0.0.0',
  node: '22.19.0',
  appVersion: '0.13.69',
  locale: 'lv',
  timezone: 'Europe/Riga',
  screen: '1920x1080 (scale 1)',
  gpu: 'gpu_compositing=enabled',
  hostname: 'WORKSTATION',
  userData: 'C:\\Users\\daimo\\AppData\\Roaming\\symcad',
  packaged: true,
}

const request: ProblemReportRequest = {
  fields: {
    happened: '  Apply did nothing.  ',
    expected: 'Round four edges by 4 mm.',
    steps: '1. Box\n2. Fillet\n3. Apply',
    contact: 'user@example.com',
  },
  attachments: { screenshots: true, lastFailure: true, project: false, machine: true },
  documentName: 'Bracket',
  appVersion: '0.13.69',
  language: 'lv',
}

describe('problem report', () => {
  it('uses a sortable, filesystem-safe folder stamp', () => {
    expect(reportStamp(new Date(2026, 10, 18, 14, 5, 3))).toBe('2026-11-18_14-05-03')
  })

  it('keeps project names safe and adds the extension once', () => {
    expect(safeReportFileName('My Part')).toBe('My Part.symcad')
    expect(safeReportFileName('a/b:c?.symcad')).toBe('a-b-c-.symcad')
    expect(safeReportFileName('   ')).toBe('project.symcad')
  })

  it('writes every answer and attachment choice into the report body', () => {
    const text = buildReportText({ request, stamp: '2026-11-18_14-05-03', files: ['window.png', 'report.txt'] })
    expect(text).toContain('2026-11-18_14-05-03')
    expect(text).toContain('Apply did nothing.')
    expect(text).toContain('Round four edges by 4 mm.')
    expect(text).toContain('3. Apply')
    expect(text).toContain('user@example.com')
    expect(text).toContain('Window screenshots: included')
    expect(text).toContain('Project document: not included')
    expect(text).toContain('- window.png')
    expect(text).toContain('SymCad 0.13.69')
    expect(text).toContain('Document: Bracket')
  })

  it('marks empty answers instead of leaving blank sections', () => {
    const text = buildReportText({
      request: { ...request, fields: { happened: 'x', expected: '', steps: '' }, attachments: { screenshots: false, lastFailure: false, project: false, machine: false } },
      stamp: 's',
      files: [],
    })
    expect(text).toContain('(not filled in)')
    expect(text).toContain('(none)')
  })

  it('treats HTTP 200 + success:false as NOT delivered', () => {
    const outcome = classifyDeliveryResponse(200, { success: 'false', message: "This form needs Activation. We've sent you an email containing an 'Activate Form' link." })
    expect(outcome.delivered).toBe(false)
    expect(outcome.delivery).toBe('activation')
  })

  it('accepts an explicit success:true answer from either form provider', () => {
    // FormSubmit answers with the string, other form services with a boolean.
    expect(classifyDeliveryResponse(200, { success: 'true' }).delivery).toBe('sent')
    expect(classifyDeliveryResponse(200, { success: true }).delivered).toBe(true)
    expect(classifyDeliveryResponse(200, { status: 'success' }).delivery).toBe('sent')
    // A refusal (including FormSubmit's truthy string "false") never counts.
    expect(classifyDeliveryResponse(200, { success: 'false' }).delivered).toBe(false)
    expect(classifyDeliveryResponse(200, { success: false }).delivered).toBe(false)
    expect(classifyDeliveryResponse(200, {}).delivery).toBe('rejected')
  })

  it('reports HTTP failures as not delivered', () => {
    const outcome = classifyDeliveryResponse(500, null)
    expect(outcome.delivered).toBe(false)
    expect(outcome.delivery).toBe('http')
    expect(outcome.detail).toBe('http-500')
  })

  it('separates an intercepted TLS certificate from a plain offline error', () => {
    const blocked = classifyDeliveryError(Object.assign(new TypeError('fetch failed'), { cause: { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' } }))
    expect(blocked.delivery).toBe('blocked')
    const offline = classifyDeliveryError(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }))
    expect(offline.delivery).toBe('offline')
    expect(classifyDeliveryError({ name: 'AbortError', message: 'The operation was aborted.' })).toEqual({ delivery: 'offline', detail: 'timeout' })
  })

  it('records the machine and assembly details', () => {
    const info = buildMachineInfo(machine)
    expect(info).toContain('Windows_NT 10.0.22631')
    expect(info).toContain('AMD Ryzen 7')
    expect(info).toContain('32768 MB total')
    expect(info).toContain('Electron: 38.2.2')
    expect(info).toContain('1920x1080')
    expect(info).toContain('SymCad version: 0.13.69')
  })

  it('keeps the report channel on a real WhatsApp group link', () => {
    expect(SUPPORT_WHATSAPP_URL).toMatch(/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/)
    expect(reportGroupUrl(undefined)).toBe(SUPPORT_WHATSAPP_URL)
    expect(reportGroupUrl('   ')).toBe(SUPPORT_WHATSAPP_URL)
    expect(reportGroupUrl('https://chat.whatsapp.com/AbCdEf123')).toBe('https://chat.whatsapp.com/AbCdEf123')
    expect(reportGroupUrl('https://wa.me/37120000000')).toBe('https://wa.me/37120000000')
    const fallback = 'https://chat.whatsapp.com/Fallback'
    expect(reportGroupUrl('https://example.com/group', fallback)).toBe(fallback)
    expect(reportGroupUrl('https://evilwhatsapp.com/group', fallback)).toBe(fallback)
    expect(reportGroupUrl('http://chat.whatsapp.com/Group', fallback)).toBe(fallback)
    expect(reportGroupUrl('javascript:alert(1)', fallback)).toBe(fallback)
  })
})
