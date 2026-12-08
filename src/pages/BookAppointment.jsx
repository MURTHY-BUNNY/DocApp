import { useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Calendar, Clock, User, ShieldCheck } from 'lucide-react';
import { doctors, timeSlots } from '../data/doctors';
import DateSelector from '../components/DateSelector';
import TimeSlotSelector from '../components/TimeSlotSelector';

export default function BookAppointment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const doctor = doctors.find(d => d.id === Number(id));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('');
  const [form, setForm] = useState({ name: '', email: '', reason: '' });
  const [error, setError] = useState('');
  const appointments = useMemo(() => JSON.parse(localStorage.getItem('docapp_appointments') || '[]'), []);
  const unavailable = appointments.filter(a => a.doctorId === doctor?.id && a.date === date && a.status === 'Upcoming').map(a => a.time);
  if (!doctor) return <main className="container not-found"><h1>Doctor not found</h1></main>;

  const submit = e => {
    e.preventDefault();
    if (!time) return setError('Please select an appointment time.');
    if (!form.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email) || !form.reason.trim()) return setError('Please complete all patient details.');
    const all = JSON.parse(localStorage.getItem('docapp_appointments') || '[]');
    if (all.some(a => a.doctorId === doctor.id && a.date === date && a.time === time && a.status === 'Upcoming')) return setError('This appointment slot is already booked.');
    const appointment = { id: `DC-${Date.now().toString().slice(-8)}`, doctorId: doctor.id, doctorName: doctor.name, specialization: doctor.specialization, doctorImage: doctor.image, date, time, status: 'Upcoming', patientName: form.name, email: form.email, reason: form.reason };
    localStorage.setItem('docapp_appointments', JSON.stringify([...all, appointment]));
    navigate('/confirmation', { state: appointment });
  };
  const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return (
    <main className="page booking-page"><div className="container"><div className="breadcrumb"><Link to="/doctors">Doctors</Link><span>/</span><strong>Book appointment</strong></div><div className="booking-layout">
      <form className="booking-form" onSubmit={submit}>
        <section className="booking-section"><h2>Selected doctor</h2><div className="selected-doctor"><img src={doctor.image} alt={doctor.name} /><div><h3>{doctor.name}</h3><p>{doctor.specialization} · {doctor.qualification}</p></div><strong>{doctor.consultation}</strong></div></section>
        <section className="booking-section"><h2><Calendar size={20} /> Select date</h2><DateSelector selected={date} onChange={setDate} /></section>
        <section className="booking-section"><h2><Clock size={20} /> Select time</h2><TimeSlotSelector slots={timeSlots} selected={time} onChange={setTime} unavailable={unavailable} /></section>
        <section className="booking-section"><h2><User size={20} /> Patient information</h2><div className="form-grid"><label className="form-field">Patient name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Full name" /></label><label className="form-field">Email address<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label></div><label className="form-field">Reason for appointment<textarea value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="Briefly describe your concern" rows="4" /></label></section>
      </form>
      <aside className="appointment-summary"><h2>Appointment summary</h2><img src={doctor.image} alt={doctor.name} /><h3>{doctor.name}</h3><p>{doctor.specialization}</p><hr /><div><span>Date</span><strong>{dateLabel}</strong></div><div><span>Time</span><strong>{time || 'Not selected'}</strong></div><div><span>Consultation</span><strong>{doctor.consultation}</strong></div>{error && <p className="error">{error}</p>}<button className="btn btn-primary btn-full" onClick={submit}><ShieldCheck size={17} /> Confirm Booking</button></aside>
    </div></div></main>
  );
}
