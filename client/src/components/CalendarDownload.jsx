import React, { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { agreedCalendarTime, calendarContents } from '../proposals/calendar';

export default function CalendarDownload({ plan }) {
  const [details, setDetails] = useState(false);

  function download() {
    const blob = new Blob([calendarContents(plan, details, plan.eventId)], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'date-plan.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="grid justify-items-start gap-2 rounded-xl border border-rose-200 p-3 text-left text-sm">
      <p><time dateTime={plan.startsAt}>{agreedCalendarTime(plan)}</time> · {plan.timeZone}</p>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={details} onChange={(event) => setDetails(event.target.checked)} />
        Include activity and location
      </label>
      <button type="button" className="site-button site-button-light" onClick={download}>
        <CalendarPlus size={16} aria-hidden="true" /> Add to calendar
      </button>
    </div>
  );
}
