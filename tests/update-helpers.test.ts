import { describe, expect, it } from 'vitest'
import { pickUpdateAsset, updateFileName, versionNewer, type UpdateAsset } from '../src/shared/update'

const asset = (name: string): UpdateAsset => ({ name, url: `https://example.test/${name}` })

describe('versionNewer', () => {
  it('compares dotted versions numerically, not as text', () => {
    expect(versionNewer('0.13.70', '0.13.69')).toBe(true)
    expect(versionNewer('0.14.0', '0.13.99')).toBe(true)
    expect(versionNewer('0.13.70', '0.13.70')).toBe(false)
    expect(versionNewer('0.13.9', '0.13.70')).toBe(false)
  })

  it('accepts a leading v and a short version', () => {
    expect(versionNewer('v0.13.71', '0.13.70')).toBe(true)
    expect(versionNewer('1.0', '0.99.99')).toBe(true)
  })

  it('sorts a pre-release before its final release', () => {
    expect(versionNewer('0.14.0', '0.14.0-beta.2')).toBe(true)
    expect(versionNewer('0.14.0-beta.2', '0.14.0')).toBe(false)
    expect(versionNewer('0.14.0-beta.10', '0.14.0-beta.2')).toBe(true)
    expect(versionNewer('0.14.0-beta.2', '0.14.0-beta.10')).toBe(false)
    expect(versionNewer('0.14.0-beta.2', '0.14.0-beta.2')).toBe(false)
    expect(versionNewer('0.14.0-beta.2', '0.13.99')).toBe(true)
  })
})

describe('pickUpdateAsset', () => {
  const release = [
    asset('SymCad-0.13.70-portable-x64.exe'),
    asset('SymCad-0.13.70-win.zip'),
    asset('SymCad-0.13.70-x86_64.AppImage'),
    asset('SymCad-0.13.70-amd64.deb'),
    asset('SymCad-0.13.70-arm64.dmg'),
    asset('SymCad-0.13.70-x64.dmg'),
    asset('latest.json'),
  ]

  it('prefers the portable EXE on Windows x64', () => {
    expect(pickUpdateAsset(release, 'win32', 'x64')?.name).toBe('SymCad-0.13.70-portable-x64.exe')
  })

  it('takes the ZIP for an installed Windows copy, so the new version stays on disk', () => {
    expect(pickUpdateAsset(release, 'win32', 'x64', 'zip')?.name).toBe('SymCad-0.13.70-win.zip')
  })

  it('takes the portable EXE for a portable Windows copy', () => {
    expect(pickUpdateAsset(release, 'win32', 'x64', 'portable')?.name).toBe('SymCad-0.13.70-portable-x64.exe')
  })

  it('takes the setup EXE when the release has one', () => {
    const withSetup = [...release, asset('SymCad-0.13.70-setup-x64.exe')]
    expect(pickUpdateAsset(withSetup, 'win32', 'x64', 'setup')?.name).toBe('SymCad-0.13.70-setup-x64.exe')
    // An older build ignores the preference and still ranks setup first.
    expect(pickUpdateAsset(withSetup, 'win32', 'x64')?.name).toBe('SymCad-0.13.70-setup-x64.exe')
  })

  it('keeps the old order for older builds and other platforms', () => {
    expect(pickUpdateAsset(release, 'win32', 'x64', undefined)?.name).toBe('SymCad-0.13.70-portable-x64.exe')
    expect(pickUpdateAsset(release, 'darwin', 'arm64', 'zip')?.name).toBe('SymCad-0.13.70-arm64.dmg')
  })

  it('prefers the matching DMG on macOS', () => {
    expect(pickUpdateAsset(release, 'darwin', 'arm64')?.name).toBe('SymCad-0.13.70-arm64.dmg')
    expect(pickUpdateAsset(release, 'darwin', 'x64')?.name).toBe('SymCad-0.13.70-x64.dmg')
  })

  it('prefers the AppImage on Linux x64', () => {
    expect(pickUpdateAsset(release, 'linux', 'x64')?.name).toBe('SymCad-0.13.70-x86_64.AppImage')
  })

  it('ignores non-binary files and an empty list', () => {
    expect(pickUpdateAsset([asset('latest.json')], 'win32', 'x64')).toBeUndefined()
    expect(pickUpdateAsset([], 'linux', 'x64')).toBeUndefined()
    expect(pickUpdateAsset(undefined, 'linux', 'x64')).toBeUndefined()
  })
})

describe('updateFileName', () => {
  it('keeps the published name and strips unsafe characters', () => {
    expect(updateFileName(asset('SymCad-0.13.70-portable-x64.exe'))).toBe('SymCad-0.13.70-portable-x64.exe')
    expect(updateFileName(asset('../../evil:name?.exe'))).toBe('evil-name-.exe')
  })
})
