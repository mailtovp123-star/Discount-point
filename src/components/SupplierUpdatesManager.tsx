import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ImagePlus,
  MapPin,
  Pencil,
  Power,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { AdminPost, Supplier } from '../types';
import {
  buildActivatedLocationHierarchy,
  compressImageFileToDataUrl,
  encodePostLocationKey,
  formatPostLocationLabel,
} from '../utils/posts';
import {
  DEFAULT_IMAGE_ADJUSTMENT,
  PostImageAdjustControls,
  PostImageAdjustment,
  PostImageDisplay,
} from './PostImageView';

interface SupplierUpdatesManagerProps {
  suppliers: Supplier[];
  activatedKeys: string[];
  posts: AdminPost[];
  onCreatePost: (
    supplier: Supplier,
    draft: Omit<AdminPost, 'id' | 'createdAtLabel'>
  ) => void;
  onUpdatePost: (
    postId: string,
    updates: Partial<Omit<AdminPost, 'id' | 'createdAtLabel'>>
  ) => void;
  onDeletePost: (postId: string) => void;
}

export function SupplierUpdatesManager({
  suppliers,
  activatedKeys,
  posts,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
}: SupplierUpdatesManagerProps) {
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(
    suppliers[0]?.id || ''
  );
  const activeSupplier =
    suppliers.find((s) => s.id === selectedSupplierId) || suppliers[0];

  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageAdjustment, setImageAdjustment] = useState<PostImageAdjustment>({
    ...DEFAULT_IMAGE_ADJUSTMENT,
  });
  const [imageLoading, setImageLoading] = useState(false);

  const [entireMandal, setEntireMandal] = useState(false);
  const [selectedVillageKeys, setSelectedVillageKeys] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 2600);
  };

  const mandalKey = activeSupplier
    ? encodePostLocationKey(
        activeSupplier.state,
        activeSupplier.district,
        activeSupplier.mandal
      )
    : '';

  const villagesInMandal = useMemo(() => {
    if (!activeSupplier) return [];
    const hierarchy = buildActivatedLocationHierarchy(activatedKeys);
    const list =
      hierarchy.villagesByStateDistrictMandal[
        `${activeSupplier.state}|||${activeSupplier.district}|||${activeSupplier.mandal}`
      ] || [];
    const ensured = list.includes(activeSupplier.village)
      ? list
      : [activeSupplier.village, ...list].filter(Boolean);
    return ensured.map((village) => ({
      village,
      key: encodePostLocationKey(
        activeSupplier.state,
        activeSupplier.district,
        activeSupplier.mandal,
        village
      ),
    }));
  }, [activeSupplier, activatedKeys]);

  const myPosts = useMemo(() => {
    const mySupplierIds = new Set(suppliers.map((s) => s.id));
    return posts.filter(
      (p) => p.postType === 'update' && p.supplierId && mySupplierIds.has(p.supplierId)
    );
  }, [posts, suppliers]);

  const resetForm = () => {
    setEditingPostId(null);
    setTitle('');
    setTextContent('');
    setImageUrl('');
    setImageAdjustment({ ...DEFAULT_IMAGE_ADJUSTMENT });
    setEntireMandal(false);
    setSelectedVillageKeys([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageLoading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setImageUrl(compressed);
      showNotice('success', 'Image attached and optimized.');
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Unable to process the selected image.'
      );
    } finally {
      setImageLoading(false);
    }
  };

  const toggleVillageKey = (key: string) => {
    setEntireMandal(false);
    setSelectedVillageKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleStartEdit = (post: AdminPost) => {
    if (post.supplierId && suppliers.some((s) => s.id === post.supplierId)) {
      setSelectedSupplierId(post.supplierId);
    }
    setEditingPostId(post.id);
    setTitle(post.title || '');
    setTextContent(post.textContent || '');
    setImageUrl(post.imageUrl || '');
    setImageAdjustment({
      imageFit: post.imageFit || 'cover',
      imageAspect: post.imageAspect || 'auto',
      imagePosition: post.imagePosition || 'center',
      imageZoom: post.imageZoom || 1,
    });
    const isMandalSelected =
      mandalKey.length > 0 && post.targetLocationKeys.includes(mandalKey);
    if (isMandalSelected || post.targetLocationKeys.some((k) => k.split('|||').length === 3)) {
      setEntireMandal(true);
      setSelectedVillageKeys([]);
    } else {
      setEntireMandal(false);
      setSelectedVillageKeys(post.targetLocationKeys || []);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSupplier) return;

    const cleanTitle = title.trim();
    const cleanText = textContent.trim();
    const cleanImage = imageUrl.trim();

    if (!cleanTitle) {
      showNotice('error', 'Please enter a Title name for your Update post.');
      return;
    }
    if (!cleanText && !cleanImage) {
      showNotice('error', 'Add text, an image, or both before publishing.');
      return;
    }

    const targetLocationKeys = entireMandal ? [mandalKey] : selectedVillageKeys;
    if (targetLocationKeys.length === 0) {
      showNotice(
        'error',
        `Select at least one village in ${activeSupplier.mandal} Mandal or choose Entire ${activeSupplier.mandal} Mandal.`
      );
      return;
    }

    if (editingPostId) {
      onUpdatePost(editingPostId, {
        title: cleanTitle,
        textContent: cleanText,
        imageUrl: cleanImage,
        imageFit: imageAdjustment.imageFit,
        imageAspect: imageAdjustment.imageAspect,
        imagePosition: imageAdjustment.imagePosition,
        imageZoom: imageAdjustment.imageZoom,
        allLocations: false,
        targetLocationKeys,
      });
      showNotice('success', 'Update post saved.');
      resetForm();
      return;
    }

    onCreatePost(activeSupplier, {
      postType: 'update',
      title: cleanTitle,
      textContent: cleanText || undefined,
      imageUrl: cleanImage || undefined,
      imageFit: cleanImage ? imageAdjustment.imageFit : undefined,
      imageAspect: cleanImage ? imageAdjustment.imageAspect : undefined,
      imagePosition: cleanImage ? imageAdjustment.imagePosition : undefined,
      imageZoom: cleanImage ? imageAdjustment.imageZoom : undefined,
      isActive: true,
      allLocations: false,
      targetLocationKeys,
      supplierId: activeSupplier.id,
      authorName: activeSupplier.name,
    });
    showNotice('success', 'Update post published.');
    resetForm();
  };

  if (!activeSupplier) return null;

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Create / Edit Supplier Update Post Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border-2 border-slate-300/90 border-t-4 border-t-amber-500 shadow-[0_14px_30px_-8px_rgba(15,23,42,0.16),0_4px_12px_-2px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </span>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              {editingPostId ? 'Edit Update Post' : 'Create Update Post'}
            </h2>
          </div>
          {editingPostId && (
            <button
              type="button"
              onClick={resetForm}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        {suppliers.length > 1 && !editingPostId && (
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Supplier Store / Mandal
            </label>
            <select
              value={activeSupplier.id}
              onChange={(e) => {
                setSelectedSupplierId(e.target.value);
                setEntireMandal(false);
                setSelectedVillageKeys([]);
              }}
              className="w-full h-10 px-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 text-xs font-semibold text-slate-900 focus:outline-none focus:border-amber-500"
            >
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name} ({sup.village}, {sup.mandal} Mandal)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Title */}
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">Title Name</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={150}
            placeholder="e.g. Fresh Stock Arrived Today"
            className="w-full h-10 px-3 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
          />
        </div>

        {/* Text Content */}
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">
            Update Text (Text, Image, or both)
          </label>
          <textarea
            value={textContent}
            onChange={(e) => setTextContent(e.target.value)}
            maxLength={3000}
            rows={3}
            placeholder="Write your update for customers..."
            className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-300/90 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 resize-y"
          />
        </div>

        {/* Image Upload / URL + Image Adjust */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700">
            Update Image (Optional)
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              id="supplier-post-image-upload"
            />
            <label
              htmlFor="supplier-post-image-upload"
              className="h-9 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <ImagePlus className="w-4 h-4 text-amber-600" />
              <span>{imageLoading ? 'Processing...' : 'Upload Image'}</span>
            </label>

            <input
              type="url"
              value={imageUrl.startsWith('data:') ? '' : imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Or paste image link (https://...)"
              className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
            />

            {imageUrl && (
              <button
                type="button"
                onClick={() => {
                  setImageUrl('');
                  setImageAdjustment({ ...DEFAULT_IMAGE_ADJUSTMENT });
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="h-9 px-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>

          <PostImageAdjustControls
            imageUrl={imageUrl}
            value={imageAdjustment}
            onChange={setImageAdjustment}
          />
        </div>

        {/* Location Selector (Scoped up to Supplier's Mandal) */}
        <div className="rounded-2xl border-2 border-slate-200/90 bg-slate-50/80 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span>Select Location ({activeSupplier.mandal} Mandal)</span>
            </span>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 cursor-pointer hover:bg-slate-50 transition">
            <input
              type="checkbox"
              checked={entireMandal}
              onChange={(e) => {
                setEntireMandal(e.target.checked);
                if (e.target.checked) setSelectedVillageKeys([]);
              }}
              className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            <span>Entire {activeSupplier.mandal} Mandal</span>
          </label>

          {!entireMandal && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600">
                Or select villages in {activeSupplier.mandal} Mandal:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {villagesInMandal.map(({ village, key }) => {
                  const isSelected = selectedVillageKeys.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleVillageKey(key)}
                      className={`h-8 px-3 rounded-lg border text-xs font-semibold transition ${
                        isSelected
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {village}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={imageLoading}
          className="w-full h-11 rounded-2xl bg-gradient-to-r from-[#FF0F39] to-[#FF511A] hover:brightness-105 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 transition"
        >
          {editingPostId ? (
            <>
              <Save className="w-4 h-4" />
              <span>Save Update Changes</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Publish Update Post</span>
            </>
          )}
        </button>
      </form>

      {/* Supplier's Existing Update Posts */}
      <div className="bg-white rounded-3xl border-2 border-slate-300/90 shadow-sm p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          Your Update Posts ({myPosts.length})
        </h3>

        {myPosts.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No update posts created yet.
          </p>
        ) : (
          <div className="space-y-3">
            {myPosts.map((post) => {
              const isEnabled = post.isActive !== false;
              return (
                <article
                  key={post.id}
                  className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        {post.title || '(No title)'}
                      </h4>
                      {post.createdAtLabel && (
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {post.createdAtLabel}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isEnabled) {
                              onUpdatePost(post.id, { isActive: true });
                              showNotice('success', 'Update enabled.');
                            }
                          }}
                          className={`h-7 px-2 rounded-md text-[11px] font-semibold transition ${
                            isEnabled
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Enable
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEnabled) {
                              onUpdatePost(post.id, { isActive: false });
                              showNotice('success', 'Update disabled.');
                            }
                          }}
                          className={`h-7 px-2 rounded-md text-[11px] font-semibold transition ${
                            !isEnabled
                              ? 'bg-amber-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Disable
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(post)}
                        className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onDeletePost(post.id);
                          if (editingPostId === post.id) resetForm();
                          showNotice('success', 'Update deleted.');
                        }}
                        className="h-7 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {post.imageUrl && (
                    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white max-w-xs">
                      <PostImageDisplay
                        src={post.imageUrl}
                        alt={post.title || 'Update image'}
                        imageFit={post.imageFit}
                        imageAspect={post.imageAspect}
                        imagePosition={post.imagePosition}
                        imageZoom={post.imageZoom}
                      />
                    </div>
                  )}

                  {post.textContent && (
                    <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                      {post.textContent}
                    </p>
                  )}

                  <div className="flex items-start gap-1.5 text-[11px] text-slate-600 pt-0.5">
                    <Power
                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                        isEnabled ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    />
                    <span>
                      <span className="font-semibold">Locations: </span>
                      {post.targetLocationKeys.map(formatPostLocationLabel).join(', ')}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
