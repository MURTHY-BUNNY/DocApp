import { useMemo } from 'react';

export default function DateSelector({ selected, onChange }) {
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  }), []);
  const dateValue = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return (
    <div className="date-selector">
      {dates.map(d => {
        const value = dateValue(d);
        return <button type="button" key={value} className={selected === value ? 'date-option active' : 'date-option'} onClick={() => onChange(value)}><span>{d.toLocaleDateString('en-US', { weekday: 'short' })}</span><strong>{d.getDate()}</strong><small>{d.toLocaleDateString('en-US', { month: 'short' })}</small></button>;
      })}
    </div>
  );
}
