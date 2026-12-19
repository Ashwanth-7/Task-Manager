import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Field, inputBaseClasses } from '../../components/Field';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const { isAuthenticated, isLoading, register } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const nextFieldErrors: Record<string, string> = {};
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = displayName.trim();

    if (trimmedName.length > 100) {
      nextFieldErrors.displayName = 'Display name must be 100 characters or fewer.';
    }
    if (!normalizedEmail) {
      nextFieldErrors.email = 'Email is required.';
    } else if (normalizedEmail.length > 254 || !EMAIL_PATTERN.test(normalizedEmail)) {
      nextFieldErrors.email = 'Enter a valid email address.';
    }
    if (password.length < 12 || password.length > 128) {
      nextFieldErrors.password = 'Password must be between 12 and 128 characters.';
    }
    if (confirmPassword !== password) {
      nextFieldErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await register({
        email: normalizedEmail,
        password,
        displayName: trimmedName || undefined,
      });
      navigate('/login', { replace: true, state: { registered: true } });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        }
      } else {
        setError('Unable to reach the server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-base font-bold text-white shadow-sm">
            TM
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Create your account
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Start organizing your work in seconds.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            {error && <Alert variant="error">{error}</Alert>}

            <Field
              id="register-name"
              label="Display name"
              hint="Optional, up to 100 characters."
              error={fieldErrors.displayName}
            >
              <input
                id="register-name"
                name="displayName"
                type="text"
                autoComplete="name"
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={inputBaseClasses}
                aria-invalid={Boolean(fieldErrors.displayName)}
                aria-describedby={
                  fieldErrors.displayName ? 'register-name-error' : 'register-name-hint'
                }
                placeholder="Alex Rivera"
              />
            </Field>

            <Field id="register-email" label="Email" error={fieldErrors.email} required>
              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputBaseClasses}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'register-email-error' : undefined}
                placeholder="you@example.com"
              />
            </Field>

            <Field
              id="register-password"
              label="Password"
              hint="Use 12 to 128 characters."
              error={fieldErrors.password}
              required
            >
              <input
                id="register-password"
                name="password"
                type="password"
                autoComplete="new-password"
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputBaseClasses}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password
                    ? 'register-password-error'
                    : 'register-password-hint'
                }
              />
            </Field>

            <Field
              id="register-confirm-password"
              label="Confirm password"
              error={fieldErrors.confirmPassword}
              required
            >
              <input
                id="register-confirm-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                maxLength={128}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputBaseClasses}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                aria-describedby={
                  fieldErrors.confirmPassword
                    ? 'register-confirm-password-error'
                    : undefined
                }
              />
            </Field>

            <Button type="submit" isLoading={submitting} className="w-full">
              Create account
            </Button>
          </form>
        </div>

        <p className="text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-indigo-600 hover:text-indigo-500">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
