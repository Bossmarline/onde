import {
  CATEGORIES,
  FIXTURE_CHALLENGES,
  FIXTURE_COMMUNITIES,
  FIXTURE_DISCUSSIONS,
  FIXTURE_NOTIFICATIONS,
  FIXTURE_PROBLEMS,
  FIXTURE_PROJECTS,
  FIXTURE_SOLUTIONS,
  FIXTURE_USERS,
  type FixtureChallenge,
  type FixtureCommunity,
  type FixtureDiscussion,
  type FixtureNotification,
  type FixtureProblem,
  type FixtureProject,
  type FixtureSolution,
  type FixtureUser,
} from '@/data/fixtures';

/**
 * CrowdSolve Repository Interface (Stage 03 -> Stage 04 Integration Boundary)
 *
 * Components consume data through these contracts so that Stage 04 (Supabase)
 * can swap in a PostgreSQL-backed implementation without rewriting UI pages.
 */
export interface SearchResults {
  problems: FixtureProblem[];
  solutions: FixtureSolution[];
  users: FixtureUser[];
  communities: FixtureCommunity[];
  topics: string[];
}

export interface CrowdSolveRepository {
  listProblems(): FixtureProblem[];
  getProblemById(id: string): FixtureProblem | undefined;
  listSolutions(): FixtureSolution[];
  listSolutionsByProblem(problemId: string): FixtureSolution[];
  listCommunities(): FixtureCommunity[];
  getCommunityBySlugOrId(identifier: string): FixtureCommunity | undefined;
  listChallenges(): FixtureChallenge[];
  getChallengeById(id: string): FixtureChallenge | undefined;
  listDiscussions(): FixtureDiscussion[];
  listProjects(): FixtureProject[];
  listUsers(): FixtureUser[];
  getUserByUsername(username: string): FixtureUser | undefined;
  listNotifications(): FixtureNotification[];
  searchAll(query: string): SearchResults;
}

/**
 * Local in-memory mock repository backed by clearly labeled dev fixtures.
 * No network calls, database reads, or permanent mutations occur here.
 */
export const mockCrowdSolveRepository: CrowdSolveRepository = {
  listProblems: () => FIXTURE_PROBLEMS,
  getProblemById: (id) => FIXTURE_PROBLEMS.find((p) => p.id === id),
  listSolutions: () => FIXTURE_SOLUTIONS,
  listSolutionsByProblem: (problemId) =>
    FIXTURE_SOLUTIONS.filter((s) => s.problemId === problemId),
  listCommunities: () => FIXTURE_COMMUNITIES,
  getCommunityBySlugOrId: (identifier) =>
    FIXTURE_COMMUNITIES.find((c) => c.id === identifier || c.slug === identifier),
  listChallenges: () => FIXTURE_CHALLENGES,
  getChallengeById: (id) => FIXTURE_CHALLENGES.find((c) => c.id === id),
  listDiscussions: () => FIXTURE_DISCUSSIONS,
  listProjects: () => FIXTURE_PROJECTS,
  listUsers: () => FIXTURE_USERS,
  getUserByUsername: (username) => FIXTURE_USERS.find((u) => u.username === username),
  listNotifications: () => FIXTURE_NOTIFICATIONS,
  searchAll: (rawQuery: string): SearchResults => {
    const q = rawQuery.trim().toLowerCase();
    const match = (text: string) => !q || text.toLowerCase().includes(q);
    return {
      problems: FIXTURE_PROBLEMS.filter(
        (p) => match(p.title) || match(p.summary) || match(p.category) || p.tags.some(match),
      ),
      solutions: FIXTURE_SOLUTIONS.filter((s) => match(s.title) || match(s.summary)),
      users: FIXTURE_USERS.filter(
        (u) => match(u.displayName) || match(u.username) || match(u.roleTitle),
      ),
      communities: FIXTURE_COMMUNITIES.filter(
        (c) => match(c.name) || match(c.description) || match(c.category),
      ),
      topics: CATEGORIES.map((c) => c.name).filter(match),
    };
  },
};
