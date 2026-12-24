// Rule-based drawing reader and SVG generator. No AI, no external calls.
// A value that is not in the text stays null so the user has to enter it.
export type Feature = Shape & { changed?: boolean };
type Shape =
  | { type: 'rect'; label: string; width: number | null; height: number | null }
  | { type: 'circle'; label: string; diameter: number | null }
  | { type: 'holes'; label: string; count: number | null; holeDiameter: number | null; boltCircle: number | null; startAngle: number; stepAngle: number | null }
  | { type: 'heightHole'; label: string; holeDiameter: number | null; boltCircle: number | null; height: number | null };

const N = '(\\d+(?:\\.\\d+)?)';
const DIA = '(?:dia(?:meter)?\\.?|ø)';
const find = (s: string, re: string) => {
  const m = s.match(new RegExp(re, 'i'));
  return m ? Number(m[1]) : null;
};

export function parseDescription(text: string): Feature[] {
  const out: Feature[] = [];
  // Split on new lines, semicolons and sentence ends, but not on decimal points.
  for (const line of text.split(/\n|;|\.(?=\s|$)/)) {
    const pcd = find(line, `(?:pcd|bolt circle)\\D{0,8}?${N}`);
    const thread = find(line, `\\bM${N}\\b(?!\\s*mm)`);
    const pattern = line.match(new RegExp(`(\\d+)\\s*[x×]\\s*${N}\\s*(?:deg|°)`, 'i'));
    const dia = find(line, `${DIA}\\s*${N}`) ?? find(line, `${N}\\s*mm\\s*(?:dia|holes?)`);

    if (/hole/i.test(line)) {
      const count = pattern ? Number(pattern[1]) : find(line, '(\\d+)\\s*(?:nos?\\.?\\s*)?holes');
      const step = pattern ? Number(pattern[2]) : null;
      const height = /vertical|height/i.test(line)
        ? find(line, `(?:dimension|height|position)\\D{0,8}?${N}`) : null;
      if (height !== null) {
        out.push({ type: 'heightHole', label: thread ? `M${thread} hole` : 'Hole', holeDiameter: thread ?? dia, boltCircle: pcd, height });
      } else {
        out.push({ type: 'holes', label: 'Hole pattern', count, holeDiameter: dia ?? thread, boltCircle: pcd, startAngle: 0, stepAngle: step ?? (count ? 360 / count : null) });
      }
      continue;
    }
    const box = line.match(new RegExp(`(?:rect\\w*|plate)\\D{0,12}?${N}\\s*[x×]\\s*${N}`, 'i'));
    if (box) out.push({ type: 'rect', label: 'Rectangle', width: Number(box[1]), height: Number(box[2]) });
    const outer = find(line, `(?:outer|od)\\b\\D{0,12}?${N}`);
    const inner = find(line, `(?:inner|bore|\\bid)\\b\\D{0,12}?${N}`);
    if (outer !== null) out.push({ type: 'circle', label: 'Outer diameter', diameter: outer });
    if (inner !== null) out.push({ type: 'circle', label: 'Bore', diameter: inner });
  }
  return out;
}

export const missing = (f: Feature) =>
  Object.entries(f).filter(([, v]) => v === null).map(([k]) => k);

export function renderSvg(features: Feature[]): string {
  const ready = features.filter((f) => missing(f).length === 0);
  const max = Math.max(10, ...ready.map((f) => (f.type === 'circle' ? f.diameter! : f.type === 'rect' ? Math.max(f.width!, f.height!) : f.boltCircle!)));
  const s = 360 / max;
  const circle = (x: number, y: number, r: number, dash = '') =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${col}" stroke-width="${col === '#e07800' ? 3 : 1}" ${dash}/>`;
  let body = '';
  let col = '#17262b';
  for (const f of ready) {
    col = f.changed ? '#e07800' : '#17262b';
    if (f.type === 'circle') { body += circle(250, 240, (f.diameter! * s) / 2); continue; }
    if (f.type === 'rect') {
      body += `<rect x="${250 - (f.width! * s) / 2}" y="${240 - (f.height! * s) / 2}" width="${f.width! * s}" height="${f.height! * s}" fill="none" stroke="${col}" stroke-width="${col === '#e07800' ? 3 : 1}"/>`;
      continue;
    }
    const R = (f.boltCircle! * s) / 2;
    const r = Math.max(2, (f.holeDiameter! * s) / 2);
    body += circle(250, 240, R, 'stroke-dasharray="6 4" opacity="0.4"');
    if (f.type === 'holes') {
      for (let i = 0; i < Math.min(f.count!, 72); i++) {
        const a = ((f.startAngle + i * f.stepAngle!) * Math.PI) / 180;
        body += circle(250 + R * Math.cos(a), 240 - R * Math.sin(a), r);
      }
    } else if (f.height! <= f.boltCircle! / 2) {
      const y = 240 - f.height! * s;
      const x = 250 - Math.sqrt(R * R - (f.height! * s) ** 2);
      body += circle(x, y, r) +
        `<path d="M${x} ${y}H30M250 240H30M40 240V${y}" fill="none" stroke="#e07800"/>` +
        `<text x="46" y="${(y + 240) / 2}" font-size="13">${f.height}</text>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 480"><rect width="500" height="480" fill="#fff"/>${body}` +
    `<text x="12" y="468" font-size="12" fill="#b93b2b">ILLUSTRATIVE - NOT A MANUFACTURING DRAWING</text></svg>`;
}
