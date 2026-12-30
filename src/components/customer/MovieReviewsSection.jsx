import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Edit3,
  Loader2,
  MessageSquarePlus,
  Star,
  Trash2,
} from 'lucide-react';
import { useEngagement } from '../../context/EngagementContext';
import { ROUTES } from '../../routes/routePaths';
import { deleteMyReview, fetchMovieReviews, saveMyReview } from '../../services/reviewService';
import { cn, formatDate } from '../../utils/formatters';
import {
  computeReviewStats,
  formatReviewerLabel,
  MODERATION_STATUS_META,
  REVIEW_MAX_BODY_LENGTH,
  REVIEW_MAX_TITLE_LENGTH,
  REVIEW_MIN_BODY_LENGTH,
  sortReviews,
  validateReviewInput,
} from '../../utils/reviews';

function StarDisplay({ rating, size = 14 }) {
  const value = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          aria-hidden="true"
          className={n <= value ? 'fill-amber-400 text-amber-400' : 'text-white/20'}
        />
      ))}
    </span>
  );
}

function StarPicker({ value, onChange, disabled }) {
  const [hover, setHover] = useState(0);
  const active = hover || value;

  return (
    <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Star rating">
      <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => {
          const filled = n <= active;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`Rate ${n} ${n === 1 ? 'star' : 'stars'}`}
              disabled={disabled}
              onMouseEnter={() => setHover(n)}
              onFocus={() => setHover(n)}
              onBlur={() => setHover(0)}
              onClick={() => onChange(n)}
              className="rounded p-1 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-amber-400/70 disabled:cursor-not-allowed"
            >
              <Star
                size={24}
                aria-hidden="true"
                className={cn(
                  'transition-colors',
                  filled ? 'fill-amber-400 text-amber-400' : 'text-white/25 hover:text-white/50'
                )}
              />
            </button>
          );
        })}
      </div>
      <span className="text-[12.5px] font-medium text-[#bcbcc2]">
        {active > 0 ? `${active} / 5` : 'Select a rating'}
      </span>
    </div>
  );
}

