
import * as pdfjsLib from 'pdfjs-dist';

// Configure the worker. IMPORTANT: This must match the version imported in index.html
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs";

export class PdfProcessor {
  private pdfDoc: any = null;

  async load(file: File): Promise<number> {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    this.pdfDoc = await loadingTask.promise;
    return this.pdfDoc.numPages;
  }

  async getPageAsImage(pageNumber: number, scale = 2.0): Promise<string> {
    if (!this.pdfDoc) throw new Error("PDF not loaded");
    
    const page = await this.pdfDoc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    
    if (!context) throw new Error("Canvas context unavailable");

    canvas.height = viewport.height;
    canvas.width = viewport.width;

    const renderContext = {
      canvasContext: context,
      viewport: viewport,
    };

    await page.render(renderContext).promise;
    
    // Clean up resources allocated on the page.
    // This is critical for processing large PDFs without crashing the browser.
    page.cleanup();

    // Reduced quality to 0.8 to speed up transfer without significantly hurting OCR
    return canvas.toDataURL('image/jpeg', 0.8); 
  }
}
