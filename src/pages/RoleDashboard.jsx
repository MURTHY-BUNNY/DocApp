import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Lock,
  Search,
  ShieldCheck,
  Stethoscope,
  Users,
  UserRound,
} from 'lucide-react';
import ProtectedRoute from '../components/ProtectedRoute';
import { EmptyState, FeatureNotice, PageIntro } from '../components/PortalUI';
import { getSession } from '../services/auth';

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

const DATA_GAPS = {
  patient: 'Patient account services beyond authentication',
  doctor: 'Doctor work-management services',
  receptionist: 'Reception and clinic-management services',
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

function MetricUnavailable({ label }) {
  return (
    <article className="portal-metric-card">
      <span className="portal-metric-value">—</span>
      <h3>{label}</h3>
      <p>Unavailable until a backend data service is added.</p>
    </article>
  );
}

function ProfileSection({ user, role }) {
  const details = [
    ['Full name', user?.fullName],
    ['Email address', user?.email],
    ['Mobile number', user?.mobile],
    ['Account type', role[0].toUpperCase() + role.slice(1)],
    ['Approval status', user?.approvalStatus ? user.approvalStatus[0].toUpperCase() + user.approvalStatus.slice(1) : 'Not provided'],
  ];

  if (role !== 'patient' && user?.registrationNumber) {
    details.splice(4, 0, ['Medical registration number', user.registrationNumber]);
  }
  if (role === 'doctor' && user?.specialization) {
    details.push(['Specialization', user.specialization]);
  }
  if (role === 'doctor' && user?.qualifications) {
    details.push(['Qualifications', user.qualifications]);
  }
  if (role === 'doctor' && user?.experience !== undefined) {
    details.push(['Experience', `${user.experience} years`]);
  }
  if (role !== 'patient' && user?.hospital) {
    details.push(['Hospital / Clinic', user.hospital]);
  }
  if (role === 'receptionist' && user?.employeeId) {
    details.splice(4, 0, ['Employee ID', user.employeeId]);
  }
  if (role === 'receptionist' && user?.department) {
    details.push(['Department', user.department]);
  }
  if (role === 'receptionist' && user?.shiftTiming) {
    details.push(['Shift timing', user.shiftTiming]);
  }

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Account" title="Profile" description="These identity details are returned by the authenticated session endpoint." />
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
      <FeatureNotice variant="warning">
        Profile editing is unavailable because there is no profile update API. These account details are view-only; no changes can be saved here.
      </FeatureNotice>
    </div>
  );
}

function OverviewSection({ role, user, onNavigate, isPending }) {
  const config = DASHBOARDS[role];
  const metricLabels = role === 'patient'
    ? ['Upcoming appointments', 'Completed visits', 'Unread notifications']
    : role === 'doctor'
      ? ['Total appointments', 'Today’s appointments', 'Patients']
      : ['Total appointments', 'Today’s appointments', 'Registered patients'];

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
      {!isPending && (
        <FeatureNotice variant="warning">
          {DATA_GAPS[role]} are not connected to the backend. Dashboard figures and lists cannot be loaded yet.
        </FeatureNotice>
      )}
      <div className="portal-metric-grid">
        {metricLabels.map(label => <MetricUnavailable key={label} label={label} />)}
      </div>
      <div className="portal-quick-actions">
        <h2>Quick access</h2>
        {isPending ? (
          <div className="portal-action-grid">
            <button className="portal-action-card" type="button" onClick={() => onNavigate('profile')} disabled={false}><UserRound /><span><strong>My profile</strong><small>View your registered details</small></span></button>
          </div>
        ) : role === 'patient' ? (
          <div className="portal-action-grid">
            <Link className="portal-action-card" to="/doctors"><Search /><span><strong>Browse doctors</strong><small>Explore the directory preview</small></span><ChevronRight /></Link>
            <Link className="portal-action-card" to="/appointments"><CalendarDays /><span><strong>My appointments</strong><small>Appointment service is not connected</small></span><ChevronRight /></Link>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('records')}><FileText /><span><strong>Medical records</strong><small>Review the records service status</small></span><ChevronRight /></button>
          </div>
        ) : role === 'doctor' ? (
          <div className="portal-action-grid">
            <button className="portal-action-card" type="button" onClick={() => onNavigate('appointments')}><CalendarDays /><span><strong>Appointment management</strong><small>Waiting for appointment APIs</small></span><ChevronRight /></button>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('schedule')}><ClipboardList /><span><strong>Manage schedule</strong><small>Availability service is not connected</small></span><ChevronRight /></button>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('patients')}><Users /><span><strong>Patient list</strong><small>Patient directory API is not connected</small></span><ChevronRight /></button>
          </div>
        ) : (
          <div className="portal-action-grid">
            <button className="portal-action-card" type="button" onClick={() => onNavigate('registration')}><UserRound /><span><strong>Register a patient</strong><small>Patient management API is not connected</small></span><ChevronRight /></button>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('appointments')}><CalendarDays /><span><strong>Appointments</strong><small>Appointment APIs are not connected</small></span><ChevronRight /></button>
            <button className="portal-action-card" type="button" onClick={() => onNavigate('doctors')}><Stethoscope /><span><strong>Doctor directory</strong><small>Open the available directory preview</small></span><ChevronRight /></button>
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
  const [notice, setNotice] = useState('');

  const handleSubmit = event => {
    event.preventDefault();
    setNotice('No patient record was created. Patient registration requires a backend patient-management endpoint.');
  };

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Patient management" title="Register a patient" description="This form preview shows the information a receptionist workflow will need." />
      <FeatureNotice variant="warning">No patient registration endpoint exists. Do not enter real patient information; submissions are not sent or saved.</FeatureNotice>
      <form className="portal-form" onSubmit={handleSubmit}>
        <label className="form-field">Full name<input name="fullName" autoComplete="name" required minLength={2} maxLength={120} /></label>
        <label className="form-field">Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label className="form-field">Mobile number<input name="mobile" type="tel" autoComplete="tel" required pattern="\+?[\d\s().-]{7,20}" /></label>
        <label className="form-field">Date of birth<input name="dateOfBirth" type="date" required max={MAX_PATIENT_DOB} /></label>
        <label className="form-field">Gender
          <select name="gender" required defaultValue="">
            <option value="" disabled>Select an option</option>
            <option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option><option>Other</option>
          </select>
        </label>
        {notice && <p className="portal-form-notice" role="status">{notice}</p>}
        <button className="btn btn-primary" type="submit">Preview registration</button>
      </form>
    </div>
  );
}

