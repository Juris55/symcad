/**
 * The one CSV dialect SymCad exports, shared by the part list and the nesting
 * cut list: UTF-8 with a BOM so `Daļa` keeps its letters, `;` between the
 * columns and `\r\n` between the rows. A field gets RFC 4180 quotes only when
 * it holds the separator, a quote or a line break, so `814,7` stays an unquoted
 * number with a decimal comma that a Latvian Excel reads as a number.
 */
export const csvCell = (value: string): string =>
  /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value

/** Rows to a complete file: BOM, `;`-separated cells, CRLF line ends. */
export function csvTable(rows: string[][]): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`
}
