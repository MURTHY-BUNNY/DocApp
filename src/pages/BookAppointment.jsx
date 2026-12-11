import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Calendar, Clock, User, ShieldCheck } from 'lucide-react';
import DateSelector from '../components/DateSelector';
import TimeSlotSelector from '../components/TimeSlotSelector';
import { FeatureNotice } from '../components/PortalUI';
import DoctorImage from '../components/DoctorImage';
import { getDoctorAvailability, getDoctorProfile } from '../services/doctorService';
import { createAppointment } from '../services/clinicService';

function localDateValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function BookAppointment() {
  const { id } = useParams();
  const [doctor, setDoctor] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [availableSlots, setAvailableSlots] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [availabilityRetry, setAvailabilityRetry] = useState(0);
  const [date, setDate] = useState(() => localDateValue(new Date()));
  const [time, setTime] = useState('');
  const [form, setForm] = useState({ reason: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getDoctorProfile(id, controller.signal)
      .then(setDoctor)
      .catch(requestError => { if (!controller.signal.aborted) setLoadError(requestError.message); });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!doctor?.id || !date) return undefined;
    const controller = new AbortController();
    setAvailabilityLoading(true);
    setAvailabilityError('');
    getDoctorAvailability(doctor.id, date, controller.signal)
      .then(result => setAvailableSlots(result.slots || []))
      .catch(requestError => {
        if (!controller.signal.aborted) {
          setAvailableSlots([]);
          setAvailabilityError(requestError.message || 'Available times could not be loaded.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setAvailabilityLoading(false);
      });
    return () => controller.abort();
  }, [doctor?.id, date, availabilityRetry]);

  const submit = async event => {
    event.preventDefault();
    if (!availableSlots.some(slot => slot.startTime === time)) {
      return setError('That time is no longer available. Choose another appointment time.');
    }
    if (!form.reason.trim()) return setError('Please enter a reason for the appointment.');
    setSaving(true);
    setError('');
    try {
      const [hours, minutes] = time.split(':').map(Number);
      const endMinutes = hours * 60 + minutes + 30;
      const endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
      await createAppointment({
        doctorId: doctor.id,
        appointmentDate: date,
        startTime: time,
        endTime,
        type: 'consultation',
        reason: form.reason.trim(),
      });
      setTime('');
      setAvailabilityRetry(value => value + 1);
      setNotice('Appointment request submitted successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (loadError) return <main className="container not-found"><h1>Doctor not found</h1><p>{loadError}</p></main>;
  if (!doctor) return <main className="container not-found"><p role="status">Loading doctor…</p></main>;

  const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <main className="page booking-page">
      <div className="container">
        <div className="breadcrumb"><Link to="/doctors">Doctors</Link><span>/</span><strong>Appointment request</strong></div>
        <div className="booking-layout">
          <form id="appointment-request" className="booking-form" onSubmit={submit}>
            <section className="booking-section"><h2>Selected doctor</h2><div className="selected-doctor"><DoctorImage src={doctor.profileImage} alt={doctor.fullName} /><div><h3>{doctor.fullName}</h3><p>{doctor.specialization} · {doctor.qualifications}</p></div><strong>{doctor.consultationFee}</strong></div></section>
            <section className="booking-section"><h2><Calendar size={20} /> Select date</h2><DateSelector selected={date} onChange={value => { setDate(value); setTime(''); setError(''); setNotice(''); }} /></section>
            <section className="booking-section"><h2><Clock size={20} /> Select time</h2>
              {availabilityLoading && <p role="status">Loading available times…</p>}
              {availabilityError && <FeatureNotice variant="warning">{availabilityError}</FeatureNotice>}
              {!availabilityLoading && !availabilityError && availableSlots.length > 0
                && <TimeSlotSelector slots={availableSlots.map(slot => slot.startTime)} selected={time} onChange={value => { setTime(value); setError(''); }} />}
              {!availabilityLoading && !availabilityError && availableSlots.length === 0
                && <FeatureNotice variant="warning">No available appointment times for this date.</FeatureNotice>}
            </section>
            <section className="booking-section"><h2><User size={20} /> Request details</h2><label className="form-field">Reason for appointment<textarea required maxLength={500} value={form.reason} onChange={e => setForm({ reason: e.target.value })} rows="4" /></label></section>
          </form>
          <aside className="appointment-summary"><h2>Request summary</h2><DoctorImage src={doctor.profileImage} alt={doctor.fullName} /><h3>{doctor.fullName}</h3><p>{doctor.specialization}</p><hr /><div><span>Date</span><strong>{dateLabel}</strong></div><div><span>Time</span><strong>{time || 'Not selected'}</strong></div><div><span>Fee</span><strong>{doctor.consultationFee}</strong></div>{error && <p className="error" role="alert">{error}</p>}{notice && <p className="booking-notice" role="status">{notice}</p>}<button className="btn btn-primary btn-full" type="submit" form="appointment-request" disabled={saving || availabilityLoading || Boolean(availabilityError) || !time}><ShieldCheck size={17} /> {saving ? 'Submitting…' : 'Submit request'}</button></aside>
        </div>
      </div>
    </main>
  );
}
