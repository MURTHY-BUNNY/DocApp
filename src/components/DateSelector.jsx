import { useMemo } from 'react';

export default function DateSelector({ selected, onChange }) {
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  }), []);
  const format = d => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <div className="date-selector">
      {dates.map(d => {
        const value = d.toISOString().slice(0, 10);
        return <button type="button" key={value} className={selected === value ? 'date-option active' : 'date-option'} onClick={() => onChange(value)}><span>{d.toLocaleDateString('en-US', { weekday: 'short' })}</span><strong>{d.getDate()}</strong><small>{d.toLocaleDateString('en-US', { month: 'short' })}</small></button>;
      })}
    </div>
  );
}
