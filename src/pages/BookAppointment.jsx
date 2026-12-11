import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Calendar, Clock, User, ShieldCheck } from 'lucide-react';
import DateSelector from '../components/DateSelector';
import TimeSlotSelector from '../components/TimeSlotSelector';
import { FeatureNotice } from '../components/PortalUI';
import DoctorImage from '../components/DoctorImage';
import { getDoctorProfile } from '../services/doctorService';
import { createAppointment } from '../services/clinicService';

function localDateValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function makeSlots(availability, dateValue) {
  if (!availability?.length || !dateValue) return [];
  const date = new Date(`${dateValue}T12:00:00`);
  const day = date.toLocaleDateString('en-US', { weekday: 'long' });
  const slots = [];
  for (const range of availability.filter(item => item.dayOfWeek === day)) {
    const [startHour, startMinute] = range.startTime.split(':').map(Number);
    const [endHour, endMinute] = range.endTime.split(':').map(Number);
    for (let minutes = startHour * 60 + startMinute; minutes + 30 <= endHour * 60 + endMinute; minutes += 30) {
      const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
      const mins = String(minutes % 60).padStart(2, '0');
      slots.push(`${hours}:${mins}`);
    }
  }
  return slots;
}

export default function BookAppointment() {
  const { id } = useParams();
  const [doctor, setDoctor] = useState(null);
  const [loadError, setLoadError] = useState('');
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

  const submit = async event => {
    event.preventDefault();
    if (!time) return setError('Please select an appointment time.');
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
      setNotice('Appointment request submitted successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (loadError) return <main className="container not-found"><h1>Doctor not found</h1><p>{loadError}</p></main>;
  if (!doctor) return <main className="container not-found"><p role="status">Loading doctor…</p></main>;

  const slots = makeSlots(doctor.availability, date);
  const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <main className="page booking-page">
      <div className="container">
        <div className="breadcrumb"><Link to="/doctors">Doctors</Link><span>/</span><strong>Appointment request</strong></div>
        <div className="booking-layout">
          <form id="appointment-request" className="booking-form" onSubmit={submit}>
            <section className="booking-section"><h2>Selected doctor</h2><div className="selected-doctor"><DoctorImage src={doctor.profileImage} alt={doctor.fullName} /><div><h3>{doctor.fullName}</h3><p>{doctor.specialization} · {doctor.qualifications}</p></div><strong>{doctor.consultationFee}</strong></div></section>
            <section className="booking-section"><h2><Calendar size={20} /> Select date</h2><DateSelector selected={date} onChange={value => { setDate(value); setTime(''); setError(''); setNotice(''); }} /></section>
            <section className="booking-section"><h2><Clock size={20} /> Select time</h2>{slots.length ? <TimeSlotSelector slots={slots} selected={time} onChange={value => { setTime(value); setError(''); }} /> : <FeatureNotice variant="warning">No published availability is available for this date.</FeatureNotice>}</section>
            <section className="booking-section"><h2><User size={20} /> Request details</h2><label className="form-field">Reason for appointment<textarea required maxLength={500} value={form.reason} onChange={e => setForm({ reason: e.target.value })} rows="4" /></label></section>
          </form>
          <aside className="appointment-summary"><h2>Request summary</h2><DoctorImage src={doctor.profileImage} alt={doctor.fullName} /><h3>{doctor.fullName}</h3><p>{doctor.specialization}</p><hr /><div><span>Date</span><strong>{dateLabel}</strong></div><div><span>Time</span><strong>{time || 'Not selected'}</strong></div><div><span>Fee</span><strong>{doctor.consultationFee}</strong></div>{error && <p className="error" role="alert">{error}</p>}{notice && <p className="booking-notice" role="status">{notice}</p>}<button className="btn btn-primary btn-full" type="submit" form="appointment-request" disabled={saving}><ShieldCheck size={17} /> {saving ? 'Submitting…' : 'Submit request'}</button></aside>
        </div>
      </div>
    </main>
  );
}
