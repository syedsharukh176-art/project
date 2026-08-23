import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

export interface PhotoResult {
  base64: string;
  mimeType: string;
  previewUrl: string;
}

const MAX_FILE_SIZE = 4 * 1024 * 1024;

function fileToBase64(file: File): Promise<{ data: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve({ data: base64, mimeType: file.type || 'image/jpeg' });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function takeOrPickPhoto(): Promise<PhotoResult | null> {
  if (Capacitor.isNativePlatform()) {
    const photo = await Camera.getPhoto({
      quality: 80,
      resultType: CameraResultType.Base64,
      source: CameraSource.Prompt,
      allowEditing: false,
    });
    const mimeType = photo.format ? `image/${photo.format}` : 'image/jpeg';
    return {
      base64: photo.base64String ?? '',
      mimeType,
      previewUrl: `data:${mimeType};base64,${photo.base64String}`,
    };
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        resolve(null);
        return;
      }
      const { data, mimeType } = await fileToBase64(file);
      resolve({
        base64: data,
        mimeType,
        previewUrl: `data:${mimeType};base64,${data}`,
      });
    };
    input.click();
  });
}
