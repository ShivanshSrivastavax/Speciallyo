import React from 'react';

const replyDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function ReplySummary({ reply }) {
  if (!reply) return <p className="text-sm site-muted">Waiting for a reply</p>;
  const answer = reply.answer === 'yes' ? 'Yes' : reply.answer === 'not_now' ? 'Not now' : reply.response;
  const plan = reply.planChoice || [reply.planDate, reply.planTime, reply.planActivity, reply.planLocation].filter(Boolean).join(' · ');

  return (
    <div className="grid gap-1 wrap-anywhere">
      <p className="font-semibold">{answer}</p>
      {plan && <p className="text-sm">{plan}</p>}
      <time dateTime={reply.createdAt} className="text-sm site-muted">{replyDate.format(new Date(reply.createdAt))}</time>
    </div>
  );
}
