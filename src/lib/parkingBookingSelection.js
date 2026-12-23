export function departureCalendarDate(bookingDate,endHour) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate) || !Number.isFinite(endHour)) return '';
  const date=new Date(`${bookingDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate()+Math.floor(endHour/24));
  return date.toISOString().slice(0,10);
}

export function endHourForDate(bookingDate,departureDate,clockHour) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) return NaN;
  return (new Date(`${departureDate}T00:00:00Z`)-new Date(`${bookingDate}T00:00:00Z`))/3600_000+clockHour;
}

export function endHourForInstant(bookingDate,instant,timeZone) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    .formatToParts(new Date(instant)).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
  return endHourForDate(bookingDate,`${parts.year}-${parts.month}-${parts.day}`,Number(parts.hour)+Number(parts.minute)/60);
}
