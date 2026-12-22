/**
 * Development UI fixtures for CrowdSolve (Master Prompt 02).
 *
 * IMPORTANT: These records are strictly local UI preview fixtures for layout,
 * filtering, tab switching, and interaction testing before Supabase backend
 * migrations are connected. Never treat these as production data.
 */

export type ProblemStatus = 'open' | 'in_progress' | 'solved';

export interface FixtureUser {
  id: string;
  username: string;
  displayName: string;
  roleTitle: string;
  location: string;
  bio: string;
  points: number;
  contributions: number;
  problemsCount: number;
  solutionsCount: number;
  acceptedCount: number;
  skills: string[];
  interests: string[];
  badges: string[];
  avatarUrl?: string;
}

export interface FixtureProblem {
  id: string;
  title: string;
  summary: string;
  description: string;
  expectedOutcome: string;
  category: string;
  tags: string[];
  status: ProblemStatus;
  authorUsername: string;
  authorName: string;
  postedAt: string;
  solutionsCount: number;
  commentsCount: number;
  votesCount: number;
  hasAttachment?: boolean;
  attachmentLabel?: string;
}

export interface FixtureSolution {
  id: string;
  problemId: string;
  problemTitle: string;
  title: string;
  summary: string;
  references: string[];
  authorUsername: string;
  authorName: string;
  submittedAt: string;
  votesCount: number;
  commentsCount: number;
  isAccepted: boolean;
}

export interface FixtureCommunity {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  membersCount: number;
  activeThreads: number;
  rules: string[];
  accent: 'blue' | 'green' | 'cream' | 'coral';
  featured?: boolean;
}

export interface FixtureDiscussion {
  id: string;
  topic: string;
  title: string;
  excerpt: string;
  authorUsername: string;
  authorName: string;
  postedAt: string;
  replies: {
    id: string;
    authorName: string;
    authorUsername: string;
    postedAt: string;
    body: string;
    votes: number;
    children?: {
      id: string;
      authorName: string;
      authorUsername: string;
      postedAt: string;
      body: string;
      votes: number;
    }[];
  }[];
  reactions: number;
}

export interface FixtureChallenge {
  id: string;
  title: string;
  organizer: string;
  category: string;
  description: string;
  deadline: string;
  participants: number;
  status: 'active' | 'upcoming' | 'completed';
  featured?: boolean;
  imageUrl?: string;
  shortDescription?: string;
  participantsLabel?: string;
  daysLeftLabel?: string;
}

export interface FixtureProject {
  id: string;
  title: string;
  category: string;
  summary: string;
  progress: number;
  teamCount: number;
  openRoles: string[];
  tasks: { id: string; label: string; done: boolean }[];
  updatedAt: string;
}

export interface FixtureNotification {
  id: string;
  category:
    | 'problems'
    | 'solutions'
    | 'comments'
    | 'mentions'
    | 'communities'
    | 'challenges'
    | 'collaboration';
  title: string;
  detail: string;
  time: string;
  read: boolean;
}

export interface FixtureConversation {
  id: string;
  participantName: string;
  participantUsername: string;
  roleTitle: string;
  unreadCount: number;
  lastTimestamp: string;
  messages: {
    id: string;
    fromMe: boolean;
    body: string;
    time: string;
    failed?: boolean;
  }[];
}

export const CATEGORIES = [
  { name: 'Technology', count: 42, accent: 'blue' as const },
  { name: 'Education', count: 31, accent: 'green' as const },
  { name: 'Business', count: 24, accent: 'cream' as const },
  { name: 'Science', count: 19, accent: 'blue' as const },
  { name: 'Engineering', count: 36, accent: 'green' as const },
  { name: 'Environment', count: 27, accent: 'green' as const },
  { name: 'Agriculture', count: 22, accent: 'cream' as const },
  { name: 'Design', count: 28, accent: 'coral' as const },
  { name: 'Startups', count: 18, accent: 'blue' as const },
  { name: 'Daily Life', count: 33, accent: 'coral' as const },
];

