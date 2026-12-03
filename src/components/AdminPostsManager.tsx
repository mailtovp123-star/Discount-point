import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Home,
  ImagePlus,
  MapPin,
  Megaphone,
  Pencil,
  Plus,
  Power,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminPost,
  AdminPostType,
} from '../types';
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

interface AdminPostsManagerProps {
  posts: AdminPost[];
  activatedKeys: string[];
  onCreatePost: (draft: Omit<AdminPost, 'id' | 'createdAtLabel'>) => void;
  onUpdatePost: (
    postId: string,
    updates: Partial<Omit<AdminPost, 'id' | 'createdAtLabel'>>
  ) => void;
  onDeletePost: (postId: string) => void;
  onNotice: (type: 'success' | 'error', text: string) => void;
}

const POST_CATEGORY_META: {
  type: AdminPostType;
  label: string;
  description: string;
}[] = [
  {
    type: 'update',
    label: 'Update Posts',
    description: 'Appears in the Customer Updates tab with title, text, and/or image.',
  },
  {
    type: 'announcement',
    label: 'Announcement Posts',
    description: 'Appears directly under Order Making in a separate announcement box.',
  },
  {
    type: 'home',
    label: 'Home Posts',
    description:
      'Festival wishes or important notices on Customer Home. Title is visible to Admin only.',
  },
];

