/**
 * Core logic to enhance an image from a source URL (blob or base64).
 */
export const enhanceImageFromUrl = (srcUrl: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = srcUrl;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        reject(new Error("Could not get canvas context"));
        return;
      }

      canvas.width = img.width;
      canvas.height = img.height;

      // Draw original image
      ctx.drawImage(img, 0, 0);

      // Get image data
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      // Parameters for enhancement
      // High contrast helps separate text from background
      const contrast = 1.8; 
      const intercept = 128 * (1 - contrast);
      
      // Threshold for binarization (0-255)
      const threshold = 160;

      for (let i = 0; i < data.length; i += 4) {
        // 1. Grayscale (Luminosity method)
        let gray = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
        
        // 2. Apply Contrast
        gray = gray * contrast + intercept;
        
        // Clamping
        gray = Math.min(255, Math.max(0, gray));

        // 3. Soft Binarization (Scanner effect)
        // Instead of hard threshold, we push values towards 0 or 255 but keep some aliasing
        // to help the AI (which is better than old OCR engines at reading slightly soft text)
        if (gray > threshold) {
            // Push to white, but keep slightly off-white for lighter strokes
             gray = 240 + (gray - threshold) * (15 / (255 - threshold)); 
        } else {
            // Push to black/dark
            gray = gray * 0.8; 
        }
        
        // Ensure limits
        gray = Math.min(255, Math.max(0, gray));

        data[i] = gray;     // Red
        data[i + 1] = gray; // Green
        data[i + 2] = gray; // Blue
        // Alpha (data[i+3]) remains unchanged
      }

      ctx.putImageData(imageData, 0, 0);

      // Return as base64 string
      const enhancedBase64 = canvas.toDataURL('image/jpeg', 0.95);
      resolve(enhancedBase64);
    };
    img.onerror = (err) => reject(err);
  });
};

/**
 * Wrapper for File objects (original functionality)
 */
export const enhanceImageForOCR = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = async (event) => {
      try {
        const result = await enhanceImageFromUrl(event.target?.result as string);
        resolve(result);
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = (err) => reject(err);
  });
};

// Helper to just convert file to base64 without processing (for raw mode)
export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};