export const FIXTURE_USERS: FixtureUser[] = [
  {
    id: 'u-tm',
    username: 'techmind',
    displayName: 'TechMind',
    roleTitle: 'Full-Stack Problem Solver',
    location: 'Bengaluru, India',
    bio: 'Turning civic and sustainability challenges into practical, open-source software and hardware blueprints.',
    points: 12450,
    contributions: 148,
    problemsCount: 24,
    solutionsCount: 92,
    acceptedCount: 38,
    skills: ['TypeScript', 'Systems Design', 'PostgreSQL', 'Clean Tech'],
    interests: ['Technology', 'Environment', 'Startups'],
    badges: ['Top Solver', 'Gold Rank', 'Community Builder'],
    avatarUrl: '/images/avatar-techmind.webp',
  },
  {
    id: 'u-in',
    username: 'innovator_99',
    displayName: 'Innovator_99',
    roleTitle: 'Product Strategist & Designer',
    location: 'Mumbai, India',
    bio: 'Designing human-centered public services, accessible digital classrooms, and urban wayfinding systems.',
    points: 10230,
    contributions: 121,
    problemsCount: 19,
    solutionsCount: 78,
    acceptedCount: 31,
    skills: ['Product Design', 'UX Research', 'Accessibility', 'Prototyping'],
    interests: ['Design', 'Education', 'Daily Life'],
    badges: ['Silver Rank', 'Design Mentor', 'Helpful Contributor'],
    avatarUrl: '/images/avatar-innovator.webp',
  },
  {
    id: 'u-ir',
    username: 'idearishi',
    displayName: 'IdeaRishi',
    roleTitle: 'Smart Infrastructure Architect',
    location: 'Hyderabad, India',
    bio: 'Focused on Smart India 2047 mobility corridors, renewable microgrids, and scalable agri-tech logistics.',
    points: 8750,
    contributions: 98,
    problemsCount: 16,
    solutionsCount: 64,
    acceptedCount: 26,
    skills: ['Urban Planning', 'Energy Systems', 'Supply Chain', 'GIS'],
    interests: ['Engineering', 'Agriculture', 'Environment'],
    badges: ['Bronze Rank', 'Smart City Lead', 'Problem Spotter'],
    avatarUrl: '/images/avatar-idearishi.webp',
  },
  {
    id: 'u-1',
    username: 'aarav_mehta',
    displayName: 'Aarav Mehta',
    roleTitle: 'Civic Tech Engineer',
    location: 'Bengaluru, India',
    bio: 'Building practical open-source tools for urban mobility, water conservation, and transparent civic systems.',
    points: 2480,
    contributions: 64,
    problemsCount: 12,
    solutionsCount: 38,
    acceptedCount: 14,
    skills: ['TypeScript', 'PostgreSQL', 'GIS Mapping', 'Systems Design'],
    interests: ['Environment', 'Technology', 'Engineering'],
    badges: ['Top Solver', 'Community Builder', 'First 100'],
    avatarUrl: '/images/avatar-techmind.webp',
  },
  {
    id: 'u-2',
    username: 'ananya_rao',
    displayName: 'Ananya Rao',
    roleTitle: 'Product Designer & Researcher',
    location: 'Pune, India',
    bio: 'Designing accessible learning flows and simple interfaces for first-time smartphone users.',
    points: 2190,
    contributions: 57,
    problemsCount: 9,
    solutionsCount: 34,
    acceptedCount: 11,
    skills: ['UX Research', 'Accessibility', 'Design Systems', 'Prototyping'],
    interests: ['Education', 'Design', 'Daily Life'],
    badges: ['Helpful Contributor', 'Design Mentor'],
  },
  {
    id: 'u-3',
    username: 'rohan_kulkarni',
    displayName: 'Rohan Kulkarni',
    roleTitle: 'Agri-Supply Analyst',
    location: 'Nashik, India',
    bio: 'Focused on cold-chain reduction and direct market discovery for small-holder farmers.',
    points: 1840,
    contributions: 46,
    problemsCount: 15,
    solutionsCount: 22,
    acceptedCount: 9,
    skills: ['Supply Chain', 'Data Analysis', 'Field Research'],
    interests: ['Agriculture', 'Business', 'Startups'],
    badges: ['Domain Lead', 'Problem Spotter'],
  },
  {
    id: 'u-4',
    username: 'meera_iyer',
    displayName: 'Meera Iyer',
    roleTitle: 'Environmental Engineer',
    location: 'Chennai, India',
    bio: 'Researching decentralized rainwater harvesting and low-maintenance filtration for schools.',
    points: 1620,
    contributions: 41,
    problemsCount: 8,
    solutionsCount: 25,
    acceptedCount: 8,
    skills: ['Hydrology', 'AutoCAD', 'Community Workshops'],
    interests: ['Environment', 'Science', 'Engineering'],
    badges: ['Green Champion'],
  },
];

