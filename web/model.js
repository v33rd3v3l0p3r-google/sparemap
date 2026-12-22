import { analyze } from '../src/core.js'

export const workspace = () => ({sources: [], off: new Set()})
export function summarize({sources, off}) {
  const report = analyze(sources.map(s => s.snapshot), off)
  const sourcesById = new Map(sources.map(s => [s.snapshot.id, s]))
  const affected = [], other = []
  // With everything online the most useful view is the single-location list.
  for (const group of report.groups) {
    const vulnerable = off.size ? !group.remaining.length : group.locations.length === 1
    const local = group.copies.find(c => sourcesById.get(c.id).handles?.has(c.path))
    const entry = {group, vulnerable, local}
    ;(vulnerable ? affected : other).push(entry)
  }
  return {
    ...report, sourcesById, affected, other, all: [...affected, ...other],
    bytes: off.size ? report.lostBytes : report.atRiskBytes
  }
}

export function escapeHTML(text) {
  return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g,'�')
}

export function size(bytes) {
  const n = bytes ? Math.min(5, Math.floor(Math.log10(bytes) / 3)) : 0
  return Number((bytes / 1000**n).toFixed(n ? 1 : 0)) + ' ' + ['B','KB','MB','GB','TB','PB'][n]
}
export const filesLabel = n => n.toLocaleString('en') + (n === 1 ? ' file' : ' files')
export const basename = path => path.split('/').pop()
export const sourceIcons = ['laptop', 'drive', 'usb', 'folder']
export function fileIcon(path) {
  const ext = path.split('.').pop().toLowerCase()
  if (/^(svg|png|jpe?g|webp|gif|heic|raw|bmp|tiff?)$/.test(ext)) return 'image'
  if (/^(mp3|flac|m4a|ogg|wav|aac)$/.test(ext)) return 'music'
  if (/^(tsv|csv|ods|xlsx?)$/.test(ext)) return 'table'
  return 'file'
}
export function save(data, filename) {
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function zipEntry(entry, sources) {
  const {id, path} = entry.local
  const index = sources.findIndex(s => s.snapshot.id === id)
  const source = sources[index]
  const folder = source.snapshot.name.replace(/[^a-z0-9_ -]/gi,'_').trim().slice(0,48).trim() || 'device'
  return {
    path: `${index+1}-${folder}/${path}`,
    sha256: entry.group.sha256, file: source.handles.get(path)
  }
}
