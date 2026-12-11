import { Search, MapPin } from 'lucide-react';

export default function SearchBar({ value, onChange, location, onLocationChange, large = false }) {
  return (
    <div className={large ? 'search-bar large' : 'search-bar'}>
      <label><Search size={19} aria-hidden="true" /><input aria-label="Search doctor or specialization" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Search doctor or specialization" /></label>
      {location !== undefined && <label><MapPin size={19} aria-hidden="true" /><input aria-label="Location" value={location} onChange={(e) => onLocationChange(e.target.value)} placeholder="Location" /></label>}
    </div>
  );
}