export const FIXTURE_PROBLEMS: FixtureProblem[] = [
  {
    id: 'prob-1',
    title: 'Low-cost rainwater harvesting maintenance checklist for tier-2 schools',
    summary:
      'Many schools installed rooftop rainwater harvesting units, but clogged filters leave systems unused after one monsoon. Looking for a simple quarterly maintenance workflow.',
    description:
      'Across multiple government and budget private schools, rooftop rainwater harvesting tanks are funded once and rarely maintained afterwards. Custodians need a visual, non-technical checklist with low-cost replacement mesh specs that can be completed in under 30 minutes each quarter.',
    expectedOutcome:
      'A printable one-page bilingual checklist plus a bill of materials under ₹600 per school.',
    category: 'Environment',
    tags: ['water', 'schools', 'maintenance', 'india'],
    status: 'in_progress',
    authorUsername: 'meera_iyer',
    authorName: 'Meera Iyer',
    postedAt: '2h ago',
    solutionsCount: 7,
    commentsCount: 14,
    votesCount: 58,
    hasAttachment: true,
    attachmentLabel: 'roof-drain-diagram.pdf (fixture)',
  },
  {
    id: 'prob-2',
    title: 'Reducing cold-chain spoilage for small-scale grape and tomato growers',
    summary:
      'Independent farmers lose 18–25% of produce between harvest and mandi dispatch during peak summer weeks. Seeking shared cooling or crate-scheduling approaches.',
    description:
      'Individual cold rooms are financially out of reach for small farms under 3 acres. We want to explore practical cooperative scheduling models, evaporative cooling crates, and direct pickup coordination that work without expensive IoT hardware.',
    expectedOutcome:
      'A pilot-ready operating playbook comparing passive cooling options and cooperative cost-sharing.',
    category: 'Agriculture',
    tags: ['agriculture', 'supply-chain', 'logistics'],
    status: 'open',
    authorUsername: 'rohan_kulkarni',
    authorName: 'Rohan Kulkarni',
    postedAt: '5h ago',
    solutionsCount: 5,
    commentsCount: 19,
    votesCount: 74,
  },
  {
    id: 'prob-3',
    title: 'Accessible bus stop signage for low-vision commuters on crowded routes',
    summary:
      'High-glare boards and tiny route numbers make daily boarding stressful for older adults and low-vision passengers during evening rush hours.',
    description:
      'Standard municipal bus poles often stack 10–15 route numbers in low-contrast print. How can we redesign retrofittable route strips using durable reflective materials, tactile cues, and clear typography?',
    expectedOutcome:
      'A modular signage specification with contrast ratios, type sizes, and local fabrication cost estimates.',
    category: 'Design',
    tags: ['accessibility', 'transit', 'urban-design'],
    status: 'solved',
    authorUsername: 'ananya_rao',
    authorName: 'Ananya Rao',
    postedAt: '1d ago',
    solutionsCount: 11,
    commentsCount: 23,
    votesCount: 112,
    hasAttachment: true,
    attachmentLabel: 'contrast-spec-sheet.png (fixture)',
  },
  {
    id: 'prob-4',
    title: 'Structured peer code-review guidelines for university final-year teams',
    summary:
      'Student project teams often merge unreviewed code days before submission. Looking for a lightweight checklist students will actually follow.',
    description:
      'Most enterprise code review guides overwhelm beginners. A concise 10-minute PR checklist covering readability, security basics, error handling, and demo readiness would dramatically improve project quality.',
    expectedOutcome:
      'A concise Markdown template ready to drop into student GitHub repositories.',
    category: 'Education',
    tags: ['students', 'engineering', 'github'],
    status: 'solved',
    authorUsername: 'aarav_mehta',
    authorName: 'Aarav Mehta',
    postedAt: '2d ago',
    solutionsCount: 9,
    commentsCount: 16,
    votesCount: 83,
  },
  {
    id: 'prob-5',
    title: 'Transparent expense tracking template for small residential welfare associations',
    summary:
      'Apartment committees still share blurry spreadsheet photos on group chats, causing confusion over monthly maintenance dues and vendor bills.',
    description:
      'RWAs with 20–120 flats need a simple monthly ledger format that tracks income, pending dues, vendor invoices, and reserve funds without requiring paid accounting software.',
    expectedOutcome:
      'A free spreadsheet + PDF monthly transparency summary format any treasurer can adopt.',
    category: 'Daily Life',
    tags: ['community', 'finance', 'templates'],
    status: 'open',
    authorUsername: 'ananya_rao',
    authorName: 'Ananya Rao',
    postedAt: '3d ago',
    solutionsCount: 4,
    commentsCount: 9,
    votesCount: 41,
  },
];

