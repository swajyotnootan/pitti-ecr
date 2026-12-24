import { DrawingHighlightAnnotation, HighlightKind } from '@/types/qms';
import { drawingImage } from './drawingImage';

export const HIGHLIGHT_COLORS: Record<
  HighlightKind,
  { stroke: string; fill: string; badge: string; label: string }
> = {
  CHANGED: {
    stroke: '#EF4444',
    fill: 'rgba(239, 68, 68, 0.18)',
    badge: '#DC2626',
    label: 'Changed Area',
  },
  ADDED: {
    stroke: '#22C55E',
    fill: 'rgba(34, 197, 94, 0.18)',
    badge: '#16A34A',
    label: 'Added Feature',
  },
  REMOVED: {
    stroke: '#F97316',
    fill: 'rgba(249, 115, 22, 0.18)',
    badge: '#EA580C',
    label: 'Removed Feature',
  },
};

function isWebCanvasAvailable(): boolean {
  return typeof document !== 'undefined' && typeof Image !== 'undefined';
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Converts an SVG markup string or any URL (auth API URL, data URL, blob URL)
 * into a crisp white-background raster PNG data URL ready for canvas comparison and OpenPDF.
 */
export async function toRasterPngDataUrl(
  source: string,
  targetMaxWidth = 1100
): Promise<string> {
  if (!source) return '';
  if (!isWebCanvasAvailable()) return source;

  let resolvedSrc = source.trim();
  if (resolvedSrc.startsWith('<svg')) {
    resolvedSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(resolvedSrc)}`;
  } else if (!resolvedSrc.startsWith('data:') && !resolvedSrc.startsWith('blob:')) {
    resolvedSrc = await drawingImage(resolvedSrc);
  }
  if (!resolvedSrc) return '';

  const img = await loadHtmlImage(resolvedSrc);
  const natW = img.naturalWidth || img.width || 900;
  const natH = img.naturalHeight || img.height || 520;
  const scale = natW > targetMaxWidth ? targetMaxWidth / natW : 1;
  const w = Math.max(320, Math.round(natW * scale));
  const h = Math.max(200, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return resolvedSrc;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

export async function fileToRasterPngDataUrl(file: File): Promise<string> {
  if (!isWebCanvasAvailable()) return '';
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) {
    // Convert PDF Blob URL via drawingImage (pdf.js page-1 rasterizer)
    const blobUrl = URL.createObjectURL(file);
    try {
      const dataUrl = await drawingImage(blobUrl);
      return await toRasterPngDataUrl(dataUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return await toRasterPngDataUrl(rawDataUrl);
}

export function dataUrlToPngBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const byteStr = atob(parts[1] || '');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const buf = new Uint8Array(byteStr.length);
  for (let i = 0; i < byteStr.length; i++) {
    buf[i] = byteStr.charCodeAt(i);
  }
  return new Blob([buf], { type: mime });
}

export interface VisualDiffResult {
  annotations: DrawingHighlightAnnotation[];
  diffHeatmapDataUrl: string;
  changedRatioPercent: number;
}

/**
 * Aligns Old and New drawing images to a shared resolution and runs a
 * grid-clustered pixel-difference detector. Classifies dense additions vs
 * removals vs changes so Marketing/Engineering can inspect & refine them manually.
 */
export async function computeVisualDiff(
  oldPngDataUrl: string,
  newPngDataUrl: string
): Promise<VisualDiffResult> {
  if (!isWebCanvasAvailable() || !oldPngDataUrl || !newPngDataUrl) {
    return { annotations: [], diffHeatmapDataUrl: '', changedRatioPercent: 0 };
  }

  const [oldImg, newImg] = await Promise.all([
    loadHtmlImage(oldPngDataUrl),
    loadHtmlImage(newPngDataUrl),
  ]);

  const W = Math.min(900, Math.max(oldImg.naturalWidth || 800, newImg.naturalWidth || 800));
  const aspect =
    (newImg.naturalHeight || 500) / Math.max(1, newImg.naturalWidth || 800);
  const H = Math.max(240, Math.round(W * aspect));

  const cOld = document.createElement('canvas');
  cOld.width = W;
  cOld.height = H;
  const ctxOld = cOld.getContext('2d')!;
  ctxOld.fillStyle = '#FFFFFF';
  ctxOld.fillRect(0, 0, W, H);
  ctxOld.drawImage(oldImg, 0, 0, W, H);

  const cNew = document.createElement('canvas');
  cNew.width = W;
  cNew.height = H;
  const ctxNew = cNew.getContext('2d')!;
  ctxNew.fillStyle = '#FFFFFF';
  ctxNew.fillRect(0, 0, W, H);
  ctxNew.drawImage(newImg, 0, 0, W, H);

  const dOld = ctxOld.getImageData(0, 0, W, H).data;
  const dNew = ctxNew.getImageData(0, 0, W, H).data;

  // Build heatmap canvas
  const cHeat = document.createElement('canvas');
  cHeat.width = W;
  cHeat.height = H;
  const ctxHeat = cHeat.getContext('2d')!;
  ctxHeat.fillStyle = '#FFFFFF';
  ctxHeat.fillRect(0, 0, W, H);
  ctxHeat.globalAlpha = 0.35;
  ctxHeat.drawImage(newImg, 0, 0, W, H);
  ctxHeat.globalAlpha = 1;
  const heatImg = ctxHeat.getImageData(0, 0, W, H);
  const hd = heatImg.data;

  const cols = 28;
  const rows = 18;
  const cellW = W / cols;
  const cellH = H / rows;
  const cellStats: { changed: number; added: number; removed: number; total: number }[] =
    Array.from({ length: cols * rows }, () => ({
      changed: 0,
      added: 0,
      removed: 0,
      total: 0,
    }));

  let totalDiffPixels = 0;
  for (let y = 0; y < H; y++) {
    const ry = Math.min(rows - 1, Math.floor(y / cellH));
    for (let x = 0; x < W; x++) {
      const rx = Math.min(cols - 1, Math.floor(x / cellW));
      const idx = (y * W + x) * 4;
      const lumOld = 0.299 * dOld[idx] + 0.587 * dOld[idx + 1] + 0.114 * dOld[idx + 2];
      const lumNew = 0.299 * dNew[idx] + 0.587 * dNew[idx + 1] + 0.114 * dNew[idx + 2];
      const diff =
        Math.abs(dOld[idx] - dNew[idx]) +
        Math.abs(dOld[idx + 1] - dNew[idx + 1]) +
        Math.abs(dOld[idx + 2] - dNew[idx + 2]);

      const cell = cellStats[ry * cols + rx];
      cell.total++;

      if (diff > 65) {
        totalDiffPixels++;
        const oldDark = lumOld < 215;
        const newDark = lumNew < 215;
        if (!oldDark && newDark) {
          cell.added++;
          hd[idx] = 22;
          hd[idx + 1] = 163;
          hd[idx + 2] = 74;
        } else if (oldDark && !newDark) {
          cell.removed++;
          hd[idx] = 234;
          hd[idx + 1] = 88;
          hd[idx + 2] = 12;
        } else {
          cell.changed++;
          hd[idx] = 239;
          hd[idx + 1] = 68;
          hd[idx + 2] = 68;
        }
        hd[idx + 3] = 255;
      }
    }
  }
  ctxHeat.putImageData(heatImg, 0, 0);

  // Connected-component clustering of active cells
  const active = cellStats.map((s) => s.changed + s.added + s.removed > Math.max(8, s.total * 0.025));
  const visited = new Array(cols * rows).fill(false);
  const annotations: DrawingHighlightAnnotation[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const start = r * cols + c;
      if (!active[start] || visited[start]) continue;
      const queue = [start];
      visited[start] = true;
      let minC = c,
        maxC = c,
        minR = r,
        maxR = r;
      let sumChanged = 0,
        sumAdded = 0,
        sumRemoved = 0;

      while (queue.length > 0) {
        const cur = queue.shift()!;
        const cr = Math.floor(cur / cols);
        const cc = cur % cols;
        minC = Math.min(minC, cc);
        maxC = Math.max(maxC, cc);
        minR = Math.min(minR, cr);
        maxR = Math.max(maxR, cr);
        sumChanged += cellStats[cur].changed;
        sumAdded += cellStats[cur].added;
        sumRemoved += cellStats[cur].removed;

        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            const nIdx = nr * cols + nc;
            if (active[nIdx] && !visited[nIdx]) {
              visited[nIdx] = true;
              queue.push(nIdx);
            }
          }
        }
      }

      const kind: HighlightKind =
        sumAdded > sumChanged * 1.4 && sumAdded > sumRemoved
          ? 'ADDED'
          : sumRemoved > sumChanged * 1.4 && sumRemoved > sumAdded
          ? 'REMOVED'
          : 'CHANGED';

      const padX = 0.01;
      const padY = 0.01;
      const x = Math.max(0, minC / cols - padX);
      const y = Math.max(0, minR / rows - padY);
      const w = Math.min(1 - x, (maxC - minC + 1) / cols + padX * 2);
      const h = Math.min(1 - y, (maxR - minR + 1) / rows + padY * 2);

      // Ignore tiny noise (< 0.15% area) or giant full-page mismatch (> 80%)
      if (w * h >= 0.002 && w * h <= 0.8) {
        annotations.push({
          id: `auto-${Date.now()}-${annotations.length + 1}`,
          kind,
          x,
          y,
          w,
          h,
          label: `Auto #${annotations.length + 1}`,
          source: 'AUTO',
        });
      }
    }
  }

  return {
    annotations: annotations.slice(0, 12),
    diffHeatmapDataUrl: cHeat.toDataURL('image/png'),
    changedRatioPercent: Number(((totalDiffPixels / (W * H)) * 100).toFixed(2)),
  };
}

