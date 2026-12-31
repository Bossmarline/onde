export {
  authService,
  GENERIC_LOGIN_ERROR,
  GENERIC_RESET_MESSAGE,
  type UserProfileRecord,
} from './authService';
export { categoryService } from './categoryService';
export {
  problemService,
  type ProblemRow,
  type ProblemLinkItem,
  type SimilarProblemMatch,
  type RelatedProblemSummary,
  type CreateProblemInput,
  type UpdateProblemInput,
} from './problemService';
export {
  solutionService,
  type SolutionRow,
  type SolutionReplyRow,
  type SolutionReplyWithAuthor,
  type SolutionReactionSummary,
  type PopularSolutionSummary,
} from './solutionService';
export { voteService } from './voteService';
export { commentService } from './commentService';
export { savedService } from './savedService';
export {
  searchService,
  type UnifiedSearchResult,
  type TrendingSearchTerm,
  type HashtagSearchResultItem,
} from './searchService';
export {
  notificationService,
  getNotificationTargetRoute,
  type NotificationRecord,
} from './notificationService';
export {
  engagementService,
  type PostEngagement,
  type LeaderboardEntry,
  type RecentlyViewedItem,
} from './engagementService';
export {
  recommendationService,
  rankFeedCandidates,
  maskAnonymousFeedItem,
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
export {
  profileService,
  type ProfileStatsRecord,
  type UserSolutionSummary,
  type FollowUserSummary,
  type SuggestedUserSummary,
  type UserActivityEntry,
} from './profileService';
export { tagService } from './tagService';
export {
  reportService,
  REPORT_REASONS_LIST,
  REPORT_STATUS_META,
  MODERATION_ACTIONS_LIST,
  type ReportTargetType,
  type ReportReasonCategory,
  type ReportStatus,
  type ModerationActionType,
  type ReportReasonOption,
  type ModerationActionOption,
  type SubmittedReportConfirmation,
  type MyReportRow,
  type AdminReportV2Row,
  type AdminReportDetail,
  type ReportEmailLogRow,
} from './reportService';
export {
  messagingService,
  type ConversationSummary,
  type ChatMessage,
  type ChatUserOption,
  type PresenceController,
} from './messagingService';
export {
  communityService,
  type CommunityRow,
  type CommunityMemberRow,
  type CommunitySummary,
  type CommunityMemberProfile,
  type CreateCommunityInput,
} from './communityService';
export {
  collectionService,
  type SavedCollectionRow,
  type SavedCollectionItemRow,
  type CollectionWithCount,
  type CollectionItemDetail,
} from './collectionService';
export {
  gamificationService,
  levelFromPoints,
  type BadgeRow,
  type UserBadgeDetail,
  type UserStreakRow,
  type LeaderboardPeriod,
  type PeriodLeaderboardEntry,
  type ActivitySeriesPoint,
  type UserDashboardStats,
  type LevelInfo,
} from './gamificationService';
export {
  preferencesService,
  DEFAULT_USER_PREFERENCES,
  loadCachedPreferences,
  applyPreferencesToDocument,
  type UserPreferences,
  type FeedDefaultsPrefs,
  type ContentPrefs,
  type NotificationPrefs,
} from './preferencesService';
export {
  privacyService,
  downloadJsonExport,
  type SafetyUserSummary,
  type MfaFactorSummary,
  type TotpEnrollmentResult,
} from './privacyService';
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
  type AdminUserDetails,
  type AdminMessagingSafetyStats,
  type AdminLoginLogRow,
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
  buildConversationMediaPath,
  getPublicMediaUrl,
  getSignedMediaUrl,
  getSignedMediaUrls,
  ALLOWED_ATTACHMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_AVATAR_BYTES,
  MAX_POST_MEDIA_BYTES,
  MAX_STORY_MEDIA_BYTES,
  MAX_MESSAGE_MEDIA_BYTES,
  type StorageBucketName,
  type PostMediaRecord,
  type UploadedMessageMedia,
} from './attachmentService';
export {
  securityService,
  type UserSessionRecord,
  type AuditChainStatus,
  type RateLimitResult,
  type ServiceHealthReport,
} from './securityService';
export {
  errorMonitorService,
  formatErrorDiagnostic,
  formatAllErrorsDiagnostic,
  type ErrorSeverity,
  type AdminErrorLogRow,
} from './errorMonitorService';
export {
  featureRequestService,
  FEATURE_REQUEST_CATEGORIES,
  FEATURE_STATUS_META,
  type FeatureRequestCategory,
  type FeatureRequestStatus,
  type FeatureRequestItem,
} from './featureRequestService';
export {
  ok,
  fail,
  normalizeServiceError,
  notConfiguredResult,
  type ServiceResult,
} from './errors';