export const FIXTURE_SOLUTIONS: FixtureSolution[] = [
  {
    id: 'sol-1',
    problemId: 'prob-3',
    problemTitle: 'Accessible bus stop signage for low-vision commuters on crowded routes',
    title: 'High-contrast color-banded acrylic route blades with raised numerals',
    summary:
      'Replace crowded stickers with vertical snap-on route blades using matte dark-navy ink on soft-yellow retroreflective backing, grouping routes by terminal direction and minimum 42pt numerals.',
    references: ['WCAG 2.2 Contrast Guideline', 'IRC Urban Signage Standard'],
    authorUsername: 'aarav_mehta',
    authorName: 'Aarav Mehta',
    submittedAt: '18h ago',
    votesCount: 64,
    commentsCount: 8,
    isAccepted: true,
  },
  {
    id: 'sol-2',
    problemId: 'prob-4',
    problemTitle: 'Structured peer code-review guidelines for university final-year teams',
    title: 'The 4-Pillar 10-Minute Student PR Checklist',
    summary:
      'A single-screen checklist split into Correctness, Safety (no secrets), Readability, and Demo Readiness. Includes a clear GitHub PR template and 2-reviewer rotation rule.',
    references: ['OWASP Top 10 Quick Guide'],
    authorUsername: 'ananya_rao',
    authorName: 'Ananya Rao',
    submittedAt: '1d ago',
    votesCount: 52,
    commentsCount: 6,
    isAccepted: true,
  },
  {
    id: 'sol-3',
    problemId: 'prob-1',
    problemTitle: 'Low-cost rainwater harvesting maintenance checklist for tier-2 schools',
    title: 'Visual monsoon calendar with replaceable nylon leaf-screen frame',
    summary:
      'Mount a removable PVC leaf-screen basket at chest height rather than inside the roof gutter so staff can rinse it safely without ladders before June, August, and October rains.',
    references: ['CPHEEO Manual on Water Supply'],
    authorUsername: 'rohan_kulkarni',
    authorName: 'Rohan Kulkarni',
    submittedAt: '1h ago',
    votesCount: 29,
    commentsCount: 5,
    isAccepted: false,
  },
];

export const FIXTURE_COMMUNITIES: FixtureCommunity[] = [
  {
    id: 'comm-1',
    slug: 'civic-tech-india',
    name: 'Civic Tech India',
    category: 'Technology',
    description:
      'Engineers, designers, and citizens collaborating on public-interest tools, open data standards, and urban infrastructure problems.',
    membersCount: 1240,
    activeThreads: 38,
    rules: [
      'Focus discussions on actionable, constructive problem solving.',
      'Cite verifiable public sources when sharing civic metrics.',
      'Keep debates respectful and non-partisan.',
    ],
    accent: 'blue',
    featured: true,
  },
  {
    id: 'comm-2',
    slug: 'clean-water-climate',
    name: 'Clean Water & Climate',
    category: 'Environment',
    description:
      'Practical rainwater harvesting, waste reduction, urban cooling, and school sustainability initiatives.',
    membersCount: 890,
    activeThreads: 24,
    rules: [
      'Include approximate cost and maintenance realities in proposals.',
      'Share photos or sketches only with proper attribution.',
    ],
    accent: 'green',
    featured: true,
  },
  {
    id: 'comm-3',
    slug: 'agri-operations',
    name: 'Agri Operations & Markets',
    category: 'Agriculture',
    description:
      'Tackling post-harvest spoilage, cooperative logistics, soil health workflows, and rural market access.',
    membersCount: 640,
    activeThreads: 19,
    rules: [
      'Respect local farmer contexts and seasonal constraints.',
      'Avoid promotional spam for commercial products.',
    ],
    accent: 'cream',
  },
  {
    id: 'comm-4',
    slug: 'accessible-design',
    name: 'Accessible Product & UX',
    category: 'Design',
    description:
      'Making digital and physical everyday systems readable, navigable, and inclusive for everyone.',
    membersCount: 1020,
    activeThreads: 31,
    rules: [
      'Lead critiques with user impact and concrete improvements.',
      'Include accessibility considerations (contrast, focus, readability).',
    ],
    accent: 'coral',
    featured: true,
  },
];

