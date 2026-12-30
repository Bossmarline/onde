import { Suspense, lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { ROUTES } from '@/constants';
import {
  AdminLayout,
  AppLayout,
  AuthLayout,
  PublicLayout,
} from '@/components/layout';
import { AdminRoute, GuestOnlyRoute } from '@/components/auth/RouteGuards';
import { AdminGateway } from '@/components/auth/AdminGateway';
import { Skeleton, FeedCardSkeleton } from '@/components/ui';
import { NotFoundPage } from '@/pages/NotFound/NotFoundPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from '@/pages/Auth/AuthPages';

const UnauthorizedPage = lazy(() =>
  import('@/pages/Auth/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage })),
);

// Route-level code splitting for optimal Vercel performance
const LandingPage = lazy(() =>
  import('@/pages/Landing/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const AboutPage = lazy(() =>
  import('@/pages/Public/PublicPages').then((m) => ({ default: m.AboutPage })),
);
const HelpPage = lazy(() =>
  import('@/pages/Public/PublicPages').then((m) => ({ default: m.HelpPage })),
);
const PrivacyPage = lazy(() =>
  import('@/pages/Public/PublicPages').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('@/pages/Public/PublicPages').then((m) => ({ default: m.TermsPage })),
);
const CategoriesPage = lazy(() =>
  import('@/pages/Public/DiscoveryPages').then((m) => ({ default: m.CategoriesPage })),
);
const CategoryDetailPage = lazy(() =>
  import('@/pages/Public/DiscoveryPages').then((m) => ({ default: m.CategoryDetailPage })),
);
const FaqPage = lazy(() =>
  import('@/pages/Public/DiscoveryPages').then((m) => ({ default: m.FaqPage })),
);
const GuidelinesPage = lazy(() =>
  import('@/pages/Public/DiscoveryPages').then((m) => ({ default: m.GuidelinesPage })),
);

const HomePage = lazy(() =>
  import('@/pages/App/HomeExplorePages').then((m) => ({ default: m.HomePage })),
);
const ExplorePage = lazy(() =>
  import('@/pages/App/HomeExplorePages').then((m) => ({ default: m.ExplorePage })),
);
const SearchPage = lazy(() =>
  import('@/pages/App/HomeExplorePages').then((m) => ({ default: m.SearchPage })),
);
const StreamPage = lazy(() =>
  import('@/pages/App/StreamPage').then((m) => ({ default: m.StreamPage })),
);
const ProblemsPage = lazy(() =>
  import('@/pages/App/ProblemPages').then((m) => ({ default: m.ProblemsPage })),
);
const CreateProblemPage = lazy(() =>
  import('@/pages/App/ProblemPages').then((m) => ({ default: m.CreateProblemPage })),
);
const ProblemDetailPage = lazy(() =>
  import('@/pages/App/ProblemPages').then((m) => ({ default: m.ProblemDetailPage })),
);
const SolutionsPage = lazy(() =>
  import('@/pages/App/ProblemPages').then((m) => ({ default: m.SolutionsPage })),
);
const CommunitiesPage = lazy(() =>
  import('@/pages/App/CommunityPages').then((m) => ({ default: m.CommunitiesPage })),
);
const CommunityDetailPage = lazy(() =>
  import('@/pages/App/CommunityPages').then((m) => ({ default: m.CommunityDetailPage })),
);
const DiscussionsPage = lazy(() =>
  import('@/pages/App/CommunityPages').then((m) => ({ default: m.DiscussionsPage })),
);
const ChallengesPage = lazy(() =>
  import('@/pages/App/CommunityPages').then((m) => ({ default: m.ChallengesPage })),
);
const CollaboratePage = lazy(() =>
  import('@/pages/App/CommunityPages').then((m) => ({ default: m.CollaboratePage })),
);
const ProjectsPage = lazy(() =>
  import('@/pages/App/CommunityPages').then((m) => ({ default: m.ProjectsPage })),
);
const LeaderboardPage = lazy(() =>
  import('@/pages/App/AccountPages').then((m) => ({ default: m.LeaderboardPage })),
);
const ProfilePage = lazy(() =>
  import('@/pages/App/AccountPages').then((m) => ({ default: m.ProfilePage })),
);
const NotificationsPage = lazy(() =>
  import('@/pages/App/AccountPages').then((m) => ({ default: m.NotificationsPage })),
);
const MessagesPage = lazy(() =>
  import('@/pages/App/AccountPages').then((m) => ({ default: m.MessagesPage })),
);
const SettingsPage = lazy(() =>
  import('@/pages/App/AccountPages').then((m) => ({ default: m.SettingsPage })),
);
const MyReportsPage = lazy(() =>
  import('@/pages/App/MyReportsPage').then((m) => ({ default: m.MyReportsPage })),
);
const FeatureRequestsPage = lazy(() =>
  import('@/pages/App/FeatureRequestsPage').then((m) => ({ default: m.FeatureRequestsPage })),
);
const HelpGuidePage = lazy(() =>
  import('@/pages/App/HelpGuidePage').then((m) => ({ default: m.HelpGuidePage })),
);
const KnowYourAccountPage = lazy(() =>
  import('@/pages/App/KnowYourAccountPage').then((m) => ({ default: m.KnowYourAccountPage })),
);
const AdminGuideAndTimePage = lazy(() =>
  import('@/pages/Admin/AdminGuideAndTimePage').then((m) => ({ default: m.AdminGuideAndTimePage })),
);

const DashboardPage = lazy(() =>
  import('@/pages/App/StageThreePages').then((m) => ({ default: m.DashboardPage })),
);
const SavedItemsPage = lazy(() =>
  import('@/pages/App/StageThreePages').then((m) => ({ default: m.SavedItemsPage })),
);
const EditProblemPage = lazy(() =>
  import('@/pages/App/StageThreePages').then((m) => ({ default: m.EditProblemPage })),
);
const ChallengeDetailPage = lazy(() =>
  import('@/pages/App/StageThreePages').then((m) => ({ default: m.ChallengeDetailPage })),
);
const EditProfilePage = lazy(() =>
  import('@/pages/App/StageThreePages').then((m) => ({ default: m.EditProfilePage })),
);
const ProfileSubPage = lazy(() =>
  import('@/pages/App/StageThreePages').then((m) => ({ default: m.ProfileSubPage })),
);
const KnowledgeLibraryPage = lazy(() =>
  import('@/pages/App/StageThreePages').then((m) => ({ default: m.KnowledgeLibraryPage })),
);

const AdminOverviewPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminOverviewPage })),
);
const AdminUsersPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminUsersPage })),
);
const AdminProblemsPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminProblemsPage })),
);
const AdminSolutionsPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminSolutionsPage })),
);
const AdminCommentsPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminCommentsPage })),
);
const AdminReportsPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminReportsPage })),
);
const AdminReputationPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminReputationPage })),
);
const AdminCategoriesPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminCategoriesPage })),
);
const AdminHomepagePage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminHomepagePage })),
);
const AdminNotificationsPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminNotificationsPage })),
);
const AdminMessagesPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminMessagesPage })),
);
const AdminMediaPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminMediaPage })),
);
const AdminAnalyticsPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminAnalyticsPage })),
);
const AdminRolesPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminRolesPage })),
);
const AdminSecurityPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminSecurityPage })),
);
const AdminSupportPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminSupportPage })),
);
const AdminHealthPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminHealthPage })),
);
const AdminTrashPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminTrashPage })),
);
const AdminControlsPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminControlsPage })),
);
const AdminCommunitiesPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminCommunitiesPage })),
);
const AdminModerationPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminModerationPage })),
);
const AdminSettingsPage = lazy(() =>
  import('@/pages/Admin/AdminPages').then((m) => ({ default: m.AdminSettingsPage })),
);

