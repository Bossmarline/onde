export type UserRole = 'member' | 'moderator' | 'admin';

export interface EnvConfig {
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  readonly isSupabaseConfigured: boolean;
}

export interface NavItem {
  readonly label: string;
  readonly path: string;
  readonly iconName: string;
  readonly badge?: string;
}

export interface ApiError {
  readonly code: string;
  readonly message: string;
  readonly status?: number;
}

export type AsyncState<T> =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'success'; readonly data: T }
  | { readonly status: 'error'; readonly error: ApiError };
