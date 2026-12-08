export default function TimeSlotSelector({ slots, selected, onChange, unavailable = [] }) {
  return (
    <div className="time-slots">
      {slots.map(slot => {
        const disabled = unavailable.includes(slot);
        return <button type="button" disabled={disabled} key={slot} className={selected === slot ? 'time-slot active' : 'time-slot'} onClick={() => onChange(slot)}>{slot}</button>;
      })}
    </div>
  );
}
