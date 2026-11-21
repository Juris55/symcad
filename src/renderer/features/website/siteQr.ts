/**
 * QR code for the SymCad website.
 *
 * The code is fixed (it always points at the public site), so the module
 * matrix is precomputed instead of shipping a QR encoder: version 2, error
 * correction M, mask 6, 25x25 modules. The matrix was generated with the
 * MIT-licensed `qrcode` package and checked by decoding the rendered image
 * back to `https://symcad.id.lv`.
 */

/** Public SymCad website; the same address the QR code and the button open. */
export const SITE_URL = 'https://symcad.id.lv'

/** 25 rows of 25 modules; `1` is a dark module. */
export const SITE_QR_ROWS = [
  '1111111010010010101111111',
  '1000001011111000001000001',
  '1011101011001101001011101',
  '1011101000100100101011101',
  '1011101010001110101011101',
  '1000001001001010001000001',
  '1111111010101010101111111',
  '0000000000000110000000000',
  '1001111111011010110010111',
  '1000100100011001010111110',
  '0010011101000101010101001',
  '1110100011101001001001111',
  '1111001010000110101000001',
  '1101010010101011000010010',
  '1110011101000011110011111',
  '1010110100001110011101101',
  '1011001000111001111110110',
  '0000000011110000100010110',
  '1111111011101110101010001',
  '1000001010010101100010001',
  '1011101010110101111110011',
  '1011101011101101111000011',
  '1011101000110101010011111',
  '1000001001011100011110111',
  '1111111011111100100001001',
]

/** Quiet zone required around a QR code, in modules. */
const QUIET_MODULES = 4

/**
 * Draw the code on a canvas. The image stays square and is padded with the
 * white quiet zone scanners need, so it works in light and dark themes.
 */
export function drawSiteQr(canvas: HTMLCanvasElement, sizePx = 640): void {
  const modules = SITE_QR_ROWS.length
  const total = modules + QUIET_MODULES * 2
  const scale = Math.max(1, Math.floor(sizePx / total))
  const dimension = total * scale
  canvas.width = dimension
  canvas.height = dimension
  const context = canvas.getContext('2d')
  if (!context) return
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, dimension, dimension)
  context.fillStyle = '#000000'
  for (let row = 0; row < modules; row += 1) {
    const line = SITE_QR_ROWS[row]
    for (let column = 0; column < modules; column += 1) {
      if (line[column] === '1') {
        context.fillRect((column + QUIET_MODULES) * scale, (row + QUIET_MODULES) * scale, scale, scale)
      }
    }
  }
}
