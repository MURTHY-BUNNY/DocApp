import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { CalendarDays, Menu, X, LogOut } from 'lucide-react';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('docapp_user') || 'null');

  const logout = () => {
    localStorage.removeItem('docapp_user');
    setOpen(false);
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div className="container nav-inner">
        <Link className="brand" to="/" onClick={() => setOpen(false)}>
          <span className="brand-mark"><CalendarDays size={22} /></span>
          <span>Doc<span>Care</span></span>
        </Link>
        <button className="menu-button" aria-label="Toggle navigation" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav className={open ? 'nav-links open' : 'nav-links'}>
          <NavLink to="/" end onClick={() => setOpen(false)}>Home</NavLink>
          <NavLink to="/doctors" onClick={() => setOpen(false)}>Find Doctors</NavLink>
          {user && <NavLink to="/appointments" onClick={() => setOpen(false)}>My Appointments</NavLink>}
          {user ? (
            <button className="nav-user" onClick={logout}><LogOut size={16} /> Logout</button>
          ) : (
            <div className="nav-actions">
              <Link className="btn btn-ghost" to="/login" onClick={() => setOpen(false)}>Login</Link>
              <Link className="btn btn-primary" to="/signup" onClick={() => setOpen(false)}>Sign Up</Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