/**
 * Superimposes Old (cool blue tint) and New (warm orange/red tint) onto one diagram
 * for visual alignment & dimension shift inspection.
 */
export async function renderOverlayDataUrl(
  oldPngDataUrl: string,
  newPngDataUrl: string,
  newOpacity = 0.55
): Promise<string> {
  if (!isWebCanvasAvailable() || !oldPngDataUrl || !newPngDataUrl) return '';
  const [oldImg, newImg] = await Promise.all([
    loadHtmlImage(oldPngDataUrl),
    loadHtmlImage(newPngDataUrl),
  ]);
  const W = Math.min(1000, Math.max(oldImg.naturalWidth || 800, newImg.naturalWidth || 800));
  const H = Math.max(
    260,
    Math.round((W * (newImg.naturalHeight || 500)) / Math.max(1, newImg.naturalWidth || 800))
  );

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  ctx.globalAlpha = 1 - newOpacity * 0.45;
  ctx.drawImage(oldImg, 0, 0, W, H);

  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = newOpacity;
  ctx.drawImage(newImg, 0, 0, W, H);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  return canvas.toDataURL('image/png');
}

/**
 * Draws highlight rectangles & numbered callout tags onto the New revision diagram PNG.
 */
export async function renderAnnotatedPngDataUrl(
  basePngDataUrl: string,
  annotations: DrawingHighlightAnnotation[]
): Promise<string> {
  if (!isWebCanvasAvailable() || !basePngDataUrl) return basePngDataUrl;
  const img = await loadHtmlImage(basePngDataUrl);
  const W = img.naturalWidth || 960;
  const H = img.naturalHeight || 560;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);

  annotations.forEach((ann, idx) => {
    const palette = HIGHLIGHT_COLORS[ann.kind] || HIGHLIGHT_COLORS.CHANGED;
    const rx = ann.x * W;
    const ry = ann.y * H;
    const rw = Math.max(20, ann.w * W);
    const rh = Math.max(20, ann.h * H);
    const shape = ann.shape || 'BOX';
    const deltaStr =
      ann.oldValue && ann.newValue
        ? `${ann.oldValue} -> ${ann.newValue}`
        : ann.newValue || ann.oldValue || '';
    const detailText = [ann.label, deltaStr].filter(Boolean).join(': ');
    const badgeText = `#${idx + 1}${detailText ? ` ${detailText}` : ` ${ann.kind}`}`;

    ctx.save();
    ctx.lineWidth = Math.max(2.5, Math.round(W / 300));
    ctx.strokeStyle = palette.stroke;
    ctx.fillStyle = palette.fill;

    if (shape === 'CIRCLE') {
      const cx = rx + rw / 2;
      const cy = ry + rh / 2;
      const radius = Math.max(10, Math.min(rw, rh) / 2);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Engineering center crosshair
      ctx.lineWidth = Math.max(1.5, Math.round(W / 450));
      ctx.beginPath();
      ctx.moveTo(cx - radius * 1.25, cy);
      ctx.lineTo(cx + radius * 1.25, cy);
      ctx.moveTo(cx, cy - radius * 1.25);
      ctx.lineTo(cx, cy + radius * 1.25);
      ctx.stroke();
    } else if (shape === 'TEXT') {
      const fontSize = Math.max(12, Math.round(W / 62));
      ctx.font = `bold ${fontSize}px Arial, sans-serif`;
      const metrics = ctx.measureText(badgeText);
      const boxW = Math.min(W * 0.55, metrics.width + 16);
      const boxH = fontSize + 12;
      const bx = Math.min(W - boxW - 6, Math.max(6, rx));
      const by = Math.min(H - boxH - 6, Math.max(6, ry));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeRect(bx, by, boxW, boxH);
      ctx.fillStyle = palette.badge;
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, bx + 8, by + boxH / 2);
      ctx.restore();
      return;
    } else {
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
    }

    const fontSize = Math.max(11, Math.round(W / 68));
    ctx.font = `bold ${fontSize}px Arial, sans-serif`;
    const metrics = ctx.measureText(badgeText);
    const pillW = Math.min(W * 0.5, metrics.width + 12);
    const pillH = fontSize + 8;
    const pillX = Math.min(W - pillW - 4, Math.max(4, rx));
    const pillY = ry - pillH - 2 >= 4 ? ry - pillH - 2 : Math.min(H - pillH - 4, ry + 4);

    ctx.fillStyle = palette.badge;
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, pillX + 6, pillY + pillH / 2);
    ctx.restore();
  });

  return canvas.toDataURL('image/png');
}