export const FIXTURE_DISCUSSIONS: FixtureDiscussion[] = [
  {
    id: 'disc-1',
    topic: 'Community Process',
    title: 'What makes a problem statement easy for strangers to solve?',
    excerpt:
      'Sharing observations from the first 50 problem drafts: constraints, clear target users, and approximate budget make solution quality jump immediately.',
    authorUsername: 'ananya_rao',
    authorName: 'Ananya Rao',
    postedAt: '4h ago',
    reactions: 34,
    replies: [
      {
        id: 'rep-1',
        authorName: 'Aarav Mehta',
        authorUsername: 'aarav_mehta',
        postedAt: '3h ago',
        body: 'Adding a "What has already been tried" field saves everyone hours of repeating dead-end ideas.',
        votes: 18,
        children: [
          {
            id: 'rep-1-1',
            authorName: 'Meera Iyer',
            authorUsername: 'meera_iyer',
            postedAt: '2h ago',
            body: 'Strongly agree — especially for physical infrastructure problems where local maintenance realities decide whether an idea survives.',
            votes: 11,
          },
        ],
      },
      {
        id: 'rep-2',
        authorName: 'Rohan Kulkarni',
        authorUsername: 'rohan_kulkarni',
        postedAt: '1h ago',
        body: 'Clear success criteria ("how do we know it worked?") also helps contributors compare solutions fairly.',
        votes: 9,
      },
    ],
  },
  {
    id: 'disc-2',
    topic: 'Engineering',
    title: 'Offline-first patterns for low-bandwidth community web apps',
    excerpt:
      'Discussing simple caching strategies, compact payloads, and progressive enhancement so CrowdSolve stays fast on spotty mobile networks.',
    authorUsername: 'aarav_mehta',
    authorName: 'Aarav Mehta',
    postedAt: '1d ago',
    reactions: 27,
    replies: [
      {
        id: 'rep-3',
        authorName: 'Ananya Rao',
        authorUsername: 'ananya_rao',
        postedAt: '19h ago',
        body: 'System fonts, lazy-loaded route chunks, and minimal image weights make the biggest immediate difference.',
        votes: 14,
      },
    ],
  },
];

