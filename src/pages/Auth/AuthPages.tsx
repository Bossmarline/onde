import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, UserPlus } from 'lucide-react';
import { ROUTES } from '@/constants';
import { authService } from '@/services';
import { Alert, Button, Card, Input, Badge } from '@/components/ui';
import { PageReveal } from '@/components/common';

function getSafeRedirectPath(raw: unknown): string {
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  return ROUTES.DASHBOARD;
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
        message: result.error.message,
      });
      return;
    }
    navigate(redirectTarget, { replace: true });
  };

  return (
    <PageReveal>
      <Card padding="lg" className="glass-card flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <Badge tone="blue">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Sign In
          </Badge>
          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">PKCE Auth</span>
        </div>
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
            Welcome back to Crowd Solve
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Sign in with your email and password to continue solving.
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
          <Button type="submit" variant="primary" size="lg" isLoading={submitting} className="w-full rounded-full">
            Sign In
          </Button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-4 text-sm text-[var(--color-text-secondary)]">
          <Link to={ROUTES.FORGOT_PASSWORD} className="hover:text-[var(--color-royal-blue)]">
            Forgot password?
          </Link>
          <Link to={ROUTES.REGISTER} className="font-semibold text-[var(--color-royal-blue)] hover:underline">
            Create account
          </Link>
        </div>
      </Card>
    </PageReveal>
  );
}

export function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [status, setStatus] = useState<{ tone: 'error' | 'warning' | 'success'; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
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
    } else {
      setAwaitingVerification(true);
      setStatus({
        tone: 'success',
        message: 'Account created as a standard User. Please verify your email before signing in.',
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
      <Card padding="lg" className="glass-card flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <Badge tone="green">
            <UserPlus className="h-3 w-3" aria-hidden="true" />
            Join Crowd Solve
          </Badge>
          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">User Account</span>
        </div>
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
            Create your account
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            All new accounts start with standard User access. Admin privileges cannot be self-assigned.
          </p>
        </div>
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
          <Button type="submit" variant="primary" size="lg" isLoading={submitting} className="w-full rounded-full">
            Create Account
          </Button>
          {awaitingVerification && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={resending}
              onClick={handleResend}
              className="w-full rounded-full"
            >
              Resend verification email
            </Button>
          )}
        </form>
        <div className="border-t border-[var(--color-border-subtle)] pt-4 text-sm text-[var(--color-text-secondary)]">
          Already have an account?{' '}
          <Link to={ROUTES.LOGIN} className="font-semibold text-[var(--color-royal-blue)] hover:underline">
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

    if (!result.ok) {
      setStatus({
        tone: result.error.code === 'SUPABASE_NOT_CONFIGURED' ? 'warning' : 'error',
        message: result.error.message,
      });
      return;
    }

    setStatus({
      tone: 'success',
      message: 'If an account matches that email, a password recovery link has been sent.',
    });
  };

  return (
    <PageReveal>
      <Card padding="lg" className="glass-card flex flex-col gap-5">
        <Badge tone="blue" className="w-fit">
          <Mail className="h-3 w-3" aria-hidden="true" />
          Recovery
        </Badge>
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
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
          <Button type="submit" variant="primary" size="lg" isLoading={submitting} className="w-full rounded-full">
            Send recovery link
          </Button>
        </form>
        <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-4 text-sm text-[var(--color-text-secondary)]">
          <Link to={ROUTES.LOGIN} className="font-semibold text-[var(--color-royal-blue)] hover:underline">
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
      <Card padding="lg" className="glass-card flex flex-col gap-5">
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          Choose a new password
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Set a strong password with at least 8 characters.
        </p>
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
          <Button type="submit" variant="primary" size="lg" isLoading={submitting} className="w-full rounded-full">
            Update password
          </Button>
        </form>
        <Link
          to={ROUTES.LOGIN}
          className="border-t border-[var(--color-border-subtle)] pt-4 text-sm font-semibold text-[var(--color-royal-blue)] hover:underline"
        >
          Return to sign in
        </Link>
      </Card>
    </PageReveal>
  );
}
