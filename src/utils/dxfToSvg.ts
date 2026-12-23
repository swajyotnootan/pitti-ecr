// Basic DXF preview: LINE, CIRCLE, ARC and LWPOLYLINE only. Text, dimensions,
// blocks, splines and curved polyline segments are NOT drawn.
export function dxfToSvg(dxf: string): { svg: string; skipped: number } {
  const rows = dxf.split(/\r?\n/).map((r) => r.trim());
  const items: { type: string; codes: [number, string][] }[] = [];
  let inside = false;
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = Number(rows[i]), v = rows[i + 1];
    if (code === 2 && v === 'ENTITIES') inside = true;
    else if (!inside) continue;
    else if (code === 0) { if (v === 'ENDSEC') break; items.push({ type: v, codes: [] }); }
    else items[items.length - 1]?.codes.push([code, v]);
  }
  let body = '', skipped = 0;
  const xs: number[] = [], ys: number[] = [];
  const seen = (x: number, y: number) => { xs.push(x); ys.push(y); };
  for (const { type, codes } of items) {
    const all = (c: number) => codes.filter(([k]) => k === c).map(([, v]) => Number(v));
    const n = (c: number) => all(c)[0] ?? 0;
    const x = n(10), y = n(20), r = n(40);
    if (type === 'LINE') {
      body += `<path d="M${x} ${-y}L${n(11)} ${-n(21)}"/>`; seen(x, y); seen(n(11), n(21));
    } else if (type === 'CIRCLE') {
      body += `<circle cx="${x}" cy="${-y}" r="${r}"/>`; seen(x - r, y - r); seen(x + r, y + r);
    } else if (type === 'ARC') {
      const at = (d: number) => [x + r * Math.cos((d * Math.PI) / 180), y + r * Math.sin((d * Math.PI) / 180)];
      const [sx, sy] = at(n(50)), [ex, ey] = at(n(51));
      const large = (n(51) - n(50) + 360) % 360 > 180 ? 1 : 0;
      body += `<path d="M${sx} ${-sy}A${r} ${r} 0 ${large} 0 ${ex} ${-ey}"/>`; seen(x - r, y - r); seen(x + r, y + r);
    } else if (type === 'LWPOLYLINE') {
      const px = all(10), py = all(20);
      px.forEach((v, i) => seen(v, py[i]));
      body += `<path d="M${px.map((v, i) => `${v} ${-py[i]}`).join('L')}${n(70) & 1 ? 'Z' : ''}"/>`;
    } else skipped++;
  }
  if (!xs.length) return { svg: '', skipped };
  const lo = (a: number[]) => a.reduce((m, v) => Math.min(m, v)), hi = (a: number[]) => a.reduce((m, v) => Math.max(m, v));
  const w = hi(xs) - lo(xs) || 1, h = hi(ys) - lo(ys) || 1, pad = Math.max(w, h) * 0.03;
  return { skipped, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${lo(xs) - pad} ${-hi(ys) - pad} ${w + 2 * pad} ${h + 2 * pad}"><g fill="none" stroke="#111" stroke-width="${Math.max(w, h) / 600}">${body}</g></svg>` };
}
