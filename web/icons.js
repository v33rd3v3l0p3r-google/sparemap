const paths = {
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zm-4 9 3 3 5-5',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v.1',
  plus:'M12 5v14M5 12h14', close:'M6 6l12 12m0-12L6 18',
  play:'M6 4 20 12 6 20Z', back:'m15 6-6 6 6 6', next:'m9 6 6 6-6 6',
  folder:'M2 7V5q0-2 2-2h5l3 3h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2ZM2 9h20',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  upload:'M12 16V3M7 8l5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  dots:'M5 12h.1m6.9 0h.1m6.9 0h.1',
  file:'M14 2H6a2 2 0 0 0-2 2v16q0 2 2 2h12q2 0 2-2V8zM14 2v6h6M8 13h8m-8 4h5',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm-2 15 5-5 4 4 5-6 4 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  music:'M9 17V6l12-3v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9 10l12-3',
  table:'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM3 9h18M3 15h18M10 9v12',
  check:'M5 12l5 5L20 7', warning:'M10 4Q12 1 14 4L22 18Q23 21 20 21H4Q1 21 2 18ZM12 9v4m0 4v.1',
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  refresh:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  drive:'M3 13 6 4h12l3 9v7H3Zm0 0h18M7 16.5h.1m3 0h.1',
  usb:'m5 11 6-6 8 8-6 6a5.65 5.65 0 0 1-8-8ZM13 7l5-5 4 4-5 5M8 15h.1',
  laptop:'M4 16V5h16v11ZM4 16l-2 4h20l-2-4',
}
export function icon(key, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${key==='dots'?3.5:2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`
}

// Pixel heart with a split down the middle during a simulated loss.
export function heart(broken) {
  return `<svg width="49" height="45" aria-hidden="true" viewBox="0 0 17 15" shape-rendering="crispEdges">
    <path fill="#28263e" d="M2 0h5v1h1v1h1V1h1V0h5v1h1v1h1v5h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1H9v1H8v-1H7v-1H6v-1H5v-1H4v-1H3V9H2V8H1V7H0V2h1V1h1Z"/>
    <path fill="${broken?'#dd3858':'#239777'}" d="M2 1h5v1h1v1h1V2h1V1h5v1h1v5h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1H9v1H8v-1H7v-1H6v-1H5v-1H4V9H3V8H2V7H1V2h1Z"/>
    <path fill="${broken?'#ff6877':'#56ddb6'}" d="M2 1h5v1h1v1h1V2h1V1h4v1h1v4h-1v1h-1v1h-1v1h-1v1h-1v1H9v1H8v-1H6v-1H4V9H3V8H2V7H1V2h1Z"/>
    <path fill="#fff" d="M3 2h3v1H4v1H3v2H2V3h1Z"/>
    ${broken?'<path fill="#28263e" d="M8 2h2v2H9v1H8v1H7v1h3v2H9v2H8v2H7v-3h1V8H5V6h1V5h1V4h1Z"/>':''}
  </svg>`
}