export const FIXTURE_CHALLENGES: FixtureChallenge[] = [
  {
    id: 'greener-planet',
    title: 'How to Make a Greener Planet?',
    organizer: 'Clean Water & Climate',
    category: 'Environment',
    shortDescription: "Let's find innovative ideas for a sustainable future.",
    description:
      'Collaborate on practical urban greening, low-waste packaging, solar micro-initiatives, and community composting blueprints that neighborhoods and campuses can adopt immediately.',
    deadline: '12 Days Left',
    daysLeftLabel: '12 Days Left',
    participants: 8500,
    participantsLabel: '8.5K',
    status: 'active',
    featured: true,
    imageUrl: '/images/challenge-green-planet.webp',
  },
  {
    id: 'smart-india-2047',
    title: 'Smart India 2047',
    organizer: 'Civic Tech India',
    category: 'Technology',
    shortDescription: 'Innovative solutions for a developed India.',
    description:
      'Propose scalable civic technology, clean public transit, resilient drainage, and citizen-first digital infrastructure ideas shaping India over the next two decades.',
    deadline: '15 Days Left',
    daysLeftLabel: '15 Days Left',
    participants: 9100,
    participantsLabel: '9.1K',
    status: 'active',
    featured: true,
    imageUrl: '/images/challenge-smart-india.webp',
  },
  {
    id: 'clean-water-schools',
    title: 'Clean Water for Schools',
    organizer: 'Clean Water & Climate',
    category: 'Environment',
    shortDescription: 'Low-cost filtration and rainwater care for campuses.',
    description:
      'Design simple, durable, zero-electricity rainwater harvesting and ceramic filtration maintenance kits tailored for tier-2 and rural schools.',
    deadline: '19 Days Left',
    daysLeftLabel: '19 Days Left',
    participants: 4200,
    participantsLabel: '4.2K',
    status: 'active',
    featured: true,
    imageUrl: '/images/challenge-clean-water.webp',
  },
  {
    id: 'accessible-classrooms',
    title: 'Digital Learning for All',
    organizer: 'Accessible Product & UX',
    category: 'Education',
    shortDescription: 'Offline-friendly tools for curious young learners.',
    description:
      'Build lightweight study workflows, bilingual concept cards, and low-bandwidth tablet resources that work reliably across rural schools.',
    deadline: '24 Days Left',
    daysLeftLabel: '24 Days Left',
    participants: 5800,
    participantsLabel: '5.8K',
    status: 'active',
    featured: true,
    imageUrl: '/images/challenge-edu-future.webp',
  },
  {
    id: 'solar-smart-farms',
    title: 'Solar-Powered Smart Farms',
    organizer: 'Agri Operations & Markets',
    category: 'Agriculture',
    shortDescription: 'Clean energy cooling and irrigation for small farms.',
    description:
      'Share cooperative agrivoltaic layouts, solar cold-storage prototypes, and low-maintenance soil care schedules for small-holder farmers.',
    deadline: '28 Days Left',
    daysLeftLabel: '28 Days Left',
    participants: 3400,
    participantsLabel: '3.4K',
    status: 'active',
    featured: true,
    imageUrl: '/images/challenge-solar-agri.webp',
  },
  {
    id: 'ch-1',
    title: 'Monsoon Readiness Design Sprint 2027',
    organizer: 'Clean Water & Climate',
    category: 'Environment',
    description:
      'Propose maintainable, low-cost drainage, rainwater harvesting, or campus water-safety improvements ready for pilot testing before June.',
    deadline: 'Mar 31, 2027',
    daysLeftLabel: 'Mar 31, 2027',
    participants: 148,
    participantsLabel: '148',
    status: 'active',
    featured: false,
    imageUrl: '/images/challenge-clean-water.webp',
  },
  {
    id: 'ch-2',
    title: 'Inclusive Public Signage Challenge',
    organizer: 'Accessible Product & UX',
    category: 'Design',
    description:
      'Redesign wayfinding for railway platforms, clinics, or bus stops with clear typography and high-contrast visual hierarchy.',
    deadline: 'Apr 18, 2027',
    daysLeftLabel: 'Apr 18, 2027',
    participants: 96,
    participantsLabel: '96',
    status: 'active',
    featured: false,
    imageUrl: '/images/challenge-smart-india.webp',
  },
  {
    id: 'ch-3',
    title: 'Student Open-Source Tooling Week',
    organizer: 'Civic Tech India',
    category: 'Technology',
    description:
      'Submit practical templates, checklists, or small utilities that help student engineering teams ship cleaner software together.',
    deadline: 'May 10, 2027',
    daysLeftLabel: 'May 10, 2027',
    participants: 62,
    participantsLabel: '62',
    status: 'upcoming',
    imageUrl: '/images/challenge-edu-future.webp',
  },
  {
    id: 'ch-4',
    title: 'Neighborhood Waste Sorting Playbook',
    organizer: 'Clean Water & Climate',
    category: 'Daily Life',
    description:
      'Completed community sprint producing simple dry/wet segregation signage for residential buildings.',
    deadline: 'Nov 15, 2026',
    daysLeftLabel: 'Completed',
    participants: 112,
    participantsLabel: '112',
    status: 'completed',
    imageUrl: '/images/challenge-green-planet.webp',
  },
];

export const FIXTURE_PROJECTS: FixtureProject[] = [
  {
    id: 'proj-1',
    title: 'School Rainwater Care Kit',
    category: 'Environment',
    summary:
      'Turning accepted CrowdSolve checklists into a downloadable printable kit with visual steps and local hardware part numbers.',
    progress: 68,
    teamCount: 5,
    openRoles: ['Hindi Translator', 'Print Layout Designer'],
    tasks: [
      { id: 't-1', label: 'Finalize PVC leaf-screen parts list', done: true },
      { id: 't-2', label: 'Draft quarterly custodian inspection sheet', done: true },
      { id: 't-3', label: 'Review layout for A4 black-and-white printing', done: false },
    ],
    updatedAt: 'Updated 3h ago',
  },
  {
    id: 'proj-2',
    title: 'Transit Signage Contrast Toolkit',
    category: 'Design',
    summary:
      'Open-source templates for municipal bus stop blades meeting high-legibility and low-vision viewing standards.',
    progress: 42,
    teamCount: 4,
    openRoles: ['CAD Engineer', 'Field Tester (Mumbai/Pune)'],
    tasks: [
      { id: 't-4', label: 'Benchmark reflective vinyl contrast under LED lamps', done: true },
      { id: 't-5', label: 'Publish reusable SVG blade templates', done: false },
      { id: 't-6', label: 'Document fabrication cost range', done: false },
    ],
    updatedAt: 'Updated yesterday',
  },
];