export function AdminPostsManager({
  posts,
  activatedKeys,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onNotice,
}: AdminPostsManagerProps) {
  const [activePostType, setActivePostType] = useState<AdminPostType>('update');
  const [editingPostId, setEditingPostId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageAdjustment, setImageAdjustment] = useState<PostImageAdjustment>({
    ...DEFAULT_IMAGE_ADJUSTMENT,
  });
  const [imageLoading, setImageLoading] = useState(false);

  const [allLocations, setAllLocations] = useState(false);
  const [targetLocationKeys, setTargetLocationKeys] = useState<string[]>([]);

  const hierarchy = useMemo(
    () => buildActivatedLocationHierarchy(activatedKeys),
    [activatedKeys]
  );

  const [pickerState, setPickerState] = useState<string>(hierarchy.states[0] || '');
  const activeState = hierarchy.states.includes(pickerState)
    ? pickerState
    : hierarchy.states[0] || '';

  const districtOptions = activeState ? hierarchy.districtsByState[activeState] || [] : [];
  const [pickerDistrict, setPickerDistrict] = useState<string>(districtOptions[0] || '');
  const activeDistrict = districtOptions.includes(pickerDistrict)
    ? pickerDistrict
    : districtOptions[0] || '';

  const mandalOptions =
    activeState && activeDistrict
      ? hierarchy.mandalsByStateDistrict[`${activeState}|||${activeDistrict}`] || []
      : [];
  const [pickerMandal, setPickerMandal] = useState<string>('');
  const activeMandal = mandalOptions.includes(pickerMandal) ? pickerMandal : '';

  const villageOptions =
    activeState && activeDistrict && activeMandal
      ? hierarchy.villagesByStateDistrictMandal[
          `${activeState}|||${activeDistrict}|||${activeMandal}`
        ] || []
      : [];
  const [pickerVillage, setPickerVillage] = useState<string>('');
  const activeVillage = villageOptions.includes(pickerVillage) ? pickerVillage : '';

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredPosts = useMemo(
    () => posts.filter((p) => p.postType === activePostType),
    [posts, activePostType]
  );

  const countsByType = useMemo(() => {
    const counts: Record<AdminPostType, number> = {
      update: 0,
      announcement: 0,
      home: 0,
    };
    for (const p of posts) {
      counts[p.postType] = (counts[p.postType] || 0) + 1;
    }
    return counts;
  }, [posts]);

  const resetForm = (preserveType = true) => {
    setEditingPostId(null);
    setTitle('');
    setTextContent('');
    setImageUrl('');
    setImageAdjustment({ ...DEFAULT_IMAGE_ADJUSTMENT });
    setAllLocations(false);
    setTargetLocationKeys([]);
    if (!preserveType) setActivePostType('update');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSelectCategory = (type: AdminPostType) => {
    setActivePostType(type);
    resetForm(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageLoading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setImageUrl(compressed);
      onNotice('success', 'Image attached and optimized.');
    } catch (err) {
      onNotice(
        'error',
        err instanceof Error ? err.message : 'Unable to process the selected image.'
      );
    } finally {
      setImageLoading(false);
    }
  };

  const handleAddLocationTarget = () => {
    if (!activeState || !activeDistrict) {
      onNotice('error', 'Activate at least one village in Locations first.');
      return;
    }
    const key = encodePostLocationKey(
      activeState,
      activeDistrict,
      activeMandal || undefined,
      activeMandal && activeVillage ? activeVillage : undefined
    );
    setAllLocations(false);
    setTargetLocationKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const handleToggleQuickVillage = (key: string) => {
    setAllLocations(false);
    setTargetLocationKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleStartEditPost = (post: AdminPost) => {
    setActivePostType(post.postType);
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
    setAllLocations(post.allLocations);
    setTargetLocationKeys(post.targetLocationKeys || []);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanText = textContent.trim();
    const cleanImage = imageUrl.trim();

    if (activePostType === 'update' && !cleanTitle) {
      onNotice('error', 'Please enter a Title name for the Update Post.');
      return;
    }
    if (activePostType === 'home' && !cleanTitle) {
      onNotice('error', 'Please enter an Admin Title so you can identify this Home Post.');
      return;
    }
    if (!cleanText && !cleanImage) {
      onNotice('error', 'Add text, an image, or both before saving.');
      return;
    }
    if (!allLocations && targetLocationKeys.length === 0) {
      onNotice('error', 'Select at least one location or choose All Activated Locations.');
      return;
    }

    const finalKeys = allLocations ? [] : targetLocationKeys;

    if (editingPostId) {
      onUpdatePost(editingPostId, {
        postType: activePostType,
        title: cleanTitle,
        textContent: cleanText,
        imageUrl: cleanImage,
        imageFit: imageAdjustment.imageFit,
        imageAspect: imageAdjustment.imageAspect,
        imagePosition: imageAdjustment.imagePosition,
        imageZoom: imageAdjustment.imageZoom,
        allLocations,
        targetLocationKeys: finalKeys,
      });
      onNotice('success', 'Post updated.');
      resetForm(true);
      return;
    }

    onCreatePost({
      postType: activePostType,
      title: cleanTitle,
      textContent: cleanText || undefined,
      imageUrl: cleanImage || undefined,
      imageFit: cleanImage ? imageAdjustment.imageFit : undefined,
      imageAspect: cleanImage ? imageAdjustment.imageAspect : undefined,
      imagePosition: cleanImage ? imageAdjustment.imagePosition : undefined,
      imageZoom: cleanImage ? imageAdjustment.imageZoom : undefined,
      isActive: true,
      allLocations,
      targetLocationKeys: finalKeys,
    });
    onNotice('success', 'Post published.');
    resetForm(true);
  };

  const currentMeta = POST_CATEGORY_META.find((m) => m.type === activePostType)!;

  return (
    <div className="space-y-4">
      {/* 3 Post Category Buttons */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleSelectCategory('update')}
            className={`h-11 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
              activePostType === 'update'
                ? 'border-rose-500 bg-gradient-to-r from-[#FF0F39] to-[#FF511A] text-white shadow-xs'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Bell className="w-4 h-4 shrink-0" />
            <span>Update Posts ({countsByType.update})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectCategory('announcement')}
            className={`h-11 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
              activePostType === 'announcement'
                ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>Announcement Posts ({countsByType.announcement})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectCategory('home')}
            className={`h-11 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
              activePostType === 'home'
                ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Home Posts ({countsByType.home})</span>
          </button>
        </div>

        <p className="text-xs text-slate-600 px-1">{currentMeta.description}</p>
      </div>

      {/* Create / Edit Post Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            {editingPostId ? `Edit ${currentMeta.label}` : `Create ${currentMeta.label}`}
          </h2>
          {editingPostId && (
            <button
              type="button"
              onClick={() => resetForm(true)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        {/* Title Input */}
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">
            {activePostType === 'home'
              ? 'Title Name (Visible to Admin only — hidden from customers)'
              : activePostType === 'announcement'
              ? 'Title Name (Optional)'
              : 'Title Name'}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={150}
            placeholder={
              activePostType === 'home'
                ? 'e.g. Sankranti Wishes'
                : activePostType === 'announcement'
                ? 'e.g. Sunday Special Delivery'
                : 'e.g. New Stock Arrived'
            }
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
          />
        </div>

        {/* Text Input */}
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">
            Post Text (Text, Image, or both)
          </label>
          <textarea
            value={textContent}
            onChange={(e) => setTextContent(e.target.value)}
            maxLength={3000}
            rows={3}
            placeholder="Write your message here..."
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-500 resize-y"
          />
        </div>

        {/* Image Upload or URL */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700">
            Post Image (Optional)
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              id="admin-post-image-upload"
            />
            <label
              htmlFor="admin-post-image-upload"
              className="h-9 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <ImagePlus className="w-4 h-4 text-rose-600" />
              <span>{imageLoading ? 'Processing...' : 'Upload Image'}</span>
            </label>

            <input
              type="url"
              value={imageUrl.startsWith('data:') ? '' : imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Or paste image link (https://...)"
              className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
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

        {/* Multi-Location Selector (District / District+Mandal / District+Mandal+Village) */}
        <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <MapPin className="w-3.5 h-3.5 text-rose-600" />
              <span>Select Target Locations</span>
            </span>

            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allLocations}
                onChange={(e) => setAllLocations(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>All Activated Locations</span>
            </label>
          </div>

          {hierarchy.entries.length === 0 ? (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              No activated villages yet. Activate villages in the Locations tab first.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    State
                  </label>
                  <select
                    value={activeState}
                    onChange={(e) => {
                      setPickerState(e.target.value);
                      setPickerDistrict('');
                      setPickerMandal('');
                      setPickerVillage('');
                    }}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
                  >
                    {hierarchy.states.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    District
                  </label>
                  <select
                    value={activeDistrict}
                    onChange={(e) => {
                      setPickerDistrict(e.target.value);
                      setPickerMandal('');
                      setPickerVillage('');
                    }}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
                  >
                    {districtOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Mandal (Optional — leave All for entire District)
                  </label>
                  <select
                    value={activeMandal}
                    onChange={(e) => {
                      setPickerMandal(e.target.value);
                      setPickerVillage('');
                    }}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
                  >
                    <option value="">All Mandals (Entire District)</option>
                    {mandalOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Village (Optional — leave All for entire Mandal)
                  </label>
                  <select
                    value={activeVillage}
                    disabled={!activeMandal}
                    onChange={(e) => setPickerVillage(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-rose-500"
                  >
                    <option value="">
                      {activeMandal
                        ? 'All Villages (Entire Mandal)'
                        : 'Select a Mandal first'}
                    </option>
                    {villageOptions.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleAddLocationTarget}
                  className="h-9 px-3.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {activeMandal && activeVillage
                      ? `Add Village: ${activeVillage}`
                      : activeMandal
                      ? `Add Mandal: ${activeMandal}`
                      : `Add Entire District: ${activeDistrict}`}
                  </span>
                </button>
              </div>

              {/* Quick-select Activated Villages */}
              <div className="space-y-1.5 pt-1 border-t border-slate-200/80">
                <div className="text-[11px] font-semibold text-slate-600">
                  Quick Select Activated Villages (tap to add/remove multiple):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {hierarchy.entries.map((entry) => {
                    const isSelected =
                      !allLocations && targetLocationKeys.includes(entry.key);
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        onClick={() => handleToggleQuickVillage(entry.key)}
                        className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition ${
                          isSelected
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {entry.village}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Selected Targets Summary */}
          {allLocations ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800">
              Showing in: All Activated Locations
            </div>
          ) : targetLocationKeys.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600">
                Selected Locations ({targetLocationKeys.length}):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {targetLocationKeys.map((key) => (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-semibold text-slate-800"
                  >
                    <span>{formatPostLocationLabel(key)}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setTargetLocationKeys((prev) => prev.filter((k) => k !== key))
                      }
                      aria-label="Remove location"
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={imageLoading}
          className="w-full h-10 px-4 rounded-xl bg-gradient-to-r from-[#FF0F39] to-[#FF511A] hover:brightness-105 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60 transition"
        >
          {editingPostId ? (
            <>
              <Save className="w-4 h-4" />
              <span>Save Post Changes</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>Publish {currentMeta.label.replace(/s$/, '')}</span>
            </>
          )}
        </button>
      </form>

      {/* Existing Posts List for Selected Category */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          {currentMeta.label} ({filteredPosts.length})
        </h3>

        {filteredPosts.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No {currentMeta.label.toLowerCase()} created yet.
          </p>
        ) : (
          <div className="space-y-3">
            {filteredPosts.map((post) => {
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
                      {post.postType === 'home' && (
                        <div className="text-[11px] font-medium text-amber-700">
                          Admin-only title (hidden from customers)
                        </div>
                      )}
                      {post.authorName && (
                        <div className="text-[11px] font-medium text-indigo-700">
                          Posted by supplier: {post.authorName}
                        </div>
                      )}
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
                              onNotice('success', 'Post enabled.');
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
                              onNotice('success', 'Post disabled.');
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
                        onClick={() => handleStartEditPost(post)}
                        className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onDeletePost(post.id);
                          if (editingPostId === post.id) resetForm(true);
                          onNotice('success', 'Post deleted.');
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
                        alt={post.title || 'Post image'}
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
                      {post.allLocations
                        ? 'All Activated Locations'
                        : post.targetLocationKeys.map(formatPostLocationLabel).join(', ')}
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
