import { GalleryImage } from '../types';

export async function getGalleryImages(latest = false): Promise<(GalleryImage & { id: string })[]> {
  const response = await fetch(latest ? '/api/gallery?latest=6' : '/api/gallery');
  if (!response.ok) throw Error('Failed to fetch gallery images');
  return (await response.json()).images;
}
// Keep the original 10 MB file picker limit. Send only the resized photo to D1.
async function resizePhoto(file: File): Promise<Blob> {
  const source = new Image();
  source.src = URL.createObjectURL(file);
  try {
    await source.decode();
    const w = source.naturalWidth,
      h = source.naturalHeight;
    if (!w || !h || w * h > 32000000) throw Error('Choose a valid image up to 32 megapixels.');
    const scale = Math.min(1, 960 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const context = canvas.getContext('2d');
    if (!context) throw Error('Image resizing is unavailable in this browser.');
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const encode = (type: string) =>
      new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.8));
    let blob = await encode('image/webp');
    if (blob?.type !== 'image/webp') blob = await encode('image/jpeg');
    if (!blob || blob.size > 1500000) throw Error('Please choose a smaller image.');
    return blob;
  } finally {
    URL.revokeObjectURL(source.src);
  }
}

/**
 * Upload a new image to the server
 */
export const uploadGalleryImage = async (
  file: File,
  title: string,
  alt: string
): Promise<{ success: boolean; message: string; totalImages: number }> => {
  const apiUrl = `/api/gallery/upload`;

  try {
    const formData = new FormData();
    const photo = await resizePhoto(file);
    formData.append('image', photo, photo.type === 'image/webp' ? 'photo.webp' : 'photo.jpg');
    formData.append('title', title);
    formData.append('alt', alt);

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'X-Care-Admin': '1' },
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to upload image');
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Error uploading image:', error);
    throw error;
  }
};

/**
 * Delete an image by stable ID
 */
export const deleteGalleryImage = async (
  id: string
): Promise<{ success: boolean; message: string }> => {
  const apiUrl = `/api/gallery/${encodeURIComponent(id)}`;

  try {
    const response = await fetch(apiUrl, {
      method: 'DELETE',
      headers: { 'X-Care-Admin': '1' },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to delete image');
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Error deleting image:', error);
    throw error;
  }
};

/**
 * Reset gallery to default images
 */
export const resetGallery = async (): Promise<{ success: boolean; message: string }> => {
  const apiUrl = `/api/gallery/reset`;

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'X-Care-Admin': '1' },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to reset gallery');
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Error resetting gallery:', error);
    throw error;
  }
};
