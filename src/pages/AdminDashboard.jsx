import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  changeAdminPassword,
  createAdminResource,
  getAdminAuditLogs,
  getAdminCollection,
  getAdminDashboard,
  getAdminProfile,
  getAdminResource,
  runAdminAction,
  updateAdminProfile,
  updateAdminResource,
} from '../services/admin';
import { adminSignOut } from '../services/auth';
import '../styles/admin.css';

const SECTIONS = [
  ['overview', 'Overview'],
  ['doctors', 'Doctors'],
  ['receptionists', 'Receptionists'],
  ['patients', 'Patients'],
  ['appointments', 'Appointments'],
  ['specializations', 'Specializations'],
  ['departments', 'Departments'],
  ['audit', 'Audit log'],
  ['profile', 'Account'],
];

const STAFF_ACTIONS = {
  doctors: ['approve', 'reject', 'suspend', 'reactivate'],
  receptionists: ['approve', 'reject', 'suspend', 'reactivate'],
};

function displayDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function AdminDashboard() {
  const [section, setSection] = useState('overview');
  const [dashboard, setDashboard] = useState(null);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [filters, setFilters] = useState({
    status: '',
    approvalStatus: '',
    accountStatus: '',
    specializationId: '',
    patientId: '',
    doctorId: '',
    dateFrom: '',
    dateTo: '',
  });
  const [specializations, setSpecializations] = useState([]);
  const [detail, setDetail] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileName, setProfileName] = useState('');
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });
  const [masterForm, setMasterForm] = useState({ name: '', description: '' });
  const [editingMaster, setEditingMaster] = useState(null);
  const [actionReason, setActionReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  const sectionName = useMemo(() => SECTIONS.find(([key]) => key === section)?.[1] || 'Overview', [section]);

  const loadOverview = useCallback(async () => {
    const [response, profileResponse] = await Promise.all([getAdminDashboard(), getAdminProfile()]);
    if (response?.success !== true || !response.dashboard) throw new Error('The Admin dashboard could not be loaded.');
    if (profileResponse?.success === true) setProfile(profileResponse.profile);
    setDashboard(response.dashboard);
  }, []);

  const loadSection = useCallback(async () => {
    if (section === 'overview' || section === 'profile') return;
    const params = { page, limit: 20 };
    if (appliedSearch) params.search = appliedSearch;
    if (filters.status) params.status = filters.status;
    if (filters.approvalStatus) params.approvalStatus = filters.approvalStatus;
    if (filters.accountStatus) params.accountStatus = filters.accountStatus;
    if (filters.specializationId) params.specializationId = filters.specializationId;
    if (filters.patientId) params.patientId = filters.patientId.trim();
    if (filters.doctorId) params.doctorId = filters.doctorId.trim();
    if (filters.dateFrom) params.dateFrom = filters.dateFrom;
    if (filters.dateTo) params.dateTo = filters.dateTo;
    const response = section === 'audit'
      ? await getAdminAuditLogs(params)
      : await getAdminCollection(section, params);
    if (response?.success !== true) throw new Error(`${sectionName} could not be loaded.`);
    const records = response.users || response.appointments || response.logs || response.items || [];
    setItems(records);
    setPagination(response.pagination || { page: 1, totalPages: 1, total: records.length });
  }, [appliedSearch, filters, page, section, sectionName]);

  const refresh = useCallback(async () => {
    setError('');
    try {
      if (section === 'overview') await loadOverview();
      else if (section === 'profile') {
        const response = await getAdminProfile();
        if (response?.success !== true || !response.profile) throw new Error('The Admin profile could not be loaded.');
        setProfile(response.profile);
        setProfileName(response.profile.fullName);
      } else {
        await loadSection();
        if (section === 'doctors' || section === 'specializations') {
          const response = await getAdminCollection('specializations', { isActive: true });
          if (response?.success === true) setSpecializations(response.items || []);
        }
      }
    } catch (requestError) {
      setError(requestError.message || 'The requested Admin data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [loadOverview, loadSection, section]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void refresh();
    });
    return () => { active = false; };
  }, [refresh]);

  function selectSection(next) {
    setSection(next);
    setItems([]);
    setDetail(null);
    setPage(1);
    setSearch('');
    setAppliedSearch('');
    setFilters({ status: '', approvalStatus: '', accountStatus: '', specializationId: '', patientId: '', doctorId: '', dateFrom: '', dateTo: '' });
    setNotice('');
    setError('');
  }

  async function openDetail(record) {
    if (!record?._id) return;
    setLoading(true);
    setError('');
    try {
      const collection = section === 'audit' ? 'audit-logs' : section;
      const response = section === 'audit'
        ? { success: true, record }
        : await getAdminResource(collection, record._id);
      const recordDetail = response.user || response.patient || response.appointment || response.record || null;
      setDetail(response.doctorProfile && recordDetail
        ? { ...recordDetail, doctorProfile: response.doctorProfile }
        : recordDetail);
    } catch (requestError) {
      setError(requestError.message || 'The record details could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  async function performAction(record, action) {
    if (['reject', 'suspend', 'reactivate'].includes(action) && actionReason.trim().length < 3) {
      setError('Enter a reason of at least 3 characters before performing this action.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      await runAdminAction(section, record._id, action, { reason: actionReason.trim() });
      setActionReason('');
      setDetail(null);
      setNotice(`${sectionName.slice(0, -1)} ${action} action completed.`);
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'The requested action could not be completed.');
    } finally {
      setLoading(false);
    }
  }

  async function setPatientStatus(patient) {
    const status = patient.accountStatus === 'suspended' ? 'active' : 'suspended';
    if (actionReason.trim().length < 3) {
      setError('Enter a reason of at least 3 characters before changing patient status.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await runAdminAction('patients', patient._id, 'status', { status, reason: actionReason.trim() });
      setActionReason('');
      setNotice(`Patient account ${status}.`);
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Patient status could not be updated.');
    } finally {
      setLoading(false);
    }
  }

  async function cancelAppointment(appointment) {
    if (actionReason.trim().length < 3) {
      setError('Enter a reason of at least 3 characters before cancelling an appointment.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await runAdminAction('appointments', appointment._id, 'cancel', { reason: actionReason.trim() });
      setActionReason('');
      setNotice('Appointment cancelled.');
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Appointment could not be cancelled.');
    } finally {
      setLoading(false);
    }
  }

  async function assignSpecialization(doctor, specializationId) {
    setLoading(true);
    setError('');
    try {
      await runAdminAction('doctors', doctor._id, 'specialization', { specializationId });
      setNotice('Doctor specialization updated.');
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Doctor specialization could not be updated.');
    } finally {
      setLoading(false);
    }
  }

  async function saveMasterData(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (editingMaster) {
        await updateAdminResource(section, editingMaster._id, masterForm);
        setNotice(`${sectionName.slice(0, -1)} updated.`);
      } else {
        await createAdminResource(section, masterForm);
        setNotice(`${sectionName.slice(0, -1)} created.`);
      }
      setEditingMaster(null);
      setMasterForm({ name: '', description: '' });
      await refresh();
    } catch (requestError) {
      setError(requestError.message || `${sectionName} could not be saved.`);
    } finally {
      setLoading(false);
    }
  }

  async function toggleMasterStatus(item) {
    setLoading(true);
    setError('');
    try {
      await runAdminAction(section, item._id, 'status', { isActive: !item.isActive });
      setNotice(`${sectionName.slice(0, -1)} ${item.isActive ? 'deactivated' : 'activated'}.`);
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Status could not be updated.');
    } finally {
      setLoading(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await updateAdminProfile(profileName);
      setProfile(response.profile);
      setNotice('Profile updated.');
    } catch (requestError) {
      setError(requestError.message || 'Profile could not be updated.');
    } finally {
      setLoading(false);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await changeAdminPassword(passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '' });
      await adminSignOut();
      navigate('/admin/login', {
        replace: true,
        state: { notice: response.message || 'Password changed. Sign in again.' },
      });
    } catch (requestError) {
      setError(requestError.message || 'Password could not be changed.');
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await adminSignOut();
      window.location.assign('/admin/login');
    } catch (requestError) {
      setError(requestError.message || 'Sign out could not be completed.');
      setLoggingOut(false);
    }
  }

  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(search.trim());
  }

  function renderOverview() {
    const summary = dashboard?.summary || {};
    const cards = [
      ['Patients', summary.totalPatients],
      ['Doctors', summary.totalDoctors],
      ['Receptionists', summary.totalReceptionists],
      ['Appointments', summary.totalAppointments],
      ['Pending doctor approvals', summary.pendingDoctorApprovals],
      ['Pending receptionist approvals', summary.pendingReceptionistApprovals],
      ["Today's appointments", summary.todayAppointments],
      ['Completed appointments', summary.completedAppointments],
    ];
    return (
      <>
        <div className="admin-stat-grid">
          {cards.map(([label, count]) => <article className="admin-stat-card" key={label}><span>{label}</span><strong>{count ?? 0}</strong></article>)}
        </div>
        <section className="admin-panel">
          <h2>Operational trends</h2>
          <div className="admin-trends">
            {(dashboard?.analytics?.monthlyOperationalSummary || []).map(month => (
              <article key={month.key}>
                <strong>{month.label}</strong>
                <span>Patients {month.patients}</span><span>Doctors {month.doctors}</span>
                <span>Appointments {month.count}</span><span>Completed {month.completedAppointments}</span>
              </article>
            ))}
          </div>
        </section>
        <div className="admin-two-column">
          <section className="admin-panel"><h2>Appointment status</h2>{(dashboard?.analytics?.appointmentStatusDistribution || []).map(item => <p className="admin-summary-line" key={item.status}><span>{item.status}</span><strong>{item.count}</strong></p>)}</section>
          <section className="admin-panel"><h2>Doctors by specialization</h2>{(dashboard?.analytics?.doctorSpecializationDistribution || []).length === 0 ? <p className="admin-muted">No doctor records yet.</p> : dashboard.analytics.doctorSpecializationDistribution.map(item => <p className="admin-summary-line" key={item.specialization}><span>{item.specialization}</span><strong>{item.count}</strong></p>)}</section>
        </div>
        <section className="admin-panel">
          <h2>Recent registrations</h2>
          <div className="admin-recent-grid">
            {['patients', 'doctors', 'receptionists'].map(group => (
              <div key={group}><h3>{group[0].toUpperCase() + group.slice(1)}</h3>
                {(dashboard?.recentActivity?.[group] || []).map(item => <p key={item._id}><span>{item.fullName}</span><small>{displayDate(item.createdAt)}</small></p>)}
                {!dashboard?.recentActivity?.[group]?.length && <p className="admin-muted">No recent registrations.</p>}
              </div>
            ))}
          </div>
        </section>
        <section className="admin-panel"><h2>Recent appointments</h2>{(dashboard?.recentActivity?.appointments || []).map(item => <p className="admin-summary-line" key={item._id}><span>{item.patientId?.fullName || 'Patient'} with {item.doctorId?.fullName || 'Doctor'} · {displayDate(item.appointmentDate)}</span><strong>{item.status}</strong></p>)}</section>
      </>
    );
  }

  function renderFilters() {
    return (
      <div className="admin-controls">
        <form className="admin-search" onSubmit={applySearch}>
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder={`Search ${sectionName.toLowerCase()}`} aria-label={`Search ${sectionName.toLowerCase()}`} />
          <button className="admin-button primary" type="submit">Search</button>
        </form>
        {section === 'doctors' && <>
          <select aria-label="Filter by approval status" value={filters.approvalStatus} onChange={event => { setPage(1); setFilters(value => ({ ...value, approvalStatus: event.target.value })); }}><option value="">All approval states</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
          <select aria-label="Filter by specialization" value={filters.specializationId} onChange={event => { setPage(1); setFilters(value => ({ ...value, specializationId: event.target.value })); }}><option value="">All specializations</option>{specializations.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select>
        </>}
        {section === 'receptionists' && <select aria-label="Filter by approval status" value={filters.approvalStatus} onChange={event => { setPage(1); setFilters(value => ({ ...value, approvalStatus: event.target.value })); }}><option value="">All approval states</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>}
        {section === 'patients' && <select aria-label="Filter by account status" value={filters.accountStatus} onChange={event => { setPage(1); setFilters(value => ({ ...value, accountStatus: event.target.value })); }}><option value="">All account states</option><option value="active">Active</option><option value="suspended">Suspended</option></select>}
        {section === 'appointments' && <>
          <select aria-label="Filter by appointment status" value={filters.status} onChange={event => { setPage(1); setFilters(value => ({ ...value, status: event.target.value })); }}><option value="">All appointment states</option>{['pending', 'confirmed', 'completed', 'cancelled', 'rejected'].map(status => <option key={status} value={status}>{status}</option>)}</select>
          <input type="date" aria-label="Appointments from date" value={filters.dateFrom} onChange={event => { setPage(1); setFilters(value => ({ ...value, dateFrom: event.target.value })); }} />
          <input type="date" aria-label="Appointments to date" value={filters.dateTo} onChange={event => { setPage(1); setFilters(value => ({ ...value, dateTo: event.target.value })); }} />
          <input aria-label="Filter by patient ID" placeholder="Patient ID" value={filters.patientId} onChange={event => { setPage(1); setFilters(value => ({ ...value, patientId: event.target.value })); }} />
          <input aria-label="Filter by doctor ID" placeholder="Doctor ID" value={filters.doctorId} onChange={event => { setPage(1); setFilters(value => ({ ...value, doctorId: event.target.value })); }} />
        </>}
      </div>
    );
  }

  function renderRecord(record) {
    if (section === 'audit') {
      return <button className="admin-record" key={record._id} onClick={() => openDetail(record)}><strong>{record.action}</strong><span>{record.targetType} · {record.reason || 'No reason provided'}</span><small>{displayDate(record.createdAt)}</small></button>;
    }
    if (section === 'appointments') {
      return <article className="admin-record-card" key={record._id}>
        <button className="admin-record" onClick={() => openDetail(record)}><strong>{record.patientId?.fullName || 'Patient'} · {record.doctorId?.fullName || 'Doctor'}</strong><span>{displayDate(record.appointmentDate)} · {record.startTime} · {record.status}</span><small>{record.reason}</small></button>
        {['pending', 'confirmed'].includes(record.status) && <button className="admin-button danger" disabled={loading} onClick={() => cancelAppointment(record)}>Cancel</button>}
      </article>;
    }
    if (section === 'specializations' || section === 'departments') {
      return <article className="admin-record-card" key={record._id}>
        <button className="admin-record" onClick={() => { setEditingMaster(record); setMasterForm({ name: record.name, description: record.description || '' }); }}><strong>{record.name}</strong><span>{record.description || 'No description'}</span><small>{record.isActive ? 'Active' : 'Inactive'}</small></button>
        <button className={`admin-button ${record.isActive ? 'danger' : 'primary'}`} disabled={loading} onClick={() => toggleMasterStatus(record)}>{record.isActive ? 'Deactivate' : 'Activate'}</button>
      </article>;
    }
    if (section === 'patients') {
      return <article className="admin-record-card" key={record._id}>
        <button className="admin-record" onClick={() => openDetail(record)}><strong>{record.fullName}</strong><span>{record.email} · {record.mobile}</span><small>{record.accountStatus} · Joined {displayDate(record.createdAt)}</small></button>
        <button className={`admin-button ${record.accountStatus === 'suspended' ? 'primary' : 'danger'}`} disabled={loading} onClick={() => setPatientStatus(record)}>{record.accountStatus === 'suspended' ? 'Activate' : 'Suspend'}</button>
      </article>;
    }
    const roleLabel = section === 'doctors' ? record.specialization || 'Doctor' : record.department || 'Receptionist';
    return <article className="admin-record-card" key={record._id}>
      <button className="admin-record" onClick={() => openDetail(record)}><strong>{record.fullName}</strong><span>{record.email} · {record.mobile}</span><small>{roleLabel} · {record.approvalStatus} · {record.accountStatus}</small></button>
      {section === 'doctors' && record.approvalStatus === 'approved' && specializations.length > 0 && <select aria-label={`Assign specialization to ${record.fullName}`} value={record.specializationId?._id || ''} onChange={event => assignSpecialization(record, event.target.value)}><option value="">Assign specialization</option>{specializations.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select>}
      {STAFF_ACTIONS[section].filter(action => action === 'approve' || action === 'reject'
        ? record.approvalStatus === 'pending'
        : record.approvalStatus === 'approved' && (action === 'suspend' ? record.accountStatus === 'active' : record.accountStatus === 'suspended'))
        .map(action => <button key={action} className={`admin-button ${action === 'reject' || action === 'suspend' ? 'danger' : 'primary'}`} disabled={loading} onClick={() => performAction(record, action)}>{action}</button>)}
    </article>;
  }

  function renderDetails() {
    if (!detail) return null;
    const fields = section === 'audit'
      ? [['Action', detail.action], ['Target', `${detail.targetType} · ${detail.targetId}`], ['Reason', detail.reason], ['Changes', JSON.stringify(detail.changes || {})], ['When', displayDate(detail.createdAt)]]
      : section === 'appointments'
        ? [['Patient', detail.patientId?.fullName], ['Doctor', detail.doctorId?.fullName], ['Date', displayDate(detail.appointmentDate)], ['Time', `${detail.startTime}–${detail.endTime}`], ['Status', detail.status], ['Reason', detail.reason], ['Cancellation reason', detail.cancellationReason], ['Administrative history', detail.administrativeHistory?.map(action => `${action.action}: ${action.reason}`).join('; ')]]
        : section === 'patients'
          ? [['Name', detail.fullName], ['Email', detail.email], ['Mobile', detail.mobile], ['Status', detail.accountStatus], ['Date of birth', displayDate(detail.dateOfBirth)], ['Gender', detail.gender], ['Registered', displayDate(detail.createdAt)], ['Appointments', detail.appointmentSummary ? `${detail.appointmentSummary.total} total, ${detail.appointmentSummary.completed} completed, ${detail.appointmentSummary.cancelled} cancelled` : '']]
          : [['Name', detail.fullName], ['Email', detail.email], ['Mobile', detail.mobile], ['Role', detail.role], ['Approval', detail.approvalStatus], ['Account', detail.accountStatus], ['Registration / Employee ID', detail.registrationNumber || detail.employeeId], ['Specialization', detail.specializationId?.name || detail.specialization], ['Department', detail.departmentId?.name || detail.department], ['Qualifications', detail.qualifications], ['Experience', detail.experience], ['Hospital / Clinic', detail.hospitalName], ['Shift', detail.shiftTiming], ['Rejection reason', detail.approvalRejectionReason], ['Account status reason', detail.accountStatusReason], ['Consultation fee', detail.doctorProfile?.consultationFee], ['Professional biography', detail.doctorProfile?.about], ['Languages', detail.doctorProfile?.languages?.join(', ')], ['Clinic address', detail.doctorProfile?.clinicAddress], ['Consultation type', detail.doctorProfile?.consultationType], ['Availability', detail.doctorProfile?.availability?.map(slot => `${slot.dayOfWeek} ${slot.startTime}-${slot.endTime}`).join(', ')], ['Registered', displayDate(detail.createdAt)]];
    return <section className="admin-panel admin-detail"><div className="admin-panel-heading"><h2>Record details</h2><button className="admin-button" onClick={() => setDetail(null)}>Close</button></div><dl>{fields.filter(([, value]) => value !== undefined && value !== null && value !== '').map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
  }

  function renderMasterForm() {
    return <form className="admin-panel admin-master-form" onSubmit={saveMasterData}><h2>{editingMaster ? `Edit ${editingMaster.name}` : `Add ${sectionName.slice(0, -1)}`}</h2><label>Name<input value={masterForm.name} maxLength={100} onChange={event => setMasterForm(value => ({ ...value, name: event.target.value }))} required minLength={2} /></label><label>Description<textarea value={masterForm.description} maxLength={500} onChange={event => setMasterForm(value => ({ ...value, description: event.target.value }))} /></label><div className="admin-actions"><button className="admin-button primary" disabled={loading}>{editingMaster ? 'Save changes' : 'Create'}</button>{editingMaster && <button className="admin-button" type="button" onClick={() => { setEditingMaster(null); setMasterForm({ name: '', description: '' }); }}>Cancel</button>}</div></form>;
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div><span className="admin-brand"><CalendarDays size={20} /> DocCare Admin</span><h1>{sectionName}</h1></div>
        <div className="admin-header-actions"><span>{profile?.fullName || 'Administrator'}</span><button className="admin-button" onClick={logout} disabled={loggingOut}>{loggingOut ? 'Signing out…' : 'Sign out'}</button></div>
      </header>
      <div className="admin-layout">
        <nav className="admin-sidebar" aria-label="Admin sections">
          {SECTIONS.map(([key, label]) => <button className={section === key ? 'active' : ''} key={key} onClick={() => selectSection(key)}>{label}</button>)}
        </nav>
        <section className="admin-content">
          <div className="admin-content-heading"><div><p>Administration</p><h2>{sectionName}</h2></div><button className="admin-button" onClick={() => void refresh()} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button></div>
          {error && <p className="admin-message error" role="alert">{error}</p>}
          {notice && <p className="admin-message success" role="status">{notice}</p>}
          {section === 'overview' && renderOverview()}
          {['doctors', 'receptionists', 'patients', 'appointments', 'audit'].includes(section) && <>
            {renderFilters()}
            <label className="admin-reason">Reason for administrative actions<input value={actionReason} onChange={event => setActionReason(event.target.value)} maxLength={1000} placeholder="Required for rejection, suspension, reactivation or cancellation" /></label>
            <div className="admin-record-list">{items.map(renderRecord)}{!loading && !items.length && <p className="admin-empty">No records match the selected filters.</p>}</div>
            <div className="admin-pagination"><span>{pagination.total || 0} records</span><div><button className="admin-button" disabled={page <= 1 || loading} onClick={() => setPage(current => Math.max(1, current - 1))}><ChevronLeft size={16} /> Previous</button><span>Page {page} of {pagination.totalPages || 1}</span><button className="admin-button" disabled={page >= (pagination.totalPages || 1) || loading} onClick={() => setPage(current => current + 1)}>Next <ChevronRight size={16} /></button></div></div>
            {renderDetails()}
          </>}
          {['specializations', 'departments'].includes(section) && <div className="admin-two-column admin-master-layout">{renderMasterForm()}<section className="admin-panel"><h2>Existing {sectionName.toLowerCase()}</h2><div className="admin-record-list">{items.map(renderRecord)}{!items.length && <p className="admin-empty">No entries have been created.</p>}</div></section></div>}
          {section === 'profile' && <div className="admin-two-column"><form className="admin-panel" onSubmit={saveProfile}><h2>Profile</h2><label>Name<input value={profileName} onChange={event => setProfileName(event.target.value)} required minLength={2} maxLength={120} /></label><p>{profile?.email}</p><p>{profile?.mobile}</p><button className="admin-button primary" disabled={loading}><Check size={16} /> Save profile</button></form><form className="admin-panel" onSubmit={savePassword}><h2>Change password</h2><label>Current password<input type="password" autoComplete="current-password" value={passwordForm.currentPassword} onChange={event => setPasswordForm(value => ({ ...value, currentPassword: event.target.value }))} required /></label><label>New password<input type="password" autoComplete="new-password" value={passwordForm.newPassword} onChange={event => setPasswordForm(value => ({ ...value, newPassword: event.target.value }))} required minLength={8} /></label><p className="admin-muted">Use 8–128 characters with uppercase, lowercase, a number, and a symbol. Password change ends this session.</p><button className="admin-button primary" disabled={loading}>Change password</button></form></div>}
        </section>
      </div>
      <footer className="admin-footer"><Users size={15} /> Admin access is limited to account and operational management; clinical notes and prescriptions remain restricted.</footer>
    </main>
  );
}

export default AdminDashboard;