export const FIXTURE_NOTIFICATIONS: FixtureNotification[] = [
  {
    id: 'n-1',
    category: 'solutions',
    title: 'New solution contributed',
    detail: 'Rohan Kulkarni proposed a chest-height PVC leaf-screen frame on your rainwater problem.',
    time: '1h ago',
    read: false,
  },
  {
    id: 'n-2',
    category: 'comments',
    title: 'New reply in discussion',
    detail: 'Meera Iyer replied to your comment on "What makes a problem statement easy to solve?"',
    time: '2h ago',
    read: false,
  },
  {
    id: 'n-3',
    category: 'challenges',
    title: 'Challenge reminder',
    detail: 'Monsoon Readiness Design Sprint 2027 accepts draft submissions until Mar 31, 2027.',
    time: '1d ago',
    read: true,
  },
  {
    id: 'n-4',
    category: 'collaboration',
    title: 'Open role match',
    detail: 'School Rainwater Care Kit is looking for a Print Layout Designer.',
    time: '2d ago',
    read: true,
  },
];

export const FIXTURE_CONVERSATIONS: FixtureConversation[] = [
  {
    id: 'conv-1',
    participantName: 'Meera Iyer',
    participantUsername: 'meera_iyer',
    roleTitle: 'Environmental Engineer',
    unreadCount: 1,
    lastTimestamp: '14:20',
    messages: [
      {
        id: 'm-1',
        fromMe: false,
        body: 'Hi! Thanks for jumping into the rainwater checklist thread. Would you like to help review the A4 layout?',
        time: '14:12',
      },
      {
        id: 'm-2',
        fromMe: true,
        body: 'Happy to help. I can share a high-contrast print layout once the final step list is locked.',
        time: '14:17',
      },
      {
        id: 'm-3',
        fromMe: false,
        body: 'Great — I will drop the updated parts list after the weekend review.',
        time: '14:20',
      },
    ],
  },
  {
    id: 'conv-2',
    participantName: 'Aarav Mehta',
    participantUsername: 'aarav_mehta',
    roleTitle: 'Civic Tech Engineer',
    unreadCount: 0,
    lastTimestamp: 'Yesterday',
    messages: [
      {
        id: 'm-4',
        fromMe: true,
        body: 'Loved the 4-Pillar student PR checklist. Have you tested it with final-year teams?',
        time: 'Yesterday',
      },
      {
        id: 'm-5',
        fromMe: false,
        body: 'Yes! Two capstone teams adopted it this semester and cut last-minute merge conflicts way down.',
        time: 'Yesterday',
      },
    ],
  },
];

export const FIXTURE_ADMIN_REPORTS = [
  {
    id: 'rep-101',
    target: 'Problem #prob-5 comment',
    reason: 'Suspected promotional spam link',
    reporter: 'rohan_kulkarni',
    status: 'open' as const,
    time: '3h ago',
  },
  {
    id: 'rep-102',
    target: 'Community discussion #disc-2',
    reason: 'Off-topic duplicate thread',
    reporter: 'meera_iyer',
    status: 'reviewing' as const,
    time: '1d ago',
  },
  {
    id: 'rep-103',
    target: 'User profile @sample_acc',
    reason: 'Misleading affiliation claim',
    reporter: 'ananya_rao',
    status: 'resolved' as const,
    time: '3d ago',
  },
];

export const FIXTURE_MODERATION_LOGS = [
  {
    id: 'log-1',
    actor: 'Moderator Team',
    action: 'Resolved report #rep-103',
    target: '@sample_acc',
    reason: 'Profile bio updated to clarify independent status',
    time: '3d ago',
  },
  {
    id: 'log-2',
    actor: 'Admin Console',
    action: 'Verified community',
    target: 'Civic Tech India',
    reason: 'Guidelines and moderator roster verified',
    time: '6d ago',
  },
];
