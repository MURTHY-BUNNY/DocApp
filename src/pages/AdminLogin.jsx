import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import { adminSignIn, normalizeRole } from '../services/auth';
import '../styles/auth.css';

export default function AdminLogin() {
  const [form, setForm] = useState({ email: '', password: '', rememberMe: false });
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const submittingRef = useRef(false);
  const location = useLocation();
  const navigate = useNavigate();

  function update(event) {
    const { name, value, checked, type } = event.target;
    setForm(current => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      const response = await adminSignIn({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        rememberMe: form.rememberMe,
      });
      if (response?.success !== true || response?.authenticated !== true
        || normalizeRole(response.user?.role) !== 'admin') {
        throw new Error('Admin sign-in could not be completed.');
      }
      navigate('/admin/dashboard', { replace: true });
    } catch (requestError) {
      setError(requestError.message || 'Admin sign-in could not be completed.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page admin-auth-page">
      <section className="auth-panel">
        <div className="auth-content">
          <Link className="brand auth-brand" to="/" aria-label="DocCare home">
            <span className="brand-mark"><CalendarDays size={21} /></span>
            <span>Doc<span>Care</span></span>
          </Link>
          <div className="auth-heading">
            <span className="eyebrow"><ShieldCheck size={16} /> Secure administrator access</span>
            <h1>Admin sign in</h1>
            <p>Use your provisioned DocCare administrator account.</p>
          </div>
          {location.state?.notice && <p className="auth-notice success" role="status">{location.state.notice}</p>}
          <form className="auth-form" onSubmit={submit}>
            <label className="form-field auth-field">
              <span>Email address</span>
              <input
                className="auth-control"
                name="email"
                type="email"
                autoComplete="username"
                value={form.email}
                onChange={update}
                required
              />
            </label>
            <label className="form-field auth-field">
              <span>Password</span>
              <span className="auth-password-wrap">
                <LockKeyhole size={17} aria-hidden="true" />
                <input
                  className="auth-control"
                  name="password"
                  type={visible ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={form.password}
                  onChange={update}
                  required
                />
                <button className="password-toggle" type="button" onClick={() => setVisible(value => !value)} aria-label={visible ? 'Hide password' : 'Show password'}>
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            <label className="remember">
              <input name="rememberMe" type="checkbox" checked={form.rememberMe} onChange={update} />
              <span>Keep me signed in</span>
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-full" type="submit" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in securely'}
            </button>
          </form>
          <p className="auth-switch"><Link to="/">Return to DocCare</Link></p>
        </div>
      </section>
      <aside className="auth-visual">
        <img src="/images/doctor-clinical.jpg" alt="Healthcare professionals working together" />
        <div className="auth-visual-copy">
          <span className="auth-visual-mark"><ShieldCheck size={18} /></span>
          <h2>Responsible access</h2>
          <p>Administrator tools are protected and available only to approved Admin accounts.</p>
        </div>
      </aside>
    </main>
  );
}
