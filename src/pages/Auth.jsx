import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, CalendarDays, CheckCircle2 } from 'lucide-react';

export function Signup() {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const navigate = useNavigate();
  const submit = e => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) next.email = 'Enter a valid email address.';
    if (form.password.length < 6) next.password = 'Password must be at least 6 characters.';
    if (form.password !== form.confirm) next.confirm = 'Passwords do not match.';
    setErrors(next);
    if (!Object.keys(next).length) {
      localStorage.setItem('docapp_user', JSON.stringify({ name: form.name, email: form.email }));
      navigate('/appointments');
    }
  };
  const field = (name, label, type = 'text', icon) => (
    <label className="form-field">{label}<div className="input-wrap">{icon}<input type={type === 'password' && show ? 'text' : type} value={form[name]} onChange={e => setForm({ ...form, [name]: e.target.value })} />{type === 'password' && <button type="button" onClick={() => setShow(!show)}>{show ? <EyeOff /> : <Eye />}</button>}</div>{errors[name] && <small className="error">{errors[name]}</small>}</label>
  );
  return <AuthLayout title="Create your account" subtitle="Join DocCare and manage your healthcare with ease.">{<form className="auth-form" onSubmit={submit}>{field('name', 'Full name')}{field('email', 'Email address', 'email')}{field('password', 'Password', 'password')}{field('confirm', 'Confirm password', 'password')}<button className="btn btn-primary btn-full" type="submit">Create Account</button><p className="auth-switch">Already have an account? <Link to="/login">Login</Link></p></form>}</AuthLayout>;
}

export function Login() {
  const [form, setForm] = useState({ email: '', password: '', remember: false });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const navigate = useNavigate();
  const submit = e => {
    e.preventDefault();
    const next = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) next.email = 'Enter a valid email address.';
    if (!form.password) next.password = 'Please enter your password.';
    setErrors(next);
    if (!Object.keys(next).length) {
      localStorage.setItem('docapp_user', JSON.stringify({ name: form.email.split('@')[0], email: form.email }));
      navigate('/appointments');
    }
  };
  return <AuthLayout title="Welcome back" subtitle="Login to manage appointments and your care."><form className="auth-form" onSubmit={submit}><label className="form-field">Email address<div className="input-wrap"><input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>{errors.email && <small className="error">{errors.email}</small>}</label><label className="form-field">Password<div className="input-wrap"><input type={show ? 'text' : 'password'} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /><button type="button" onClick={() => setShow(!show)}>{show ? <EyeOff /> : <Eye />}</button></div>{errors.password && <small className="error">{errors.password}</small>}</label><label className="remember"><input type="checkbox" checked={form.remember} onChange={e => setForm({ ...form, remember: e.target.checked })} /> Remember me</label><button className="btn btn-primary btn-full" type="submit">Login</button><p className="auth-switch">New to DocCare? <Link to="/signup">Create an account</Link></p></form></AuthLayout>;
}

function AuthLayout({ title, subtitle, children }) {
  return <main className="auth-page"><div className="auth-panel"><Link className="brand" to="/"><span className="brand-mark"><CalendarDays /></span><span>Doc<span>Care</span></span></Link><h1>{title}</h1><p>{subtitle}</p>{children}<p className="demo-note"><CheckCircle2 size={15} /> Demo authentication uses temporary localStorage.</p></div><div className="auth-visual"><img src="https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=900&q=85" alt="Modern healthcare environment" /><div><h2>Care that fits your life</h2><p>Book trusted specialists at a time that works for you.</p></div></div></main>;
}
