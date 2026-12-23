export { authService, type UserProfileRecord } from './authService';
export { categoryService } from './categoryService';
export { problemService } from './problemService';
export { solutionService } from './solutionService';
export { voteService } from './voteService';
export { commentService } from './commentService';
export { savedService } from './savedService';
export { searchService } from './searchService';
export { notificationService } from './notificationService';
export { reportService } from './reportService';
export {
  adminService,
  type AdminUserRow,
  type AdminReportRow,
  type AdminModerationLogRow,
  type AdminActivityLogRow,
  type AdminOverviewStats,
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
  ALLOWED_ATTACHMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_AVATAR_BYTES,
  type StorageBucketName,
} from './attachmentService';
export {
  ok,
  fail,
  normalizeServiceError,
  notConfiguredResult,
  type ServiceResult,
} from './errors';
