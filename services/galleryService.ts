import { GalleryImage } from '../types';

export async function getGalleryImages(): Promise<(GalleryImage & { id: string })[]> {
  const response = await fetch('/api/gallery');
  if (!response.ok) throw Error('Failed to fetch gallery images');
  return (await response.json()).images;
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
    formData.append('image', file);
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
