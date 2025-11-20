import React, { useCallback } from 'react';
import { Upload, FileText, Image as ImageIcon } from 'lucide-react';

interface FileUploaderProps {
  onFileSelect: (file: File) => void;
}

const FileUploader: React.FC<FileUploaderProps> = ({ onFileSelect }) => {
  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        const file = e.dataTransfer.files[0];
        if (file.type.startsWith('image/') || file.type === 'application/pdf') {
          onFileSelect(file);
        } else {
          alert('Please upload an image or PDF file.');
        }
      }
    },
    [onFileSelect]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileSelect(e.target.files[0]);
    }
  };

  return (
    <div
      className="w-full max-w-xl mx-auto mt-8"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      <label
        htmlFor="file-upload"
        className="flex flex-col items-center justify-center w-full h-64 border-2 border-dashed border-indigo-300 rounded-2xl cursor-pointer bg-indigo-50/50 hover:bg-indigo-50 hover:border-indigo-500 transition-all duration-300 group"
      >
        <div className="flex flex-col items-center justify-center pt-5 pb-6 text-indigo-500">
          <div className="p-4 bg-white rounded-full shadow-sm mb-4 group-hover:scale-110 transition-transform duration-300">
            <Upload className="w-8 h-8" />
          </div>
          <p className="mb-2 text-lg font-semibold text-gray-700">
            Click to upload or drag & drop
          </p>
          <p className="text-sm text-gray-500 mb-4">
            Scanned Documents, Images (PNG, JPG) or PDF
          </p>
          <div className="flex gap-2">
             <span className="px-2 py-1 text-xs bg-indigo-100 text-indigo-700 rounded font-medium flex items-center gap-1">
                <ImageIcon className="w-3 h-3" /> Images
             </span>
             <span className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded font-medium flex items-center gap-1">
                <FileText className="w-3 h-3" /> PDF
             </span>
          </div>
        </div>
        <input
          id="file-upload"
          type="file"
          className="hidden"
          accept="image/*,application/pdf"
          onChange={handleInputChange}
        />
      </label>
    </div>
  );
};

export default FileUploader;
