import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarX } from 'lucide-react';
import { EmptyState, FeatureNotice, PageIntro } from '../components/PortalUI';
import { cancelAppointment, listAppointments } from '../services/clinicService';

export default function MyAppointments() {
  const sections = ['Upcoming', 'Completed', 'Cancelled'];
  const [activeSection, setActiveSection] = useState('Upcoming');
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    listAppointments({ limit: 100 })
      .then(result => { if (active) setAppointments(result.appointments || []); })
      .catch(requestError => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);

  const visible = appointments.filter(item => {
    if (activeSection === 'Upcoming') return ['pending', 'confirmed'].includes(item.status);
    if (activeSection === 'Completed') return item.status === 'completed';
    return ['cancelled', 'rejected'].includes(item.status);
  });

  const cancel = async id => {
    try {
      setLoading(true);
      await cancelAppointment(id, 'Cancelled from patient appointments');
      setRetry(value => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    }
  };
  return (
    <main className="portal-page">
      <div className="container">
        <PageIntro eyebrow="Patient workspace" title="My Appointments" description="Review appointment history and requests associated with your patient account." actions={<Link className="btn btn-primary" to="/doctors">Browse doctors</Link>} />
        {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
        <div className="tabs portal-tabs" role="tablist" aria-label="Appointment status">
          {sections.map(section => (
            <button key={section} type="button" role="tab" aria-controls="appointment-status-panel" aria-selected={section === activeSection} className={section === activeSection ? 'active' : ''} onClick={() => setActiveSection(section)}>
              {section}
            </button>
          ))}
        </div>
        <div id="appointment-status-panel" role="tabpanel" aria-label={`${activeSection} appointments`}>
          {loading ? <p role="status">Loading appointments…</p> : visible.length === 0 ? (
            <EmptyState
              icon={CalendarX}
              title={`No ${activeSection.toLowerCase()} appointments`}
              description="There are no appointment records in this section."
              action={<Link className="btn btn-outline" to="/doctors">Browse doctors</Link>}
            />
          ) : (
            <div className="appointment-list">
              {visible.map(item => (
                <article className="portal-card" key={item._id}>
                  <h3>{item.doctorId?.fullName || 'DocCare doctor'}</h3>
                  <p>{item.appointmentDate?.slice(0, 10)} · {item.startTime}–{item.endTime}</p>
                  <p>{item.reason}</p>
                  <span>{item.status}</span>
                  {activeSection === 'Upcoming' && <button className="btn btn-outline" type="button" onClick={() => cancel(item._id)}>Cancel</button>}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
