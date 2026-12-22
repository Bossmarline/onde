/**
 * Typed Supabase Database definition synchronized with Stage 04 migrations:
 * - supabase/migrations/202612220001_core_schema.sql
 * - supabase/migrations/202612220002_rls_and_functions.sql
 *
 * After pushing migrations to your Supabase project, you can regenerate exact types via:
 *   npx supabase gen types typescript --project-id <id> > src/types/database.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProblemStatusDb = 'draft' | 'open' | 'in_progress' | 'solved' | 'closed';
export type ProblemVisibilityDb = 'public' | 'unlisted';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          bio: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name: string;
          avatar_url?: string | null;
          bio?: string;
        };
        Update: {
          username?: string;
          display_name?: string;
          avatar_url?: string | null;
          bio?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string;
          icon: string;
          sort_order: number;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          name: string;
          slug: string;
          description?: string;
          icon?: string;
          sort_order?: number;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          slug?: string;
          description?: string;
          icon?: string;
          sort_order?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          id: string;
          name: string;
          slug: string;
          created_at: string;
        };
        Insert: {
          name: string;
          slug: string;
        };
        Update: {
          name?: string;
          slug?: string;
        };
        Relationships: [];
      };
      problem_tags: {
        Row: {
          problem_id: string;
          tag_id: string;
          created_at: string;
        };
        Insert: {
          problem_id: string;
          tag_id: string;
        };
        Update: {
          problem_id?: string;
          tag_id?: string;
        };
        Relationships: [];
      };
      problems: {
        Row: {
          id: string;
          author_id: string;
          category_id: string;
          title: string;
          description: string;
          status: ProblemStatusDb;
          visibility: ProblemVisibilityDb;
          accepted_solution_id: string | null;
          votes_score: number;
          solutions_count: number;
          comments_count: number;
          created_at: string;
          updated_at: string;
          published_at: string | null;
          deleted_at: string | null;
        };
        Insert: {
          author_id: string;
          category_id: string;
          title: string;
          description: string;
          status?: Exclude<ProblemStatusDb, 'solved'>;
          visibility?: ProblemVisibilityDb;
          published_at?: string | null;
        };
        Update: {
          category_id?: string;
          title?: string;
          description?: string;
          status?: Exclude<ProblemStatusDb, 'solved'>;
          visibility?: ProblemVisibilityDb;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      solutions: {
        Row: {
          id: string;
          problem_id: string;
          author_id: string;
          title: string;
          content: string;
          votes_score: number;
          comments_count: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          problem_id: string;
          author_id: string;
          title: string;
          content: string;
        };
        Update: {
          title?: string;
          content?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      problem_votes: {
        Row: {
          id: string;
          problem_id: string;
          user_id: string;
          value: -1 | 1;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          problem_id: string;
          user_id: string;
          value: -1 | 1;
        };
        Update: {
          value?: -1 | 1;
        };
        Relationships: [];
      };
      solution_votes: {
        Row: {
          id: string;
          solution_id: string;
          user_id: string;
          value: -1 | 1;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          solution_id: string;
          user_id: string;
          value: -1 | 1;
        };
        Update: {
          value?: -1 | 1;
        };
        Relationships: [];
      };
      comments: {
        Row: {
          id: string;
          author_id: string;
          problem_id: string | null;
          solution_id: string | null;
          parent_id: string | null;
          content: string;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          author_id: string;
          problem_id?: string | null;
          solution_id?: string | null;
          parent_id?: string | null;
          content: string;
        };
        Update: {
          content?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      saved_problems: {
        Row: {
          id: string;
          user_id: string;
          problem_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          problem_id: string;
        };
        Update: {
          problem_id?: string;
        };
        Relationships: [];
      };
      saved_solutions: {
        Row: {
          id: string;
          user_id: string;
          solution_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          solution_id: string;
        };
        Update: {
          solution_id?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      accept_solution: {
        Args: { p_problem_id: string; p_solution_id: string };
        Returns: Database['public']['Tables']['problems']['Row'];
      };
      clear_accepted_solution: {
        Args: { p_problem_id: string };
        Returns: Database['public']['Tables']['problems']['Row'];
      };
      search_problems: {
        Args: {
          p_query?: string | null;
          p_category_slug?: string | null;
          p_status?: string | null;
          p_sort?: string;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Array<{
          id: string;
          author_id: string;
          category_id: string;
          title: string;
          description: string;
          status: ProblemStatusDb;
          visibility: ProblemVisibilityDb;
          accepted_solution_id: string | null;
          votes_score: number;
          solutions_count: number;
          comments_count: number;
          created_at: string;
          published_at: string | null;
          total_count: number;
        }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
