import React from 'react';
import CalendarDownload from './CalendarDownload';

const replyDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function ReplySummary({ reply }) {
  if (!reply) return <p className="text-sm site-muted">Waiting for a reply</p>;
  const earlierReply = reply.answer === 'not_now' || /^not now$/i.test(reply.response?.trim());
  const answer = reply.answer === 'yes' ? 'Yes' : earlierReply ? 'Earlier reply' : reply.response;
  const plan = reply.planChoice || [reply.planDate, reply.planTime, reply.planActivity, reply.planLocation].filter(Boolean).join(' · ');

  return (
    <div className="grid gap-1 wrap-anywhere">
      <p className="font-semibold">{answer}</p>
      {plan && <p className="text-sm">{plan}</p>}
      {reply.planStartsAt && reply.planTimeZone && <CalendarDownload plan={{
        startsAt: reply.planStartsAt, timeZone: reply.planTimeZone, activity: reply.planActivity,
        location: reply.planLocation, eventId: reply.id,
      }} />}
      <time dateTime={reply.createdAt} className="text-sm site-muted">{replyDate.format(new Date(reply.createdAt))}</time>
    </div>
  );
}
