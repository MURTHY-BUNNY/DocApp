import { Search, MapPin } from 'lucide-react';

export default function SearchBar({ value, onChange, location, onLocationChange, large = false }) {
  return (
    <div className={large ? 'search-bar large' : 'search-bar'}>
      <label><Search size={19} /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Search doctor or specialization" /></label>
      {location !== undefined && <label><MapPin size={19} /><input value={location} onChange={(e) => onLocationChange(e.target.value)} placeholder="Location" /></label>}
    </div>
  );
}
