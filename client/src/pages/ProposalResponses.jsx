import React, { useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import ReplySummary from '../components/ReplySummary';
import { api, apiError } from '../services/api';

function ResponseHistory({ id }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.getResponses(id).then((result) => { if (active) setData(result); }).catch((error) => {
      if (active) setError(apiError(error, 'Could not load replies.'));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, revision]);

  return (
    <div className="site-shell site-page">
      <Link to="/dashboard" className="text-button mb-5"><ArrowLeft size={16} /> Your proposals</Link>
      <header className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <h1 className="site-heading">{data ? `Replies for ${data.proposalInfo.recipientName}` : 'Replies'}</h1>
        <button type="button" className="site-button site-button-light" disabled={loading}
          onClick={() => { setError(''); setLoading(true); setRevision((value) => value + 1); }}>
          <RefreshCw size={17} /> {loading ? 'Refreshing…' : 'Refresh replies'}
        </button>
      </header>
      {error && <p className="site-error mb-4" role="alert">{error}</p>}
      {data && <>
        <section aria-label="Replies" className="site-panel grid gap-3">
          {data.responses.length ? (
            <ol className="divide-y divide-[#e8d5c9]">
              {data.responses.map((reply) => <li key={reply.id} className="py-3"><ReplySummary reply={reply} /></li>)}
            </ol>
          ) : <p className="site-muted">Waiting for a reply</p>}
        </section>
        <details className="site-panel mt-4">
          <summary className="font-semibold cursor-pointer">{data.visitorCount} views</summary>
          {data.visitors.length > 0 && <ol className="grid gap-2 mt-3 text-sm site-muted">
            {data.visitors.map((visit) => (
              <li key={visit.id}>
                {visit.device || 'Unknown device'} · <time dateTime={visit.createdAt}>{new Date(visit.createdAt).toLocaleString()}</time>
              </li>
            ))}
          </ol>}
        </details>
      </>}
    </div>
  );
}

export default function ProposalResponses() {
  const { id } = useParams();
  return <ResponseHistory key={id} id={id} />;
}
