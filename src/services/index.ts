export { authService, type UserProfileRecord } from './authService';
export { categoryService } from './categoryService';
export { problemService } from './problemService';
export { solutionService } from './solutionService';
export { voteService } from './voteService';
export { commentService } from './commentService';
export { savedService } from './savedService';
export { searchService, type UnifiedSearchResult } from './searchService';
export {
  notificationService,
  getNotificationTargetRoute,
  type NotificationRecord,
} from './notificationService';
export { engagementService, type PostEngagement, type LeaderboardEntry } from './engagementService';
export {
  recommendationService,
  rankFeedCandidates,
  DEFAULT_RANKING_WEIGHTS,
  type FeedItem,
  type FeedMode,
  type PersonalizedCategory,
  type RankingWeights,
  type RankableCandidate,
  type UserFeedContext,
} from './recommendationService';
export { storyService, type StoryItem, type StoryGroup } from './storyService';
export { pollService, type PollData, type PollOption } from './pollService';
export { profileService, type ProfileStatsRecord, type UserSolutionSummary } from './profileService';
export { tagService } from './tagService';
export { reportService } from './reportService';
export {
  adminService,
  exportRowsToCsv,
  type AdminDashboardStats,
  type AdminUserRow,
  type AdminReportRow,
  type AdminModerationLogRow,
  type AdminActivityLogRow,
  type AdminOverviewStats,
  type AdminProblemRow,
  type AdminSolutionRow,
  type AdminCommentRow,
  type AdminCategoryRow,
  type AdminBannerRow,
  type AdminSupportTicketRow,
  type AdminMediaRow,
  type AdminPlatformSettings,
  type AdminSystemHealth,
} from './adminService';
export {
  challengeService,
  type ChallengeRecord,
  type RewardRecord,
} from './challengeService';
export {
  attachmentService,
  validateAttachmentFile,
  buildAttachmentStoragePath,
  getPublicMediaUrl,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_AVATAR_BYTES,
  MAX_POST_MEDIA_BYTES,
  MAX_STORY_MEDIA_BYTES,
  type StorageBucketName,
  type PostMediaRecord,
} from './attachmentService';
export {
  ok,
  fail,
  normalizeServiceError,
  notConfiguredResult,
  type ServiceResult,
} from './errors';
