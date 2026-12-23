/**
 * Illustrative schematic builder.
 *
 * A pure function from engineering dimensions to an SVG string, deliberately free of
 * React so the exact same output can be produced anywhere (the wizard preview, and any
 * later server-side re-render). The drawing it produces is ILLUSTRATIVE: it shows the
 * shape those numbers describe, never a manufacturing tolerance.
 */

export type SchematicDimensions = {
  length: number;
  width: number;
  thickness: number;
  holeCount: number;
  holeDiameter: number;
  edgeMargin: number;
  tolerance: string;
};

export const DEFAULT_DIMENSIONS: SchematicDimensions = {
  length: 320,
  width: 180,
  thickness: 12,
  holeCount: 4,
  holeDiameter: 14,
  edgeMargin: 24,
  tolerance: '±0.5',
};

const clampNumber = (value: number, min: number, max: number, fallback: number) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

/** Keeps every value inside the range the drawing can express, so the SVG never breaks. */
export function normalizeDimensions(input: Partial<SchematicDimensions>): SchematicDimensions {
  const d = { ...DEFAULT_DIMENSIONS, ...input };
  const length = clampNumber(d.length, 1, 5000, DEFAULT_DIMENSIONS.length);
  const width = clampNumber(d.width, 1, 5000, DEFAULT_DIMENSIONS.width);
  return {
    length,
    width,
    thickness: clampNumber(d.thickness, 0.5, 500, DEFAULT_DIMENSIONS.thickness),
    holeCount: Math.round(clampNumber(d.holeCount, 0, 12, DEFAULT_DIMENSIONS.holeCount)),
    holeDiameter: clampNumber(d.holeDiameter, 0, Math.min(length, width) / 2, DEFAULT_DIMENSIONS.holeDiameter),
    edgeMargin: clampNumber(d.edgeMargin, 0, Math.min(length, width) / 2, DEFAULT_DIMENSIONS.edgeMargin),
    tolerance: (d.tolerance || DEFAULT_DIMENSIONS.tolerance).slice(0, 16),
  };
}

export function dimensionsToJson(dims: SchematicDimensions): string {
  return JSON.stringify(normalizeDimensions(dims));
}

type Meta = {
  drawingNumber?: string;
  partName?: string;
  revision?: string;
  ecrNumber?: string;
};

const W = 900;
const H = 640;
const TITLE_H = 132;

/**
 * Draws a plan view of the plate with overall dimensions, hole pattern and a title
 * block that states, in the drawing itself, that it is illustrative.
 */