function makeWeekDates() {
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
}

const INITIAL_WEEK_DATES = makeWeekDates();

function shiftWeekDates(dates, offset) {
  return dates.map(date => {
    const shifted = new Date(date);
    shifted.setDate(shifted.getDate() + (offset * 7));
    return shifted;
  });
}

function ScheduleSection() {
  const [dates, setDates] = useState(INITIAL_WEEK_DATES);
  const format = date => date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <div className="portal-section-content">
      <PageIntro eyebrow="Doctor workspace" title="Schedule management" description="Review a weekly calendar shell while availability services are being prepared." />
      <FeatureNotice variant="warning">No schedule data is available. The calendar below is intentionally blank; changes cannot be saved without schedule APIs.</FeatureNotice>
      <div className="schedule-toolbar">
        <button className="btn btn-outline" type="button" aria-label="Previous week" onClick={() => setDates(current => shiftWeekDates(current, -1))}><ChevronLeft size={17} /> Previous</button>
        <strong>{format(dates[0])} – {format(dates[6])}</strong>
        <button className="btn btn-outline" type="button" aria-label="Next week" onClick={() => setDates(current => shiftWeekDates(current, 1))}>Next <ChevronRight size={17} /></button>
      </div>
      <div className="schedule-grid">
        {dates.map(date => <div className="schedule-day" key={date.toISOString()}><strong>{format(date)}</strong><span>No availability loaded</span></div>)}
      </div>
    </div>
  );
}

function AppointmentWorkspace({ role }) {
  const title = role === 'doctor' ? 'Appointment management' : 'Appointment management';
  return (
    <UnavailableSection
      title={title}
      description={role === 'doctor'
        ? 'Review requests and manage appointment status.'
        : 'Create, reschedule, confirm, and cancel clinic appointments.'}
      icon={CalendarDays}
    />
  );
}

function PatientListSection({ role }) {
  return (
    <UnavailableSection
      title={role === 'doctor' ? 'Patient list' : 'Patient management'}
      description="Search and review patient profiles and their appointment history."
      icon={Users}
    >
      <div className="directory-search-form disabled-search">
        <label className="form-field">Search patient records
          <input type="search" disabled placeholder="Patient directory API not available" />
        </label>
        <button className="btn btn-outline" type="button" disabled><Search size={16} /> Search</button>
      </div>
      <EmptyState
        icon={Users}
        title="Patient directory is not connected"
        description="A role-protected patient directory and profile API are required before patient records can be searched or viewed."
      />
    </UnavailableSection>
  );
}

function renderSection(role, section, user, onNavigate, isPending) {
  if (section === 'overview') return <OverviewSection role={role} user={user} onNavigate={onNavigate} isPending={isPending} />;
  if (section === 'profile') return <ProfileSection role={role} user={user} />;

  // Pending staff: locked sections show restricted state
  if (isPending) {
    const locked = PENDING_LOCKED_SECTIONS[role]?.find(item => item.id === section);
    if (locked) return <LockedSection section={locked} />;
    return <UnavailableSection title="Workspace" description="This section is not available while your account is pending approval." />;
  }

  if (role === 'patient' && section === 'records') {
    return <UnavailableSection title="Medical records" description="Review medical history, uploaded documents, and prescriptions." icon={FileText} />;
  }
  if (role === 'patient' && section === 'notifications') {
    return <UnavailableSection title="Notifications" description="Review appointment updates and patient notifications." icon={Bell} />;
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
      <UnavailableSection title="Doctor directory" description="Browse and search the clinic’s registered doctors." icon={Stethoscope}>
        <FeatureNotice variant="warning">Only a sample public directory is available. It is not a clinic roster and does not provide live availability.</FeatureNotice>
        <Link className="btn btn-outline" to="/doctors">Open directory preview</Link>
      </UnavailableSection>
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
            Your account is successfully registered and your mobile number is verified. Your account is currently awaiting Admin approval. You can access your profile while your hospital operations remain restricted.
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
            {renderSection(role, section, user, navigateSection, isPending)}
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
