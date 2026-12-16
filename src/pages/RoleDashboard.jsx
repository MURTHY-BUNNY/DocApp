import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Bell,
  CalendarDays,
  ChevronRight,
  ChevronLeft,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Users,
  UserRound,
  X,
} from 'lucide-react';
import ProtectedRoute from '../components/ProtectedRoute';
import { EmptyState, FeatureNotice, PageIntro } from '../components/PortalUI';
import { getSession } from '../services/auth';
import { getDepartments } from '../services/catalog';
import {
  getPatientProfile,
  getMyDoctorProfile,
  getMyReceptionistProfile,
  getRoleDashboard,
  deleteNotification,
  listAppointments,
  listMedicalRecords,
  listNotifications,
  listPatients,
  listPrescriptions,
  markNotificationRead,
  updateAppointmentStatus,
  updateMyDoctorProfile,
  uploadMyDoctorPhoto,
  removeMyDoctorPhoto,
  updateMyReceptionistProfile,
  updatePatientProfile,
  createMedicalRecord,
  createPrescription,
  getAppointmentDetails,
} from '../services/clinicService';

const DASHBOARDS = {
  patient: {
    title: 'Patient Dashboard',
    description: 'Manage your DocCare account and access patient services.',
    sections: [
      { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
      { id: 'profile', label: 'My profile', Icon: UserRound },
      { id: 'records', label: 'Medical records', Icon: FileText },
      { id: 'notifications', label: 'Notifications', Icon: Bell },
    ],
  },
  doctor: {
    title: 'Doctor Dashboard',
    description: 'Review your account and clinic workflow workspace.',
    sections: [
      { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
      { id: 'appointments', label: 'Appointments', Icon: CalendarDays },
      { id: 'patients', label: 'Patient list', Icon: Users },
      { id: 'schedule', label: 'Schedule', Icon: ClipboardList },
      { id: 'profile', label: 'Doctor profile', Icon: UserRound },
    ],
  },
  receptionist: {
    title: 'Receptionist Dashboard',
    description: 'Review your account and clinic coordination workspace.',
    sections: [
      { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
      { id: 'registration', label: 'Patient registration', Icon: UserRound },
      { id: 'patients', label: 'Patient management', Icon: Users },
      { id: 'appointments', label: 'Appointments', Icon: CalendarDays },
      { id: 'doctors', label: 'Doctor directory', Icon: Stethoscope },
      { id: 'profile', label: 'My profile', Icon: UserRound },
    ],
  },
};

const PENDING_LOCKED_SECTIONS = {
  doctor: [
    { id: 'appointments', label: 'Appointments', Icon: CalendarDays, reason: 'Hospital operations are restricted until your account is approved.' },
    { id: 'patients', label: 'Patient list', Icon: Users, reason: 'Patient records are restricted until your account is approved.' },
    { id: 'schedule', label: 'Schedule', Icon: ClipboardList, reason: 'Schedule management is restricted until your account is approved.' },
  ],
  receptionist: [
    { id: 'registration', label: 'Patient registration', Icon: UserRound, reason: 'Patient registration is restricted until your account is approved.' },
    { id: 'patients', label: 'Patient management', Icon: Users, reason: 'Patient management is restricted until your account is approved.' },
    { id: 'appointments', label: 'Appointments', Icon: CalendarDays, reason: 'Appointment management is restricted until your account is approved.' },
    { id: 'doctors', label: 'Doctor directory', Icon: Stethoscope, reason: 'Doctor directory is restricted until your account is approved.' },
  ],
};
const MAX_PATIENT_DOB = new Date().toISOString().slice(0, 10);

function MetricCard({ label, value }) {
  return (
    <article className="portal-metric-card">
      <span className="portal-metric-value">{value ?? '—'}</span>
      <h3>{label}</h3>
    </article>
  );
}

function formatAppointmentDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function ProfileSection({ user, role }) {
  const [profile, setProfile] = useState(user || {});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [departments, setDepartments] = useState([]);
  const [departmentError, setDepartmentError] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    mobile: user?.mobile || '',
    dateOfBirth: '',
    gender: 'Prefer not to say',
    department: 'Front Desk',
    shiftTiming: 'Morning',
    consultationFee: '',
    about: '',
    clinicAddress: '',
  });

  useEffect(() => {
    let active = true;
    const request = role === 'patient'
      ? getPatientProfile()
      : role === 'doctor'
        ? (user?.approvalStatus === 'pending' ? Promise.resolve(user) : getMyDoctorProfile())
        : getMyReceptionistProfile();
    request.then(result => {
      if (!active) return;
      const nextProfile = { ...user, ...result };
      setProfile(nextProfile);
      if (role === 'doctor') { /* hasPublicProfile tracked by ScheduleSection */ }
      setForm(current => ({
        ...current,
        fullName: nextProfile.fullName || '',
        mobile: nextProfile.mobile || '',
        dateOfBirth: nextProfile.dateOfBirth ? new Date(nextProfile.dateOfBirth).toISOString().slice(0, 10) : '',
        gender: nextProfile.gender || 'Prefer not to say',
        department: nextProfile.department || 'Front Desk',
        shiftTiming: nextProfile.shiftTiming || 'Morning',
        consultationFee: nextProfile.consultationFee ?? '',
        about: nextProfile.about || '',
        clinicAddress: nextProfile.clinicAddress || '',
      }));
    }).catch(apiError => {
      if (active && role === 'doctor' && apiError.status === 404) {
        // No doctor profile yet — ScheduleSection handles this
      } else if (active) {
        setError(apiError.message || 'Profile details could not be loaded.');
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [role, user]);

  useEffect(() => {
    if (role !== 'receptionist') return undefined;
    let active = true;
    getDepartments().then(items => {
      if (active) setDepartments(items);
    }).catch(apiError => {
      if (active) setDepartmentError(apiError.message || 'Department options could not be loaded.');
    });
    return () => { active = false; };
  }, [role]);

  const updateForm = event => {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
  };

  const selectProfilePhoto = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Only JPEG, PNG, and WebP images are supported.');
      event.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Profile photos must be 2 MB or smaller.');
      event.target.value = '';
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const saveProfilePhoto = async () => {
    if (!photoFile) return;
    setPhotoUploading(true);
    setError('');
    setNotice('');
    try {
      const updated = await uploadMyDoctorPhoto(photoFile);
      setProfile(current => ({ ...current, ...updated }));
      setPhotoFile(null);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoPreview('');
      setNotice('Profile photo saved.');
    } catch (apiError) {
      setError(apiError.message || 'Profile photo could not be uploaded.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const removeProfilePhoto = async () => {
    setPhotoUploading(true);
    setError('');
    setNotice('');
    try {
      const updated = await removeMyDoctorPhoto();
      setProfile(current => ({ ...current, ...updated }));
      setPhotoFile(null);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoPreview('');
      setNotice('Profile photo removed.');
    } catch (apiError) {
      setError(apiError.message || 'Profile photo could not be removed.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const saveProfile = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = role === 'patient'
        ? await updatePatientProfile({
          fullName: form.fullName,
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
        })
        : role === 'doctor'
          ? await updateMyDoctorProfile({
            consultationFee: Number(form.consultationFee),
            about: form.about,
            clinicAddress: form.clinicAddress,
          })
          : await updateMyReceptionistProfile({
            fullName: form.fullName,
            department: form.department,
            shiftTiming: form.shiftTiming,
          });
      setProfile(current => ({ ...current, ...updated }));
      setNotice('Profile saved.');
    } catch (apiError) {
      setError(apiError.message || 'Profile could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const details = [
    ['Full name', profile?.fullName],
    ['Email address', profile?.email],
    ['Mobile number', profile?.mobile],
    ['Account type', role[0].toUpperCase() + role.slice(1)],
    ['Approval status', profile?.approvalStatus ? profile.approvalStatus[0].toUpperCase() + profile.approvalStatus.slice(1) : 'Not provided'],
  ];

  if (role === 'patient') {
    details.push(['Date of birth', profile?.dateOfBirth ? new Date(profile.dateOfBirth).toLocaleDateString() : 'Not provided']);
    details.push(['Gender', profile?.gender]);
  }
  if (role !== 'patient' && profile?.registrationNumber) {
    details.splice(4, 0, ['Medical registration number', profile.registrationNumber]);
  }
  if (role === 'doctor' && profile?.specialization) {
    details.push(['Specialization', profile.specialization]);
  }
  if (role === 'doctor' && profile?.qualifications) {
    details.push(['Qualifications', profile.qualifications]);
  }
  if (role === 'doctor' && profile?.experience !== undefined) {
    details.push(['Experience', `${profile.experience} years`]);
  }
  if (role === 'doctor' && profile?.consultationFee !== undefined) {
    details.push(['Consultation fee', profile.consultationFee]);
  }
  if (role !== 'patient' && profile?.hospitalName) {
    details.push(['Hospital / Clinic', profile.hospitalName]);
  }
  if (role === 'receptionist' && profile?.employeeId) {
    details.splice(4, 0, ['Employee ID', profile.employeeId]);
  }
  if (role === 'receptionist' && profile?.department) {
    details.push(['Department', profile.department]);
  }
  if (role === 'receptionist' && profile?.shiftTiming) {
    details.push(['Shift timing', profile.shiftTiming]);
  }

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Account" title="Profile" description="Review and update profile information permitted for your account." />
      {loading && <p role="status">Loading profile…</p>}
      {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
      {notice && <FeatureNotice variant="info">{notice}</FeatureNotice>}
      {role === 'doctor' && user?.approvalStatus === 'approved' && (
        <div className="doctor-photo-section">
          <img
            className="doctor-photo-preview"
            src={photoPreview || profile?.profileImage || '/images/doctor-clinical-fallback.jpg'}
            alt={`${profile?.fullName || 'Doctor'} profile`}
          />
          <div className="doctor-photo-actions">
            <label className="btn btn-outline" htmlFor="doctor-profile-photo">
              {profile?.profileImage ? 'Change photo' : 'Upload photo'}
            </label>
            <input
              id="doctor-profile-photo"
              className="doctor-photo-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={selectProfilePhoto}
              disabled={photoUploading}
            />
            {photoFile && (
              <button className="btn btn-primary" type="button" onClick={saveProfilePhoto} disabled={photoUploading}>
                {photoUploading ? 'Uploading…' : 'Save photo'}
              </button>
            )}
            {profile?.profileImage && (
              <button className="btn btn-outline" type="button" onClick={removeProfilePhoto} disabled={photoUploading}>
                Remove photo
              </button>
            )}
          </div>
        </div>
      )}
      <div className="profile-details-grid">
        {details.map(([label, value]) => (
          <div className="profile-detail" key={label}>
            <span>{label}</span>
            <strong>{value || 'Not provided by the session service'}</strong>
          </div>
        ))}
      </div>
      {role !== 'patient' && user?.approvalStatus === 'pending' && (
        <FeatureNotice variant="info">
          Your account is awaiting administrative approval. You can view your profile while hospital operations remain restricted.
        </FeatureNotice>
      )}
      {!loading && (
        <form className="portal-form" onSubmit={saveProfile}>
          <label className="form-field">Full name<input name="fullName" value={form.fullName} onChange={updateForm} readOnly={role === 'doctor'} required minLength={2} maxLength={120} /></label>
          {role === 'patient' && (
            <>
              <label className="form-field">Mobile number<input name="mobile" type="tel" value={form.mobile} readOnly /></label>
              <label className="form-field">Date of birth<input name="dateOfBirth" type="date" value={form.dateOfBirth} onChange={updateForm} required max={MAX_PATIENT_DOB} /></label>
              <label className="form-field">Gender<select name="gender" value={form.gender} onChange={updateForm}><option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option><option>Other</option></select></label>
              <FeatureNotice variant="info">Mobile number changes require a separate verified identity flow and cannot be changed here.</FeatureNotice>
            </>
          )}
          {role === 'doctor' && user?.approvalStatus === 'approved' && (
            <>
              <label className="form-field">Consultation fee<input name="consultationFee" type="number" min="0" step="0.01" value={form.consultationFee} onChange={updateForm} required /></label>
              <label className="form-field">About<textarea name="about" maxLength={2000} value={form.about} onChange={updateForm} /></label>
              <label className="form-field">Clinic address<textarea name="clinicAddress" maxLength={500} value={form.clinicAddress} onChange={updateForm} /></label>
            </>
          )}
          {role === 'receptionist' && (
            <>
              <label className="form-field">Department<select name="department" value={departments.find(item => item._id === form.department || item.id === form.department || item.name === form.department)?.id || departments.find(item => item._id === form.department || item.id === form.department || item.name === form.department)?.name || ''} onChange={updateForm}><option value="">Select department</option>{departments.map(item => <option key={item.id || item._id || item.name} value={item.id || item._id || item.name}>{item.name}</option>)}</select>{departmentError && <small className="error">{departmentError}</small>}</label>
              <label className="form-field">Shift timing<select name="shiftTiming" value={form.shiftTiming} onChange={updateForm}><option>Morning</option><option>Afternoon</option><option>Night</option><option>Rotating</option></select></label>
            </>
          )}
          {(role === 'patient' || role === 'receptionist' || user?.approvalStatus === 'approved') && (
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
          )}
        </form>
      )}
    </div>
  );
}

function OverviewSection({ role, user, onNavigate, isPending, dashboard, dashboardLoading, dashboardError }) {
  const config = DASHBOARDS[role];
  const metrics = role === 'patient'
    ? [
      ['Upcoming appointments', dashboard?.summary?.upcomingAppointments],
      ['Completed visits', dashboard?.summary?.completedAppointments],
      ['Unread notifications', dashboard?.summary?.unreadNotifications],
    ]
    : [
      ['Total appointments', dashboard?.summary?.totalAppointments],
      ['Today’s appointments', dashboard?.summary?.todayAppointments],
      ['Patients', dashboard?.summary?.patients],
    ];

  return (
    <div className="portal-section-content">
      <PageIntro
        eyebrow={role === 'patient' ? 'Your care' : 'Clinic workspace'}
        title={`Welcome${user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}`}
        description={config.description}
      />
      {isPending && (
        <FeatureNotice variant="info">
          Your account is awaiting administrative approval. Profile and account settings are available. Hospital operations remain restricted until your account is approved.
        </FeatureNotice>
      )}
      {dashboardLoading && <p role="status">Loading dashboard data…</p>}
      {dashboardError && <FeatureNotice variant="warning">{dashboardError}</FeatureNotice>}
      {!isPending && !dashboardError && dashboard && (
        <div className="portal-metric-grid">
          {metrics.map(([label, value]) => <MetricCard key={label} label={label} value={value} />)}
        </div>
      )}
      {!isPending && dashboard?.upcomingAppointments?.length > 0 && (
        <div className="portal-quick-actions">
          <h2>Upcoming appointments</h2>
          <div className="portal-action-grid">
            {dashboard.upcomingAppointments.slice(0, 3).map(appointment => {
              const contact = role === 'patient' ? appointment.doctorId : appointment.patientId;
              return (
                <article className="portal-action-card" key={appointment._id}>
                  <CalendarDays aria-hidden="true" />
                  <span>
                    <strong>{contact?.fullName || 'Appointment'}</strong>
                    <small>{formatAppointmentDate(appointment.appointmentDate)} · {appointment.startTime} · {appointment.status}</small>
                  </span>
                </article>
              );
            })}
          </div>
        </div>
      )}
      <div className="portal-quick-actions">
        <h2>Quick access</h2>
        {isPending ? (
          <div className="portal-action-grid">
            <button className="portal-action-card" type="button" onClick={() => onNavigate('profile')} disabled={false}><UserRound /><span><strong>My profile</strong><small>View your registered details</small></span></button>
          </div>
        ) : role === 'patient' ? (
          <div className="portal-action-grid">
            <Link className="portal-action-card" to="/doctors"><Search /><span><strong>Browse doctors</strong><small>Explore the directory preview</small></span><ChevronRight /></Link>
            <Link className="portal-action-card" to="/appointments"><CalendarDays /><span><strong>My appointments</strong><small>View and manage your appointments</small></span><ChevronRight /></Link>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('records')}><FileText /><span><strong>Medical records</strong><small>Review your records and prescriptions</small></span><ChevronRight /></button>
          </div>
        ) : role === 'doctor' ? (
          <div className="portal-action-grid">
            <button className="portal-action-card" type="button" onClick={() => onNavigate('appointments')}><CalendarDays /><span><strong>Appointment management</strong><small>Review requests and update status</small></span><ChevronRight /></button>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('schedule')}><ClipboardList /><span><strong>Manage schedule</strong><small>Update your published availability</small></span><ChevronRight /></button>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('patients')}><Users /><span><strong>Patient list</strong><small>Search patients assigned to you</small></span><ChevronRight /></button>
          </div>
        ) : (
          <div className="portal-action-grid">
            <button className="portal-action-card" type="button" onClick={() => onNavigate('registration')}><UserRound /><span><strong>Register a patient</strong><small>Patient identity must be verified by OTP</small></span><ChevronRight /></button>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('appointments')}><CalendarDays /><span><strong>Appointments</strong><small>Coordinate appointments in your clinic</small></span><ChevronRight /></button>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('doctors')}><Stethoscope /><span><strong>Doctor directory</strong><small>Browse active approved doctors</small></span><ChevronRight /></button>
          </div>
        )}
      </div>
    </div>
  );
}

function LockedSection({ section }) {
  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Restricted" title={section.label} description={section.reason} />
      <div className="portal-locked-state">
        <Lock size={48} aria-hidden="true" />
        <h3>Feature locked</h3>
        <p>{section.reason}</p>
        <p className="portal-locked-hint">This section will become available after the Admin team approves your account.</p>
      </div>
    </div>
  );
}

function UnavailableSection({ title, description, icon: Icon = Activity, children }) {
  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Workspace" title={title} description={description} />
      <FeatureNotice variant="warning">This workflow is not connected. No records are being loaded or saved by this page.</FeatureNotice>
      {children || (
        <EmptyState
          icon={Icon}
          title={`${title} data is not available`}
          description="The Express backend currently has no endpoint for this feature. A backend API and authorization rules are required before real data can be displayed or changed."
        />
      )}
    </div>
  );
}

function PatientRegistrationForm() {
  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Patient management" title="Register a patient" description="Patient accounts must be created by the patient and verified against their own mobile number." />
      <FeatureNotice variant="info">The existing patient signup workflow verifies the patient's mobile number with MSG91 before creating an account. This receptionist workspace does not collect or submit patient identity data.</FeatureNotice>
      <Link className="btn btn-outline" to="/signup">Open patient signup</Link>
    </div>
  );
}

function ScheduleSection() {
  const [availability, setAvailability] = useState([]);
  const [consultationFee, setConsultationFee] = useState('');
  const [hasPublicProfile, setHasPublicProfile] = useState(false);
  const [dayOfWeek, setDayOfWeek] = useState('Monday');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [editingIndex, setEditingIndex] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getMyDoctorProfile(controller.signal)
      .then(profile => {
        setAvailability(profile?.availability || []);
        setHasPublicProfile(profile?.hasPublicProfile === true);
        if (profile?.consultationFee != null) {
          setConsultationFee(String(profile.consultationFee));
        }
      })
      .catch(apiError => {
        if (apiError.name === 'CanceledError') return;
        setError(apiError.message || 'Availability could not be loaded.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const saveAvailability = async nextAvailability => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = { availability: nextAvailability };
      if (!hasPublicProfile) {
        payload.consultationFee = Number(consultationFee);
      }
      const profile = await updateMyDoctorProfile(payload);
      setAvailability(profile.availability || []);
      setHasPublicProfile(profile.hasPublicProfile === true);
      setEditingIndex(null);
      setNotice('Availability saved.');
    } catch (apiError) {
      setError(apiError.message || 'Availability could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const addAvailability = event => {
    event.preventDefault();
    const updatedRange = { dayOfWeek, startTime, endTime };
    const nextAvailability = (editingIndex === null
      ? [...availability, updatedRange]
      : availability.map((range, index) => index === editingIndex ? updatedRange : range))
      .sort((left, right) => left.dayOfWeek.localeCompare(right.dayOfWeek) || left.startTime.localeCompare(right.startTime));
    saveAvailability(nextAvailability);
  };

  const removeAvailability = index => {
    if (editingIndex === index) setEditingIndex(null);
    else if (editingIndex !== null && editingIndex > index) setEditingIndex(current => current - 1);
    saveAvailability(availability.filter((_, itemIndex) => itemIndex !== index));
  };

  const editAvailability = index => {
    const range = availability[index];
    setEditingIndex(index);
    setDayOfWeek(range.dayOfWeek);
    setStartTime(range.startTime);
    setEndTime(range.endTime);
    setError('');
    setNotice('');
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setDayOfWeek('Monday');
    setStartTime('09:00');
    setEndTime('17:00');
  };

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Doctor workspace" title="Schedule management" description="Manage the weekly availability patients can use when requesting appointments." />
      {loading && <p role="status">Loading availability…</p>}
      {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
      {notice && <FeatureNotice variant="info">{notice}</FeatureNotice>}
      {!loading && !hasPublicProfile && (
        <FeatureNotice variant="info">
          Your public profile has not been created yet. Add a consultation fee below to publish your first availability slot and appear in the doctor directory.
        </FeatureNotice>
      )}
      {!loading && (
        <>
          {availability.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No availability published" description="Add one or more weekly time ranges to accept appointment requests." />
          ) : (
            <div className="schedule-grid">
              {availability.map((slot, index) => (
                <div className="schedule-day" key={`${slot.dayOfWeek}-${slot.startTime}-${index}`}>
                  <strong>{slot.dayOfWeek}</strong>
                  <span>{slot.startTime}–{slot.endTime}</span>
                  <button className="btn btn-outline" type="button" disabled={saving} onClick={() => editAvailability(index)}>Edit</button>
                  <button className="btn btn-outline" type="button" disabled={saving} onClick={() => removeAvailability(index)}>Remove</button>
                </div>
              ))}
            </div>
          )}
          <form className="portal-form" onSubmit={addAvailability}>
            {!hasPublicProfile && (
              <label className="form-field">Consultation fee (required to publish your profile)
                <input type="number" min="0" step="0.01" value={consultationFee} onChange={event => setConsultationFee(event.target.value)} required />
              </label>
            )}
            <label className="form-field">Day
              <select value={dayOfWeek} onChange={event => setDayOfWeek(event.target.value)}>
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => <option key={day}>{day}</option>)}
              </select>
            </label>
            <label className="form-field">Start time<input type="time" step="1800" value={startTime} onChange={event => setStartTime(event.target.value)} required /></label>
            <label className="form-field">End time<input type="time" step="1800" value={endTime} onChange={event => setEndTime(event.target.value)} required /></label>
            <div className="portal-form-actions">
              <button className="btn btn-primary" type="submit" disabled={saving || startTime >= endTime || (!hasPublicProfile && consultationFee === '')}>{saving ? 'Saving…' : editingIndex === null ? 'Add availability' : 'Update availability'}</button>
              {editingIndex !== null && <button className="btn btn-outline" type="button" disabled={saving} onClick={cancelEdit}>Cancel edit</button>}
            </div>
          </form>
        </>
      )}
    </div>
  );
}

const RECORD_TYPES = ['consultation', 'diagnosis', 'prescription', 'lab_report', 'discharge_summary'];
const ROUTE_OPTIONS = ['oral', 'intravenous', 'intramuscular', 'topical', 'sublingual', 'inhaled', 'other'];

function MedicalRecordModal({ appointment, onClose, onSaved }) {
  const patientId = appointment.patientId?._id || appointment.patientId;
  const patientName = appointment.patientId?.fullName || 'Patient';

  const emptyForm = {
    recordType: 'consultation',
    title: '',
    description: '',
    diagnosis: '',
    treatmentNotes: '',
  };

  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const updateForm = event => {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
  };

  const handleSubmit = async event => {
    event.preventDefault();
    if (!form.title.trim()) { setError('Title is required.'); return; }
    setSaving(true);
    setError('');
    try {
      const payload = {
        patientId,
        appointmentId: appointment._id,
        recordType: form.recordType,
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        diagnosis: form.diagnosis.trim() || undefined,
        treatmentNotes: form.treatmentNotes.trim() || undefined,
      };
      const result = await createMedicalRecord(payload);
      onSaved(result.record);
    } catch (apiError) {
      setError(apiError.message || 'Medical record could not be saved.');
      setSaving(false);
    }
  };

  return (
    <div className="portal-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-title-record">
      <div className="portal-modal">
        <div className="portal-modal-header">
          <h2 id="modal-title-record"><FileText size={18} aria-hidden="true" /> Add medical record</h2>
          <button className="btn btn-outline" type="button" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <p className="portal-modal-patient">Patient: <strong>{patientName}</strong> · Appointment: {formatAppointmentDate(appointment.appointmentDate)} {appointment.startTime}</p>
        {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
        <form className="portal-form portal-modal-form" onSubmit={handleSubmit}>
          <label className="form-field">Record type
            <select name="recordType" value={form.recordType} onChange={updateForm} required>
              {RECORD_TYPES.map(type => <option key={type} value={type}>{type.replace('_', ' ')}</option>)}
            </select>
          </label>
          <label className="form-field">Title <span aria-hidden="true">*</span>
            <input name="title" value={form.title} onChange={updateForm} required maxLength={200} placeholder="e.g. Initial consultation" />
          </label>
          <label className="form-field">Symptoms / Examination notes
            <textarea name="description" value={form.description} onChange={updateForm} maxLength={2000} rows={3} placeholder="Observed symptoms and examination findings" />
          </label>
          <label className="form-field">Diagnosis
            <textarea name="diagnosis" value={form.diagnosis} onChange={updateForm} maxLength={1000} rows={2} placeholder="Clinical diagnosis" />
          </label>
          <label className="form-field">Treatment plan &amp; follow-up instructions
            <textarea name="treatmentNotes" value={form.treatmentNotes} onChange={updateForm} maxLength={3000} rows={3} placeholder="Treatment plan, medications recommended, follow-up date" />
          </label>
          <div className="portal-form-actions">
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save record'}</button>
            <button className="btn btn-outline" type="button" onClick={onClose} disabled={saving}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function emptyMedication() {
  return { name: '', dosage: '', frequency: '', duration: '', route: 'oral', instructions: '' };
}

function PrescriptionModal({ appointment, onClose, onSaved }) {
  const patientId = appointment.patientId?._id || appointment.patientId;
  const patientName = appointment.patientId?.fullName || 'Patient';

  const [medications, setMedications] = useState([emptyMedication()]);
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [prescriptionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const updateMedication = (index, field, value) => {
    setMedications(current => current.map((med, i) => i === index ? { ...med, [field]: value } : med));
  };

  const addMedication = () => setMedications(current => [...current, emptyMedication()]);
  const removeMedication = index => {
    if (medications.length === 1) return;
    setMedications(current => current.filter((_, i) => i !== index));
  };

  const handleSubmit = async event => {
    event.preventDefault();
    const filled = medications.filter(med => med.name.trim() && med.dosage.trim() && med.frequency.trim() && med.duration.trim());
    if (filled.length === 0) { setError('At least one complete medicine entry is required.'); return; }
    for (const med of filled) {
      if (!med.name.trim()) { setError('Medicine name is required for all entries.'); return; }
      if (!med.dosage.trim()) { setError('Dosage is required for all entries.'); return; }
      if (!med.frequency.trim()) { setError('Frequency is required for all entries.'); return; }
      if (!med.duration.trim()) { setError('Duration is required for all entries.'); return; }
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        patientId,
        appointmentId: appointment._id,
        medications: filled.map(med => ({
          name: med.name.trim(),
          dosage: med.dosage.trim(),
          frequency: med.frequency.trim(),
          duration: med.duration.trim(),
          instructions: med.instructions.trim() || undefined,
        })),
        diagnosis: diagnosis.trim() || undefined,
        notes: notes.trim() || undefined,
      };
      const result = await createPrescription(payload);
      onSaved(result.prescription);
    } catch (apiError) {
      setError(apiError.message || 'Prescription could not be saved.');
      setSaving(false);
    }
  };

  return (
    <div className="portal-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-title-prescription">
      <div className="portal-modal portal-modal--wide">
        <div className="portal-modal-header">
          <h2 id="modal-title-prescription"><ClipboardList size={18} aria-hidden="true" /> Create prescription</h2>
          <button className="btn btn-outline" type="button" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <p className="portal-modal-patient">Patient: <strong>{patientName}</strong> · Appointment: {formatAppointmentDate(appointment.appointmentDate)} {appointment.startTime} · Date: {prescriptionDate}</p>
        {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
        <form className="portal-form portal-modal-form" onSubmit={handleSubmit}>
          <label className="form-field">Diagnosis (optional)
            <input value={diagnosis} onChange={event => setDiagnosis(event.target.value)} maxLength={1000} placeholder="Diagnosis for this prescription" />
          </label>
          <fieldset className="portal-medications-fieldset">
            <legend>Medicines <span aria-hidden="true">*</span></legend>
            {medications.map((med, index) => (
              <div className="portal-medication-entry" key={index}>
                <div className="portal-medication-header">
                  <span>Medicine {index + 1}</span>
                  {medications.length > 1 && (
                    <button className="btn btn-outline" type="button" onClick={() => removeMedication(index)} aria-label={`Remove medicine ${index + 1}`}><X size={14} /> Remove</button>
                  )}
                </div>
                <div className="portal-medication-grid">
                  <label className="form-field">Medicine name <span aria-hidden="true">*</span>
                    <input value={med.name} onChange={e => updateMedication(index, 'name', e.target.value)} required maxLength={200} placeholder="e.g. Amoxicillin 500mg" />
                  </label>
                  <label className="form-field">Dosage <span aria-hidden="true">*</span>
                    <input value={med.dosage} onChange={e => updateMedication(index, 'dosage', e.target.value)} required maxLength={200} placeholder="e.g. 500mg" />
                  </label>
                  <label className="form-field">Frequency <span aria-hidden="true">*</span>
                    <input value={med.frequency} onChange={e => updateMedication(index, 'frequency', e.target.value)} required maxLength={200} placeholder="e.g. Twice daily" />
                  </label>
                  <label className="form-field">Duration <span aria-hidden="true">*</span>
                    <input value={med.duration} onChange={e => updateMedication(index, 'duration', e.target.value)} required maxLength={100} placeholder="e.g. 7 days" />
                  </label>
                  <label className="form-field">Route of administration
                    <select value={med.route} onChange={e => updateMedication(index, 'route', e.target.value)}>
                      {ROUTE_OPTIONS.map(route => <option key={route} value={route}>{route}</option>)}
                    </select>
                  </label>
                  <label className="form-field">Instructions
                    <input value={med.instructions} onChange={e => updateMedication(index, 'instructions', e.target.value)} maxLength={1000} placeholder="e.g. Take after meals" />
                  </label>
                </div>
              </div>
            ))}
            <button className="btn btn-outline" type="button" onClick={addMedication}><Plus size={14} /> Add another medicine</button>
          </fieldset>
          <label className="form-field">Additional notes
            <textarea value={notes} onChange={event => setNotes(event.target.value)} maxLength={2000} rows={2} placeholder="Pharmacist or patient instructions" />
          </label>
          <div className="portal-form-actions">
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save prescription'}</button>
            <button className="btn btn-outline" type="button" onClick={onClose} disabled={saving}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AppointmentDetailPanel({ appointment, onBack, onRecordSaved, onPrescriptionSaved }) {
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [showPrescriptionForm, setShowPrescriptionForm] = useState(false);
  const [savedRecords, setSavedRecords] = useState([]);
  const [savedPrescriptions, setSavedPrescriptions] = useState([]);

  const patient = appointment.patientId;
  const doctor = appointment.doctorId;
  const isActionable = ['confirmed', 'completed'].includes(appointment.status);

  const handleRecordSaved = record => {
    setShowRecordForm(false);
    setSavedRecords(current => [record, ...current]);
    onRecordSaved(record);
  };

  const handlePrescriptionSaved = prescription => {
    setShowPrescriptionForm(false);
    setSavedPrescriptions(current => [prescription, ...current]);
    onPrescriptionSaved(prescription);
  };

  return (
    <div className="portal-section-content">
      <div className="portal-detail-header">
        <button className="btn btn-outline" type="button" onClick={onBack}><ChevronLeft size={16} /> Back to appointments</button>
      </div>
      <PageIntro eyebrow="Appointment details" title={`${patient?.fullName || 'Patient'}`} description={`${formatAppointmentDate(appointment.appointmentDate)} · ${appointment.startTime}–${appointment.endTime} · ${appointment.type}`} />

      <div className="portal-detail-grid">
        <section className="portal-detail-card">
          <h3>Patient information</h3>
          <dl className="portal-detail-list">
            <dt>Name</dt><dd>{patient?.fullName || '—'}</dd>
            <dt>Email</dt><dd>{patient?.email || '—'}</dd>
            <dt>Mobile</dt><dd>{patient?.mobile || '—'}</dd>
          </dl>
        </section>
        <section className="portal-detail-card">
          <h3>Appointment</h3>
          <dl className="portal-detail-list">
            <dt>Date</dt><dd>{formatAppointmentDate(appointment.appointmentDate)}</dd>
            <dt>Time</dt><dd>{appointment.startTime} – {appointment.endTime}</dd>
            <dt>Type</dt><dd>{appointment.type}</dd>
            <dt>Status</dt><dd>{appointment.status}</dd>
            <dt>Doctor</dt><dd>{doctor?.fullName || '—'}</dd>
            {appointment.reason && <><dt>Reason</dt><dd>{appointment.reason}</dd></>}
            {appointment.notes && <><dt>Notes</dt><dd>{appointment.notes}</dd></>}
          </dl>
        </section>
      </div>

      {!isActionable && (
        <FeatureNotice variant="info">
          Clinical records and prescriptions can only be added to <strong>confirmed</strong> or <strong>completed</strong> appointments.
        </FeatureNotice>
      )}

      {isActionable && (
        <div className="portal-clinical-actions">
          <h3>Clinical actions</h3>
          <div className="portal-form-actions">
            <button className="btn btn-primary" type="button" onClick={() => { setShowRecordForm(true); setShowPrescriptionForm(false); }}>
              <FileText size={16} /> Add medical record
            </button>
            <button className="btn btn-outline" type="button" onClick={() => { setShowPrescriptionForm(true); setShowRecordForm(false); }}>
              <ClipboardList size={16} /> Create prescription
            </button>
          </div>
        </div>
      )}

      {savedRecords.length > 0 && (
        <div className="portal-saved-items">
          <h3>Records added this session</h3>
          {savedRecords.map(record => (
            <article className="portal-action-card" key={record._id}>
              <FileText aria-hidden="true" />
              <span><strong>{record.title}</strong><small>{record.recordType} · {formatAppointmentDate(record.createdAt)}</small>{record.diagnosis && <small>{record.diagnosis}</small>}</span>
            </article>
          ))}
        </div>
      )}
      {savedPrescriptions.length > 0 && (
        <div className="portal-saved-items">
          <h3>Prescriptions added this session</h3>
          {savedPrescriptions.map(prescription => (
            <article className="portal-action-card" key={prescription._id}>
              <ClipboardList aria-hidden="true" />
              <span><strong>{prescription.diagnosis || 'Prescription'}</strong><small>{prescription.medications.map(m => m.name).join(', ')}</small></span>
            </article>
          ))}
        </div>
      )}

      {showRecordForm && (
        <MedicalRecordModal
          appointment={appointment}
          onClose={() => setShowRecordForm(false)}
          onSaved={handleRecordSaved}
        />
      )}
      {showPrescriptionForm && (
        <PrescriptionModal
          appointment={appointment}
          onClose={() => setShowPrescriptionForm(false)}
          onSaved={handlePrescriptionSaved}
        />
      )}
    </div>
  );
}

function AppointmentWorkspace({ role }) {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    listAppointments({ page: 1, limit: 50 })
      .then(result => setAppointments(result.appointments || []))
      .catch(apiError => setError(apiError.message || 'Appointments could not be loaded.'))
      .finally(() => setLoading(false));
  }, []);

  const changeStatus = async (appointment, status) => {
    setUpdatingId(appointment._id);
    setError('');
    try {
      const result = await updateAppointmentStatus(appointment._id, status);
      setAppointments(current => current.map(item => item._id === appointment._id
        ? { ...result.appointment, patientId: item.patientId, doctorId: item.doctorId }
        : item));
    } catch (apiError) {
      setError(apiError.message || 'Appointment status could not be updated.');
    } finally {
      setUpdatingId('');
    }
  };

  const openDetail = async appointment => {
    setLoadingDetail(true);
    setError('');
    try {
      const result = await getAppointmentDetails(appointment._id);
      setSelectedAppointment(result.appointment);
    } catch (apiError) {
      setError(apiError.message || 'Appointment details could not be loaded.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleBack = () => setSelectedAppointment(null);

  const handleRecordSaved = () => {};
  const handlePrescriptionSaved = () => {};

  if (selectedAppointment) {
    return (
      <AppointmentDetailPanel
        appointment={selectedAppointment}
        onBack={handleBack}
        onRecordSaved={handleRecordSaved}
        onPrescriptionSaved={handlePrescriptionSaved}
      />
    );
  }

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Workspace" title="Appointment management" description={role === 'doctor'
        ? 'Review your appointment requests and update their status.'
        : 'Review and coordinate appointments for your clinic.'} />
      {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
      {loadingDetail && <p role="status">Loading appointment details…</p>}
      {loading ? <p role="status">Loading appointments…</p> : appointments.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No appointments found" description="Appointments will appear here when patients request a visit." />
      ) : (
        <div className="portal-action-grid">
          {appointments.map(appointment => {
            const patient = appointment.patientId;
            const doctor = appointment.doctorId;
            return (
              <article className="portal-action-card" key={appointment._id}>
                <CalendarDays aria-hidden="true" />
                <span>
                  <strong>{patient?.fullName || 'Patient'}{role === 'receptionist' && doctor?.fullName ? ` · ${doctor.fullName}` : ''}</strong>
                  <small>{formatAppointmentDate(appointment.appointmentDate)} · {appointment.startTime}–{appointment.endTime} · {appointment.status}</small>
                  {role === 'doctor' && patient?.mobile && <small>{patient.mobile}</small>}
                </span>
                {appointment.status === 'pending' && (
                  <>
                    <button type="button" className="btn btn-outline" disabled={updatingId === appointment._id} onClick={() => changeStatus(appointment, 'confirmed')}>Confirm</button>
                    <button type="button" className="btn btn-outline" disabled={updatingId === appointment._id} onClick={() => changeStatus(appointment, 'rejected')}>Reject</button>
                  </>
                )}
                {role === 'doctor' && appointment.status === 'confirmed' && (
                  <button type="button" className="btn btn-outline" disabled={updatingId === appointment._id} onClick={() => changeStatus(appointment, 'completed')}>Complete</button>
                )}
                {role === 'doctor' && (
                  <button type="button" className="btn btn-outline" disabled={loadingDetail} onClick={() => openDetail(appointment)}>
                    <ChevronRight size={16} /> View
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PatientListSection({ role }) {
  const [search, setSearch] = useState('');
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const searchPatients = async event => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await listPatients({ search: search.trim(), page: 1, limit: 50 });
      setPatients(result.patients || []);
    } catch (apiError) {
      setError(apiError.message || 'Patients could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Patient management" title={role === 'doctor' ? 'Patient list' : 'Patient management'} description="Search patient profiles connected to your doctor or clinic appointments." />
      <form className="directory-search-form" onSubmit={searchPatients}>
        <label className="form-field">Search patient records
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} maxLength={100} placeholder="Name, email, or mobile" />
        </label>
        <button className="btn btn-outline" type="submit" disabled={loading}><Search size={16} /> Search</button>
      </form>
      {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
      {loading ? <p role="status">Searching patients…</p> : patients.length === 0 ? (
        <EmptyState icon={Users} title="No patients to show" description="Search results include only patients with an appointment in your authorized clinic or practice." />
      ) : (
        <div className="portal-metric-grid">
          {patients.map(patient => (
            <article className="portal-metric-card" key={patient._id}>
              <h3>{patient.fullName}</h3>
              <p>{patient.mobile}</p>
              <p>{patient.email}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function RecordsSection() {
  const [records, setRecords] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([listMedicalRecords(), listPrescriptions()])
      .then(([recordResult, prescriptionResult]) => {
        if (!active) return;
        setRecords(recordResult.records || []);
        setPrescriptions(prescriptionResult.prescriptions || []);
      })
      .catch(apiError => {
        if (active) setError(apiError.message || 'Medical information could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Your care" title="Medical records" description="Review clinical records and prescriptions shared by your care team." />
      {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
      {loading ? <p role="status">Loading medical information…</p> : (
        <>
          <h2>Records</h2>
          {records.length === 0 ? <EmptyState icon={FileText} title="No medical records yet" description="New records will appear here when your care team adds them." /> : (
            <div className="portal-action-grid">
              {records.map(record => (
                <article className="portal-action-card" key={record._id}>
                  <FileText aria-hidden="true" />
                  <span><strong>{record.title}</strong><small>{record.recordType} · {record.doctorId?.fullName || 'Care team'} · {formatAppointmentDate(record.createdAt)}</small>{record.diagnosis && <small>{record.diagnosis}</small>}</span>
                </article>
              ))}
            </div>
          )}
          <h2>Prescriptions</h2>
          {prescriptions.length === 0 ? <EmptyState icon={ClipboardList} title="No prescriptions yet" description="Prescriptions from your care team will appear here." /> : (
            <div className="portal-action-grid">
              {prescriptions.map(prescription => (
                <article className="portal-action-card portal-action-card--stacked" key={prescription._id}>
                  <ClipboardList aria-hidden="true" />
                  <span>
                    <strong>{prescription.diagnosis || 'Prescription'}</strong>
                    <small>{prescription.doctorId?.fullName || 'Care team'} · {formatAppointmentDate(prescription.createdAt)}</small>
                    <ul className="portal-medication-list">
                      {prescription.medications.map((medication, idx) => (
                        <li key={idx}>
                          <strong>{medication.name}</strong> — {medication.dosage}, {medication.frequency}, {medication.duration}
                          {medication.instructions && <span> · {medication.instructions}</span>}
                        </li>
                      ))}
                    </ul>
                    {prescription.notes && <small>{prescription.notes}</small>}
                  </span>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function NotificationsSection() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');

  useEffect(() => {
    listNotifications()
      .then(result => setNotifications(result.notifications || []))
      .catch(apiError => setError(apiError.message || 'Notifications could not be loaded.'))
      .finally(() => setLoading(false));
  }, []);

  const markRead = async notification => {
    setUpdatingId(notification._id);
    setError('');
    try {
      const result = await markNotificationRead(notification._id);
      setNotifications(current => current.map(item => item._id === notification._id ? result.notification : item));
    } catch (apiError) {
      setError(apiError.message || 'The notification could not be updated.');
    } finally {
      setUpdatingId('');
    }
  };

  const removeNotification = async notification => {
    setUpdatingId(notification._id);
    setError('');
    try {
      await deleteNotification(notification._id);
      setNotifications(current => current.filter(item => item._id !== notification._id));
    } catch (apiError) {
      setError(apiError.message || 'The notification could not be deleted.');
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Your account" title="Notifications" description="Review appointment updates and other account notifications." />
      {error && <FeatureNotice variant="warning">{error}</FeatureNotice>}
      {loading ? <p role="status">Loading notifications…</p> : notifications.length === 0 ? (
        <EmptyState icon={Bell} title="You’re all caught up" description="New notifications will appear here." />
      ) : (
        <div className="portal-action-grid">
          {notifications.map(notification => (
            <article className="portal-action-card" key={notification._id}>
              <Bell aria-hidden="true" />
              <span><strong>{notification.title}</strong><small>{notification.message}</small><small>{formatAppointmentDate(notification.createdAt)} · {notification.isRead ? 'Read' : 'Unread'}</small></span>
              {!notification.isRead && <button className="btn btn-outline" type="button" disabled={updatingId === notification._id} onClick={() => markRead(notification)}>Mark read</button>}
              <button className="btn btn-outline" type="button" disabled={updatingId === notification._id} aria-label={`Delete ${notification.title}`} onClick={() => removeNotification(notification)}><Trash2 size={16} /> Delete</button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function renderSection(role, section, user, onNavigate, isPending, dashboard, dashboardLoading, dashboardError) {
  if (section === 'overview') return <OverviewSection role={role} user={user} onNavigate={onNavigate} isPending={isPending} dashboard={dashboard} dashboardLoading={dashboardLoading} dashboardError={dashboardError} />;
  if (section === 'profile') return <ProfileSection role={role} user={user} />;

  // Pending staff: locked sections show restricted state
  if (isPending) {
    const locked = PENDING_LOCKED_SECTIONS[role]?.find(item => item.id === section);
    if (locked) return <LockedSection section={locked} />;
    return <UnavailableSection title="Workspace" description="This section is not available while your account is pending approval." />;
  }

  if (role === 'patient' && section === 'records') {
    return <RecordsSection />;
  }
  if (role === 'patient' && section === 'notifications') {
    return <NotificationsSection />;
  }
  if ((role === 'doctor' || role === 'receptionist') && section === 'appointments') {
    return <AppointmentWorkspace role={role} />;
  }
  if ((role === 'doctor' || role === 'receptionist') && section === 'patients') {
    return <PatientListSection role={role} />;
  }
  if (role === 'doctor' && section === 'schedule') return <ScheduleSection />;
  if (role === 'receptionist' && section === 'registration') return <PatientRegistrationForm />;
  if (role === 'receptionist' && section === 'doctors') {
    return (
      <div className="portal-section-content">
        <PageIntro eyebrow="Clinic workspace" title="Doctor directory" description="Browse active approved doctors and their published profiles." />
        <Link className="btn btn-outline" to="/doctors">Open doctor directory</Link>
      </div>
    );
  }
  return <UnavailableSection title="Workspace" description="This section is not available." />;
}

function RoleDashboardContent({ role }) {
  const config = DASHBOARDS[role];
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSection = searchParams.get('section');
  const section = config.sections.some(item => item.id === requestedSection) ? requestedSection : 'overview';
  const [user, setUser] = useState(null);
  const [isPending, setIsPending] = useState(false);
  const [sessionMessage, setSessionMessage] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');

  useEffect(() => {
    let active = true;
    getSession().then(response => {
      if (!active) return;
      setUser(response?.user || null);
      setIsPending(response?.requiresApproval === true || response?.user?.approvalStatus === 'pending');
      setSessionMessage('');
    }).catch(error => {
      if (!active) return;
      setSessionMessage(error.message || 'Session details could not be loaded.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getRoleDashboard(role, controller.signal)
      .then(result => {
        setDashboard(result);
        setDashboardError('');
      })
      .catch(error => {
        if (error.name !== 'CanceledError') setDashboardError(error.message || 'Dashboard data could not be loaded.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setDashboardLoading(false);
      });
    return () => controller.abort();
  }, [role]);

  const navigateSection = id => {
    setSearchParams({ section: id }, { replace: true });
    setMobileMenuOpen(false);
  };

  return (
    <main className="portal-page">
      <div className="container">
        <header className="portal-header">
          <div>
            <span className="eyebrow">{role[0].toUpperCase() + role.slice(1)} workspace</span>
            <h1>{config.title}</h1>
          </div>
          <button className="portal-menu-toggle" type="button" aria-controls="dashboard-sidebar" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(value => !value)}>
            {mobileMenuOpen ? 'Close menu' : 'Open dashboard menu'}
          </button>
        </header>
        {sessionMessage && <FeatureNotice variant="warning">{sessionMessage}</FeatureNotice>}
        {isPending && role !== 'patient' && (
          <FeatureNotice variant="info">
            <ShieldCheck size={14} aria-hidden="true" />
            Your account is registered and is awaiting Admin approval. You can access your profile while your hospital operations remain restricted.
          </FeatureNotice>
        )}
        <div className="portal-layout">
          <aside id="dashboard-sidebar" className={`portal-sidebar${mobileMenuOpen ? ' open' : ''}`} aria-label={`${role} dashboard navigation`}>
            <p className="portal-sidebar-label">Workspace</p>
            <nav>
              {config.sections.map(({ id, label, Icon }) => {
                const isLocked = isPending && PENDING_LOCKED_SECTIONS[role]?.some(item => item.id === id);
                return (
                  <button
                    type="button"
                    key={id}
                    className={section === id ? 'portal-nav-item active' : 'portal-nav-item'}
                    aria-current={section === id ? 'page' : undefined}
                    aria-disabled={isLocked}
                    disabled={isLocked}
                    onClick={isLocked ? undefined : () => navigateSection(id)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{label}</span>
                    {isLocked && <Lock size={12} style={{ marginLeft: 6 }} aria-hidden="true" />}
                  </button>
                );
              })}
            </nav>
            <div className="portal-sidebar-footer">
              <span className="portal-avatar">{user?.fullName?.slice(0, 1)?.toUpperCase() || role.slice(0, 1).toUpperCase()}</span>
              <span><strong>{user?.fullName || 'Signed-in user'}</strong><small>{role}{isPending ? ' • Pending approval' : ''}</small></span>
            </div>
          </aside>
          <section className="portal-main-content" aria-live="polite">
            {renderSection(role, section, user, navigateSection, isPending || dashboard?.restricted, dashboard, dashboardLoading, dashboardError)}
          </section>
        </div>
      </div>
    </main>
  );
}

export default function RoleDashboard({ role }) {
  return (
    <ProtectedRoute allowedRole={role}>
      <RoleDashboardContent role={role} />
    </ProtectedRoute>
  );
}
