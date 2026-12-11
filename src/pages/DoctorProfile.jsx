import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, Clock3, Languages, MapPin } from 'lucide-react';
import DoctorImage from '../components/DoctorImage';
import { EmptyState } from '../components/PortalUI';
import { getDoctorProfile } from '../services/doctorService';

function availabilityText(slot) {
  return `${slot.dayOfWeek}: ${slot.startTime}–${slot.endTime}`;
}

export default function DoctorProfile() {
  const { id } = useParams();
  const [retry, setRetry] = useState(0);
  const [profileState, setProfileState] = useState({ requestKey: '', doctor: null, error: null });
  const requestKey = `${id}|${retry}`;
  const profileResult = profileState.requestKey === requestKey ? profileState : null;
  const doctor = profileResult?.doctor || null;
  const error = profileResult?.error || null;
  const loading = profileResult === null;

  useEffect(() => {
    const controller = new AbortController();
    getDoctorProfile(id, controller.signal)
      .then(profile => {
        setProfileState({ requestKey, doctor: profile, error: null });
      })
      .catch(requestError => {
        if (!controller.signal.aborted) {
          setProfileState({ requestKey, doctor: null, error: requestError });
        }
      });
    return () => controller.abort();
  }, [requestKey, id]);

  if (loading) {
    return <main className="container not-found"><p role="status">Loading doctor profile…</p></main>;
  }

  if (error?.status === 404) {
    return (
      <main className="container not-found">
        <EmptyState
          title="Doctor profile not found"
          description="This doctor may no longer be listed in the public directory."
          action={<Link className="btn btn-primary" to="/doctors">Back to doctors</Link>}
        />
      </main>
    );
  }

  if (error) {
    return (
      <main className="container not-found">
        <EmptyState
          title="Could not load this doctor profile"
          description={error.message}
          action={(
            <button className="btn btn-primary" type="button" onClick={() => setRetry(value => value + 1)}>
              Try again
            </button>
          )}
        />
      </main>
    );
  }

  if (!doctor) return null;

  return (
    <main className="page profile-page">
      <div className="container">
        <div className="breadcrumb">
          <Link to="/doctors">Doctors</Link>
          <span>/</span>
          <strong>{doctor.fullName}</strong>
        </div>
        <div className="profile-grid">
          <section className="profile-main">
            <div className="profile-hero">
              <DoctorImage src={doctor.profileImage} alt={`${doctor.fullName} profile`} />
              <div>
                <span className="profile-specialty">{doctor.specialization}</span>
                <h1>{doctor.fullName}</h1>
                <p className="profile-qualification"><Award size={17} /> {doctor.qualifications}</p>
                <div className="profile-meta">
                  <span><Clock3 size={17} /> {doctor.experience} years of experience</span>
                  {doctor.clinicAddress && <span><MapPin size={17} /> {doctor.clinicAddress}</span>}
                </div>
              </div>
            </div>
            <div className="profile-section">
              <h2>About</h2>
              <p>{doctor.about || 'No profile description has been provided.'}</p>
            </div>
            <div className="profile-section">
              <h2>Consultation details</h2>
              <div className="consult-grid">
                <div>
                  <strong>{doctor.consultationFee}</strong>
                  <span>Consultation fee as listed by the doctor</span>
                </div>
                {doctor.consultationType && (
                  <div>
                    <strong>{doctor.consultationType}</strong>
                    <span>Consultation type</span>
                  </div>
                )}
                {doctor.languages.length > 0 && (
                  <div>
                    <Languages />
                    <strong>{doctor.languages.join(', ')}</strong>
                    <span>Languages</span>
                  </div>
                )}
              </div>
            </div>
            <div className="profile-section">
              <h2>Availability</h2>
              {doctor.availability.length > 0
                ? <ul className="doctor-availability-list">{doctor.availability.map((slot, index) => <li key={`${slot.dayOfWeek}-${slot.startTime}-${index}`}>{availabilityText(slot)}</li>)}</ul>
                : <p>No availability information has been provided.</p>}
            </div>
          </section>
          <aside className="booking-card">
            <h2>Appointments</h2>
            <p>Request an appointment with this approved doctor.</p>
            <Link className="btn btn-primary btn-full" to={`/book/${doctor.id}`}>Request appointment</Link>
          </aside>
        </div>
      </div>
    </main>
  );
}
