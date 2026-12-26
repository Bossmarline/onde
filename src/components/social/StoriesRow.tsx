import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Upload, X } from 'lucide-react';
import { ROUTES } from '@/constants';
import type { StoryGroup } from '@/services';
import { Avatar, Button, Dialog, useToast } from '@/components/ui';
import { storyService } from '@/services';
import { VerifiedBadge } from './VerifiedBadge';
import { cn } from '@/lib/utilities';

export interface StoriesRowProps {
  groups: StoryGroup[];
  isAuthenticated: boolean;
  onSelectGroup: (groupIndex: number) => void;
  onStoryCreated: () => void;
}

export function StoriesRow({ groups, isAuthenticated, onSelectGroup, onStoryCreated }: StoriesRowProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { push } = useToast();

  const clearSelection = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    setCaption('');
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handlePublish = async () => {
    if (!selectedFile) return;
    setSubmitting(true);
    const res = await storyService.createStory(selectedFile, caption);
    setSubmitting(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Story upload failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Story shared', description: 'Visible to your followers for 24 hours.' });
    clearSelection();
    setComposerOpen(false);
    onStoryCreated();
  };

  return (
    <>
      <section aria-label="Stories" className="no-scrollbar -mx-3 flex items-start gap-3 overflow-x-auto px-3 py-1 sm:-mx-5 sm:px-5">
        {/* Left-most Create Post glass tile matching reference mockup */}
        <div className="flex shrink-0 flex-col items-center gap-1.5">
          <Link
            to={ROUTES.PROBLEMS_CREATE}
            aria-label="Create post"
            className="group relative flex h-[92px] w-[78px] flex-col items-center justify-center overflow-hidden rounded-[20px] border border-white/80 bg-gradient-to-b from-[#B9DBFF] via-[#DCEEFF] to-[#F3F8FF] shadow-[0_8px_22px_rgba(37,99,235,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97]"
          >
            {/* Subtle minimalist sky & horizon silhouette */}
            <svg
              aria-hidden="true"
              viewBox="0 0 80 92"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full opacity-55"
              preserveAspectRatio="none"
            >
              <path d="M0 52 L28 30 L52 46 L80 26 L80 92 L0 92 Z" fill="#9BC3EC" />
              <path d="M0 68 L22 50 L48 64 L80 48 L80 92 L0 92 Z" fill="#C9E0F7" />
            </svg>
            <span className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#192B40] shadow-[0_4px_12px_rgba(15,35,75,0.14)] transition-transform group-hover:rotate-90">
              <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span className="relative z-10 mt-1.5 text-center text-[10.5px] font-semibold leading-[1.15] text-[#192B40]">
              Create
              <br />
              Post
            </span>
          </Link>
        </div>

        {/* Optional Add Story trigger (real authenticated upload) */}
        {isAuthenticated && (
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              aria-label="Add story"
              className="group relative flex h-[70px] w-[70px] cursor-pointer items-center justify-center rounded-full bg-gradient-to-tr from-[#38BDF8] via-[#2563EB] to-[#60A5FA] p-[2.5px] shadow-[0_4px_14px_rgba(37,99,235,0.2)] transition-transform hover:scale-105 active:scale-95"
            >
              <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#1D6BFF] ring-2 ring-white">
                <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
              </span>
            </button>
            <span className="w-[72px] truncate text-center text-[11.5px] font-medium text-[var(--color-text-secondary)]">
              Add Story
            </span>
          </div>
        )}

        {/* Real active stories ONLY from followed users (and own) — zero fake/demo accounts */}
        {groups.map((group, idx) => (
          <div key={group.author_id} className="flex shrink-0 flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectGroup(idx)}
              aria-label={`View stories by ${group.author_display_name}`}
              className={cn(
                'relative flex h-[70px] w-[70px] cursor-pointer items-center justify-center rounded-full p-[2.5px] transition-transform hover:scale-105 active:scale-95',
                group.has_unseen
                  ? 'bg-gradient-to-tr from-[#F97316] via-[#EC4899] to-[#2563EB] shadow-[0_4px_14px_rgba(236,72,153,0.22)]'
                  : 'bg-[var(--color-border-strong)]',
              )}
            >
              <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white p-[2px]">
                <Avatar
                  name={group.author_display_name}
                  src={group.author_avatar_url ?? undefined}
                  size="lg"
                  className="h-full w-full"
                />
              </span>
            </button>
            <span className="inline-flex max-w-[78px] items-center justify-center gap-0.5 text-[11.5px] font-medium text-[var(--color-text-primary)]">
              <span className="truncate">{group.author_username}</span>
              {group.author_is_verified && <VerifiedBadge className="h-3 w-3" />}
            </span>
          </div>
        ))}

        {/* Honest subtle empty note when no followed user has an active story */}
        {groups.length === 0 && (
          <div className="flex h-[70px] items-center rounded-2xl border border-dashed border-[var(--color-border-subtle)] bg-white/55 px-4 text-[12px] text-[var(--color-text-muted)]">
            {isAuthenticated
              ? 'No active stories from people you follow right now.'
              : 'Sign in to view and share 24-hour stories with people you follow.'}
          </div>
        )}
      </section>

      <Dialog
        open={composerOpen}
        onClose={() => {
          if (!submitting) {
            clearSelection();
            setComposerOpen(false);
          }
        }}
        title="Share a Story"
        description="Images or short videos visible to your followers for 24 hours."
        className="max-w-md"
      >
        <div className="flex flex-col gap-4">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            className="sr-only"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />

          {!previewUrl ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-52 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-ice)]/60 text-[var(--color-text-secondary)] transition-colors hover:border-[#1D6BFF] hover:bg-[#EEF4FF]"
            >
              <Upload className="h-6 w-6 text-[#1D6BFF]" aria-hidden="true" />
              <span className="text-sm font-medium text-[var(--color-text-primary)]">
                Choose photo or video
              </span>
              <span className="text-xs text-[var(--color-text-muted)]">JPEG, PNG, WebP, MP4, WebM • max 25 MB</span>
            </button>
          ) : (
            <div className="relative overflow-hidden rounded-2xl bg-slate-900">
              {selectedFile?.type.startsWith('video/') ? (
                <video src={previewUrl} controls className="max-h-72 w-full object-contain" />
              ) : (
                <img src={previewUrl} alt="Story preview" className="max-h-72 w-full object-contain" />
              )}
              <button
                type="button"
                aria-label="Remove selected media"
                onClick={clearSelection}
                className="absolute right-2 top-2 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={280}
            placeholder="Add a short caption (optional)..."
            className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm text-[var(--color-text-primary)] focus:border-[#1D6BFF] focus:outline-none"
          />

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={() => {
                clearSelection();
                setComposerOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} disabled={!selectedFile} onClick={() => void handlePublish()}>
              Publish Story
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
