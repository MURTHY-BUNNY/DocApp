import { MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import DoctorImage from './DoctorImage';

export default function DoctorCard({ doctor }) {
  return (
    <article className="doctor-card">
      <div className="doctor-image-wrap">
        <DoctorImage src={doctor.profileImage} alt={`${doctor.fullName} profile`} />
      </div>
      <div className="doctor-card-body">
        <div className="doctor-title-row"><h3>{doctor.fullName}</h3></div>
        <p className="specialty">{doctor.specialization}</p>
        <p className="qualification">{doctor.qualifications}</p>
        <div className="doctor-meta">
          <span>{doctor.experience} years of experience</span>
          {doctor.clinicAddress && <span><MapPin size={14} /> {doctor.clinicAddress}</span>}
          <span>Consultation fee: {doctor.consultationFee}</span>
          {doctor.availability?.length > 0 && <span>Availability: {doctor.availability.slice(0, 2).map(slot => `${slot.dayOfWeek} ${slot.startTime}–${slot.endTime}`).join(', ')}</span>}
        </div>
        <div className="doctor-actions single">
          <Link className="btn btn-outline" to={`/doctors/${doctor.id}`}>View Profile</Link>
          <Link className="btn btn-primary" to={`/book/${doctor.id}`}>Book Appointment</Link>
        </div>
      </div>
    </article>
  );
}
