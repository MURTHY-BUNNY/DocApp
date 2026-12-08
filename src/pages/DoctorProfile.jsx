import { Link, useParams } from 'react-router-dom';
import { Star, MapPin, Award, CalendarCheck, Clock, BadgeCheck } from 'lucide-react';
import { doctors, timeSlots } from '../data/doctors';

export default function DoctorProfile() {
  const { id } = useParams();
  const doctor = doctors.find(d => d.id === Number(id));
  if (!doctor) return <main className="container not-found"><h1>Doctor not found</h1><Link className="btn btn-primary" to="/doctors">Back to doctors</Link></main>;
  return (
    <main className="page profile-page">
      <div className="container">
        <div className="breadcrumb"><Link to="/doctors">Doctors</Link><span>/</span><strong>{doctor.name}</strong></div>
        <div className="profile-grid">
          <section className="profile-main">
            <div className="profile-hero"><img src={doctor.image} alt={doctor.name} /><div><span className="profile-specialty">{doctor.specialization}</span><h1>{doctor.name}</h1><p className="profile-qualification"><BadgeCheck size={17} /> {doctor.qualification}</p><div className="profile-rating"><Star size={17} fill="currentColor" /> <strong>{doctor.rating}</strong><span>({doctor.reviews} reviews)</span></div><div className="profile-meta"><span><Award size={17} /> {doctor.experience} years experience</span><span><MapPin size={17} /> {doctor.location}</span></div></div></div>
            <div className="profile-section"><h2>About</h2><p>{doctor.bio}</p></div>
            <div className="profile-section"><h2>Consultation information</h2><div className="consult-grid"><div><Clock /><strong>{doctor.consultation}</strong><span>Consultation fee</span></div><div><CalendarCheck /><strong>Mon–Sat</strong><span>Available days</span></div><div><MapPin /><strong>In-person</strong><span>Visit mode</span></div></div></div>
          </section>
          <aside className="booking-card"><h2>Book an appointment</h2><p>Choose a convenient time</p><div className="mini-slots">{timeSlots.slice(0, 6).map(slot => <span key={slot}>{slot}</span>)}</div><Link className="btn btn-primary btn-full" to={`/book/${doctor.id}`}>Book Appointment</Link></aside>
        </div>
      </div>
    </main>
  );
}