function RouteFallback() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-3">
      <div className="flex items-center gap-2 overflow-hidden">
        <Skeleton className="h-8 w-20 shrink-0 rounded-full" />
        <Skeleton className="h-8 w-24 shrink-0 rounded-full" />
        <Skeleton className="h-8 w-20 shrink-0 rounded-full" />
        <Skeleton className="h-8 w-24 shrink-0 rounded-full" />
      </div>
      <FeedCardSkeleton withImage />
      <FeedCardSkeleton withImage={false} />
    </div>
  );
}

function withSuspense(node: React.ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{node}</Suspense>;
}

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: ROUTES.LANDING, element: withSuspense(<LandingPage />) },
      { path: ROUTES.ABOUT, element: withSuspense(<AboutPage />) },
      { path: ROUTES.HELP, element: withSuspense(<HelpPage />) },
      { path: ROUTES.FAQ, element: withSuspense(<FaqPage />) },
      { path: ROUTES.GUIDELINES, element: withSuspense(<GuidelinesPage />) },
      { path: ROUTES.CATEGORIES, element: withSuspense(<CategoriesPage />) },
      { path: ROUTES.CATEGORY_DETAIL, element: withSuspense(<CategoryDetailPage />) },
      { path: ROUTES.PRIVACY, element: withSuspense(<PrivacyPage />) },
      { path: ROUTES.TERMS, element: withSuspense(<TermsPage />) },
      { path: ROUTES.UNAUTHORIZED, element: withSuspense(<UnauthorizedPage />) },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      { path: ROUTES.LOGIN, element: <GuestOnlyRoute>{withSuspense(<LoginPage />)}</GuestOnlyRoute> },
      { path: ROUTES.REGISTER, element: <GuestOnlyRoute>{withSuspense(<RegisterPage />)}</GuestOnlyRoute> },
      { path: ROUTES.FORGOT_PASSWORD, element: <GuestOnlyRoute>{withSuspense(<ForgotPasswordPage />)}</GuestOnlyRoute> },
      { path: ROUTES.RESET_PASSWORD, element: withSuspense(<ResetPasswordPage />) },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      { path: ROUTES.HOME, element: withSuspense(<HomePage />) },
      { path: ROUTES.DASHBOARD, element: withSuspense(<DashboardPage />) },
      { path: ROUTES.EXPLORE, element: withSuspense(<ExplorePage />) },
      { path: ROUTES.STREAM, element: withSuspense(<StreamPage />) },
      { path: ROUTES.PROBLEMS, element: withSuspense(<ProblemsPage />) },
      { path: ROUTES.CREATE_PROBLEM, element: withSuspense(<CreateProblemPage />) },
      { path: ROUTES.PROBLEMS_CREATE, element: withSuspense(<CreateProblemPage />) },
      { path: ROUTES.PROBLEM_DETAIL, element: withSuspense(<ProblemDetailPage />) },
      { path: ROUTES.PROBLEMS_DETAIL, element: withSuspense(<ProblemDetailPage />) },
      { path: ROUTES.PROBLEM_EDIT, element: withSuspense(<EditProblemPage />) },
      { path: ROUTES.SOLUTIONS, element: withSuspense(<SolutionsPage />) },
      { path: ROUTES.SAVED, element: withSuspense(<SavedItemsPage />) },
      { path: ROUTES.DRAFTS, element: withSuspense(<SavedItemsPage initialTab="drafts" />) },
      { path: ROUTES.KNOWLEDGE, element: withSuspense(<KnowledgeLibraryPage />) },
      { path: ROUTES.COMMUNITIES, element: withSuspense(<CommunitiesPage />) },
      { path: ROUTES.COMMUNITY_DETAIL, element: withSuspense(<CommunityDetailPage />) },
      { path: ROUTES.COMMUNITIES_DETAIL, element: withSuspense(<CommunityDetailPage />) },
      { path: ROUTES.DISCUSSIONS, element: withSuspense(<DiscussionsPage />) },
      { path: ROUTES.CHALLENGES, element: withSuspense(<ChallengesPage />) },
      { path: ROUTES.CHALLENGE_DETAIL, element: withSuspense(<ChallengeDetailPage />) },
      { path: ROUTES.COLLABORATE, element: withSuspense(<CollaboratePage />) },
      { path: ROUTES.PROJECTS, element: withSuspense(<ProjectsPage />) },
      { path: ROUTES.LEADERBOARD, element: withSuspense(<LeaderboardPage />) },
      { path: ROUTES.NOTIFICATIONS, element: withSuspense(<NotificationsPage />) },
      { path: ROUTES.MESSAGES, element: withSuspense(<MessagesPage />) },
      { path: ROUTES.MESSAGES_THREAD, element: withSuspense(<MessagesPage />) },
      { path: ROUTES.SEARCH, element: withSuspense(<SearchPage />) },
      { path: ROUTES.PROFILE, element: withSuspense(<ProfilePage />) },
      { path: ROUTES.PROFILE_PROBLEMS, element: withSuspense(<ProfileSubPage section="problems" />) },
      { path: ROUTES.PROFILE_SOLUTIONS, element: withSuspense(<ProfileSubPage section="solutions" />) },
      { path: ROUTES.PROFILE_ACTIVITY, element: withSuspense(<ProfileSubPage section="activity" />) },
      { path: ROUTES.PROFILE_ACCOUNT, element: withSuspense(<KnowYourAccountPage />) },
      { path: ROUTES.PROFILE_ACCOUNT_SECTION, element: withSuspense(<KnowYourAccountPage />) },
      { path: ROUTES.SETTINGS, element: withSuspense(<SettingsPage />) },
      { path: ROUTES.SETTINGS_PROFILE, element: withSuspense(<EditProfilePage />) },
      { path: ROUTES.MY_REPORTS, element: withSuspense(<MyReportsPage />) },
      { path: ROUTES.FEATURE_REQUESTS, element: withSuspense(<FeatureRequestsPage />) },
      { path: ROUTES.HELP_GUIDE, element: withSuspense(<HelpGuidePage />) },
    ],
  },
  {
    element: (
      <AdminRoute ownerOnly allowedRoles={['super_admin']}>
        <AdminGateway>
          <AdminLayout />
        </AdminGateway>
      </AdminRoute>
    ),
    children: [
      { path: ROUTES.ADMIN, element: withSuspense(<AdminOverviewPage />) },
      { path: ROUTES.ADMIN_USERS, element: withSuspense(<AdminUsersPage />) },
      { path: ROUTES.ADMIN_POSTS, element: withSuspense(<AdminProblemsPage />) },
      { path: ROUTES.ADMIN_PROBLEMS, element: withSuspense(<AdminProblemsPage />) },
      { path: ROUTES.ADMIN_SOLUTIONS, element: withSuspense(<AdminSolutionsPage />) },
      { path: ROUTES.ADMIN_COMMENTS, element: withSuspense(<AdminCommentsPage />) },
      { path: ROUTES.ADMIN_REPORTS, element: withSuspense(<AdminReportsPage />) },
      { path: ROUTES.ADMIN_REPUTATION, element: withSuspense(<AdminReputationPage />) },
      { path: ROUTES.ADMIN_CATEGORIES, element: withSuspense(<AdminCategoriesPage />) },
      { path: ROUTES.ADMIN_HOMEPAGE, element: withSuspense(<AdminHomepagePage />) },
      { path: ROUTES.ADMIN_NOTIFICATIONS, element: withSuspense(<AdminNotificationsPage />) },
      { path: ROUTES.ADMIN_MESSAGES, element: withSuspense(<AdminMessagesPage />) },
      { path: ROUTES.ADMIN_MEDIA, element: withSuspense(<AdminMediaPage />) },
      { path: ROUTES.ADMIN_ANALYTICS, element: withSuspense(<AdminAnalyticsPage />) },
      { path: ROUTES.ADMIN_ROLES, element: withSuspense(<AdminRolesPage />) },
      { path: ROUTES.ADMIN_SECURITY, element: withSuspense(<AdminSecurityPage />) },
      { path: ROUTES.ADMIN_SUPPORT, element: withSuspense(<AdminSupportPage />) },
      { path: ROUTES.ADMIN_GUIDE, element: withSuspense(<AdminGuideAndTimePage />) },
      { path: ROUTES.ADMIN_HEALTH, element: withSuspense(<AdminHealthPage />) },
      { path: ROUTES.ADMIN_TRASH, element: withSuspense(<AdminTrashPage />) },
      { path: ROUTES.ADMIN_CONTROLS, element: withSuspense(<AdminControlsPage />) },
      { path: ROUTES.ADMIN_COMMUNITIES, element: withSuspense(<AdminCommunitiesPage />) },
      { path: ROUTES.ADMIN_MODERATION, element: withSuspense(<AdminModerationPage />) },
      { path: ROUTES.ADMIN_AUDIT, element: withSuspense(<AdminModerationPage />) },
      { path: ROUTES.ADMIN_SETTINGS, element: withSuspense(<AdminSettingsPage />) },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
