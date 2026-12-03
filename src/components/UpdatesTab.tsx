import { Bell, Clock } from 'lucide-react';
import { AdminPost } from '../types';
import { PostImageDisplay } from './PostImageView';

interface UpdatesTabProps {
  posts: AdminPost[];
  locationLabel?: string;
}

export function UpdatesTab({ posts, locationLabel }: UpdatesTabProps) {
  return (
    <section aria-label="Updates" className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Updates</h1>
          <p className="text-xs text-slate-500">
            {locationLabel
              ? `Latest updates for ${locationLabel}`
              : 'Latest updates for your area'}
          </p>
        </div>
        {posts.length > 0 && (
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            {posts.length} {posts.length === 1 ? 'update' : 'updates'}
          </span>
        )}
      </div>

      {posts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-2.5 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-[#FF1F2D] flex items-center justify-center mx-auto">
            <Bell className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-slate-900">No updates yet</h2>
            <p className="text-xs text-slate-500">
              Updates published for your selected location will appear here.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <article
              key={post.id}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden"
            >
              {post.imageUrl && (
                <PostImageDisplay
                  src={post.imageUrl}
                  alt={post.title || 'Update image'}
                  imageFit={post.imageFit}
                  imageAspect={post.imageAspect}
                  imagePosition={post.imagePosition}
                  imageZoom={post.imageZoom}
                  containerClassName="bg-slate-100 border-b border-slate-200/70"
                />
              )}

              <div className="p-4 sm:p-5 space-y-2">
                {post.title && (
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
                    {post.title}
                  </h2>
                )}

                {post.textContent && (
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {post.textContent}
                  </p>
                )}

                {(post.createdAtLabel || post.authorName) && (
                  <div className="pt-1 flex items-center gap-2 flex-wrap text-[11px] font-medium text-slate-500 tabular-nums">
                    {post.createdAtLabel && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{post.createdAtLabel}</span>
                      </span>
                    )}
                    {post.authorName && (
                      <span>· {post.authorName}</span>
                    )}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
