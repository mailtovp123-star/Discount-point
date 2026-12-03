import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Megaphone } from 'lucide-react';
import { AdminPost } from '../types';
import { PostImageDisplay } from './PostImageView';

interface CustomerPostsProps {
  posts: AdminPost[];
}

/**
 * Home Posts: festival wishes & important customer notices shown on the Order/Home screen.
 * Intentionally hides post titles from customers (title is Admin-only).
 * When multiple Home Posts exist, renders them in a horizontal side slide view.
 */
export function CustomerHomePosts({ posts }: CustomerPostsProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  if (posts.length === 0) return null;

  const safeIndex = Math.min(activeIndex, posts.length - 1);

  const scrollToSlide = (nextIdx: number) => {
    const wrapped = (nextIdx + posts.length) % posts.length;
    setActiveIndex(wrapped);
    const el = trackRef.current;
    if (el) {
      el.scrollTo({
        left: wrapped * el.clientWidth,
        behavior: 'smooth',
      });
    }
  };

  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== safeIndex && idx >= 0 && idx < posts.length) {
      setActiveIndex(idx);
    }
  };

  if (posts.length === 1) {
    const post = posts[0];
    return (
      <section aria-label="Home Notices" className="max-w-md mx-auto">
        <article className="rounded-2xl overflow-hidden bg-gradient-to-br from-rose-600 via-[#FF2B3A] to-amber-500 text-white shadow-md shadow-rose-900/15 border border-rose-400/50">
          {post.imageUrl && (
            <PostImageDisplay
              src={post.imageUrl}
              alt="Notice"
              imageFit={post.imageFit}
              imageAspect={post.imageAspect}
              imagePosition={post.imagePosition}
              imageZoom={post.imageZoom}
              containerClassName="bg-black/15"
            />
          )}
          {post.textContent && (
            <div className="px-4 py-3.5 text-center">
              <p className="text-sm sm:text-base font-bold leading-relaxed whitespace-pre-line drop-shadow-xs">
                {post.textContent}
              </p>
            </div>
          )}
        </article>
      </section>
    );
  }

  return (
    <section aria-label="Home Notices" className="max-w-md mx-auto space-y-2">
      <div className="relative rounded-2xl overflow-hidden shadow-md shadow-rose-900/15 border border-rose-400/50 bg-gradient-to-br from-rose-600 via-[#FF2B3A] to-amber-500">
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {posts.map((post) => (
            <article
              key={post.id}
              className="w-full shrink-0 snap-center text-white flex flex-col justify-between"
            >
              {post.imageUrl && (
                <PostImageDisplay
                  src={post.imageUrl}
                  alt="Notice"
                  imageFit={post.imageFit}
                  imageAspect={post.imageAspect}
                  imagePosition={post.imagePosition}
                  imageZoom={post.imageZoom}
                  containerClassName="bg-black/15"
                />
              )}
              {post.textContent && (
                <div className="px-4 py-3 text-center">
                  <p className="text-sm sm:text-base font-bold leading-relaxed whitespace-pre-line drop-shadow-xs">
                    {post.textContent}
                  </p>
                </div>
              )}
            </article>
          ))}
        </div>

        {/* Side Slide Arrow Controls */}
        <button
          type="button"
          onClick={() => scrollToSlide(safeIndex - 1)}
          aria-label="Previous slide"
          className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-xs transition"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => scrollToSlide(safeIndex + 1)}
          aria-label="Next slide"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-xs transition"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Bottom Slide Dots + Counter Bar */}
        <div className="px-3 py-2 bg-black/25 backdrop-blur-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {posts.map((post, idx) => (
              <button
                key={post.id}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => scrollToSlide(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === safeIndex
                    ? 'w-5 bg-white'
                    : 'w-2 bg-white/50 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
          <span className="text-[11px] font-bold text-white/95 tabular-nums">
            {safeIndex + 1} / {posts.length}
          </span>
        </div>
      </div>
    </section>
  );
}

/**
 * Announcement Posts: shown directly under OrderMaker on a clearly separate background
 * so they remain visually distinct from the order-making card.
 */
export function CustomerAnnouncementPosts({ posts }: CustomerPostsProps) {
  if (posts.length === 0) return null;

  return (
    <section
      aria-label="Announcements"
      className="max-w-md mx-auto rounded-3xl bg-slate-900 text-slate-50 border border-slate-800 shadow-lg p-4 space-y-3"
    >
      <div className="flex items-center gap-2 text-xs font-bold text-amber-300 tracking-wide">
        <Megaphone className="w-4 h-4 shrink-0" />
        <span>Announcements</span>
      </div>

      <div className="space-y-3">
        {posts.map((post) => (
          <article
            key={post.id}
            className="rounded-2xl bg-slate-800/90 border border-slate-700/80 overflow-hidden"
          >
            {post.imageUrl && (
              <PostImageDisplay
                src={post.imageUrl}
                alt={post.title || 'Announcement'}
                imageFit={post.imageFit}
                imageAspect={post.imageAspect}
                imagePosition={post.imagePosition}
                imageZoom={post.imageZoom}
                containerClassName="bg-slate-950/50 border-b border-slate-700/70"
              />
            )}

            <div className="p-3.5 space-y-1.5">
              {post.title && (
                <h3 className="text-sm font-extrabold text-white leading-snug">
                  {post.title}
                </h3>
              )}
              {post.textContent && (
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                  {post.textContent}
                </p>
              )}
              {post.createdAtLabel && (
                <div className="pt-0.5 text-[11px] text-slate-400 tabular-nums">
                  {post.createdAtLabel}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
