import {parseSnapshot, analyze} from '../src/core.js'
import {scan} from '../src/scan.js'
import {makeRescue, MAX_RESCUE_BYTES, MAX_RESCUE_FILES} from '../src/rescue.js'
import {art, devices} from './pixels.js'
import {icon, heart} from './icons.js'
import {makeDemo} from './demo.js'
import {workspace, summarize, escapeHTML as e, size, filesLabel, sourceIcons,
  fileIcon, basename, save, zipEntry} from './model.js'

const $ = selector => document.querySelector(selector)
const modal = $('#modal')
const query = $('#query')
const mine = workspace()
const demo = workspace()
let state = demo
let report, filter = 'affected', page = 0, noticeTimer
const pageSize = 10

for (const span of document.querySelectorAll('[data-icon]')) {
  span.innerHTML = icon(span.dataset.icon)
}

function toast(message) {
  clearTimeout(noticeTimer)
  $('#toast').textContent = message
  $('#toast').hidden = false
  noticeTimer = setTimeout(() => { $('#toast').hidden = true }, 4200)
}
function show(title, content) {
  modal.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${e(title)}</h2>
    <button class="plain circle" aria-label="Close" data-action="close">${icon('close',22)}</button></div>${content}`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  modal.querySelector('[autofocus], h2').setAttribute('tabindex','-1')
  modal.querySelector('[autofocus], h2').focus()
}
function fail(error) {
  if (error.name !== 'AbortError') show('Couldn’t finish', `<p>${e(error.message)}</p><button class="primary" data-action="close">Got it</button>`)
}
let task
function close() {
  task?.abort()
  task = null
  pending = null
  modal.close()
}
modal.addEventListener('cancel', ev => { ev.preventDefault(); close() })
function progress(title) {
  task = new AbortController()
  show(title, `<progress value="0" max="1"></progress><p id="current"></p><button data-action="close" class="secondary">Cancel</button>`)
  const label = $('#current'), bar = $('progress')
  return {signal: task.signal, update(value,text) {
    bar.value = value
    label.textContent = text
  }}
}

function card({snapshot:s, type, handles}, index) {
  const off = state.off.has(s.id)
  const bytes = s.files.reduce((n,f) => n + f.size,0)
  return `<article class="card color${type}">
    <img src="${art(type)}" alt="" width="148" height="120">
    <div class="device-info">
      <h2 title="${e(s.name)}">${e(s.name)}</h2>
      <p>${filesLabel(s.files.length)} · ${size(bytes)}${handles ? '' : '<br>Snapshot'}</p>
      <button data-action="toggle" data-i="${index}" role="switch" aria-checked="${!off}" aria-label="${e(s.name)} online">
        <span class="switch"></span>${off?'Offline':'Online'}</button>
    </div>
    <button class="more plain circle" data-action="manage" data-i="${index}" aria-label="Manage ${e(s.name)}">${icon('dots',20)}</button>
  </article>`
}

function update(reset = true) {
  if (reset) {
    query.value = ''
    filter = 'affected'
  }
  page = 0
  const sample = state === demo
  const {sources, off} = state
  $('[data-action="demo"]').setAttribute('aria-pressed', sample)
  $('[data-action="mine"]').setAttribute('aria-pressed', !sample)
  $('#note').textContent = sample ? 'Demo files only. Your storage hasn’t been scanned.' :
    'This session stays in memory. Save snapshots before closing.'
  $('#caution').innerHTML = ''
  $('#report').hidden = !sources.length
  if (!sources.length) {
    report = null
    $('#devices').innerHTML = sample ? 'Preparing demo files…' : `<div class="empty">
      <img alt="" src="${art(3)}" width="140" height="113">
      <h2>Start with one folder</h2>
      <p>Pick a folder on your computer, then add a folder from a separate drive. Files stay on your device.</p>
      <div class="buttons"><button data-action="pick" class="primary">${icon('folder')} Choose folder</button>
      <button data-action="import" class="secondary">${icon('upload')} Import snapshot</button></div>
    </div>`
    return
  }
  report = summarize(state)
  $('#devices').innerHTML = sources.map(card).join('') +
    (sources.length < 3 ? `<button class="add-card" data-action="add">${icon('plus',24)} Add another device</button>` : '')
  if (!sample) {
    const snapshotWarning = sources.some(s=>!s.handles) ? 'Imported snapshots can be out of date and contain no original files. ' : ''
    $('#caution').innerHTML = `<div>${icon('info',16)}<span>${snapshotWarning}Only scanned files count. Each card must be on a separate physical device.</span></div>`
  }
  const n = report.affected.length
  const sim = off.size > 0
  const title = sim ? (n ? filesLabel(n) + ' would be lost' : 'No files would be lost') :
    (n ? filesLabel(n) + (n===1?' has':' have') + ' only one location' : 'Every file has a second location')
  const text = sim ? size(report.bytes) + ' at risk' : size(report.bytes) + ' in one location'
  const remaining = filesLabel(report.other.length) + (sim ? ' still available' : ' on multiple devices')
  $('#summary').innerHTML = `<div class="result">
    ${heart(n>0)}
    <div><h2>${title}</h2><p>${text} <span>·</span> ${remaining}</p></div></div>
    ${n ? `<button data-action="rescue" class="primary">${icon('download',19)} Rescue files</button>` :
      `<button class="secondary" data-action="${sim?'reset':'add'}">${sim?icon('refresh')+' Reset devices':icon('plus')+' Add storage'}</button>`}`
  const total = report.all.length
  const cells = Math.min(60, total)
  const split = !n || n===total ? (n ? cells : 0) : Math.max(1, Math.min(cells-1, Math.round(n/total*cells)))
  $('#meter').innerHTML = `<div class="segments" aria-hidden="true">${Array.from({length:cells},(_,i)=>
    `<i class="${i<split?'danger':''}"></i>`).join('')}</div>`
  $('#meter').title = `${n} of ${total} distinct file contents ${sim?'would be lost':'are on just one device'}`
  if (!n && filter === 'affected') filter = 'all'
  renderRows()
}

function renderRows() {
  if (!report) return
  const sim = state.off.size > 0
  const filters = {affected:sim?'Would lose':'One device', other:sim?'Remaining':'Multiple', all:'All files'}
  $('#filters').innerHTML = Object.entries(filters).map(([key,title]) =>
    `<button data-action="filter" data-key="${key}" aria-pressed="${filter===key}">${title} <b>${report[key].length}</b></button>`
  ).join('')
  const term = query.value.trim().toLowerCase()
  const matches = term ? report[filter].filter(({group}) => group.copies.some(c => c.path.toLowerCase().includes(term))) : report[filter]
  const start = page*pageSize
  const visible = matches.slice(start,start+pageSize)
  $('#rows').innerHTML = visible.length ? `<div class="grid columns"><span>File name</span><span>Size</span><span>Stored on</span><span></span></div>` +
    visible.map(entry => {
      const {group:g,vulnerable} = entry
      const path = (term && g.copies.find(c=>c.path.toLowerCase().includes(term)) || g.copies[0]).path
      const kind = fileIcon(path)
      const tags = g.locations.slice(0,3).map(id => {
        const {type,snapshot} = report.sourcesById.get(id)
        return `<span class="tag color${type} ${state.off.has(id)?'away':''}">${icon(sourceIcons[type],15)}<span>${e(snapshot.name)}</span></span>`
      }).join('')
      return `<button class="grid row" data-action="file" data-i="${report.all.indexOf(entry)}">
        <span class="filename"><span class="file-icon ${kind}">${icon(kind,18)}</span>
          <span class="fname" title="${e(path)}">${e(basename(path))}</span>
          ${filter==='all' && vulnerable?`<small class="risk">${sim?'Lost':'Single'}</small>`:''}</span>
        <span class="bytes">${size(g.size)}</span>
        <span class="tags">${tags}${g.locations.length>3?' +'+(g.locations.length-3):''}</span>
        ${icon('next',17)}</button>`
    }).join('') : `<div class="nothing">${term?'No paths match your search.':'No files in this group.'}</div>`
  $('#pages').innerHTML = `<span>${matches.length ? `${start+1}–${start+visible.length} of ${filesLabel(matches.length)}` : '0 files'}</span>
    <div class="pager">${matches.length>pageSize?`<button aria-label="Previous page" data-action="prev" class="secondary" ${page?'':'disabled'}>${icon('back')}</button>
    <button aria-label="Next page" data-action="next" class="secondary" ${start+visible.length<matches.length?'':'disabled'}>${icon('next')}</button>`:''}</div>`
}

function fileDetails(entry) {
  const {group:g} = entry
  const copies = g.copies.map(c=>{
    const source = report.sourcesById.get(c.id)
    return `<li><strong>${e(source.snapshot.name)}</strong> · ${state.off.has(c.id)?'Offline':'Online'}${source.handles?'':' · Snapshot'}<br><bdi>${e(c.path)}</bdi></li>`
  })
  show(basename(g.copies[0].path), `<p>${size(g.size)} · ${g.copies.length} ${g.copies.length===1?'path':'paths'} on ${g.locations.length} ${g.locations.length===1?'device':'devices'}.</p>
    <ul class="copies">${copies.join('')}</ul>
    <p>${g.remaining.length ? 'A copy remains in the simulation.' : 'All known copies would be lost.'} Identical content counts once, even under different names.</p>
    <details><summary>SHA-256 fingerprint</summary><code>${g.sha256}</code></details>
    ${entry.local ? '<button id="single" class="primary">'+icon('download')+' Rescue this file</button>' : '<p>Rescan the original folder to make a ZIP.</p>'}`)
  if ($('#single')) $('#single').onclick = () => rescue([entry])
}

let pending = null
function addStorage() {
  show('Add storage', `<p>Use one folder per physical device. Two folders on the same disk can fail together.</p>
  <button class="option" data-action="pick">${icon('folder',24)} <span>Scan a folder<small>Compare files locally, including nested folders.</small></span>${icon('next')}</button>
  <button class="option" data-action="import">${icon('upload',24)} <span>Import a snapshot<small>Use a .sparemap.json file from another computer.</small></span>${icon('next')}</button>
  <p class="fine">The browser may call this an upload. Sparemap reads files locally and never sends them anywhere. Your demo stays separate.</p>`)
}

function promptSource(source, replace = -1) {
  pending = {...source, replace}
  const prev = mine.sources[replace]
  const name = prev?.snapshot.name ?? source.name
  const kind = prev?.type ?? (mine.sources.length < 3 ? mine.sources.length : 3)
  const imported = !!source.snapshot
  show(prev ? 'Rescan this device' : 'Name this device', `<p>${imported?
    'Snapshot from ' + e(new Date(source.snapshot.createdAt).toLocaleString()) + '. This lists files as they were at scan time.' :
    e(source.name)+' · '+filesLabel(source.files.length)+' selected.'}</p>
    <label for="label">Device name</label>
    <input id="label" type="text" value="${e(name.slice(0,64))}" maxlength="64" placeholder="For example, Work laptop">
    <div class="kinds">${devices.map((d,i)=>`<label><input type="radio" name="kind" value="${i}" ${kind===i?'checked':''}>
    <span><img src="${art(i)}" alt="">${e(d)}</span></label>`).join('')}</div>
    ${!prev && mine.sources.length ? `<label class="confirm"><input id="separate" type="checkbox">This is a separate storage device from the ones already on my map.</label>`:''}
    <p class="fine">${prev?'This replaces the previous scan in this tab. No files are changed.':imported?'Only use trusted snapshots. Originals are needed to build a rescue ZIP.':'Only files returned by your browser will be compared. Keep the folder unchanged until scanning finishes.'}</p>
    <p class="error" role="alert" hidden></p><button class="primary" data-action="accept">${imported?'Add snapshot':'Scan folder'}</button>`)
}

let replaceIndex = -1
$('#folder').onchange = event => {
  const selected = Array.from(event.target.files)
  event.target.value = ''
  if (!selected.length) return
  if (!selected[0].webkitRelativePath) return fail(new Error('Choose a folder in a compatible browser, or use the CLI and import a snapshot.'))
  const name = selected[0].webkitRelativePath.split('/')[0]
  const files = selected.map(file=>({path:file.webkitRelativePath.slice(name.length+1), file}))
  promptSource({name, files}, replaceIndex)
  replaceIndex = -1
}
$('#snapshot').onchange = async event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  try {
    if (file.size > 32*1024*1024) throw new Error('This snapshot exceeds the 32 MiB browser limit. Use the CLI for larger snapshots.')
    const snapshot = parseSnapshot(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
    if (mine.sources.some(s=>s.snapshot.id===snapshot.id)) throw new Error('This snapshot is already on your map.')
    if (!snapshot.files.length) throw new Error('This snapshot contains no files.')
    promptSource({name:snapshot.name, snapshot})
  } catch (error) { fail(error) }
}
async function accept() {
  const {replace, snapshot, files} = pending
  const name = $('#label').value.trim()
  const error = $('.error')
  const type = Number($('input[name=kind]:checked').value)
  if (!name || mine.sources.some((s,i)=>i!==replace && s.snapshot.name.toLowerCase()===name.toLowerCase())) {
    error.hidden = false
    error.textContent = name?'Give each device a distinct name.':'Enter a device name.'
    return
  }
  if ($('#separate') && !$('#separate').checked) {
    error.hidden = false
    error.textContent = 'Only add independent devices. Otherwise, rescan the existing device.'
    return
  }
  let source
  if (snapshot) source = {snapshot:{...snapshot,name}, handles:null, type}
  else {
    const {signal,update:tick} = progress('Scanning locally')
    const scanned = await scan(name, files, {signal, onProgress:({path,count,total,read})=>
      tick(total ? read/total : count/files.length, `${count} of ${files.length} · ${path}`)})
    signal.throwIfAborted()
    source = {...scanned, type}
  }
  const sources = mine.sources.slice()
  if (replace < 0) sources.push(source)
  else sources[replace] = source
  // Reject a malformed combination before changing the visible map.
  analyze(sources.map(s=>s.snapshot))
  if (replace >= 0) mine.off.delete(mine.sources[replace].snapshot.id)
  mine.sources = sources
  state = mine
  close()
  update()
}

function manage(i) {
  const {snapshot:s, handles} = state.sources[i]
  show(s.name, `<p>${filesLabel(s.files.length)} · ${e(new Date(s.createdAt).toLocaleString())}</p>
    ${state===demo?'<p>This device is part of the demo. Try changing its switch to simulate failure or recovery.</p>':
    `<p>${handles?'Save a snapshot to compare this device elsewhere.':'This is a saved inventory. Rescan the original folder to make its files available for rescue.'} The snapshot contains relative paths, sizes and fingerprints. Keep it private.</p>
    <div class="stack">
      <button class="secondary" id="save-snapshot">${icon('download')}Save snapshot</button>
      <button class="secondary" id="rescan">${icon('refresh')}Rescan folder</button>
      <button class="plain remove" id="remove">${icon('trash')}Remove from map</button>
    </div>`}`)
  if (state===demo) return
  $('#save-snapshot').onclick = () => {
    save(new Blob([JSON.stringify(s)+'\n'],{type:'application/json'}),'sparemap-'+s.name.replace(/[^a-z0-9_-]+/gi,'-').slice(0,50)+'.sparemap.json')
    close()
  }
  $('#rescan').onclick = () => { replaceIndex = i; $('#folder').click() }
  $('#remove').onclick = () => {
    show('Remove this device?',`<p>${e(s.name)} will disappear from your map. This leaves the original files untouched.</p><div class="buttons"><button data-action="close" class="secondary">Cancel</button><button class="primary" id="confirm-remove">Remove</button></div>`)
    $('#confirm-remove').onclick = () => {
      state.sources.splice(i,1)
      state.off.delete(s.id)
      close()
      update()
    }
  }
}

function rescue(items = report.affected) {
  const local = items.filter(item=>item.local)
  const entries = local.map(item=>zipEntry(item,state.sources))
  const bytes = entries.reduce((sum,x)=>sum+x.file.size,0)
  const tooBig = entries.length > MAX_RESCUE_FILES || bytes > MAX_RESCUE_BYTES
  const unavailable = items.length - entries.length
  show('Rescue files', `<p>${state===demo?'<strong>Demo only.</strong> ':''}${filesLabel(items.length)} selected. A ZIP keeps one copy of each distinct file, grouped by device.</p>
    ${unavailable?`<p class="error">${filesLabel(unavailable)} missing locally. Rescan the original folders to include them. Snapshots hold no file data.</p>`:''}
    ${tooBig?'<p class="error">A ZIP can hold up to 256 MiB and 5,000 files. Select an individual file from the list or use the checklist to copy large files manually.</p>':''}
    ${entries.length?`<details><summary>View ZIP contents · ${size(bytes)}</summary><ol>${entries.slice(0,150).map(x=>`<li>${e(x.path)}</li>`).join('')}${entries.length>150?'<li>See checklist for the full list.</li>':''}</ol></details>`:''}
    <p class="fine">Save to a different physical device, then extract and verify the files. Files stay unencrypted. Downloading a ZIP does not change the map.</p>
    <div class="stack">${entries.length && !tooBig ? `<button class="primary" id="download-zip">${icon('download')}Download ZIP · ${filesLabel(entries.length)}</button>`:''}
    <button class="secondary" id="checklist">${icon('file')}Save checklist · ${filesLabel(items.length)}</button></div>`)
  $('#checklist').onclick = () => {
    const list = items.map(({group:g}) => `[ ] ${g.size} bytes · SHA-256 ${g.sha256}\n` +
      g.copies.map(c=>'    '+JSON.stringify([report.sourcesById.get(c.id).snapshot.name, c.path])).join('\n'))
    save(new Blob(['Sparemap '+(state===demo?'DEMO ':'')+'copy checklist\nVerify on a different device. Keep these paths private.\n\n'+list.join('\n\n')],{type:'text/plain'}),'sparemap-checklist.txt')
  }
  if ($('#download-zip')) $('#download-zip').onclick = async () => {
    const {signal,update:tick} = progress('Verifying originals')
    try {
      const zip = await makeRescue(entries,{signal,onProgress:(done,total)=>tick(done/total,`${done} of ${total}`)})
      signal.throwIfAborted()
      save(zip,state===demo?'sparemap-demo.zip':'sparemap-rescue.zip')
      close()
      toast('Check the ZIP on a separate device before relying on it.')
    } catch (error) { if (!signal.aborted) fail(error) }
  }
}

function info() {
  show('Privacy & limitations', `<p>Sparemap reads the files your browser returns. It does not send them to a server, save your session or change originals.</p>
    <p>Two folders on one disk can fail together. Choose one folder per independent device. Cloud sync can propagate deletions. Offline files, hidden items and empty folders may be absent.</p>
    <p>A snapshot lists paths, sizes and SHA-256 fingerprints at one time. It may be stale. Confirm that you can restore your files before deleting anything.</p><p class="fine">Sparemap 0.1.0 · MIT license</p>`)
}
function help() {
  show('How it works', `<ol class="guide">
    <li><strong>Add storage.</strong> Pick one folder on each physical drive. To compare separate computers, open a device’s three-dot menu, save a snapshot and import it on the other computer.</li>
    <li><strong>Flip a switch.</strong> Offline means pretend that device failed. Turn off several to test a shared failure. Nothing gets disconnected.</li>
    <li><strong>Compare copies.</strong> Files with matching size and SHA-256 count once, even after a rename. With all devices online, see files in only one location.</li>
    <li><strong>Make another copy.</strong> Use Rescue files to save a ZIP to a separate drive while the originals are readable. A snapshot alone cannot restore lost data.</li>
    </ol><button class="secondary" data-action="details">Privacy &amp; limitations</button>`)
}
function support() {
  const picture = $('#support svg').outerHTML
  show('Buy me a chai and Maggi', `<div class="support-art">${picture}</div><p>Thanks for supporting Sparemap! Payments aren’t open. Trying the demo and reporting a confusing result helps too.</p>
  <p class="fine">Please leave out personal details, paths and snapshots.</p>
  <a class="secondary" target="_blank" rel="noopener noreferrer" href="https://github.com/v33rd3v3l0p3r-google/sparemap/issues">Feedback on GitHub ${icon('next')}</a>`)
}
const actions = {
  help, details:info, close, add:addStorage, accept, manage, support,
  pick() { replaceIndex = -1; $('#folder').click() },
  import() { $('#snapshot').click() },
  demo() { state = demo; update() },
  mine() { state = mine; update() },
  rescue() { rescue() },
  toggle(index) {
    const id = state.sources[index].snapshot.id
    if (state.off.has(id)) state.off.delete(id)
    else state.off.add(id)
    update()
    $(`[data-action="toggle"][data-i="${index}"]`).focus({preventScroll:true})
  },
  reset() { state.off.clear(); update() },
  filter(_,button) {
    filter = button.dataset.key
    page = 0
    renderRows()
    $(`[data-key="${filter}"]`).focus({preventScroll:true})
  },
  file(i) { fileDetails(report.all[i]) },
  prev() { paginate(-1) },
  next() { paginate(1) }
}
function paginate(step) {
  page+=step
  renderRows()
  $('.row')?.focus({preventScroll:true})
  $('.toolbar').scrollIntoView({block:'nearest'})
}
document.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]')
  if (!button) return
  try { await actions[button.dataset.action](Number(button.dataset.i), button) }
  catch (error) { fail(error) }
})
query.oninput = () => {page = 0; renderRows()}
$('#devices').innerHTML = '<div class="loading">Preparing demo…</div>'
$('#report').hidden = true
if (!globalThis.crypto?.subtle) {
  $('#devices').innerHTML = 'Open this file directly in a modern browser, or use HTTPS or localhost to enable file comparison.'
} else {
  makeDemo().then(sources=>{
    demo.sources = sources
    demo.off.add('laptop')
    if (state===demo) update()
  }).catch(fail)
}
