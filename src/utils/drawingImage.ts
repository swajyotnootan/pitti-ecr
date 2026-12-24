import { API_BASE_URL, getStoredToken } from '@/services/apiClient';
import { dxfToSvg } from '@/utils/dxfToSvg';

const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

function loadPdfJs(): Promise<any> {
  const w = window as any;
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PDFJS + 'pdf.min.js';
    s.onload = () => { w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; resolve(w.pdfjsLib); };
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

// Fetches a stored drawing with the login token and returns a picture of it.
// PDF (first page only) is converted on web; DXF is a partial preview.
export async function drawingImage(url?: string): Promise<string> {
  if (url?.startsWith('/')) url = API_BASE_URL + url;
  if (!url || !url.startsWith(API_BASE_URL)) return '';
  try {
    const token = await getStoredToken();
    const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) return '';
    const type = res.headers.get('content-type') || '';
    if (type.startsWith('text/plain')) {
      const { svg } = dxfToSvg(await res.text());
      return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : '';
    }
    if (type.includes('pdf')) {
      const lib = await loadPdfJs();
      const pdf = await lib.getDocument({ data: await res.arrayBuffer(), isEvalSupported: false }).promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      return canvas.toDataURL('image/png');
    }
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}
