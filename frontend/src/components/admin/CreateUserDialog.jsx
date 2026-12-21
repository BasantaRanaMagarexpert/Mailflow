import { AlertCircle, Check, Copy, Eye, EyeOff, Loader2, Wand2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { adminService } from '../../services/adminService.js';
import { getErrorInfo } from '../../services/api.js';
import { generatePassword } from '../../utils/password.js';
import { ROLE_LABELS } from '../../utils/format.js';

const FORM_FIELDS = ['displayName', 'username', 'role', 'password'];

function validatePassword(value) {
  if (value.length < 10) return 'Use at least 10 characters.';
  if (!/[a-z]/.test(value)) return 'Add a lowercase letter.';
  if (!/[A-Z]/.test(value)) return 'Add an uppercase letter.';
  if (!/[0-9]/.test(value)) return 'Add a number.';
  if (!/[^A-Za-z0-9]/.test(value)) return 'Add a symbol such as ! or @.';
  return true;
}

function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard can be blocked; the value stays visible so it can be selected by hand.
    }
  }
  return (
    <button type="button" className="btn btn--ghost btn--sm" onClick={copy} aria-label={`Copy ${label}`}>
      {copied ? <><Check size={15} />Copied</> : <><Copy size={15} />Copy</>}
    </button>
  );
}

export function CreateUserDialog({ options, initialRole, onClose, onCreated }) {
  const dialogRef = useRef(null);
  const [created, setCreated] = useState(null);
  const [formError, setFormError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  const roles = options.assignableRoles;
  const defaultRole =
    roles.find((role) => role.name === initialRole)?.name ??
    roles.find((role) => role.name === 'SUPPORT')?.name ??
    roles[0]?.name ??
    '';

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { displayName: '', username: '', role: defaultRole, password: '' } });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  const username = watch('username').trim().toLowerCase();

  async function onSubmit(values) {
    setFormError(null);
    try {
      const user = await adminService.createUser({
        displayName: values.displayName.trim(),
        username: values.username.trim().toLowerCase(),
        role: values.role,
        password: values.password,
      });
      setCreated({ user, password: values.password });
      onCreated(user);
    } catch (error) {
      const info = getErrorInfo(error);
      let mapped = false;
      for (const field of FORM_FIELDS) {
        const message = info.fieldErrors[field]?.[0];
        if (message) {
          setError(field, { message });
          mapped = true;
        }
      }
      if (!mapped) setFormError(info.message);
    }
  }

  function fillGeneratedPassword() {
    setValue('password', generatePassword(), { shouldValidate: true });
    setShowPassword(true);
  }

  function createAnother() {
    reset({ displayName: '', username: '', role: defaultRole, password: '' });
    setShowPassword(false);
    setCreated(null);
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="create-user-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="dialog__head">
        <h2 id="create-user-title">{created ? 'Account created' : 'Create account'}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </div>

      {created ? (
        <div className="dialog__body">
          <div className="alert alert--success" role="status">
            <Check size={18} />
            <span>
              {created.user.displayName} now has a {ROLE_LABELS[created.user.primaryRole]} account and
              a mailbox.
            </span>
          </div>

          <dl className="credentials">
            <div>
              <dt>Email address</dt>
              <dd><code>{created.user.email}</code><CopyButton text={created.user.email} label="email address" /></dd>
            </div>
            <div>
              <dt>Temporary password</dt>
              <dd><code>{created.password}</code><CopyButton text={created.password} label="password" /></dd>
            </div>
          </dl>
          <p className="muted small">Share the password through a secure channel. It cannot be shown again.</p>

          <div className="dialog__actions">
            <button type="button" className="btn btn--ghost" onClick={createAnother}>Create another</button>
            <button type="button" className="btn btn--primary" onClick={onClose}>Done</button>
          </div>
        </div>
      ) : (
        <form className="dialog__body" onSubmit={handleSubmit(onSubmit)} noValidate>
          {formError && (
            <div className="alert alert--error" role="alert"><AlertCircle size={18} /><span>{formError}</span></div>
          )}

          <fieldset className="role-picker">
            <legend>Role</legend>
            {roles.map((role) => (
              <label key={role.name} className="role-option">
                <input type="radio" value={role.name} {...register('role', { required: 'Choose a role.' })} />
                <span>
                  <strong>{role.label}</strong>
                  <small>{role.description}</small>
                </span>
              </label>
            ))}
            {errors.role && <p className="field-error">{errors.role.message}</p>}
          </fieldset>

          <div className="field">
            <label htmlFor="cu-name">Full name</label>
            <input id="cu-name" autoComplete="off" aria-invalid={Boolean(errors.displayName)}
              {...register('displayName', { required: 'Enter the person’s name.', maxLength: { value: 80, message: 'Use 80 characters or fewer.' } })} />
            {errors.displayName && <p className="field-error">{errors.displayName.message}</p>}
          </div>

          <div className="field">
            <label htmlFor="cu-username">Email address</label>
            <div className="input-affix input-affix--suffix">
              <input id="cu-username" autoComplete="off" spellCheck={false} placeholder="firstname.lastname" aria-invalid={Boolean(errors.username)}
                {...register('username', {
                  required: 'Choose a username.',
                  validate: (value) => {
                    const name = value.trim().toLowerCase();
                    if (name.length < 3) return 'Use at least 3 characters.';
                    if (name.length > 32) return 'Use 32 characters or fewer.';
                    if (!/^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/.test(name) || name.includes('..')) {
                      return 'Use letters, numbers, dots, hyphens or underscores. Start and end with a letter or number.';
                    }
                    return true;
                  },
                })} />
              <span className="affix-text">@{options.mailDomain}</span>
            </div>
            {errors.username
              ? <p className="field-error">{errors.username.message}</p>
              : username && <p className="hint">The account will be {username}@{options.mailDomain}</p>}
          </div>

          <div className="field">
            <label htmlFor="cu-password">Temporary password</label>
            <div className="input-affix">
              <input id="cu-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" aria-invalid={Boolean(errors.password)}
                {...register('password', { required: 'Enter or generate a password.', validate: validatePassword })} />
              <button type="button" className="icon-btn" onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.password && <p className="field-error">{errors.password.message}</p>}
            <button type="button" className="link-btn" onClick={fillGeneratedPassword}><Wand2 size={15} />Generate a strong password</button>
          </div>

          <div className="dialog__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn--primary" disabled={isSubmitting}>
              {isSubmitting ? <><Loader2 size={17} className="spin" />Creating</> : 'Create account'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