export function buildSchematicSvg(input: Partial<SchematicDimensions>, meta: Meta = {}): string {
  const d = normalizeDimensions(input);

  const frame = 12;
  const plotTop = 84;
  const plotBottom = H - TITLE_H - 100;
  const maxW = W - 260;
  const maxH = plotBottom - plotTop;

  const scale = Math.min(maxW / d.length, maxH / d.width);
  const w = Math.max(2, d.length * scale);
  const h = Math.max(2, d.width * scale);
  const x = (W - 40 - w) / 2;
  const y = plotTop + (maxH - h) / 2;

  const marginPx = Math.min(d.edgeMargin * scale, Math.min(w, h) / 2 - 1);
  const holeR = d.holeCount > 0 ? Math.max(2.5, Math.min((d.holeDiameter * scale) / 2, 14)) : 0;

  const corners = [
    { cx: x + marginPx, cy: y + marginPx },
    { cx: x + w - marginPx, cy: y + marginPx },
    { cx: x + marginPx, cy: y + h - marginPx },
    { cx: x + w - marginPx, cy: y + h - marginPx },
    { cx: x + w / 2, cy: y + marginPx },
    { cx: x + w / 2, cy: y + h - marginPx },
    { cx: x + marginPx, cy: y + h / 2 },
    { cx: x + w - marginPx, cy: y + h / 2 },
  ].slice(0, d.holeCount);

  const holes = holeR
    ? corners
        .map(
          (c) =>
            `<circle cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="${holeR.toFixed(1)}" fill="none" stroke="#111C1E" stroke-width="1.6"/>` +
            `<line x1="${(c.cx - holeR).toFixed(1)}" y1="${c.cy.toFixed(1)}" x2="${(c.cx + holeR).toFixed(1)}" y2="${c.cy.toFixed(1)}" stroke="#B93B2B" stroke-width="1" stroke-dasharray="6 5"/>` +
            `<line x1="${c.cx.toFixed(1)}" y1="${(c.cy - holeR).toFixed(1)}" x2="${c.cx.toFixed(1)}" y2="${(c.cy + holeR).toFixed(1)}" stroke="#B93B2B" stroke-width="1" stroke-dasharray="6 5"/>`
        )
        .join('')
    : '';

  const dimY = y + h + 34;
  const dimX = x + w + 34;
  const tick = 7;

  const lengthDim = `
    <line x1="${x}" y1="${dimY}" x2="${x + w}" y2="${dimY}" stroke="#2E4A50" stroke-width="1.4"/>
        <line x1="${x}" y1="${dimY - tick}" x2="${x}" y2="${dimY + tick}" stroke="#2E4A50" stroke-width="1.4"/>
    <line x1="${x + w}" y1="${dimY - tick}" x2="${x + w}" y2="${dimY + tick}" stroke="#2E4A50" stroke-width="1.4"/>
    <line x1="${x}" y1="${y + h}" x2="${x}" y2="${dimY + tick}" stroke="#AEBAB5" stroke-width="0.8" stroke-dasharray="4 4"/>
    <line x1="${x + w}" y1="${y + h}" x2="${x + w}" y2="${dimY + tick}" stroke="#AEBAB5" stroke-width="0.8" stroke-dasharray="4 4"/>
    <rect x="${x + w / 2 - 58}" y="${dimY - 13}" width="116" height="26" fill="#FFFFFF"/>
    <text x="${x + w / 2}" y="${dimY + 5}" text-anchor="middle" font-family="monospace" font-size="15" fill="#111C1E">${d.length} mm ${d.tolerance}</text>
  `;

  const widthDim = `
    <line x1="${dimX}" y1="${y}" x2="${dimX}" y2="${y + h}" stroke="#2E4A50" stroke-width="1.4"/>
    <line x1="${dimX - tick}" y1="${y}" x2="${dimX + tick}" y2="${y}" stroke="#2E4A50" stroke-width="1.4"/>
    <line x1="${dimX - tick}" y1="${y + h}" x2="${dimX + tick}" y2="${y + h}" stroke="#2E4A50" stroke-width="1.4"/>
    <line x1="${x + w}" y1="${y}" x2="${dimX + tick}" y2="${y}" stroke="#AEBAB5" stroke-width="0.8" stroke-dasharray="4 4"/>
    <line x1="${x + w}" y1="${y + h}" x2="${dimX + tick}" y2="${y + h}" stroke="#AEBAB5" stroke-width="0.8" stroke-dasharray="4 4"/>
    <rect x="${dimX + 8}" y="${y + h / 2 - 40}" width="96" height="26" fill="#FFFFFF"/>
    <text x="${dimX + 14}" y="${y + h / 2 - 22}" font-family="monospace" font-size="15" fill="#111C1E">${d.width} mm</text>
  `;

  const titleTop = H - TITLE_H - 18;
  const label = (value: string | undefined, fallback: string) => (value && value.trim() ? value.trim() : fallback);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF"/>
  <rect x="${frame}" y="${frame}" width="${W - frame * 2}" height="${H - frame * 2}" fill="none" stroke="#111C1E" stroke-width="1.4"/>
  <text x="${frame + 22}" y="${frame + 34}" font-family="monospace" font-size="17" fill="#111C1E">PLAN VIEW — ${label(meta.partName, 'UNNAMED PART')}</text>
  <text x="${W - frame - 22}" y="${frame + 34}" text-anchor="end" font-family="monospace" font-size="13" fill="#B93B2B">ILLUSTRATIVE — NOT A MANUFACTURING DRAWING</text>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#F5F7F4" stroke="#111C1E" stroke-width="1.8"/>
  ${holes}
  <text x="${x}" y="${y - 12}" font-family="monospace" font-size="12" fill="#2E4A50">${d.thickness} mm THK</text>
  ${lengthDim}
  ${widthDim}
  <line x1="${frame}" y1="${titleTop}" x2="${W - frame}" y2="${titleTop}" stroke="#111C1E" stroke-width="1.2"/>
  <line x1="${W - 470}" y1="${titleTop}" x2="${W - 470}" y2="${H - frame}" stroke="#111C1E" stroke-width="1.2"/>
  <text x="${frame + 18}" y="${titleTop + 26}" font-family="monospace" font-size="12" fill="#55666B">DRAWING NO</text>
  <text x="${frame + 18}" y="${titleTop + 48}" font-family="monospace" font-size="16" fill="#111C1E">${label(meta.drawingNumber, '—')}</text>
  <text x="${frame + 18}" y="${titleTop + 76}" font-family="monospace" font-size="12" fill="#55666B">ECR</text>
  <text x="${frame + 18}" y="${titleTop + 96}" font-family="monospace" font-size="14" fill="#111C1E">${label(meta.ecrNumber, '—')}</text>
  <text x="${W - 452}" y="${titleTop + 26}" font-family="monospace" font-size="12" fill="#55666B">HOLES</text>
  <text x="${W - 452}" y="${titleTop + 48}" font-family="monospace" font-size="15" fill="#111C1E">${d.holeCount} x Ø${d.holeDiameter} mm</text>
  <text x="${W - 452}" y="${titleTop + 76}" font-family="monospace" font-size="12" fill="#55666B">EDGE MARGIN</text>
  <text x="${W - 452}" y="${titleTop + 96}" font-family="monospace" font-size="15" fill="#111C1E">${d.edgeMargin} mm</text>
  <text x="${W - 232}" y="${titleTop + 26}" font-family="monospace" font-size="12" fill="#55666B">REV</text>
  <text x="${W - 232}" y="${titleTop + 48}" font-family="monospace" font-size="15" fill="#111C1E">${label(meta.revision, 'PROPOSED')}</text>
  <text x="${W - 232}" y="${titleTop + 76}" font-family="monospace" font-size="12" fill="#55666B">SCALE</text>
  <text x="${W - 232}" y="${titleTop + 96}" font-family="monospace" font-size="15" fill="#111C1E">NTS</text>
</svg>`;
}
