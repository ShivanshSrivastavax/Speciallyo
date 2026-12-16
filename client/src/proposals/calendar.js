const encoder = new TextEncoder();

function foldLine(line) {
  let result = '';
  let width = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (width + bytes > 75) {
      result += '\r\n ';
      width = 1;
    }
    result += character;
    width += bytes;
  }
  return result;
}

function escapeText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|[\r\n]/g, '\\n')
    .replace(/,/g, '\\,').replace(/;/g, '\\;');
}

const calendarTime = (date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');

export function calendarContents(plan, includeDetails, eventId, generatedAt = new Date()) {
  const start = new Date(plan.startsAt);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Speciallyo//Date plan//EN', 'BEGIN:VEVENT',
    `UID:${eventId}@speciallyo`, `DTSTAMP:${calendarTime(generatedAt)}`,
    `DTSTART:${calendarTime(start)}`, `DTEND:${calendarTime(new Date(start.getTime() + 3_600_000))}`,
    'SUMMARY:Date plan', 'CLASS:PRIVATE',
  ];
  if (includeDetails && plan.activity) lines.push(`DESCRIPTION:${escapeText(plan.activity)}`);
  if (includeDetails && plan.location) lines.push(`LOCATION:${escapeText(plan.location)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function agreedCalendarTime({ startsAt, timeZone }) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone, year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(new Date(startsAt));
}
