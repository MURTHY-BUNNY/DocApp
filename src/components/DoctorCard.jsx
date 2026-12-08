import { Star, MapPin, CalendarCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function DoctorCard({ doctor }) {
  return (
    <article className="doctor-card">
      <div className="doctor-image-wrap">
        <img src={doctor.image} alt={doctor.name} />
        <span className="availability"><i /> Available</span>
      </div>
      <div className="doctor-card-body">
        <div className="doctor-title-row"><h3>{doctor.name}</h3><span className="rating"><Star size={15} fill="currentColor" /> {doctor.rating}</span></div>
        <p className="specialty">{doctor.specialization}</p>
        <p className="qualification">{doctor.qualification}</p>
        <div className="doctor-meta"><span>{doctor.experience} yrs experience</span><span><MapPin size={14} /> {doctor.location}</span></div>
        <div className="doctor-actions">
          <Link className="btn btn-outline" to={`/doctors/${doctor.id}`}>View Profile</Link>
          <Link className="btn btn-primary" to={`/book/${doctor.id}`}><CalendarCheck size={16} /> Book</Link>
        </div>
      </div>
    </article>
  );
}
