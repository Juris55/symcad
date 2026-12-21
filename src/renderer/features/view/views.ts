/** Saved camera views (SolidCraft's named views) and current-camera bridge. */

export type Vec3 = [number, number, number]

export interface CameraPose {
  position: Vec3
  target: Vec3
}

export interface NamedView {
  id: string
  name: string
  pose: CameraPose
}

let currentPose: CameraPose = { position: [7, 5.4, 8], target: [0, 0.4, 0] }
let sequence = 0

/** Called by the viewport camera tracker every few frames. */
export function setCurrentCameraPose(pose: CameraPose): void {
  currentPose = { position: [...pose.position] as Vec3, target: [...pose.target] as Vec3 }
}

export function getCurrentCameraPose(): CameraPose {
  return { position: [...currentPose.position] as Vec3, target: [...currentPose.target] as Vec3 }
}

export function newNamedView(name: string, pose: CameraPose): NamedView {
  sequence += 1
  return {
    id: `view-${Date.now().toString(36)}-${sequence}`,
    name: name.trim() || `View ${sequence}`,
    pose: { position: [...pose.position] as Vec3, target: [...pose.target] as Vec3 },
  }
}

const isVec3 = (value: unknown): value is Vec3 =>
  Array.isArray(value) && value.length === 3 && value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))

export function sanitizeNamedViews(input: unknown): NamedView[] | undefined {
  if (!Array.isArray(input)) return undefined
  const views: NamedView[] = []
  const seen = new Set<string>()
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') continue
    const raw = entry as Partial<NamedView>
    if (typeof raw.id !== 'string' || typeof raw.name !== 'string' || !raw.pose) continue
    if (!isVec3(raw.pose.position) || !isVec3(raw.pose.target)) continue
    const id = raw.id.slice(0, 80)
    if (seen.has(id)) continue
    seen.add(id)
    views.push({
      id,
      name: raw.name.slice(0, 60),
      pose: { position: [...raw.pose.position] as Vec3, target: [...raw.pose.target] as Vec3 },
    })
  }
  return views.length ? views : undefined
}
