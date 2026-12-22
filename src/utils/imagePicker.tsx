import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(blob);
  });
}

export async function pickImageAsDataUrl(maxBytes = 1_500_000): Promise<string | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['image/png', 'image/jpeg', 'image/webp'],
    copyToCacheDirectory: true,
  });
  if (picked.canceled || !picked.assets?.length) return null;

  const asset = picked.assets[0];
  if (Platform.OS === 'web' && (asset as any).file) {
    const file: File = (asset as any).file;
    if (file.size > maxBytes) {
      throw new Error('Image is too large (max 1.5 MB)');
    }
    return blobToDataUrl(file);
  }

  const resp = await fetch(asset.uri);
  const blob = await resp.blob();
  if (blob.size > maxBytes) {
    throw new Error('Image is too large (max 1.5 MB)');
  }
  return blobToDataUrl(blob);
}