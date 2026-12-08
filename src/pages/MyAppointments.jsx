import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarX } from 'lucide-react';
import AppointmentCard from '../components/AppointmentCard';
import ConfirmationModal from '../components/ConfirmationModal';

export default function MyAppointments() {
  const [appointments, setAppointments] = useState(() => JSON.parse(localStorage.getItem('docapp_appointments') || '[]'));
  const [cancelTarget, setCancelTarget] = useState(null);
  const [tab, setTab] = useState('upcoming');

  const cancel = () => {
    const updated = appointments.map(a => a.id === cancelTarget.id ? { ...a, status: 'Cancelled' } : a);
    setAppointments(updated);
    localStorage.setItem('docapp_appointments', JSON.stringify(updated));
    setCancelTarget(null);
  };
  const upcoming = appointments.filter(a => a.status === 'Upcoming');
  const previous = appointments.filter(a => a.status !== 'Upcoming');
  const shown = tab === 'upcoming' ? upcoming : previous;
  return (
    <main className="page appointments-page"><div className="container"><div className="appointments-heading"><div><span className="eyebrow">Appointment management</span><h1>My Appointments</h1></div><Link className="btn btn-primary" to="/doctors">Book New Appointment</Link></div><div className="tabs"><button className={tab === 'upcoming' ? 'active' : ''} onClick={() => setTab('upcoming')}>Upcoming <span>{upcoming.length}</span></button><button className={tab === 'previous' ? 'active' : ''} onClick={() => setTab('previous')}>Previous <span>{previous.length}</span></button></div>
      {shown.length ? <div className="appointment-list">{shown.map(a => <AppointmentCard key={a.id} appointment={a} onCancel={setCancelTarget} />)}</div> : <div className="empty-state appointments-empty"><span><CalendarX /></span><h2>{tab === 'upcoming' ? 'No upcoming appointments' : 'No previous appointments'}</h2><p>{tab === 'upcoming' ? 'When you book an appointment, it will appear here.' : 'Completed or cancelled appointments will appear here.'}</p><Link className="btn btn-primary" to="/doctors">Find a Doctor</Link></div>}
    </div><ConfirmationModal open={!!cancelTarget} onClose={() => setCancelTarget(null)} onConfirm={cancel} /></main>
  );
}
