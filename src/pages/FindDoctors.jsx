import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DoctorCard from '../components/DoctorCard';
import FilterSection from '../components/FilterSection';
import SearchBar from '../components/SearchBar';
import { EmptyState } from '../components/PortalUI';
import { listDoctors } from '../services/doctorService';

const PAGE_SIZE = 9;
const SPECIALIZATIONS = [
  'Cardiology',
  'Dermatology',
  'General Medicine',
  'Neurology',
  'Obstetrics & Gynaecology',
  'Ophthalmology',
  'Orthopedics',
  'Pediatrics',
  'Psychiatry',
  'Other',
];

function updateParameter(params, key, value) {
  if (value) params.set(key, value);
  else params.delete(key);
}

function filterValuesFrom(params) {
  return {
    query: params.get('q') || '',
    location: params.get('location') || '',
    minExperience: params.get('minExperience') || '',
    maxExperience: params.get('maxExperience') || '',
    minFee: params.get('minFee') || '',
    maxFee: params.get('maxFee') || '',
    sortBy: params.get('sortBy') || 'name',
  };
}

export default function FindDoctors() {
  const [params, setParams] = useSearchParams();
  const parameterKey = params.toString();
  const [draftState, setDraftState] = useState(() => ({
    key: parameterKey,
    values: filterValuesFrom(params),
  }));
  const draft = draftState.key === parameterKey
    ? draftState.values
    : filterValuesFrom(new URLSearchParams(parameterKey));
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [directoryState, setDirectoryState] = useState({ requestKey: '', doctors: [], pagination: null, error: '' });
  const activeSpecialization = params.get('specialty') || 'All';
  const requestKey = `${parameterKey}|${page}|${retry}`;
  const directoryResult = directoryState.requestKey === requestKey ? directoryState : null;
  const doctors = directoryResult?.doctors || [];
  const pagination = directoryResult?.pagination || {
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  };
  const loading = directoryResult === null;
  const error = directoryResult?.error || '';

  useEffect(() => {
    const controller = new AbortController();
    const currentParams = new URLSearchParams(parameterKey);
    const filters = {
      page,
      limit: PAGE_SIZE,
      search: currentParams.get('q') || undefined,
      location: currentParams.get('location') || undefined,
      specialization: currentParams.get('specialty') || undefined,
      minExperience: currentParams.get('minExperience') || undefined,
      maxExperience: currentParams.get('maxExperience') || undefined,
      minFee: currentParams.get('minFee') || undefined,
      maxFee: currentParams.get('maxFee') || undefined,
      sortBy: currentParams.get('sortBy') || 'name',
    };

    listDoctors(filters, controller.signal)
      .then(result => {
        setDirectoryState({
          requestKey,
          doctors: result.doctors,
          pagination: result.pagination,
          error: '',
        });
      })
      .catch(requestError => {
        if (!controller.signal.aborted) {
          setDirectoryState({
            requestKey,
            doctors: [],
            pagination: null,
            error: requestError.message,
          });
        }
      });

    return () => controller.abort();
  }, [requestKey, parameterKey, page]);

  const updateDraft = (field, value) => {
    setDraftState(current => {
      const currentValues = current.key === parameterKey
        ? current.values
        : filterValuesFrom(new URLSearchParams(parameterKey));
      return {
        key: parameterKey,
        values: { ...currentValues, [field]: value },
      };
    });
  };

  const setSpecialization = specialization => {
    const updatedParams = new URLSearchParams(params);
    updateParameter(updatedParams, 'specialty', specialization === 'All' ? '' : specialization);
    setParams(updatedParams, { replace: true });
    setPage(1);
  };

  const submitFilters = event => {
    event.preventDefault();
    const updatedParams = new URLSearchParams(params);
    updateParameter(updatedParams, 'q', draft.query.trim());
    updateParameter(updatedParams, 'location', draft.location.trim());
    updateParameter(updatedParams, 'minExperience', draft.minExperience);
    updateParameter(updatedParams, 'maxExperience', draft.maxExperience);
    updateParameter(updatedParams, 'minFee', draft.minFee);
    updateParameter(updatedParams, 'maxFee', draft.maxFee);
    updateParameter(updatedParams, 'sortBy', draft.sortBy === 'name' ? '' : draft.sortBy);
    setParams(updatedParams, { replace: true });
    setPage(1);
  };

  const pageCount = Math.max(1, pagination.totalPages);

  return (
    <main className="page">
      <section className="page-header">
        <div className="container">
          <span className="eyebrow">Find the right specialist</span>
          <h1>Doctors near you</h1>
          <p>Browse active doctors approved to appear in the DocCare directory.</p>
        </div>
      </section>
      <div className="container find-layout">
        <aside className="filter-sidebar">
          <h3>Specialization</h3>
          <FilterSection
            options={['All', ...SPECIALIZATIONS]}
            active={activeSpecialization}
            onChange={setSpecialization}
          />
        </aside>
        <section className="results">
          <form className="doctor-directory-form" onSubmit={submitFilters}>
            <div className="directory-search-form">
              <SearchBar
                value={draft.query}
                onChange={value => updateDraft('query', value)}
                location={draft.location}
                onLocationChange={value => updateDraft('location', value)}
              />
              <button className="btn btn-primary" type="submit">Search doctors</button>
            </div>
            <div className="directory-controls">
              <label>Minimum experience (years)
                <input
                  type="number"
                  min="0"
                  max="70"
                  value={draft.minExperience}
                  onChange={event => updateDraft('minExperience', event.target.value)}
                />
              </label>
              <label>Maximum experience (years)
                <input
                  type="number"
                  min="0"
                  max="70"
                  value={draft.maxExperience}
                  onChange={event => updateDraft('maxExperience', event.target.value)}
                />
              </label>
              <label>Minimum fee
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.minFee}
                  onChange={event => updateDraft('minFee', event.target.value)}
                />
              </label>
              <label>Maximum fee
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.maxFee}
                  onChange={event => updateDraft('maxFee', event.target.value)}
                />
              </label>
              <label>Sort by
                <select value={draft.sortBy} onChange={event => updateDraft('sortBy', event.target.value)}>
                  <option value="name">Name</option>
                  <option value="fee-low">Fee: low to high</option>
                  <option value="fee-high">Fee: high to low</option>
                </select>
              </label>
            </div>
          </form>

          <div className="results-heading">
            <h2>{pagination.total} doctor{pagination.total === 1 ? '' : 's'}</h2>
            <span>Page {page} of {pageCount}</span>
          </div>
          {loading && <p className="directory-status" role="status">Loading doctor directory…</p>}
          {!loading && error && (
            <div className="directory-error" role="alert">
              <p>{error}</p>
              <button className="btn btn-outline" type="button" onClick={() => setRetry(value => value + 1)}>
                Try again
              </button>
            </div>
          )}
          {!loading && !error && doctors.length > 0 && (
            <>
              <div className="doctor-grid find-grid">
                {doctors.map(doctor => <DoctorCard key={doctor.id} doctor={doctor} />)}
              </div>
              {pagination.totalPages > 1 && (
                <nav className="pagination" aria-label="Doctor directory pages">
                  <button
                    className="btn btn-outline"
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage(current => Math.max(1, current - 1))}
                  >
                    Previous
                  </button>
                  <span>Page {page} of {pageCount}</span>
                  <button
                    className="btn btn-outline"
                    type="button"
                    disabled={page >= pageCount}
                    onClick={() => setPage(current => Math.min(pageCount, current + 1))}
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
          {!loading && !error && doctors.length === 0 && (
            <EmptyState
              title="No approved doctors found"
              description="Try adjusting your name, location, experience, fee, or specialization filters."
            />
          )}
        </section>
      </div>
    </main>
  );
}
