import { useEffect, useRef, useState } from 'react';

export default function Gate({ error, onSignIn, onSignUp, onDismissError }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const emailInput = useRef(null);

  const isRegister = mode === 'register';

  useEffect(() => {
    emailInput.current?.focus();
  }, []);

  function clearErrors() {
    if (error) onDismissError();
    if (localError) setLocalError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;

    // Read the form itself, not React state: a browser/password-manager autofill
    // can populate the fields without ever firing onChange.
    const data = new FormData(event.currentTarget);
    const mail = String(data.get('email') || '').trim();
    const pass = String(data.get('password') || '');

    if (!mail || !pass) {
      setLocalError('Enter your email and password.');
      return;
    }
    if (isRegister && pass.length < 8) {
      setLocalError('Password must be at least 8 characters.');
      return;
    }

    setBusy(true);
    const err = await (isRegister ? onSignUp(mail, pass) : onSignIn(mail, pass));
    setBusy(false);

    if (err) setLocalError(err);
    else setPassword('');
  }

  function switchMode() {
    setMode(isRegister ? 'login' : 'register');
    clearErrors();
  }

  const message = localError || error;

  return (
    <div className="screen screen-center">
      <form className="gate-card" onSubmit={handleSubmit}>
        <div className="gate-brand">
          <span className="logo-mark">⇄</span> Tunnelite
        </div>

        <h1 className="gate-title">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p className="gate-sub">
          {isRegister
            ? 'Sign up to open tunnels and watch your traffic.'
            : 'Manage your tunnels and inspect incoming requests.'}
        </p>

        <div className="field">
          <label className="field-label" htmlFor="gate-email">Email</label>
          <input
            id="gate-email"
            ref={emailInput}
            name="email"
            type="email"
            value={email}
            placeholder="you@example.com"
            autoComplete="email"
            spellCheck="false"
            required
            onChange={(e) => {
              setEmail(e.target.value);
              clearErrors();
            }}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="gate-password">Password</label>
          <input
            id="gate-password"
            name="password"
            type="password"
            value={password}
            placeholder={isRegister ? 'At least 8 characters' : '••••••••••••'}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            spellCheck="false"
            required
            onChange={(e) => {
              setPassword(e.target.value);
              clearErrors();
            }}
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
        </button>

        {message && (
          <p className="gate-error" role="alert">
            {message}
          </p>
        )}

        <p className="gate-switch">
          {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button type="button" className="link-btn" onClick={switchMode}>
            {isRegister ? 'Sign in' : 'Create one'}
          </button>
        </p>
      </form>
    </div>
  );
}
