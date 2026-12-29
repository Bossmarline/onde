import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { ROUTES } from '@/constants';
import { authService } from '@/services';
import { GENERIC_LOGIN_ERROR, GENERIC_RESET_MESSAGE } from '@/services/authService';
import { Alert, Button, Card, Input } from '@/components/ui';
import { PageReveal } from '@/components/common';

function getSafeRedirectPath(raw: unknown): string {
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  return ROUTES.HOME;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}

function OAuthDivider() {
  return (
    <div className="relative my-1 flex items-center" aria-hidden="true">
      <div className="h-px flex-1 bg-[var(--color-border-subtle)]" />
      <span className="px-3 text-xs text-[var(--color-text-muted)]">or</span>
      <div className="h-px flex-1 bg-[var(--color-border-subtle)]" />
    </div>
  );
}

function PasswordInput({
  label,
  value,
  onChange,
  error,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        label={label}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        error={error}
        className="pr-10"
        placeholder="Enter password"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute top-[33px] right-2.5 flex h-7 w-7 items-center justify-center rounded-[var(--radius-xs)] text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] cursor-pointer"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = getSafeRedirectPath(
    (location.state as { from?: unknown } | null)?.from,
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [status, setStatus] = useState<{ tone: 'error' | 'warning' | 'success'; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: { email?: string; password?: string } = {};
    if (!email.includes('@')) next.email = 'Enter a valid email address.';
    if (password.length < 6) next.password = 'Password must be at least 6 characters.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    setStatus(null);
    const result = await authService.login({ email, password });
    setSubmitting(false);

    if (!result.ok) {
      setStatus({
        tone: result.error.code === 'SUPABASE_NOT_CONFIGURED' ? 'warning' : 'error',
        message:
          result.error.code === 'SUPABASE_NOT_CONFIGURED'
            ? result.error.message
            : GENERIC_LOGIN_ERROR,
      });
      return;
    }
    navigate(redirectTarget, { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setStatus(null);
    const result = await authService.signInWithGoogle(`${window.location.origin}${redirectTarget}`);
    setGoogleLoading(false);
    if (!result.ok) {
      setStatus({
        tone: result.error.code === 'SUPABASE_NOT_CONFIGURED' ? 'warning' : 'error',
        message: result.error.message,
      });
    }
  };

  return (
    <PageReveal>
      <Card glass padding="lg" className="flex flex-col gap-5 rounded-[var(--radius-xl)]">
        <div>
          <h1 className="text-xl font-semibold text-[var(--color-text-primary)]">
            Sign in to CrowdSolve
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Use Google or your email and password to continue.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="lg"
          isLoading={googleLoading}
          onClick={() => void handleGoogleSignIn()}
          leftIcon={<GoogleIcon />}
          className="w-full"
        >
          Continue with Google
        </Button>

        <OAuthDivider />

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            error={errors.email}
          />
          <PasswordInput
            label="Password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            error={errors.password}
          />
          {status && <Alert tone={status.tone}>{status.message}</Alert>}
          <Button type="submit" variant="primary" size="lg" isLoading={submitting} className="w-full">
            Sign In
          </Button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-4 text-sm text-[var(--color-text-secondary)]">
          <Link to={ROUTES.FORGOT_PASSWORD} className="hover:text-[var(--color-text-primary)]">
            Forgot password?
          </Link>
          <Link to={ROUTES.REGISTER} className="font-medium text-[var(--color-accent-blue)] hover:underline">
            Create account
          </Link>
        </div>
      </Card>
    </PageReveal>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [status, setStatus] = useState<{ tone: 'error' | 'warning' | 'success'; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [awaitingVerification, setAwaitingVerification] = useState(false);
  const [resending, setResending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: { name?: string; email?: string; password?: string } = {};
    if (name.trim().length < 2) next.name = 'Enter your full or display name.';
    if (!email.includes('@')) next.email = 'Enter a valid email address.';
    if (password.length < 8) next.password = 'Use at least 8 characters for your password.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    setStatus(null);
    const result = await authService.register({ displayName: name, email, password });
    setSubmitting(false);

    if (!result.ok) {
      setStatus({
        tone: result.error.code === 'SUPABASE_NOT_CONFIGURED' ? 'warning' : 'error',
        message: result.error.message,
      });
      return;
    }

    if (result.data.session) {
      setStatus({ tone: 'success', message: 'Account created and signed in.' });
      navigate(ROUTES.HOME, { replace: true });
    } else {
      setAwaitingVerification(true);
      setStatus({
        tone: 'success',
        message: 'Account created as a standard User. Please verify your email before signing in.',
      });
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setStatus(null);
    const result = await authService.signInWithGoogle(`${window.location.origin}${ROUTES.HOME}`);
    setGoogleLoading(false);
    if (!result.ok) {
      setStatus({
        tone: result.error.code === 'SUPABASE_NOT_CONFIGURED' ? 'warning' : 'error',
        message: result.error.message,
      });
    }
  };

  const handleResend = async () => {
    if (!email.includes('@')) return;
    setResending(true);
    const result = await authService.resendVerification(email);
    setResending(false);
    setStatus(
      result.ok
        ? { tone: 'success', message: 'Verification email re-sent. Please check your inbox.' }
        : { tone: 'error', message: result.error.message },
    );
  };

  return (
    <PageReveal>
      <Card glass padding="lg" className="flex flex-col gap-5 rounded-[var(--radius-xl)]">
        <div>
          <h1 className="text-xl font-semibold text-[var(--color-text-primary)]">
            Create your account
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            All new accounts start with standard User access. Admin privileges cannot be self-assigned.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="lg"
          isLoading={googleLoading}
          onClick={() => void handleGoogleSignIn()}
          leftIcon={<GoogleIcon />}
          className="w-full"
        >
          Continue with Google
        </Button>

        <OAuthDivider />

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Input
            label="Display name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            error={errors.name}
          />
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            error={errors.email}
          />
          <PasswordInput
            label="Password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            error={errors.password}
          />
          {status && <Alert tone={status.tone}>{status.message}</Alert>}
          <Button type="submit" variant="primary" size="lg" isLoading={submitting} className="w-full">
            Create Account
          </Button>
          {awaitingVerification && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={resending}
              onClick={handleResend}
              className="w-full"
            >
              Resend verification email
            </Button>
          )}
        </form>

        <div className="border-t border-[var(--color-border-subtle)] pt-4 text-sm text-[var(--color-text-secondary)]">
          Already have an account?{' '}
          <Link to={ROUTES.LOGIN} className="font-medium text-[var(--color-accent-blue)] hover:underline">
            Sign in
          </Link>
        </div>
      </Card>
    </PageReveal>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [status, setStatus] = useState<{ tone: 'error' | 'warning' | 'success'; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setError(undefined);
    setSubmitting(true);
    setStatus(null);
    const redirectTo = `${window.location.origin}${ROUTES.RESET_PASSWORD}`;
    const result = await authService.resetPassword(email, redirectTo);
    setSubmitting(false);

    if (!result.ok && result.error.code === 'SUPABASE_NOT_CONFIGURED') {
      setStatus({
        tone: 'warning',
        message: result.error.message,
      });
      return;
    }

    setStatus({
      tone: 'success',
      message: GENERIC_RESET_MESSAGE,
    });
  };

  return (
    <PageReveal>
      <Card glass padding="lg" className="flex flex-col gap-5 rounded-[var(--radius-xl)]">
        <div>
          <h1 className="text-xl font-semibold text-[var(--color-text-primary)]">
            Reset your password
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Enter your account email to receive a password recovery link.
          </p>
        </div>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            error={error}
          />
          {status && <Alert tone={status.tone}>{status.message}</Alert>}
          <Button type="submit" variant="primary" size="lg" isLoading={submitting} className="w-full">
            Send recovery link
          </Button>
        </form>
        <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-4 text-sm text-[var(--color-text-secondary)]">
          <Link to={ROUTES.LOGIN} className="font-medium text-[var(--color-accent-blue)] hover:underline">
            Back to sign in
          </Link>
          <Link to={ROUTES.RESET_PASSWORD} className="hover:text-[var(--color-text-primary)]">
            Reset screen
          </Link>
        </div>
      </Card>
    </PageReveal>
  );
}

export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [status, setStatus] = useState<{ tone: 'error' | 'warning' | 'success'; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setError(undefined);
    setSubmitting(true);
    setStatus(null);
    const result = await authService.updatePassword(password);
    setSubmitting(false);

    if (!result.ok) {
      setStatus({
        tone: result.error.code === 'SUPABASE_NOT_CONFIGURED' ? 'warning' : 'error',
        message: result.error.message,
      });
      return;
    }
    setStatus({ tone: 'success', message: 'Your password has been updated successfully.' });
  };

  return (
    <PageReveal>
      <Card glass padding="lg" className="flex flex-col gap-5 rounded-[var(--radius-xl)]">
        <div>
          <h1 className="text-xl font-semibold text-[var(--color-text-primary)]">
            Choose a new password
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Set a strong password with at least 8 characters.
          </p>
        </div>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <PasswordInput
            label="New password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
          <PasswordInput
            label="Confirm new password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            error={error}
          />
          {status && <Alert tone={status.tone}>{status.message}</Alert>}
          <Button type="submit" variant="primary" size="lg" isLoading={submitting} className="w-full">
            Update password
          </Button>
        </form>
        <Link
          to={ROUTES.LOGIN}
          className="border-t border-[var(--color-border-subtle)] pt-4 text-sm font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          Return to sign in
        </Link>
      </Card>
    </PageReveal>
  );
}
