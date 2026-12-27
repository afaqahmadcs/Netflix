import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { fetchAdminGenres, fetchAdminIndustries } from '../../services/adminService';
import ImageUploadField from './ImageUploadField';
import { cn } from '../../utils/formatters';

const CONTENT_TYPES = [
  { value: 'movie', label: 'Movie' },
  { value: 'web_series', label: 'Web Series' },
  { value: 'tv_show', label: 'TV Show' },
  { value: 'anime', label: 'Anime' },
  { value: 'documentary', label: 'Documentary' },
  { value: 'special', label: 'Special' },
];

const STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'archived', label: 'Archived' },
];

function slugify(val) {
  return String(val || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const INPUT_CLS =
  'w-full rounded-lg border border-white/15 bg-[#0f1315] px-3 py-2 text-[13.5px] text-white placeholder:text-[#6b7280] focus:border-[#E50914] focus:outline-none focus:ring-1 focus:ring-[#E50914]/50';
const LABEL_CLS = 'mb-1 block text-[12px] font-semibold text-[#d4d4d8]';

export default function TitleForm({
  initialData = null,
  onSubmit,
  submitting = false,
  submitLabel = 'Save Title',
  errorMessage = '',
}) {
  const isEditing = Boolean(initialData?.id);
  const [slugTouched, setSlugTouched] = useState(isEditing);
  const [industries, setIndustries] = useState([]);
  const [genres, setGenres] = useState([]);

  const [form, setForm] = useState({
    title: initialData?.title || '',
    slug: initialData?.slug || '',
    original_title: initialData?.original_title || '',
    content_type: initialData?.content_type || 'movie',
    status: initialData?.status || 'draft',
    industry_id: initialData?.industry_id || '',
    short_description: initialData?.short_description || '',
    synopsis: initialData?.synopsis || '',
    release_year: initialData?.release_year ?? '',
    release_date: initialData?.release_date || '',
    runtime_minutes: initialData?.runtime_minutes ?? '',
    total_seasons: initialData?.total_seasons ?? '',
    episode_count: initialData?.episode_count ?? '',
    language: initialData?.language || '',
    country: initialData?.country || '',
    director: initialData?.director || '',
    age_rating: initialData?.age_rating || '',
    maturity_notes: initialData?.maturity_notes || '',
    cast_text: Array.isArray(initialData?.cast_members)
      ? initialData.cast_members.map((c) => (typeof c === 'string' ? c : c?.name)).filter(Boolean).join(', ')
      : '',
    poster_url: initialData?.poster_url || '',
    backdrop_url: initialData?.backdrop_url || '',
    thumbnail_url: initialData?.thumbnail_url || '',
    is_featured: Boolean(initialData?.is_featured),
    is_international: Boolean(initialData?.is_international),
    cinema_available: Boolean(initialData?.cinema_available),
  });

  const [selectedGenreIds, setSelectedGenreIds] = useState(() =>
    Array.isArray(initialData?.movie_genres)
      ? initialData.movie_genres.map((mg) => mg.genre_id || mg.genre?.id).filter(Boolean)
      : []
  );

  useEffect(() => {
    let alive = true;
    Promise.all([fetchAdminIndustries(), fetchAdminGenres()]).then(([indRes, genRes]) => {
      if (!alive) return;
      if (indRes.data) setIndustries(indRes.data);
      if (genRes.data) setGenres(genRes.data);
    });
    return () => {
      alive = false;
    };
  }, []);

  const setField = (key, value) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'title' && !slugTouched) {
        next.slug = slugify(value);
      }
      return next;
    });
  };

  const toggleGenre = (genreId) => {
    setSelectedGenreIds((prev) =>
      prev.includes(genreId) ? prev.filter((id) => id !== genreId) : [...prev, genreId]
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cast_members = form.cast_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() || slugify(form.title),
      original_title: form.original_title,
      content_type: form.content_type,
      status: form.status,
      industry_id: form.industry_id || null,
      short_description: form.short_description,
      synopsis: form.synopsis,
      release_year: form.release_year,
      release_date: form.release_date || null,
      runtime_minutes: form.runtime_minutes,
      total_seasons: form.total_seasons,
      episode_count: form.episode_count,
      language: form.language,
      country: form.country,
      director: form.director,
      age_rating: form.age_rating,
      maturity_notes: form.maturity_notes,
      cast_members,
      poster_url: form.poster_url,
      backdrop_url: form.backdrop_url,
      thumbnail_url: form.thumbnail_url,
      is_featured: form.is_featured,
      is_international: form.is_international,
      cinema_available: form.cinema_available,
    };

    onSubmit?.(payload, selectedGenreIds);
  };

  const isSeriesType = ['web_series', 'tv_show', 'anime'].includes(form.content_type);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {errorMessage && (
        <div className="rounded-lg border border-red-500/35 bg-red-950/45 px-4 py-3 text-[13.5px] text-red-300">
          {errorMessage}
        </div>
      )}

      {/* Identity */}
      <section className="space-y-4 rounded-xl border border-white/10 bg-[#111518] p-5 sm:p-6">
        <h2 className="border-b border-white/[0.08] pb-3 text-[16px] font-bold text-white">
          Basic Information
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className={LABEL_CLS}>Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="e.g. Oppenheimer"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Slug *</label>
            <input
              type="text"
              required
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setField('slug', e.target.value);
              }}
              placeholder="oppenheimer-2023"
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL_CLS}>Content Type</label>
            <select
              value={form.content_type}
              onChange={(e) => setField('content_type', e.target.value)}
              className={INPUT_CLS}
            >
              {CONTENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Status</label>
            <select
              value={form.status}
              onChange={(e) => setField('status', e.target.value)}
              className={INPUT_CLS}
            >
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Industry</label>
            <select
              value={form.industry_id}
              onChange={(e) => setField('industry_id', e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">Select industry…</option>
              {industries.map((ind) => (
                <option key={ind.id} value={ind.id}>{ind.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLS}>Original Title</label>
            <input
              type="text"
              value={form.original_title}
              onChange={(e) => setField('original_title', e.target.value)}
              placeholder="Optional"
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div>
          <label className={LABEL_CLS}>Short Description (Card &amp; Hero)</label>
          <textarea
            rows={2}
            value={form.short_description}
            onChange={(e) => setField('short_description', e.target.value)}
            placeholder="Concise 1–2 sentence hook shown on hero & hover cards…"
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>Full Synopsis</label>
          <textarea
            rows={4}
            value={form.synopsis}
            onChange={(e) => setField('synopsis', e.target.value)}
            placeholder="Full storyline description shown in More Info modal and Title Details…"
            className={INPUT_CLS}
          />
        </div>
      </section>

      {/* Metadata & Cast */}
      <section className="space-y-4 rounded-xl border border-white/10 bg-[#111518] p-5 sm:p-6">
        <h2 className="border-b border-white/[0.08] pb-3 text-[16px] font-bold text-white">
          Release Details &amp; Credits
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL_CLS}>Release Year</label>
            <input
              type="number"
              min={1888}
              max={2100}
              value={form.release_year}
              onChange={(e) => setField('release_year', e.target.value)}
              placeholder="2026"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Release Date</label>
            <input
              type="date"
              value={form.release_date}
              onChange={(e) => setField('release_date', e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Runtime (min)</label>
            <input
              type="number"
              min={1}
              max={600}
              value={form.runtime_minutes}
              onChange={(e) => setField('runtime_minutes', e.target.value)}
              placeholder="120"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Age Rating</label>
            <input
              type="text"
              value={form.age_rating}
              onChange={(e) => setField('age_rating', e.target.value)}
              placeholder="PG-13 / TV-MA / 16+"
              className={INPUT_CLS}
            />
          </div>
        </div>

        {isSeriesType && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>Total Seasons</label>
              <input
                type="number"
                min={1}
                max={200}
                value={form.total_seasons}
                onChange={(e) => setField('total_seasons', e.target.value)}
                placeholder="1"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Episode Count</label>
              <input
                type="number"
                min={1}
                max={5000}
                value={form.episode_count}
                onChange={(e) => setField('episode_count', e.target.value)}
                placeholder="10"
                className={INPUT_CLS}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className={LABEL_CLS}>Language</label>
            <input
              type="text"
              value={form.language}
              onChange={(e) => setField('language', e.target.value)}
              placeholder="English"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Country</label>
            <input
              type="text"
              value={form.country}
              onChange={(e) => setField('country', e.target.value)}
              placeholder="United States"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Director / Creator</label>
            <input
              type="text"
              value={form.director}
              onChange={(e) => setField('director', e.target.value)}
              placeholder="Optional"
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div>
          <label className={LABEL_CLS}>Cast Members (comma-separated)</label>
          <input
            type="text"
            value={form.cast_text}
            onChange={(e) => setField('cast_text', e.target.value)}
            placeholder="Actor One, Actor Two, Actor Three"
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className={LABEL_CLS}>Maturity Notes</label>
          <input
            type="text"
            value={form.maturity_notes}
            onChange={(e) => setField('maturity_notes', e.target.value)}
            placeholder="Optional content advisories"
            className={INPUT_CLS}
          />
        </div>
      </section>

      {/* Genres */}
      <section className="space-y-3 rounded-xl border border-white/10 bg-[#111518] p-5 sm:p-6">
        <h2 className="text-[16px] font-bold text-white">Genres</h2>
        {genres.length === 0 ? (
          <p className="text-[13px] text-[#9ca3af]">Loading genres…</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {genres.map((genre) => {
              const active = selectedGenreIds.includes(genre.id);
              return (
                <button
                  key={genre.id}
                  type="button"
                  onClick={() => toggleGenre(genre.id)}
                  className={cn(
                    'rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                    active
                      ? 'border-[#E50914] bg-[#E50914]/20 text-white'
                      : 'border-white/15 bg-white/[0.04] text-[#b3b3b3] hover:border-white/35 hover:text-white'
                  )}
                >
                  {genre.name}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Artwork */}
      <section className="space-y-4 rounded-xl border border-white/10 bg-[#111518] p-5 sm:p-6">
        <div className="border-b border-white/[0.08] pb-3">
          <h2 className="text-[16px] font-bold text-white">Artwork &amp; Media</h2>
          <p className="mt-0.5 text-[12px] text-[#9ca3af]">
            Paste image URLs or upload JPEG / PNG / WebP directly to Supabase Storage (<code>movie-artwork</code>).
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1fr_auto]">
          <ImageUploadField
            label="Backdrop URL (16:9 Hero & Banner)"
            value={form.backdrop_url}
            onChange={(v) => setField('backdrop_url', v)}
            folder="backdrops"
            aspect="video"
          />
          <ImageUploadField
            label="Thumbnail URL (16:9 Cards)"
            value={form.thumbnail_url}
            onChange={(v) => setField('thumbnail_url', v)}
            folder="thumbnails"
            aspect="video"
          />
          <ImageUploadField
            label="Poster (2:3)"
            value={form.poster_url}
            onChange={(v) => setField('poster_url', v)}
            folder="posters"
            aspect="poster"
          />
        </div>
      </section>

      {/* Flags & Submit */}
      <section className="flex flex-col justify-between gap-5 rounded-xl border border-white/10 bg-[#111518] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex flex-wrap gap-5 text-[13.5px] text-[#e5e5e7]">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={form.is_featured}
              onChange={(e) => setField('is_featured', e.target.checked)}
              className="h-4 w-4 rounded accent-[#E50914]"
            />
            Featured on Hero
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={form.is_international}
              onChange={(e) => setField('is_international', e.target.checked)}
              className="h-4 w-4 rounded accent-[#E50914]"
            />
            International
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={form.cinema_available}
              onChange={(e) => setField('cinema_available', e.target.checked)}
              className="h-4 w-4 rounded accent-[#E50914]"
            />
            Cinema Booking Enabled
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E50914] px-6 py-2.5 text-[14px] font-bold text-white transition-colors hover:bg-[#f6121d] disabled:opacity-60"
        >
          {submitting ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </section>
    </form>
  );
}
