import React, { useEffect, useState } from 'react';
import { Archive, ArrowUpRight, Plus, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import ReplySummary from '../components/ReplySummary';
import ShareProposal from '../components/ShareProposal';
import { api, apiError } from '../services/api';
import { proposalLink } from '../services/proposalLink';
import { formatLetterTime } from '../proposals/schedule';

export default function Dashboard() {
  const [proposals, setProposals] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [refreshing, setRefreshing] = useState(true);
  const [changing, setChanging] = useState(false);
  const [shareId, setShareId] = useState(null);

  useEffect(() => {
    let active = true;
    api.listProposals().then(({ proposals }) => { if (active) setProposals(proposals); }).catch((error) => {
      if (active) setError(apiError(error, 'Could not load your proposals.'));
    }).finally(() => { if (active) setRefreshing(false); });
    return () => { active = false; };
  }, [revision]);

  async function change(proposal, action) {
    if (action === 'delete' && !window.confirm(`Delete the proposal for ${proposal.recipientName} and its replies?`)) return;
    setError('');
    setChanging(true);
    try {
      if (action === 'delete') {
        await api.deleteProposal(proposal.id);
        setProposals((current) => current.filter(({ id }) => id !== proposal.id));
      } else {
        const result = await api.setStatus(proposal.id, action);
        setProposals((current) => current.map((item) => item.id === proposal.id ? { ...item, ...result.proposal } : item));
      }
      if (shareId === proposal.id) setShareId(null);
    } catch (error) {
      setError(apiError(error, 'Could not update this proposal.'));
    } finally {
      setChanging(false);
    }
  }

  return (
    <div className="site-shell site-page">
      <header className="flex flex-wrap justify-between items-center gap-4 mb-7">
        <h1 className="site-heading">Your proposals</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="site-button site-button-light" disabled={refreshing || changing}
            onClick={() => { setError(''); setRefreshing(true); setRevision((value) => value + 1); }}>
            <RefreshCw size={17} /> {refreshing ? 'Refreshing…' : 'Refresh replies'}
          </button>
          <Link className="site-button" to="/create"><Plus size={18} /> New proposal</Link>
        </div>
      </header>
      {error && <p className="site-error mb-5" role="alert">{error}</p>}
      {proposals?.length === 0 && <section className="site-panel"><h2 className="font-semibold text-lg">Your first letter starts here</h2><Link className="text-button mt-2" to="/create">Write a proposal</Link></section>}
      <div className="grid gap-4">
        {proposals?.map((proposal) => {
          const status = proposal.archivedAt ? 'Archived' : proposal.published ? 'Published' : 'Draft';
          return (
            <article key={proposal.id} className="site-panel grid lg:grid-cols-[1.3fr_1fr] gap-4">
              <div className="min-w-0">
                <span className="rounded-full border border-[#e8d5c9] px-3 py-1 text-xs font-semibold">{status}</span>
                <h2 className="mt-3 text-2xl font-semibold wrap-anywhere">For {proposal.recipientName}</h2>
                <p className="site-muted mt-1 wrap-anywhere">{proposal.question}</p>
                {proposal.opensAt && <p className="site-muted mt-2 text-sm">
                  Opening time <time dateTime={proposal.opensAt}>{formatLetterTime(proposal.opensAt)}</time>
                </p>}
                <div className="flex flex-wrap gap-x-4 gap-y-2 mt-4 text-sm items-center">
                  <Link className="text-button" to={`/edit/${proposal.id}`}>Edit</Link>
                  <Link className="text-button" to={`/edit/${proposal.id}?preview=1`}>Preview letter</Link>
                  <Link className="text-button" to={`/keepsake/${proposal.id}`}>Print keepsake</Link>
                  {proposal.published && <>
                    <a className="text-button" href={proposalLink(proposal.slug)} target="_blank" rel="noreferrer">Open letter <ArrowUpRight size={14} /></a>
                    <button type="button" className="text-button" aria-expanded={shareId === proposal.id} onClick={() => setShareId(shareId === proposal.id ? null : proposal.id)}>Share</button>
                    <button type="button" className="text-button" disabled={changing || refreshing} onClick={() => change(proposal, 'archived')}><Archive size={15} /> Archive</button>
                  </>}
                  {proposal.archivedAt && <button type="button" className="text-button" disabled={changing || refreshing} onClick={() => change(proposal, 'published')}>Publish again</button>}
                  <button type="button" className="text-button" disabled={changing || refreshing} onClick={() => change(proposal, 'delete')}>Delete</button>
                </div>
                {proposal.published && shareId === proposal.id && <div className="mt-4"><ShareProposal proposal={proposal} /></div>}
              </div>
              <div className="rounded-lg bg-[#f8eee7] p-4">
                <h3 className="text-sm font-semibold mb-2">Latest reply</h3>
                <ReplySummary reply={proposal.responses[0]} />
                <Link className="text-button mt-3 text-sm" to={`/responses/${proposal.id}`}>All replies ({proposal._count.responses})</Link>
                <p className="text-xs site-muted mt-2">{proposal._count.visitors} views</p>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
