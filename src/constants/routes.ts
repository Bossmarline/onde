export const ROUTES = {
  // Public
  LANDING: '/',
  ABOUT: '/about',
  HELP: '/help',
  FAQ: '/faq',
  GUIDELINES: '/guidelines',
  CATEGORIES: '/categories',
  CATEGORY_DETAIL: '/categories/:slug',
  PRIVACY: '/privacy',
  TERMS: '/terms',

  // Authentication
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',

  // Main Application
  HOME: '/home',
  DASHBOARD: '/dashboard',
  EXPLORE: '/explore',
  PROBLEMS: '/problems',
  CREATE_PROBLEM: '/create-problem',
  PROBLEMS_CREATE: '/problems/create',
  PROBLEM_DETAIL: '/problem/:id',
  PROBLEMS_DETAIL: '/problems/:id',
  PROBLEM_EDIT: '/problems/:id/edit',
  SOLUTIONS: '/solutions',
  SAVED: '/saved',
  COMMUNITIES: '/communities',
  COMMUNITY_DETAIL: '/community/:id',
  COMMUNITIES_DETAIL: '/communities/:slug',
  DISCUSSIONS: '/discussions',
  CHALLENGES: '/challenges',
  CHALLENGE_DETAIL: '/challenges/:id',
  COLLABORATE: '/collaborate',
  PROJECTS: '/projects',
  LEADERBOARD: '/leaderboard',
  NOTIFICATIONS: '/notifications',
  MESSAGES: '/messages',
  SEARCH: '/search',
  PROFILE: '/profile/:username',
  PROFILE_PROBLEMS: '/profile/:username/problems',
  PROFILE_SOLUTIONS: '/profile/:username/solutions',
  PROFILE_ACTIVITY: '/profile/:username/activity',
  SETTINGS: '/settings',
  SETTINGS_PROFILE: '/settings/profile',

  // Administration
  ADMIN: '/admin',
  ADMIN_USERS: '/admin/users',
  ADMIN_PROBLEMS: '/admin/problems',
  ADMIN_REPORTS: '/admin/reports',
  ADMIN_COMMUNITIES: '/admin/communities',
  ADMIN_MODERATION: '/admin/moderation',
  ADMIN_SETTINGS: '/admin/settings',
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

export const APP_META = {
  name: 'CrowdSolve',
  tagline: "Don't Just Scroll. Solve Something.",
  description:
    'A community-powered problem-solving platform where people publish real-world problems, contribute solutions, discuss ideas, and collaborate toward meaningful outcomes.',
  initialMarket: 'India',
} as const;
