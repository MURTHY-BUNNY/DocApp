import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { getSession, normalizeRole } from '../services/auth';

export default function ProtectedRoute({ children, allowedRole }) {
  const [session, setSession] = useState({ status: 'checking' });
  const [retry, setRetry] = useState(0);
  const location = useLocation();

  useEffect(() => {
    let active = true;
    getSession().then(response => {
      if (!active) return;
      const role = normalizeRole(response?.user?.role || response?.role);
      if (response?.authenticated !== true || !role) {
        setSession({ status: 'unauthenticated' });
        return;
      }
      if (allowedRole && allowedRole !== role) {
        setSession({ status: 'forbidden' });
        return;
      }
      setSession({ status: 'authenticated' });
    }).catch(error => {
      if (!active) return;
      if (error.status === 401) setSession({ status: 'unauthenticated' });
      else setSession({ status: 'error', message: error.message });
    });
    return () => { active = false; };
  }, [allowedRole, retry]);

  if (session.status === 'checking') {
    return <main className="dashboard-auth-state" aria-live="polite"><p>Verifying your DocCare session…</p></main>;
  }
  if (session.status === 'unauthenticated') {
    return <Navigate to={allowedRole === 'admin' ? '/admin/login' : '/signin'} replace state={{ from: location.pathname }} />;
  }
  if (session.status === 'forbidden') {
    return <main className="dashboard-auth-state"><section className="dashboard-auth-card"><h1>Account type not authorized</h1><p>Your verified account does not have access to this page.</p><Link className="btn btn-primary" to="/">Return home</Link></section></main>;
  }
  if (session.status === 'error') {
    return <main className="dashboard-auth-state"><section className="dashboard-auth-card"><h1>Unable to verify your session</h1><p>{session.message}</p><button className="btn btn-primary" type="button" onClick={() => { setSession({ status: 'checking' }); setRetry(value => value + 1); }}>Try again</button></section></main>;
  }
  return children;
}
