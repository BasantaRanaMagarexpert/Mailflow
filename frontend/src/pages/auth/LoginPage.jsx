import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../../components/Logo.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getErrorInfo } from '../../services/api.js';

function EnvelopeBackdrop() {
  return (
    <svg className="login-art" viewBox="0 0 560 420" fill="none" aria-hidden="true">
      <rect x="40" y="60" width="480" height="320" rx="28" stroke="currentColor" strokeWidth="2" />
      <path d="M40 100 280 270 520 100" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M40 360 210 214M520 360 350 214" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function LoginPage() {
  const { login, publicConfig } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: '', password: '', rememberMe: false } });

  const domain = publicConfig.mailDomain;

  async function onSubmit(values) {
    setFormError(null);
    try {
      // The backend decides where this person goes based on the role stored in the database.
      const redirectTo = await login({ ...values, email: values.email.trim().toLowerCase() });
      navigate(redirectTo, { replace: true });
    } catch (error) {
      const info = getErrorInfo(error);
      if (info.fieldErrors.email?.[0]) setError('email', { message: info.fieldErrors.email[0] });
      else setFormError(info.message);
    }
  }

  return (
    <div className="login">
      <section className="login-brand">
        <Logo light size={36} />
        <div className="login-brand__copy">
          <h1>Mail that lives on your own domain.</h1>
          <p>One sign-in for everyone. MailFlow takes you to the right place for your role.</p>
        </div>
        <EnvelopeBackdrop />
      </section>

      <section className="login-panel">
        <form className="login-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="login-form__logo"><Logo size={30} /></div>
          <h2>Sign in</h2>
          <p className="muted">Use your @{domain} address.</p>


          {formError && (
            <div className="alert alert--error" role="alert">
              <AlertCircle size={18} />
              <span>{formError}</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder={`you@${domain}`}
              aria-invalid={Boolean(errors.email)}
              {...register('email', {
                required: 'Enter your email address.',
                validate: (value) =>
                  value.trim().toLowerCase().endsWith(`@${domain}`) ||
                  `Use your @${domain} address. Other email providers cannot sign in here.`,
              })}
            />
            {errors.email && <p className="field-error">{errors.email.message}</p>}
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="input-affix">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                {...register('password', { required: 'Enter your password.' })}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.password && <p className="field-error">{errors.password.message}</p>}
          </div>

          <div className="login-form__row">
            <label className="check">
              <input type="checkbox" {...register('rememberMe')} />
              <span>Keep me signed in for 30 days</span>
            </label>
            <Link to="/forgot-password">Forgot password?</Link>
          </div>

          <button type="submit" className="btn btn--primary btn--block" disabled={isSubmitting}>
            {isSubmitting ? <><Loader2 size={18} className="spin" />Signing in</> : 'Sign in'}
          </button>
        </form>
      </section>
    </div>
  );
}
