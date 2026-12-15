'use client';
// Drag-and-drop / click-to-browse logo box, shared by Settings -> PDF and Settings -> Account
import { useRef, useState, useCallback } from 'react';

export default function LogoDropzone({ preview, onFile, onRemove, height }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped && (dropped.type === 'image/png' || dropped.type === 'image/jpeg')) {
      onFile(dropped);
    }
  }, [onFile]);

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`w-full border-2 border-dashed rounded-lg transition-colors flex flex-col items-center justify-center text-center ${
        dragging
          ? 'border-blue-400 bg-blue-50'
          : preview
            ? 'border-gray-200 bg-white'
            : 'border-gray-300 bg-gray-50 hover:border-gray-400 hover:bg-gray-100 cursor-pointer'
      }`}
      style={height ? { height: `${height}px` } : { minHeight: '140px' }}
      onClick={() => !preview && inputRef.current?.click()}
    >
      {preview ? (
        <div className="p-4 flex flex-col items-center gap-3 w-full">
          <img src={preview} alt="Logo preview" className="max-h-20 max-w-full object-contain" />
          <div className="flex gap-2">
            <button type="button"
              onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
              className="px-3 py-1 text-xs font-medium border border-gray-300 text-gray-600 rounded-md hover:bg-gray-50 transition-colors">
              Replace
            </button>
            {onRemove && (
              <button type="button"
                onClick={(e) => { e.stopPropagation(); onRemove(); }}
                className="px-3 py-1 text-xs font-medium border border-gray-200 text-gray-900 rounded-md hover:bg-gray-50 transition-colors">
                Remove
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="p-5 space-y-2">
          <svg className="mx-auto h-7 w-7 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <p className="text-xs text-gray-400">Drag & drop or click to browse</p>
        </div>
      )}
      <input ref={inputRef} type="file" accept="image/png,image/jpeg" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
    </div>
  );
}