/**
 * Generates an official Pitti side-by-side landscape comparison sheet PNG
 * combining Old Revision + Highlighted New Revision + Legend + Summary.
 */
export async function renderCombinedSheetPngDataUrl(params: {
  oldPngDataUrl: string;
  newAnnotatedPngDataUrl: string;
  oldRevision: string;
  newRevision: string;
  drawingNumber: string;
  partName: string;
  highlightSummary: string;
  annotations: DrawingHighlightAnnotation[];
}): Promise<string> {
  if (!isWebCanvasAvailable()) return '';
  const {
    oldPngDataUrl,
    newAnnotatedPngDataUrl,
    oldRevision,
    newRevision,
    drawingNumber,
    partName,
    highlightSummary,
  } = params;

  const [oldImg, newImg] = await Promise.all([
    oldPngDataUrl ? loadHtmlImage(oldPngDataUrl) : Promise.resolve(null),
    newAnnotatedPngDataUrl ? loadHtmlImage(newAnnotatedPngDataUrl) : Promise.resolve(null),
  ]);

  const W = 1400;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Header strip
  ctx.fillStyle = '#EFF6FF';
  ctx.fillRect(10, 10, W - 20, 46);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText(
    `DRAWING COMPARISON: ${drawingNumber} — ${partName}`,
    24,
    38
  );

  // Legend on right of header
  const legendItems: Array<{ color: string; text: string }> = [
    { color: '#EF4444', text: 'Changed' },
    { color: '#22C55E', text: 'Added' },
    { color: '#F97316', text: 'Removed' },
  ];
  let lx = W - 340;
  legendItems.forEach((item) => {
    ctx.fillStyle = item.color;
    ctx.fillRect(lx, 25, 14, 14);
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(item.text, lx + 20, 37);
    lx += 105;
  });

  // Panel headers
  const panelTop = 64;
  const panelW = (W - 44) / 2;
  const panelH = 480;

  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(16, panelTop, panelW, 32);
  ctx.fillStyle = '#FFFBEB';
  ctx.fillRect(28 + panelW, panelTop, panelW, 32);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, panelTop, panelW, panelH);
  ctx.strokeRect(28 + panelW, panelTop, panelW, panelH);

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText(`OLD REVISION — ${oldRevision}`, 28, panelTop + 21);
  ctx.fillStyle = '#B45309';
  ctx.fillText(
    `NEW REVISION (HIGHLIGHTED) — ${newRevision}`,
    40 + panelW,
    panelTop + 21
  );

  const drawContained = (
    img: HTMLImageElement | null,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ) => {
    if (!img) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '14px Arial, sans-serif';
      ctx.fillText('No drawing image provided', bx + 20, by + bh / 2);
      return;
    }
    const iw = img.naturalWidth || 800;
    const ih = img.naturalHeight || 500;
    const scale = Math.min((bw - 16) / iw, (bh - 16) / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
  };

  drawContained(oldImg, 16, panelTop + 34, panelW, panelH - 36);
  drawContained(newImg, 28 + panelW, panelTop + 34, panelW, panelH - 36);

  // Footer summary
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(16, panelTop + panelH + 10, W - 32, 66);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(16, panelTop + panelH + 10, W - 32, 66);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('Change Summary:', 28, panelTop + panelH + 34);
  ctx.font = '13px Arial, sans-serif';
  ctx.fillText(
    (highlightSummary || 'No summary').slice(0, 155),
    150,
    panelTop + panelH + 34
  );
  ctx.fillStyle = '#64748B';
  ctx.font = '11px Arial, sans-serif';
  ctx.fillText(
    `Highlights: ${params.annotations.length} region(s) marked | Format Ref: MSMFT:F:1602`,
    28,
    panelTop + panelH + 58
  );

  return canvas.toDataURL('image/png');
}