export default function MovieReviewsSection({ movieId, movieTitle, compact = false }) {
  const { user, isAuthenticated, showToast } = useEngagement();
  const userId = user?.id || '';

  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sortBy, setSortBy] = useState('newest');

  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadReviews = useCallback(async () => {
    if (!movieId) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchMovieReviews(movieId);
      setReviews(rows);
    } catch (err) {
      setError(err?.message || 'Unable to load reviews right now.');
    } finally {
      setLoading(false);
    }
  }, [movieId]);

  useEffect(() => {
    loadReviews();
    setFormOpen(false);
    setConfirmDeleteId(null);
  }, [loadReviews]);

  const myReview = useMemo(
    () => (userId ? reviews.find((r) => r.userId === userId) || null : null),
    [reviews, userId]
  );

  const stats = useMemo(() => computeReviewStats(reviews), [reviews]);
  const sortedReviews = useMemo(
    () => sortReviews(reviews, sortBy, userId),
    [reviews, sortBy, userId]
  );

  const openCompose = () => {
    setFieldErrors({});
    setSubmitError(null);
    if (myReview) {
      setRating(myReview.rating);
      setTitle(myReview.title || '');
      setBody(myReview.body || '');
    } else {
      setRating(0);
      setTitle('');
      setBody('');
    }
    setFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const check = validateReviewInput({ rating, title, body });
    if (!check.ok) {
      setFieldErrors(check.errors);
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      const saved = await saveMyReview({
        movieId,
        userId,
        existingReviewId: myReview?.id || null,
        rating: check.value.rating,
        title: check.value.title,
        body: check.value.body,
      });
      setReviews((prev) => {
        const rest = prev.filter((r) => r.id !== saved.id);
        return [saved, ...rest];
      });
      setFormOpen(false);
      showToast?.(
        saved.moderationStatus === 'approved'
          ? 'Your review is now published.'
          : 'Review saved — pending moderation before appearing publicly.',
        'success'
      );
    } catch (err) {
      if (err?.fieldErrors) setFieldErrors(err.fieldErrors);
      setSubmitError(err?.message || 'Unable to save your review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId) => {
    setDeleting(true);
    setSubmitError(null);
    try {
      await deleteMyReview(reviewId, userId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setConfirmDeleteId(null);
      setFormOpen(false);
      showToast?.('Your review was deleted.', 'info');
    } catch (err) {
      setSubmitError(err?.message || 'Unable to delete your review.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section
      id="reviews"
      aria-labelledby="reviews-heading"
      className={cn('space-y-5', compact ? 'py-2' : 'max-w-5xl scroll-mt-24')}
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="reviews-heading"
            className={cn(
              'font-bold tracking-tight text-white',
              compact ? 'text-[18px]' : 'text-[22px]'
            )}
          >
            Audience Reviews &amp; Ratings
          </h2>
          <p className="mt-1 text-[13px] text-[#a1a1aa]">
            Viewer ratings and moderated reviews for {movieTitle || 'this title'}.
          </p>
        </div>

        {isAuthenticated ? (
          !formOpen && (
            <button
              type="button"
              onClick={openCompose}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-bold text-black transition-colors hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/50"
            >
              {myReview ? <Edit3 size={14} /> : <MessageSquarePlus size={15} />}
              {myReview ? 'Edit Your Review' : 'Write a Review'}
            </button>
          )
        ) : (
          <Link
            to={ROUTES.LOGIN}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-white/[0.14]"
          >
            Sign in to review
          </Link>
        )}
      </div>

      {/* Rating Summary + Distribution Bars */}
      <div
        className={cn(
          'grid grid-cols-1 gap-5 rounded-[16px] border border-white/[0.09] bg-[#18181b]/90 p-5',
          !compact && 'sm:grid-cols-[200px_1fr] sm:items-center sm:p-6'
        )}
      >
        <div className="flex flex-col items-start gap-1.5 sm:items-center sm:text-center">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-[40px] font-black leading-none tabular-nums text-white">
              {stats.average !== null ? stats.average.toFixed(1) : '—'}
            </span>
            <span className="text-[14px] font-medium text-[#8e8e93]">/ 5</span>
          </div>
          <StarDisplay rating={stats.average || 0} size={16} />
          <p className="text-[12px] text-[#a1a1aa]">
            {stats.approvedCount === 0
              ? 'No published ratings yet'
              : `${stats.approvedCount} published ${stats.approvedCount === 1 ? 'review' : 'reviews'}`}
          </p>
        </div>

        <div className="space-y-2">
          {stats.distribution.map((row) => (
            <div key={row.stars} className="flex items-center gap-3 text-[12px]">
              <span className="inline-flex w-8 shrink-0 items-center justify-end gap-0.5 tabular-nums text-[#d4d4d8]">
                {row.stars}
                <Star size={11} aria-hidden="true" className="fill-amber-400 text-amber-400" />
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#E50914] transition-all duration-300"
                  style={{ width: `${row.percent}%` }}
                />
              </div>
              <span className="w-9 shrink-0 text-right tabular-nums text-[#a1a1aa]">
                {row.count}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Write / Edit Review Form */}
      {formOpen && isAuthenticated && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 rounded-[16px] border border-white/[0.12] bg-[#161619] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[16px] font-bold text-white">
              {myReview ? 'Update Your Review' : `Review ${movieTitle || 'This Title'}`}
            </h3>
            <span className="text-[11.5px] text-amber-200/90">
              Reviews are moderated before appearing publicly.
            </span>
          </div>

          <div className="space-y-1.5">
            <StarPicker value={rating} onChange={setRating} disabled={submitting} />
            {fieldErrors.rating && (
              <p className="text-[12px] text-rose-300">{fieldErrors.rating}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`review-title-${movieId}`} className="text-[12.5px] font-semibold text-[#e5e5e7]">
              Headline <span className="font-normal text-[#8e8e93]">(optional)</span>
            </label>
            <input
              id={`review-title-${movieId}`}
              type="text"
              maxLength={REVIEW_MAX_TITLE_LENGTH}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              placeholder="Summarize your thoughts in a few words"
              className="w-full rounded-lg border border-white/15 bg-[#0f0f12] px-3.5 py-2.5 text-[13.5px] text-white placeholder-[#71717a] focus:border-white/45 focus:outline-none focus:ring-2 focus:ring-white/20"
            />
            {fieldErrors.title && (
              <p className="text-[12px] text-rose-300">{fieldErrors.title}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`review-body-${movieId}`} className="text-[12.5px] font-semibold text-[#e5e5e7]">
                Your Review
              </label>
              <span className="text-[11px] tabular-nums text-[#8e8e93]">
                {body.trim().length}/{REVIEW_MAX_BODY_LENGTH}
              </span>
            </div>
            <textarea
              id={`review-body-${movieId}`}
              rows={4}
              maxLength={REVIEW_MAX_BODY_LENGTH}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              disabled={submitting}
              placeholder={`Share what stood out (minimum ${REVIEW_MIN_BODY_LENGTH} characters)...`}
              className="w-full resize-y rounded-lg border border-white/15 bg-[#0f0f12] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white placeholder-[#71717a] focus:border-white/45 focus:outline-none focus:ring-2 focus:ring-white/20"
            />
            {fieldErrors.body && (
              <p className="text-[12px] text-rose-300">{fieldErrors.body}</p>
            )}
          </div>

          {submitError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-400/35 bg-rose-950/70 px-3 py-2 text-[12.5px] text-rose-100">
              <AlertCircle size={14} className="shrink-0" />
              {submitError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#E50914] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#c11119] disabled:opacity-60"
              >
                {submitting && <Loader2 size={14} className="animate-spin" />}
                {myReview ? 'Save Changes' : 'Submit Review'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setFormOpen(false);
                  setFieldErrors({});
                  setSubmitError(null);
                }}
                className="inline-flex h-10 items-center rounded-md border border-white/15 bg-white/[0.05] px-4 text-[13px] font-semibold text-[#e5e5e7] hover:bg-white/[0.12]"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Sort & Reviews List */}
      {loading ? (
        <div className="flex items-center gap-2.5 py-6 text-[13px] text-[#a1a1aa]">
          <Loader2 size={16} className="animate-spin text-[#E50914]" />
          Loading reviews...
        </div>
      ) : error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-950/50 px-4 py-3 text-[13px] text-rose-100">
          <AlertCircle size={15} className="shrink-0" />
          {error}
        </div>
      ) : sortedReviews.length === 0 ? (
        <div className="rounded-[14px] border border-dashed border-white/15 bg-[#161619]/60 px-5 py-8 text-center">
          <p className="text-[14px] font-semibold text-white">Be the first to review</p>
          <p className="mt-1 text-[12.5px] text-[#a1a1aa]">
            No published reviews yet for {movieTitle || 'this title'}.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedReviews.length > 1 && (
            <div className="flex items-center justify-end gap-2">
              <label htmlFor={`reviews-sort-${movieId}`} className="text-[12px] text-[#a1a1aa]">
                Sort by
              </label>
              <select
                id={`reviews-sort-${movieId}`}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded-md border border-white/15 bg-[#18181b] px-2.5 py-1.5 text-[12px] font-medium text-white focus:border-white/40 focus:outline-none"
              >
                <option value="newest">Newest</option>
                <option value="highest">Highest Rated</option>
                <option value="lowest">Lowest Rated</option>
              </select>
            </div>
          )}

          {sortedReviews.map((review) => {
            const isOwn = Boolean(userId && review.userId === userId);
            const modMeta = MODERATION_STATUS_META[review.moderationStatus] || MODERATION_STATUS_META.pending;
            const dateLabel = formatDate(review.updatedAt || review.createdAt);

            return (
              <article
                key={review.id}
                className={cn(
                  'space-y-2.5 rounded-[14px] border p-4 sm:p-5',
                  isOwn
                    ? 'border-white/20 bg-[#1c1c21]'
                    : 'border-white/[0.08] bg-[#161619]'
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StarDisplay rating={review.rating} size={13} />
                      <span className="text-[12.5px] font-semibold text-white">
                        {formatReviewerLabel(review, userId)}
                      </span>
                      {dateLabel && (
                        <span className="text-[11.5px] text-[#8e8e93]">{dateLabel}</span>
                      )}
                      {isOwn && review.moderationStatus !== 'approved' && (
                        <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
                          {modMeta.label}
                        </span>
                      )}
                    </div>
                    {review.title && (
                      <h3 className="text-[15px] font-bold text-white">{review.title}</h3>
                    )}
                  </div>

                  {isOwn && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={openCompose}
                        aria-label="Edit your review"
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-2.5 text-[11.5px] font-semibold text-[#e5e5e7] hover:bg-white/[0.12]"
                      >
                        <Edit3 size={12} />
                        Edit
                      </button>
                      {confirmDeleteId === review.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => handleDelete(review.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-md bg-rose-600 px-2.5 text-[11.5px] font-bold text-white hover:bg-rose-500 disabled:opacity-60"
                          >
                            {deleting && <Loader2 size={11} className="animate-spin" />}
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex h-8 items-center rounded-md border border-white/15 px-2 text-[11.5px] text-[#d4d4d8] hover:bg-white/10"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(review.id)}
                          aria-label="Delete your review"
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-rose-400/30 bg-rose-500/10 px-2.5 text-[11.5px] font-semibold text-rose-200 hover:bg-rose-500/20"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-[#d4d4d8]">
                  {review.body}
                </p>

                {isOwn && review.moderationStatus === 'pending' && (
                  <p className="text-[11.5px] text-amber-200/80">
                    Visible only to you until approved by moderation.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
