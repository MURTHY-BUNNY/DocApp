import { Calendar, Clock, MapPin, Trash2 } from 'lucide-react';

export default function AppointmentCard({ appointment, onCancel }) {
  const isPast = appointment.status === 'Completed';
  return (
    <article className="appointment-card">
      <img src={appointment.doctorImage} alt={appointment.doctorName} />
      <div className="appointment-info">
        <div className="appointment-heading"><div><h3>{appointment.doctorName}</h3><p>{appointment.specialization}</p></div><span className={`status ${appointment.status.toLowerCase()}`}>{appointment.status}</span></div>
        <div className="appointment-meta"><span><Calendar size={16} /> {appointment.date}</span><span><Clock size={16} /> {appointment.time}</span><span><MapPin size={16} /> DocCare Clinic</span></div>
      </div>
      {!isPast && <button className="cancel-button" onClick={() => onCancel(appointment)}><Trash2 size={16} /> Cancel</button>}
    </article>
  );
}
