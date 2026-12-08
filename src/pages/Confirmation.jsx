import { Link, useLocation, Navigate } from 'react-router-dom';
import { Check, Calendar, Clock, UserRound } from 'lucide-react';

export default function Confirmation() {
  const { state } = useLocation();
  if (!state) return <Navigate to="/doctors" replace />;
  const date = new Date(`${state.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return (
    <main className="confirmation-page">
      <div className="confirmation-card">
        <span className="success-icon"><Check /></span>
        <h1>Appointment confirmed!</h1>
        <p className="success-copy">Your visit has been scheduled successfully.</p>
        <div className="appointment-id">Appointment ID <strong>{state.id}</strong></div>
        <div className="confirmation-details">
          <div>
            <img src={state.doctorImage} alt={state.doctorName} />
            <div><small>Doctor</small><h3>{state.doctorName}</h3><p>{state.specialization}</p></div>
          </div>
          <div className="detail-row"><span><Calendar /> Date</span><strong>{date}</strong></div>
          <div className="detail-row"><span><Clock /> Time</span><strong>{state.time}</strong></div>
          <div className="detail-row"><span><UserRound /> Status</span><strong className="confirmed-status">Confirmed</strong></div>
        </div>
        <div className="confirmation-actions">
          <Link className="btn btn-primary" to="/appointments">Go to My Appointments</Link>
          <Link className="btn btn-outline" to="/">Back to Home</Link>
        </div>
      </div>
    </main>
  );
}
