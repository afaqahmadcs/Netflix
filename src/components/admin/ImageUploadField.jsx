import { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Trash2, UploadCloud } from 'lucide-react';
import { uploadBucketImage } from '../../services/adminService';
import { cn } from '../../utils/formatters';

/**
 * Reusable artwork field supporting either direct URL input OR Supabase Storage upload
 * (strictly JPEG/PNG/WebP per Migration 004 — SVG blocked).
 */
export default function ImageUploadField({
  label,
  value = '',
  onChange,
  bucket = 'movie-artwork',
  folder = 'titles',
  aspect = 'video', // 'video' | 'poster'
  placeholder = 'https://... or upload an image',
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    const { data, error: upErr } = await uploadBucketImage(bucket, file, folder);
    setUploading(false);
    if (upErr) {
      setError(upErr.message || 'Image upload failed.');
      return;
    }
    if (data?.publicUrl) {
      onChange?.(data.publicUrl);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[12.5px] font-semibold text-[#d4d4d8]">{label}</label>
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11.5px] font-semibold text-white transition-colors hover:bg-white/[0.14] disabled:opacity-50"
          >
            {uploading ? <Loader2 size={12} className="animate-spin" /> : <UploadCloud size={12} />}
            {uploading ? 'Uploading…' : 'Upload'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange?.('')}
              aria-label={`Clear ${label}`}
              className="rounded-md p-1 text-[#a1a1aa] hover:bg-red-500/15 hover:text-red-400"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      <input
        type="text"
        value={value}
        onChange={(e) => {
          setError('');
          onChange?.(e.target.value);
        }}
        placeholder={placeholder}
        className="w-full rounded-lg border border-white/15 bg-[#0f1315] px-3 py-2 text-[13px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none focus:ring-1 focus:ring-[#E50914]/50"
      />

      {error && <p className="text-[12px] text-red-400">{error}</p>}

      <div
        className={cn(
          'relative overflow-hidden rounded-lg border border-white/10 bg-[#0b0e10]',
          aspect === 'poster' ? 'aspect-[2/3] w-28' : 'aspect-video w-full'
        )}
      >
        {value ? (
          <img
            src={value}
            alt={label}
            className="h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[#52525b]">
            <ImageIcon size={18} />
            <span className="text-[10.5px]">No image</span>
          </div>
        )}
      </div>
    </div>
  );
}
