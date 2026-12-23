import { Platform } from 'react-native';
import { qmsApi } from '@/services/qmsApi';
import { getStoredToken } from '@/services/apiClient';

export async function fetchDrawing(id: number): Promise<Response> {
  const token = await getStoredToken();
  const res = await fetch(qmsApi.drawingFileUrl(id), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error(`Cannot open drawing (${res.status})`);
  return res;
}

export async function openDrawing(id: number, name: string) {
  if (Platform.OS !== 'web') throw new Error('Open drawing files from the web app');
  const url = URL.createObjectURL(await (await fetchDrawing(id)).blob());
  const a = document.createElement('a');
  a.href = url;
  if (/\.(dxf|svg)$/i.test(name)) a.download = name;
  else a.target = '_blank';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
