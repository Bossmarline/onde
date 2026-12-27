/**
 * Typed Supabase Database definition synchronized with CrowdSolve Migrations 001–009.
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
export type ProblemVisibilityDb = 'public' | 'unlisted' | 'followers' | 'private';
export type ProblemPostTypeDb =
  | 'problem'
  | 'text'
  | 'image'
  | 'video'
  | 'multi_image'
  | 'question'
  | 'solution'
  | 'poll';
export type ProfileRoleDb = 'member' | 'moderator' | 'admin';
export type UserRoleDb = 'super_admin' | 'admin' | 'moderator' | 'user';
export type AccountStatusDb = 'active' | 'suspended' | 'banned' | 'deleted';
export type MessageTypeDb = 'text' | 'image' | 'video';
export type ConversationRequestStatusDb = 'accepted' | 'pending' | 'declined';
export type ThemePreferenceDb = 'light' | 'dark' | 'system';
export type FontSizePreferenceDb = 'sm' | 'md' | 'lg';
export type NotificationTypeDb =
  | 'solution_submitted'
  | 'solution_accepted'
  | 'comment_added'
  | 'comment_reply'
  | 'community_update'
  | 'report_update'
  | 'system'
  | 'post_liked'
  | 'comment_liked'
  | 'user_followed'
  | 'mention'
  | 'new_message'
  | 'repost'
  | 'solution_liked'
  | 'solution_reply'
  | 'followed_user_post'
  | 'achievement_unlocked'
  | 'reputation_update'
  | 'video_liked'
  | 'video_comment'
  | 'video_reply'
  | 'video_shared'
  | 'video_ready'
  | 'video_failed';

export type MediaProcessingStatusDb = 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED' | 'DELETED';
export type VideoKindDb = 'video' | 'reel';
export type MediaTypeDb = 'image' | 'video' | 'reel' | 'thumbnail' | 'avatar' | 'cover';
export type VideoProcessingModeDb = 'server_transcoded' | 'client_optimized' | 'passthrough_validated';
export type VideoModerationStatusDb = 'approved' | 'pending' | 'flagged' | 'removed';
export type MediaJobStatusDb = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
export type VideoShareChannelDb = 'link' | 'copy' | 'dm' | 'whatsapp' | 'twitter' | 'native' | 'other';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          cover_url: string | null;
          bio: string;
          location: string | null;
          website_url: string | null;
          social_links: Json;
          is_private: boolean;
          role: ProfileRoleDb;
          is_suspended: boolean;
          is_verified: boolean;
          account_status: AccountStatusDb;
          can_post: boolean;
          can_comment: boolean;
          can_message: boolean;
          warn_count: number;
          suspended_until: string | null;
          ban_reason: string | null;
          last_seen_at: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name: string;
          avatar_url?: string | null;
          cover_url?: string | null;
          bio?: string;
          location?: string | null;
          website_url?: string | null;
          social_links?: Json;
          is_private?: boolean;
        };
        Update: {
          username?: string;
          display_name?: string;
          avatar_url?: string | null;
          cover_url?: string | null;
          bio?: string;
          location?: string | null;
          website_url?: string | null;
          social_links?: Json;
          is_private?: boolean;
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
          image_url: string | null;
          parent_id: string | null;
          sort_order: number;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          name: string;
          slug: string;
          description?: string;
          icon?: string;
          image_url?: string | null;
          parent_id?: string | null;
          sort_order?: number;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          slug?: string;
          description?: string;
          icon?: string;
          image_url?: string | null;
          parent_id?: string | null;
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
          community_id: string | null;
          title: string;
          description: string;
          status: ProblemStatusDb;
          visibility: ProblemVisibilityDb;
          post_type: ProblemPostTypeDb;
          expected_outcome: string | null;
          deadline_at: string | null;
          links: Json;
          is_anonymous: boolean;
          bounty_points: number;
          is_pinned: boolean;
          is_featured: boolean;
          comments_locked: boolean;
          solutions_disabled: boolean;
          is_spam: boolean;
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
          community_id?: string | null;
          title: string;
          description: string;
          status?: Exclude<ProblemStatusDb, 'solved'>;
          visibility?: ProblemVisibilityDb;
          post_type?: ProblemPostTypeDb;
          expected_outcome?: string | null;
          deadline_at?: string | null;
          links?: Json;
          is_anonymous?: boolean;
          bounty_points?: number;
          published_at?: string | null;
        };
        Update: {
          category_id?: string;
          community_id?: string | null;
          title?: string;
          description?: string;
          status?: Exclude<ProblemStatusDb, 'solved'>;
          visibility?: ProblemVisibilityDb;
          post_type?: ProblemPostTypeDb;
          expected_outcome?: string | null;
          deadline_at?: string | null;
          links?: Json;
          is_anonymous?: boolean;
          bounty_points?: number;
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
          is_pinned: boolean;
          is_featured: boolean;
          is_spam: boolean;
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
          is_pinned: boolean;
          is_spam: boolean;
          is_hidden: boolean;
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
          is_hidden?: boolean;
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
      communities: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string;
          rules: string;
          category_id: string | null;
          created_by: string | null;
          cover_url: string | null;
          avatar_url: string | null;
          is_private: boolean;
          is_verified: boolean;
          members_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          slug: string;
          name: string;
          description?: string;
          rules?: string;
          category_id?: string | null;
          created_by?: string | null;
          cover_url?: string | null;
          avatar_url?: string | null;
          is_private?: boolean;
        };
        Update: {
          name?: string;
          description?: string;
          rules?: string;
          category_id?: string | null;
          cover_url?: string | null;
          avatar_url?: string | null;
          is_private?: boolean;
        };
        Relationships: [];
      };
      community_members: {
        Row: {
          community_id: string;
          user_id: string;
          role: 'member' | 'moderator' | 'owner';
          joined_at: string;
        };
        Insert: {
          community_id: string;
          user_id: string;
          role?: 'member' | 'moderator' | 'owner';
        };
        Update: {
          role?: 'member' | 'moderator' | 'owner';
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          actor_id: string | null;
          type: NotificationTypeDb;
          entity_type: string | null;
          entity_id: string | null;
          title: string;
          message: string;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          recipient_id: string;
          actor_id?: string | null;
          type: NotificationTypeDb;
          entity_type?: string | null;
          entity_id?: string | null;
          title: string;
          message: string;
          is_read?: boolean;
        };
        Update: {
          is_read?: boolean;
        };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          is_group: boolean;
          title: string | null;
          direct_key: string | null;
          created_by: string | null;
          last_message_at: string | null;
          last_message_preview: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          is_group?: boolean;
          title?: string | null;
          direct_key?: string | null;
          created_by?: string | null;
        };
        Update: {
          title?: string | null;
          last_message_at?: string | null;
          last_message_preview?: string | null;
        };
        Relationships: [];
      };
      conversation_participants: {
        Row: {
          conversation_id: string;
          user_id: string;
          request_status: ConversationRequestStatusDb;
          last_read_at: string | null;
          is_muted: boolean;
          is_archived: boolean;
          joined_at: string;
        };
        Insert: {
          conversation_id: string;
          user_id: string;
          request_status?: ConversationRequestStatusDb;
          last_read_at?: string | null;
          is_muted?: boolean;
          is_archived?: boolean;
        };
        Update: {
          request_status?: ConversationRequestStatusDb;
          last_read_at?: string | null;
          is_muted?: boolean;
          is_archived?: boolean;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          sender_id: string;
          message_type: MessageTypeDb;
          body: string;
          media_url: string | null;
          thumbnail_url: string | null;
          reply_to_id: string | null;
          created_at: string;
          edited_at: string | null;
          deleted_at: string | null;
        };
        Insert: {
          conversation_id: string;
          sender_id: string;
          message_type?: MessageTypeDb;
          body?: string;
          media_url?: string | null;
          thumbnail_url?: string | null;
          reply_to_id?: string | null;
        };
        Update: {
          body?: string;
          edited_at?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      user_blocks: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      user_mutes: {
        Row: {
          muter_id: string;
          muted_id: string;
          created_at: string;
        };
        Insert: {
          muter_id: string;
          muted_id: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      user_preferences: {
        Row: {
          user_id: string;
          theme: ThemePreferenceDb;
          language: string;
          font_size: FontSizePreferenceDb;
          reduced_motion: boolean;
          high_contrast: boolean;
          show_online_status: boolean;
          show_read_receipts: boolean;
          allow_message_requests: boolean;
          feed_defaults: Json;
          content_prefs: Json;
          notification_prefs: Json;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          theme?: ThemePreferenceDb;
          language?: string;
          font_size?: FontSizePreferenceDb;
          reduced_motion?: boolean;
          high_contrast?: boolean;
          show_online_status?: boolean;
          show_read_receipts?: boolean;
          allow_message_requests?: boolean;
          feed_defaults?: Json;
          content_prefs?: Json;
          notification_prefs?: Json;
        };
        Update: {
          theme?: ThemePreferenceDb;
          language?: string;
          font_size?: FontSizePreferenceDb;
          reduced_motion?: boolean;
          high_contrast?: boolean;
          show_online_status?: boolean;
          show_read_receipts?: boolean;
          allow_message_requests?: boolean;
          feed_defaults?: Json;
          content_prefs?: Json;
          notification_prefs?: Json;
        };
        Relationships: [];
      };
      reposts: {
        Row: {
          id: string;
          user_id: string;
          problem_id: string;
          note: string | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          problem_id: string;
          note?: string | null;
        };
        Update: {
          note?: string | null;
        };
        Relationships: [];
      };
      problem_follows: {
        Row: {
          user_id: string;
          problem_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          problem_id: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      recently_viewed: {
        Row: {
          user_id: string;
          problem_id: string;
          viewed_at: string;
        };
        Insert: {
          user_id: string;
          problem_id: string;
          viewed_at?: string;
        };
        Update: {
          viewed_at?: string;
        };
        Relationships: [];
      };
      saved_collections: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string;
          is_private: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          name: string;
          description?: string;
          is_private?: boolean;
        };
        Update: {
          name?: string;
          description?: string;
          is_private?: boolean;
        };
        Relationships: [];
      };
      saved_collection_items: {
        Row: {
          id: string;
          collection_id: string;
          problem_id: string | null;
          solution_id: string | null;
          added_at: string;
        };
        Insert: {
          collection_id: string;
          problem_id?: string | null;
          solution_id?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      solution_reactions: {
        Row: {
          id: string;
          solution_id: string;
          user_id: string;
          vote: -1 | 1;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          solution_id: string;
          user_id: string;
          vote: -1 | 1;
        };
        Update: {
          vote?: -1 | 1;
        };
        Relationships: [];
      };
      solution_replies: {
        Row: {
          id: string;
          solution_id: string;
          author_id: string;
          parent_reply_id: string | null;
          content: string;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          solution_id: string;
          author_id: string;
          parent_reply_id?: string | null;
          content: string;
        };
        Update: {
          content?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      solution_media: {
        Row: {
          id: string;
          solution_id: string;
          uploader_id: string;
          storage_bucket: string;
          storage_path: string;
          media_type: 'image' | 'video' | 'document';
          mime_type: string;
          size_bytes: number;
          width: number | null;
          height: number | null;
          duration_sec: number | null;
          thumbnail_path: string | null;
          alt_text: string | null;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          solution_id: string;
          uploader_id: string;
          storage_bucket?: string;
          storage_path: string;
          media_type: 'image' | 'video' | 'document';
          mime_type: string;
          size_bytes: number;
          width?: number | null;
          height?: number | null;
          duration_sec?: number | null;
          thumbnail_path?: string | null;
          alt_text?: string | null;
          sort_order?: number;
        };
        Update: {
          alt_text?: string | null;
          sort_order?: number;
        };
        Relationships: [];
      };
      badges: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string;
          icon: string;
          color: string;
          criteria_type:
            | 'solutions_submitted'
            | 'solutions_accepted'
            | 'problems_posted'
            | 'points_total'
            | 'streak_days'
            | 'likes_received';
          criteria_threshold: number;
          points_bonus: number;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          slug: string;
          name: string;
          description?: string;
          icon?: string;
          color?: string;
          criteria_type:
            | 'solutions_submitted'
            | 'solutions_accepted'
            | 'problems_posted'
            | 'points_total'
            | 'streak_days'
            | 'likes_received';
          criteria_threshold?: number;
          points_bonus?: number;
          sort_order?: number;
        };
        Update: {
          name?: string;
          description?: string;
          icon?: string;
          color?: string;
          criteria_threshold?: number;
          points_bonus?: number;
          sort_order?: number;
        };
        Relationships: [];
      };
      user_badges: {
        Row: {
          user_id: string;
          badge_id: string;
          awarded_at: string;
        };
        Insert: {
          user_id: string;
          badge_id: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      user_streaks: {
        Row: {
          user_id: string;
          current_streak: number;
          longest_streak: number;
          last_activity_date: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          current_streak?: number;
          longest_streak?: number;
          last_activity_date?: string | null;
        };
        Update: {
          current_streak?: number;
          longest_streak?: number;
          last_activity_date?: string | null;
        };
        Relationships: [];
      };
      media_assets: {
        Row: {
          id: string;
          user_id: string;
          post_id: string | null;
          video_id: string | null;
          media_type: MediaTypeDb;
          bucket_name: string;
          storage_path: string;
          thumbnail_path: string | null;
          preview_path: string | null;
          original_filename: string;
          optimized_filename: string;
          mime_type: string;
          file_size: number;
          original_file_size: number;
          width: number | null;
          height: number | null;
          duration_sec: number | null;
          format: string;
          aspect_ratio: string | null;
          processing_status: MediaProcessingStatusDb;
          processing_error: string | null;
          visibility: ProblemVisibilityDb;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          post_id?: string | null;
          video_id?: string | null;
          media_type: MediaTypeDb;
          bucket_name: string;
          storage_path: string;
          thumbnail_path?: string | null;
          preview_path?: string | null;
          original_filename?: string;
          optimized_filename?: string;
          mime_type: string;
          file_size: number;
          original_file_size: number;
          width?: number | null;
          height?: number | null;
          duration_sec?: number | null;
          format?: string;
          aspect_ratio?: string | null;
          processing_status?: MediaProcessingStatusDb;
          processing_error?: string | null;
          visibility?: ProblemVisibilityDb;
        };
        Update: {
          post_id?: string | null;
          video_id?: string | null;
          thumbnail_path?: string | null;
          preview_path?: string | null;
          processing_status?: MediaProcessingStatusDb;
          processing_error?: string | null;
          visibility?: ProblemVisibilityDb;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      videos: {
        Row: {
          id: string;
          user_id: string;
          kind: VideoKindDb;
          title: string;
          description: string;
          category_id: string | null;
          category_slug: string | null;
          hashtags: string[];
          media_asset_id: string | null;
          storage_bucket: string;
          storage_path: string;
          thumbnail_bucket: string;
          thumbnail_path: string | null;
          hls_manifest_path: string | null;
          quality_variants: Json;
          mime_type: string;
          file_size: number;
          original_file_size: number;
          width: number | null;
          height: number | null;
          duration_sec: number;
          trim_start_sec: number;
          trim_end_sec: number | null;
          aspect_ratio: string | null;
          processing_status: MediaProcessingStatusDb;
          processing_error: string | null;
          processing_mode: VideoProcessingModeDb;
          visibility: ProblemVisibilityDb;
          moderation_status: VideoModerationStatusDb;
          likes_count: number;
          comments_count: number;
          shares_count: number;
          saves_count: number;
          views_count: number;
          watch_time_total_sec: number;
          completion_count: number;
          is_featured: boolean;
          created_at: string;
          updated_at: string;
          published_at: string | null;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind?: VideoKindDb;
          title: string;
          description?: string;
          category_id?: string | null;
          category_slug?: string | null;
          hashtags?: string[];
          media_asset_id?: string | null;
          storage_bucket?: string;
          storage_path: string;
          thumbnail_bucket?: string;
          thumbnail_path?: string | null;
          hls_manifest_path?: string | null;
          quality_variants?: Json;
          mime_type: string;
          file_size?: number;
          original_file_size?: number;
          width?: number | null;
          height?: number | null;
          duration_sec?: number;
          trim_start_sec?: number;
          trim_end_sec?: number | null;
          aspect_ratio?: string | null;
          processing_status?: MediaProcessingStatusDb;
          processing_error?: string | null;
          processing_mode?: VideoProcessingModeDb;
          visibility?: ProblemVisibilityDb;
          published_at?: string | null;
        };
        Update: {
          title?: string;
          description?: string;
          category_id?: string | null;
          category_slug?: string | null;
          hashtags?: string[];
          media_asset_id?: string | null;
          storage_bucket?: string;
          storage_path?: string;
          thumbnail_bucket?: string;
          thumbnail_path?: string | null;
          hls_manifest_path?: string | null;
          quality_variants?: Json;
          mime_type?: string;
          file_size?: number;
          original_file_size?: number;
          width?: number | null;
          height?: number | null;
          duration_sec?: number;
          trim_start_sec?: number;
          trim_end_sec?: number | null;
          aspect_ratio?: string | null;
          processing_status?: MediaProcessingStatusDb;
          processing_error?: string | null;
          processing_mode?: VideoProcessingModeDb;
          visibility?: ProblemVisibilityDb;
          published_at?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      video_likes: {
        Row: {
          id: string;
          video_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          video_id: string;
          user_id: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      video_comments: {
        Row: {
          id: string;
          video_id: string;
          user_id: string;
          parent_comment_id: string | null;
          content: string;
          is_hidden: boolean;
          likes_count: number;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          video_id: string;
          user_id: string;
          parent_comment_id?: string | null;
          content: string;
        };
        Update: {
          content?: string;
          is_hidden?: boolean;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      video_comment_likes: {
        Row: {
          id: string;
          comment_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          comment_id: string;
          user_id: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      video_views: {
        Row: {
          id: string;
          video_id: string;
          viewer_id: string | null;
          session_key: string;
          watch_duration_sec: number;
          completed: boolean;
          qualified: boolean;
          created_at: string;
        };
        Insert: {
          video_id: string;
          viewer_id?: string | null;
          session_key: string;
          watch_duration_sec?: number;
          completed?: boolean;
          qualified?: boolean;
        };
        Update: {
          watch_duration_sec?: number;
          completed?: boolean;
          qualified?: boolean;
        };
        Relationships: [];
      };
      saved_videos: {
        Row: {
          id: string;
          video_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          video_id: string;
          user_id: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      video_shares: {
        Row: {
          id: string;
          video_id: string;
          user_id: string | null;
          channel: VideoShareChannelDb;
          created_at: string;
        };
        Insert: {
          video_id: string;
          user_id?: string | null;
          channel?: VideoShareChannelDb;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      media_processing_jobs: {
        Row: {
          id: string;
          media_asset_id: string | null;
          video_id: string | null;
          user_id: string;
          job_type: string;
          status: MediaJobStatusDb;
          attempts: number;
          max_attempts: number;
          error_message: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          media_asset_id?: string | null;
          video_id?: string | null;
          user_id: string;
          job_type: string;
          status?: MediaJobStatusDb;
          attempts?: number;
          max_attempts?: number;
          error_message?: string | null;
          metadata?: Json;
        };
        Update: {
          status?: MediaJobStatusDb;
          attempts?: number;
          error_message?: string | null;
          metadata?: Json;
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
      is_conversation_participant: {
        Args: { p_conversation_id: string };
        Returns: boolean;
      };
      get_or_create_direct_conversation: {
        Args: { p_target_user_id: string };
        Returns: string;
      };
      mark_conversation_read: {
        Args: { p_conversation_id: string };
        Returns: undefined;
      };
      get_unread_message_count: {
        Args: Record<string, never>;
        Returns: number;
      };
      find_similar_problems: {
        Args: {
          p_title: string;
          p_category_id?: string | null;
          p_exclude_id?: string | null;
        };
        Returns: Array<{
          id: string;
          title: string;
          status: string;
          solutions_count: number;
          votes_score: number;
          created_at: string;
          similarity_score: number;
        }>;
      };
      get_related_problems: {
        Args: { p_problem_id: string; p_limit?: number };
        Returns: Array<{
          id: string;
          title: string;
          category_id: string;
          category_name: string;
          category_slug: string;
          status: string;
          solutions_count: number;
          comments_count: number;
          votes_score: number;
          created_at: string;
          relevance_score: number;
        }>;
      };
      get_leaderboard_period: {
        Args: { p_period?: string; p_category_id?: string | null; p_limit?: number };
        Returns: Array<{
          id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          bio: string;
          is_verified: boolean;
          created_at: string;
          problems_count: number;
          solutions_count: number;
          accepted_count: number;
          badges_count: number;
          current_streak: number;
          reputation: number;
          period_points: number;
        }>;
      };
      get_user_dashboard_stats: {
        Args: Record<string, never>;
        Returns: Json;
      };
      record_daily_activity_streak: {
        Args: Record<string, never>;
        Returns: Database['public']['Tables']['user_streaks']['Row'];
      };
      evaluate_user_badges: {
        Args: { p_user_id: string };
        Returns: number;
      };
      toggle_hide_comment: {
        Args: { p_comment_id: string };
        Returns: boolean;
      };
      toggle_repost: {
        Args: { p_problem_id: string; p_note?: string | null };
        Returns: Json;
      };
      toggle_problem_follow: {
        Args: { p_problem_id: string };
        Returns: Json;
      };
      toggle_solution_reaction: {
        Args: { p_solution_id: string; p_vote: number };
        Returns: Json;
      };
      export_my_personal_data: {
        Args: Record<string, never>;
        Returns: Json;
      };
      deactivate_my_account: {
        Args: Record<string, never>;
        Returns: Json;
      };
      get_reels_feed: {
        Args: {
          p_category?: string | null;
          p_mode?: string;
          p_limit?: number;
          p_offset?: number;
          p_exclude_ids?: string[];
        };
        Returns: Json;
      };
      get_videos_feed: {
        Args: {
          p_kind?: string | null;
          p_category?: string | null;
          p_mode?: string;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Json;
      };
      get_video_by_id: {
        Args: { p_video_id: string };
        Returns: Json;
      };
      get_user_videos: {
        Args: {
          p_user_id: string;
          p_kind?: string | null;
          p_limit?: number;
        };
        Returns: Json;
      };
      get_user_video_stats: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      toggle_video_like: {
        Args: { p_video_id: string };
        Returns: Json;
      };
      toggle_save_video: {
        Args: { p_video_id: string };
        Returns: Json;
      };
      toggle_video_comment_like: {
        Args: { p_comment_id: string };
        Returns: Json;
      };
      record_video_view: {
        Args: {
          p_video_id: string;
          p_session_key: string;
          p_watch_sec: number;
          p_completed?: boolean;
        };
        Returns: Json;
      };
      record_video_share: {
        Args: {
          p_video_id: string;
          p_channel?: string;
        };
        Returns: Json;
      };
      delete_video_with_media: {
        Args: { p_video_id: string };
        Returns: Json;
      };
      search_videos: {
        Args: {
          p_query: string;
          p_kind?: string | null;
          p_limit?: number;
        };
        Returns: Json;
      };
      admin_get_media_pipeline_stats: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_list_videos: {
        Args: {
          p_limit?: number;
          p_status?: string | null;
        };
        Returns: Json;
      };
      admin_update_upload_limits: {
        Args: {
          p_max_video_mb: number;
          p_max_video_duration_sec: number;
          p_max_reel_duration_sec: number;
          p_max_image_mb: number;
          p_max_video_resolution: number;
          p_allowed_video_formats?: string[] | null;
          p_allowed_image_formats?: string[] | null;
        };
        Returns: Json;
      };
      admin_moderate_video: {
        Args: {
          p_video_id: string;
          p_action: string;
          p_reason?: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
