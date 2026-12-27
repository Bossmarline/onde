import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Film,
  Flag,
  HardDrive,
  LifeBuoy,
  Lock,
  RefreshCw,
  RotateCcw,
  Settings,
  Sliders,
  Star,
  Trash2,
  UserCog,
  Video,
} from 'lucide-react';
import type { UserRole } from '@/types';
import {
  DEFAULT_UPLOAD_LIMITS,
  adminService,
  exportRowsToCsv,
  getPublicMediaUrl,
  type AdminDashboardStats,
  type AdminMediaPipelineStats,
  type AdminMediaRow,
  type AdminPlatformSettings,
  type AdminSupportTicketRow,
  type AdminSystemHealth,
  type AdminUserRow,
  type AdminVideoRow,
  type UploadLimitsConfig,
} from '@/services';
import { Alert, Badge, Button, Card, EmptyState, Input, Skeleton, Tabs, Textarea, useToast } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

type AdminMediaTab = 'overview' | 'videos' | 'failures' | 'limits';
type VideoModerationAction =
  | 'approve'
  | 'flag'
  | 'remove'
  | 'restore'
  | 'feature'
  | 'unfeature'
  | 'retry';

function formatMb(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminMediaPage() {
  const { push } = useToast();
  const [tab, setTab] = useState<AdminMediaTab>('overview');
  const [pipeline, setPipeline] = useState<AdminMediaPipelineStats | null>(null);
  const [postMedia, setPostMedia] = useState<AdminMediaRow[]>([]);
  const [videos, setVideos] = useState<AdminVideoRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const [limitsForm, setLimitsForm] = useState<UploadLimitsConfig>(DEFAULT_UPLOAD_LIMITS);
  const [videoFormatsText, setVideoFormatsText] = useState<string>(
    DEFAULT_UPLOAD_LIMITS.allowed_video_formats.join(', '),
  );
  const [imageFormatsText, setImageFormatsText] = useState<string>(
    DEFAULT_UPLOAD_LIMITS.allowed_image_formats.join(', '),
  );
  const [savingLimits, setSavingLimits] = useState(false);

  const loadAll = useCallback(async (filterStatus: string) => {
    setLoading(true);
    setError(null);
    const [statsRes, mediaRes, vidsRes] = await Promise.all([
      adminService.getMediaPipelineStats(),
      adminService.listMedia(60),
      adminService.listAdminVideos(filterStatus === 'all' ? null : filterStatus, 100),
    ]);

    if (statsRes.ok) {
      setPipeline(statsRes.data);
      const nextLimits = statsRes.data.limits ?? DEFAULT_UPLOAD_LIMITS;
      setLimitsForm(nextLimits);
      setVideoFormatsText(nextLimits.allowed_video_formats.join(', '));
      setImageFormatsText(nextLimits.allowed_image_formats.join(', '));
    } else {
      setError(statsRes.error.message);
    }

    if (mediaRes.ok) setPostMedia(mediaRes.data);
    if (vidsRes.ok) setVideos(vidsRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAll(statusFilter);
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAll, statusFilter]);

  const handleModerate = async (videoId: string, action: VideoModerationAction) => {
    setActionBusyId(`${videoId}:${action}`);
    const res = await adminService.moderateVideo(videoId, action, `Owner action: ${action}`);
    setActionBusyId(null);
    if (!res.ok) {
      push({ variant: 'error', title: 'Action failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Video ${action} complete` });
    void loadAll(statusFilter);
  };

  const handleSaveLimits = async (e: FormEvent) => {
    e.preventDefault();
    setSavingLimits(true);
    const allowedVideoFormats = videoFormatsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const allowedImageFormats = imageFormatsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const res = await adminService.updateUploadLimits({
      max_video_mb: Math.max(1, Number(limitsForm.max_video_mb) || 100),
      max_video_duration_sec: Math.max(10, Number(limitsForm.max_video_duration_sec) || 600),
      max_reel_duration_sec: Math.max(5, Number(limitsForm.max_reel_duration_sec) || 180),
      max_image_mb: Math.max(1, Number(limitsForm.max_image_mb) || 15),
      max_video_resolution: Math.max(360, Number(limitsForm.max_video_resolution) || 1920),
      allowed_video_formats:
        allowedVideoFormats.length > 0
          ? allowedVideoFormats
          : DEFAULT_UPLOAD_LIMITS.allowed_video_formats,
      allowed_image_formats:
        allowedImageFormats.length > 0
          ? allowedImageFormats
          : DEFAULT_UPLOAD_LIMITS.allowed_image_formats,
    });
    setSavingLimits(false);

    if (!res.ok) {
      push({ variant: 'error', title: 'Could not save limits', description: res.error.message });
      return;
    }
    setLimitsForm(res.data);
    setVideoFormatsText(res.data.allowed_video_formats.join(', '));
    setImageFormatsText(res.data.allowed_image_formats.join(', '));
    push({ variant: 'success', title: 'Upload limits updated' });
  };

  const failedVideos = videos.filter(
    (v) =>
      v.processing_status === 'FAILED' ||
      v.processing_status === 'PROCESSING' ||
      v.processing_status === 'UPLOADING',
  );

  const postMediaMb = formatMb(
    postMedia.reduce((sum, r) => sum + Number(r.size_bytes ?? 0), 0),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            <HardDrive className="h-5 w-5 text-[var(--color-accent-blue)]" aria-hidden="true" />
            Media, Videos &amp; Upload Limits
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Owner-only media pipeline metrics, video/reel moderation, failed job retries, and upload guardrails.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={loading}
          onClick={() => void loadAll(statusFilter)}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
        </Button>
      </div>

      {error && <Alert variant="warning">{error}</Alert>}

      <Tabs
        ariaLabel="Admin media sections"
        items={[
          { value: 'overview', label: 'Overview & Storage' },
          { value: 'videos', label: 'Videos & Reels', count: videos.length },
          { value: 'failures', label: 'Processing Failures', count: failedVideos.length },
          { value: 'limits', label: 'Upload Limits' },
        ]}
        value={tab}
        onChange={(v) => setTab(v as AdminMediaTab)}
      />

      {loading ? (
        <Skeleton className="h-52 rounded-2xl" />
      ) : tab === 'overview' ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs text-[var(--color-text-muted)]">Total Videos</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
                {pipeline?.total_videos ?? 0}
              </p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs text-[var(--color-text-muted)]">Total Reels</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
                {pipeline?.total_reels ?? 0}
              </p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs text-[var(--color-text-muted)]">READY / PROCESSING / FAILED</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                <span className="text-[var(--color-accent-green)]">{pipeline?.ready_count ?? 0}</span>
                {' / '}
                <span className="text-[var(--color-accent-amber)]">{pipeline?.processing_count ?? 0}</span>
                {' / '}
                <span className="text-[var(--color-accent-rose)]">{pipeline?.failed_count ?? 0}</span>
              </p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs text-[var(--color-text-muted)]">Total Video Views</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--color-accent-blue)]">
                {pipeline?.total_views ?? 0}
              </p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs text-[var(--color-text-muted)]">Pipeline Storage Used</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[var(--color-text-primary)]">
                {formatMb(pipeline?.storage_bytes_total ?? 0)}
              </p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs text-[var(--color-text-muted)]">Storage Saved (Optimization)</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[var(--color-accent-green)]">
                {formatMb(pipeline?.bytes_saved ?? 0)}
              </p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs text-[var(--color-text-muted)]">Post Media Assets</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
                {postMedia.length}
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">{postMediaMb}</p>
            </Card>
            <Card padding="md" className="rounded-2xl">
              <p className="text-xs text-[var(--color-text-muted)]">Queued / Failed Jobs</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                {pipeline?.queued_jobs ?? 0} /{' '}
                <span className="text-[var(--color-accent-rose)]">{pipeline?.failed_jobs ?? 0}</span>
              </p>
            </Card>
          </div>

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              Recent Post Media ({postMedia.length})
            </h2>
            {postMedia.length === 0 ? (
              <EmptyState
                title="No post media uploaded yet"
                description="Images and videos uploaded via posts appear here."
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {postMedia.slice(0, 12).map((m) => {
                  const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
                  return (
                    <Card key={m.id} padding="sm" className="overflow-hidden rounded-2xl">
                      {url && m.media_type === 'image' ? (
                        <img src={url} alt="" className="h-32 w-full rounded-xl object-cover" />
                      ) : (
                        <div className="flex h-32 items-center justify-center rounded-xl bg-[var(--color-bg-ice)] text-xs font-semibold text-[var(--color-accent-blue)]">
                          {m.media_type.toUpperCase()}
                        </div>
                      )}
                      <p className="mt-2 truncate text-xs font-semibold text-[var(--color-text-primary)]">
                        {m.storage_path.split('/').pop()}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {(m.size_bytes / 1024).toFixed(1)} KB • {m.mime_type}
                      </p>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : tab === 'videos' ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="admin-video-status-filter" className="text-xs font-semibold text-[var(--color-text-secondary)]">
              Filter status:
            </label>
            <select
              id="admin-video-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[40px] rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)]"
            >
              <option value="all">All</option>
              <option value="READY">READY</option>
              <option value="PROCESSING">PROCESSING</option>
              <option value="UPLOADING">UPLOADING</option>
              <option value="FAILED">FAILED</option>
              <option value="flagged">Flagged</option>
              <option value="removed">Removed</option>
            </select>
          </div>

          {videos.length === 0 ? (
            <EmptyState
              icon={<Video className="h-6 w-6" />}
              title="No videos match this filter"
              description="Uploaded videos and reels appear here for moderation."
            />
          ) : (
            <div className="flex flex-col gap-3">
              {videos.map((v) => {
                const thumbUrl = getPublicMediaUrl(v.thumbnail_bucket, v.thumbnail_path);
                const statusTone =
                  v.processing_status === 'READY'
                    ? 'success'
                    : v.processing_status === 'FAILED'
                      ? 'rose'
                      : 'amber';
                const modTone =
                  v.moderation_status === 'approved'
                    ? 'success'
                    : v.moderation_status === 'removed'
                      ? 'rose'
                      : 'amber';
                return (
                  <Card key={v.id} padding="md" className="rounded-2xl">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                      <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl bg-[var(--color-bg-ice)] sm:w-40">
                        {thumbUrl ? (
                          <img src={thumbUrl} alt={v.title} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[var(--color-text-muted)]">
                            {v.kind === 'reel' ? (
                              <Film className="h-6 w-6" aria-hidden="true" />
                            ) : (
                              <Video className="h-6 w-6" aria-hidden="true" />
                            )}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="blue">{v.kind.toUpperCase()}</Badge>
                          <Badge tone={statusTone}>{v.processing_status}</Badge>
                          <Badge tone={modTone}>{v.moderation_status}</Badge>
                          {v.is_featured && <Badge tone="amber">Featured</Badge>}
                        </div>
                        <h3 className="mt-1.5 truncate text-sm font-bold text-[var(--color-text-primary)]">
                          {v.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                          @{v.author_username} • {formatMb(v.file_size)} • {Math.round(v.duration_sec)}s •{' '}
                          {v.views_count} views • {v.likes_count} likes • {formatRelativeTime(v.created_at)}
                        </p>
                        {v.processing_error && (
                          <p className="mt-1 text-xs text-[var(--color-accent-rose)]">
                            Error: {v.processing_error}
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={actionBusyId === `${v.id}:approve`}
                            onClick={() => void handleModerate(v.id, 'approve')}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            loading={actionBusyId === `${v.id}:flag`}
                            onClick={() => void handleModerate(v.id, 'flag')}
                          >
                            <Flag className="h-3.5 w-3.5" aria-hidden="true" /> Flag
                          </Button>
                          {v.moderation_status === 'removed' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={actionBusyId === `${v.id}:restore`}
                              onClick={() => void handleModerate(v.id, 'restore')}
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restore
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="danger"
                              loading={actionBusyId === `${v.id}:remove`}
                              onClick={() => void handleModerate(v.id, 'remove')}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            loading={
                              actionBusyId === `${v.id}:${v.is_featured ? 'unfeature' : 'feature'}`
                            }
                            onClick={() =>
                              void handleModerate(v.id, v.is_featured ? 'unfeature' : 'feature')
                            }
                          >
                            <Star className="h-3.5 w-3.5" aria-hidden="true" />
                            {v.is_featured ? 'Unfeature' : 'Feature'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'failures' ? (
        failedVideos.length === 0 ? (
          <EmptyState
            icon={<AlertTriangle className="h-6 w-6" />}
            title="No failed or stuck jobs"
            description="All video and reel uploads completed cleanly."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {failedVideos.map((v) => (
              <Card key={v.id} padding="md" className="rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={v.processing_status === 'FAILED' ? 'rose' : 'amber'}>
                        {v.processing_status}
                      </Badge>
                      <Badge tone="neutral">{v.kind.toUpperCase()}</Badge>
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-[var(--color-text-primary)]">
                      {v.title}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      @{v.author_username} • {formatRelativeTime(v.created_at)}
                    </p>
                    {v.processing_error && (
                      <p className="mt-1 text-xs text-[var(--color-accent-rose)]">
                        {v.processing_error}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={actionBusyId === `${v.id}:retry`}
                    onClick={() => void handleModerate(v.id, 'retry')}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : (
        <Card padding="md" className="rounded-2xl">
          <form onSubmit={(e) => void handleSaveLimits(e)} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="Max Video Size (MB)"
                type="number"
                min={1}
                max={500}
                value={String(limitsForm.max_video_mb)}
                onChange={(e) =>
                  setLimitsForm((prev) => ({
                    ...prev,
                    max_video_mb: Number(e.target.value) || prev.max_video_mb,
                  }))
                }
              />
              <Input
                label="Max Video Duration (sec)"
                type="number"
                min={10}
                max={3600}
                value={String(limitsForm.max_video_duration_sec)}
                onChange={(e) =>
                  setLimitsForm((prev) => ({
                    ...prev,
                    max_video_duration_sec:
                      Number(e.target.value) || prev.max_video_duration_sec,
                  }))
                }
              />
              <Input
                label="Max Reel Duration (sec)"
                type="number"
                min={5}
                max={600}
                value={String(limitsForm.max_reel_duration_sec)}
                onChange={(e) =>
                  setLimitsForm((prev) => ({
                    ...prev,
                    max_reel_duration_sec:
                      Number(e.target.value) || prev.max_reel_duration_sec,
                  }))
                }
              />
              <Input
                label="Max Image Size (MB)"
                type="number"
                min={1}
                max={50}
                value={String(limitsForm.max_image_mb)}
                onChange={(e) =>
                  setLimitsForm((prev) => ({
                    ...prev,
                    max_image_mb: Number(e.target.value) || prev.max_image_mb,
                  }))
                }
              />
              <Input
                label="Max Video Resolution (px)"
                type="number"
                min={360}
                max={3840}
                value={String(limitsForm.max_video_resolution)}
                onChange={(e) =>
                  setLimitsForm((prev) => ({
                    ...prev,
                    max_video_resolution:
                      Number(e.target.value) || prev.max_video_resolution,
                  }))
                }
              />
            </div>

            <Textarea
              label="Allowed Video MIME Formats (comma-separated)"
              value={videoFormatsText}
              onChange={(e) => setVideoFormatsText(e.target.value)}
              rows={2}
              placeholder="video/mp4, video/quicktime, video/webm"
            />

            <Textarea
              label="Allowed Image MIME Formats (comma-separated)"
              value={imageFormatsText}
              onChange={(e) => setImageFormatsText(e.target.value)}
              rows={2}
              placeholder="image/jpeg, image/png, image/webp, image/gif, image/heic, image/heif, image/avif"
            />

            <div className="flex justify-end">
              <Button type="submit" loading={savingLimits}>
                Save Upload Limits
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

export function AdminAnalyticsPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.getDashboardStats(30).then((res) => {
        if (res.ok) setStats(res.data);
        setLoading(false);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const exportCsv = () => {
    if (!stats) return;
    exportRowsToCsv('crowdsolve-analytics-30d.csv', stats.activity_series as unknown as Array<Record<string, unknown>>);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
          <BarChart3 className="h-5 w-5 text-[#1D6BFF]" /> Analytics &amp; Insights
        </h1>
        <Button size="sm" variant="secondary" disabled={!stats} onClick={exportCsv}>
          <Download className="h-3.5 w-3.5" /> Export Report
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">MAU (30d)</p>
            <p className="mt-1 text-2xl font-bold text-[#0F1E33]">{stats?.active_users ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Online (5m)</p>
            <p className="mt-1 text-2xl font-bold text-[#0D8259]">{stats?.online_users ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Unanswered</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{stats?.unanswered_problems ?? 0}</p>
          </Card>
          <Card padding="md" className="rounded-2xl">
            <p className="text-xs text-[var(--color-text-muted)]">Avg Solutions/Post</p>
            <p className="mt-1 text-2xl font-bold text-[#1D6BFF]">
              {stats && stats.total_problems > 0
                ? (stats.total_solutions / stats.total_problems).toFixed(2)
                : '0.00'}
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}

export function AdminRolesPage() {
  const { push } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await adminService.listUsers({ limit: 80 });
    if (res.ok) setUsers(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const setRole = async (id: string, role: UserRole) => {
    const res = await adminService.assignRole(id, role, 'Updated by owner Super Admin');
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Assigned ${role}` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
          <UserCog className="h-5 w-5 text-[#1D6BFF]" /> Admin &amp; Moderator Management
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Console entry stays locked exclusively to <strong>ekanshtwr@gmail.com</strong> (`is_owner_super_admin()`).
        </p>
      </div>
      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : (
        <Card padding="none" className="overflow-hidden rounded-2xl">
          <div className="divide-y divide-[var(--color-border-subtle)]">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <span className="font-semibold text-[#0F1E33]">@{u.username}</span>
                  <span className="ml-2 text-xs text-[var(--color-text-muted)]">{u.display_name}</span>
                </div>
                <select
                  value={u.role}
                  onChange={(e) => void setRole(u.id, e.target.value as UserRole)}
                  className="h-8.5 rounded-full border border-[var(--color-border-subtle)] bg-white px-3 text-xs font-semibold"
                >
                  <option value="user">user</option>
                  <option value="moderator">moderator</option>
                  <option value="admin">admin</option>
                  <option value="super_admin">super_admin</option>
                </select>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export function AdminSecurityPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Lock className="h-5 w-5 text-[#1D6BFF]" /> Security Center
      </h1>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card padding="md" className="rounded-2xl">
          <Badge tone="success">Active</Badge>
          <h2 className="mt-2 text-sm font-bold text-[#0F1E33]">Owner-Only Route &amp; RPC Guard</h2>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Both React <code>AdminRoute</code> and PostgreSQL <code>is_owner_super_admin()</code> strictly verify <code>ekanshtwr@gmail.com</code> + <code>super_admin</code> role.
          </p>
        </Card>
        <Card padding="md" className="rounded-2xl">
          <Badge tone="success">Active</Badge>
          <h2 className="mt-2 text-sm font-bold text-[#0F1E33]">RLS &amp; Zero Secret Exposure</h2>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            All 40+ tables enforce Row Level Security. Zero privileged server keys exist in frontend bundles.
          </p>
        </Card>
      </div>
    </div>
  );
}

export function AdminSupportPage() {
  const { push } = useToast();
  const [tickets, setTickets] = useState<AdminSupportTicketRow[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await adminService.listSupportTickets();
    if (res.ok) setTickets(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const reply = async (id: string, status: string) => {
    const res = await adminService.replyTicket(id, status, replies[id] ?? '');
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: `Ticket marked ${status}` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <LifeBuoy className="h-5 w-5 text-[#1D6BFF]" /> Support &amp; Feedback
      </h1>
      {loading ? (
        <Skeleton className="h-44 rounded-2xl" />
      ) : tickets.length === 0 ? (
        <EmptyState title="No support tickets yet" description="User feedback, bugs, and support requests appear here." />
      ) : (
        <div className="flex flex-col gap-3">
          {tickets.map((t) => (
            <Card key={t.id} padding="md" className="flex flex-col gap-2.5 rounded-2xl">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#0F1E33]">{t.subject}</p>
                <Badge tone={t.status === 'resolved' ? 'success' : 'amber'}>{t.status}</Badge>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">{t.message}</p>
              <div className="flex flex-wrap gap-2">
                <input
                  value={replies[t.id] ?? t.admin_reply ?? ''}
                  onChange={(e) => setReplies((p) => ({ ...p, [t.id]: e.target.value }))}
                  placeholder="Write admin reply..."
                  className="h-8.5 flex-1 rounded-full border border-[var(--color-border-subtle)] bg-white px-3 text-xs"
                />
                <Button size="sm" variant="solve" onClick={() => void reply(t.id, 'resolved')}>Resolve</Button>
                <Button size="sm" variant="secondary" onClick={() => void reply(t.id, 'closed')}>Close</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminHealthPage() {
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.getSystemHealth().then((res) => {
        if (res.ok) setHealth(res.data);
        else setError(res.error.message);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Activity className="h-5 w-5 text-[#0D8259]" /> Database &amp; System Health
      </h1>
      {error && <Alert variant="warning">{error}</Alert>}
      {health && (
        <>
          <Card padding="md" className="rounded-2xl">
            <Badge tone="success">{health.db_status.toUpperCase()}</Badge>
            <p className="mt-2 text-xs text-[var(--color-text-muted)]">
              Checked {formatRelativeTime(health.checked_at)} • Errors (24h): {health.errors_last_24h}
            </p>
          </Card>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries(health.tables).map(([name, count]) => (
              <Card key={name} padding="sm" className="rounded-2xl">
                <p className="text-[11px] font-medium text-[var(--color-text-muted)]">{name}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#0F1E33]">{String(count)}</p>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function AdminControlsPage() {
  const { push } = useToast();
  const [settings, setSettings] = useState<AdminPlatformSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.getPlatformSettings().then((res) => {
        if (res.ok) setSettings(res.data);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const toggleBool = async (key: keyof AdminPlatformSettings) => {
    if (!settings) return;
    const next = !settings[key];
    setSettings({ ...settings, [key]: next });
    setSaving(true);
    const res = await adminService.updatePlatformSettings({ [key]: next });
    setSaving(false);
    if (!res.ok) {
      setSettings(settings);
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Platform control updated' });
  };

  const toggles: Array<{ key: keyof AdminPlatformSettings; label: string; desc: string }> = [
    { key: 'registration_enabled', label: 'New User Registrations', desc: 'Allow new accounts to sign up.' },
    { key: 'posting_enabled', label: 'Global Posting', desc: 'Allow members to publish new problems/posts.' },
    { key: 'comments_enabled', label: 'Global Comments', desc: 'Allow new comments and replies.' },
    { key: 'solutions_enabled', label: 'Global Solutions', desc: 'Allow users to submit solutions.' },
    { key: 'uploads_enabled', label: 'Global Media Uploads', desc: 'Allow image and video uploads.' },
    { key: 'maintenance_mode', label: 'Maintenance Mode', desc: 'Display maintenance banner across app.' },
    { key: 'read_only_mode', label: 'Read-Only Mode', desc: 'Pause write interactions temporarily.' },
    { key: 'emergency_lockdown', label: 'Emergency Lockdown', desc: 'Lock platform writes immediately.' },
  ];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Sliders className="h-5 w-5 text-[#1D6BFF]" /> Advanced Platform Controls
      </h1>
      {!settings ? (
        <Alert variant="warning">Run Migration 008 to activate live platform controls.</Alert>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {toggles.map((t) => {
            const active = Boolean(settings[t.key]);
            return (
              <Card key={String(t.key)} padding="md" className="flex items-center justify-between gap-3 rounded-2xl">
                <div>
                  <p className="text-sm font-bold text-[#0F1E33]">{t.label}</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">{t.desc}</p>
                </div>
                <Button
                  size="sm"
                  disabled={saving}
                  variant={active ? 'primary' : 'secondary'}
                  onClick={() => void toggleBool(t.key)}
                >
                  {active ? 'ON' : 'OFF'}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminSettingsPage() {
  const { push } = useToast();
  const [settings, setSettings] = useState<AdminPlatformSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void adminService.getPlatformSettings().then((res) => {
        if (res.ok) setSettings(res.data);
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    const res = await adminService.updatePlatformSettings({
      site_name: settings.site_name,
      site_description: settings.site_description,
      contact_email: settings.contact_email,
      seo_title: settings.seo_title,
      seo_description: settings.seo_description,
      max_upload_mb: settings.max_upload_mb,
    });
    setSaving(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Save failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Platform settings saved' });
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Settings className="h-5 w-5 text-[#1D6BFF]" /> Platform Settings
      </h1>
      {!settings ? (
        <Alert variant="warning">Run Migration 008 to enable editable platform settings.</Alert>
      ) : (
        <Card padding="md" className="rounded-2xl">
          <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Website Name"
                value={settings.site_name}
                onChange={(e) => setSettings({ ...settings, site_name: e.target.value })}
              />
              <Input
                label="Contact Email"
                value={settings.contact_email ?? ''}
                onChange={(e) => setSettings({ ...settings, contact_email: e.target.value })}
              />
            </div>
            <Textarea
              label="Website Description"
              value={settings.site_description}
              onChange={(e) => setSettings({ ...settings, site_description: e.target.value })}
              rows={2}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="SEO Title"
                value={settings.seo_title}
                onChange={(e) => setSettings({ ...settings, seo_title: e.target.value })}
              />
              <Input
                label="Max Upload Size (MB)"
                type="number"
                min={1}
                max={200}
                value={String(settings.max_upload_mb)}
                onChange={(e) => setSettings({ ...settings, max_upload_mb: Number(e.target.value) || 50 })}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={saving}>Save Settings</Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

export function AdminCommunitiesPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Communities</h1>
      <EmptyState title="No communities created yet" description="Use Categories to organize live topics right now." />
    </div>
  );
}
