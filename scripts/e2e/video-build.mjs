import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, linkSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { root } from './lib.mjs'

/** Turn the captured frames and cue list into a subtitled MP4, with voice if the cues have audio. */
const outDir = process.argv[3] ? join(root, process.argv[3]) : join(root, '.tmp', 'video-run')
const framesDirOf = join(outDir, 'frames')
const target = process.argv[2] ?? join(root, '..', '..', 'SymCad video', 'Video', 'SymCad-Skice-lv.mp4')
const { frames, cues } = JSON.parse(readFileSync(join(outDir, 'timeline.json'), 'utf8'))
if (!frames.length) throw new Error('no frames captured')

const secs = (ms) => {
  const total = Math.max(0, ms) / 1000
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = (total % 60).toFixed(2).padStart(5, '0')
  return `${h}:${String(m).padStart(2, '0')}:${s}`
}
const srtTime = (ms) => {
  const total = Math.max(0, ms)
  const h = Math.floor(total / 3600000)
  const m = Math.floor((total % 3600000) / 60000)
  const s = Math.floor((total % 60000) / 1000)
  const f = Math.floor(total % 1000)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(f).padStart(3, '0')}`
}

const duration = frames[frames.length - 1].t

// Subtitles: keep every line on screen long enough to read, but never past
// the moment the next cue starts.
const fixed = cues.map((entry, index) => {
  const next = cues[index + 1]?.start ?? duration
  const min = 1800
  const start = entry.start
  const end = Math.min(Math.max(entry.end, start + min), next + 200, duration)
  return { ...entry, start, end }
})

const srt = fixed.map((entry, index) => `${index + 1}\n${srtTime(entry.start)} --> ${srtTime(entry.end)}\n${entry.text}\n`).join('\n')
writeFileSync(join(outDir, 'subtitles.srt'), srt, 'utf8')

const assHeader = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Tutorial,Segoe UI,46,&H00F6F2EA,&H00F6F2EA,&H00120A05,&H96000000,-1,0,0,0,100,100,0.4,0,1,2.6,0,2,110,110,60,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
const assEvents = fixed.map((entry) => {
  const text = entry.text.replace(/\{/g, '(').replace(/\}/g, ')').replace(/\n/g, '\\N')
  return `Dialogue: 0,${secs(entry.start)},${secs(entry.end)},Tutorial,,0,0,0,,${text}`
}).join('\n')
writeFileSync(join(outDir, 'subtitles.ass'), assHeader + assEvents + '\n', 'utf8')

// The concat demuxer ignores per-image durations, so repeat every captured
// frame for as long as it stayed on screen and feed a constant 30 fps sequence.
const FPS = 30
const seqDir = join(outDir, 'seq')
rmSync(seqDir, { recursive: true, force: true })
mkdirSync(seqDir, { recursive: true })
let seq = 0
for (let index = 0; index < frames.length; index += 1) {
  const frame = frames[index]
  const next = frames[index + 1]?.t ?? frame.t + 2200
  // Map elapsed wall time onto the 30 fps grid instead of rounding each gap,
  // so the video length matches the recorded timeline exactly.
  const targetFrames = Math.round(((next - frames[0].t) / 1000) * FPS)
  const repeats = Math.max(0, targetFrames - seq)
  const source = join(framesDirOf, frame.file)
  for (let copy = 0; copy < repeats; copy += 1) {
    seq += 1
    const name = join(seqDir, `s${String(seq).padStart(5, '0')}.jpg`)
    if (existsSync(source)) {
      try { linkSync(source, name) } catch { copyFileSync(source, name) }
    }
  }
}
console.log('sequence frames', seq)

const vf = [
  'scale=1920:1080:force_original_aspect_ratio=decrease',
  'pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x0b1117',
  'ass=subtitles.ass',
].join(',')

// ffmpeg on Windows mangles the drive colon in a filter path; run from the
// work folder and pass relative names to the filter.
const voiced = fixed.filter((entry) => entry.audio)
const args = [
  '-y', '-framerate', '30', '-i', 'seq/s%05d.jpg',
]

// Voice-over: place every cue's audio at its recorded start time and mix.
if (voiced.length) {
  const chains = [`[0:v]${vf}[vout]`]
  const labels = []
  voiced.forEach((entry, index) => {
    args.push('-i', join('audio', entry.audio))
    const delay = Math.max(0, Math.round(entry.start + 180))
    chains.push(`[${index + 1}:a]adelay=${delay}|${delay},aresample=48000[a${index}]`)
    labels.push(`[a${index}]`)
  })
  const mix = labels.length > 1
    ? `${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=longest[aout]`
    : `${labels[0]}anull[aout]`
  args.push('-filter_complex', `${chains.join(';')};${mix}`, '-map', '[vout]', '-map', '[aout]')
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p')
  args.push('-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-t', String(duration / 1000))
  console.log('voice cues', voiced.length)
} else {
  args.push('-vf', vf, '-r', '30')
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p')
}

args.push('-movflags', '+faststart', 'render.mp4')
console.log('ffmpeg', args.join(' '))
const result = spawnSync('ffmpeg', args, { encoding: 'utf8', cwd: outDir, maxBuffer: 64 * 1024 * 1024 })
if (result.status !== 0) {
  console.error(String(result.stderr).slice(-3000))
  process.exit(result.status ?? 1)
}
console.log(String(result.stderr).trim().split('\n').slice(-3).join('\n'))

const rendered = join(outDir, 'render.mp4')
let finalPath = target
try {
  copyFileSync(rendered, target)
} catch (error) {
  // The file can be open in a player; never fail the render for that.
  finalPath = target.replace(/\.mp4$/, `-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.mp4`)
  copyFileSync(rendered, finalPath)
  console.log('target was locked, wrote', finalPath, String(error?.code ?? error))
}
copyFileSync(join(outDir, 'subtitles.srt'), finalPath.replace(/\.mp4$/, '.srt'))
console.log('wrote', finalPath)
