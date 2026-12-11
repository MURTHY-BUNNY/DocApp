import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, LogOut, Menu, X } from 'lucide-react';
import { getSession, normalizeRole, signOut } from '../services/auth';

const DASHBOARD_PATHS = {
  admin: '/admin/dashboard',
  patient: '/patient/dashboard',
  doctor: '/doctor/dashboard',
  receptionist: '/receptionist/dashboard',
};

function needsSession(pathname) {
  return /^\/(admin\/dashboard|patient\/dashboard|doctor\/dashboard|receptionist\/dashboard|appointments|confirmation|book\/\d+)(\/|$)/.test(pathname);
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [sessionError, setSessionError] = useState('');
  const [signOutError, setSignOutError] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!needsSession(location.pathname)) return undefined;
    let active = true;
    getSession().then(response => {
      if (!active) return;
      const role = normalizeRole(response?.user?.role || response?.role);
      if (response?.authenticated === true && role) {
        setUser({ role, name: response.user?.fullName || response.user?.name || '' });
        setSessionError('');
      } else {
        setUser(null);
        setSessionError('');
      }
    }).catch(error => {
      if (!active) return;
      if (error.status === 401) {
        setUser(null);
        setSessionError('');
        return;
      }
      setUser(null);
      setSessionError('Your sign-in status is temporarily unavailable.');
    });
    return () => { active = false; };
  }, [location.pathname]);

  const handleSignOut = async () => {
    try {
      const response = await signOut();
      if (response?.success === false) throw new Error(response.message || 'Could not sign out. Please try again.');
      setUser(null);
      setSessionError('');
      setSignOutError('');
      setOpen(false);
      navigate(user?.role === 'admin' ? '/admin/login' : '/signin', { replace: true });
    } catch (error) {
      setSignOutError(error.message);
    }
  };

  return (
    <header className="navbar">
      <div className="container nav-inner">
        <Link className="brand" to="/" onClick={() => setOpen(false)}>
          <span className="brand-mark"><CalendarDays size={22} /></span>
          <span>Doc<span>Care</span></span>
        </Link>
        <button className="menu-button" type="button" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} aria-controls="primary-navigation" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav id="primary-navigation" className={open ? 'nav-links open' : 'nav-links'}>
          <NavLink to="/" end onClick={() => setOpen(false)}>Home</NavLink>
          <NavLink to="/doctors" onClick={() => setOpen(false)}>Find Doctors</NavLink>
          <NavLink to="/about" onClick={() => setOpen(false)}>About</NavLink>
          <NavLink to="/contact" onClick={() => setOpen(false)}>Contact</NavLink>
          {user && <NavLink to={DASHBOARD_PATHS[user.role]} onClick={() => setOpen(false)}>Dashboard</NavLink>}
          {user?.role === 'patient' && <NavLink to="/appointments" onClick={() => setOpen(false)}>Appointments</NavLink>}
          {sessionError && <span className="nav-session-error" role="status">{sessionError}</span>}
          {signOutError && <span className="nav-session-error" role="alert">{signOutError}</span>}
          {user
            ? <button className="nav-user" type="button" onClick={handleSignOut}><LogOut size={16} /> Sign Out</button>
            : <div className="nav-actions">
              <Link className="btn btn-ghost" to="/signin" onClick={() => setOpen(false)}>Sign In</Link>
              <Link className="btn btn-primary" to="/signup" onClick={() => setOpen(false)}>Sign Up</Link>
            </div>}
        </nav>
      </div>
    </header>
  );
}
