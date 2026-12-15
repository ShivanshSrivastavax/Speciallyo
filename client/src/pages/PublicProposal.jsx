import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ProposalLetter from '../components/ProposalLetter';
import { api, apiError } from '../services/api';

function OpenProposal({ slug }) {
  const [proposal, setProposal] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const submissionKey = useRef(null);
  const visitRecorded = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    api.getPublicProposal(slug, controller.signal).then(({ proposal }) => {
      if (controller.signal.aborted) return;
      setProposal(proposal);
      if (!visitRecorded.current) {
        visitRecorded.current = true;
        api.recordVisit(slug).catch(() => {});
      }
    }).catch((error) => {
      if (controller.signal.aborted) return;
      setLoadError(error.response?.status === 404 ? 'unavailable' : 'retry');
    });
    return () => controller.abort();
  }, [slug, attempt]);

  async function sendReply(answer) {
    submissionKey.current ||= crypto.randomUUID();
    try {
      return await api.sendReply(slug, answer, submissionKey.current);
    } catch (error) {
      throw new Error(apiError(error, 'Your reply could not be saved. Check your connection and retry.'));
    }
  }

  async function savePlan(plan) {
    try {
      await api.savePlan(slug, plan, submissionKey.current);
    } catch (error) {
      throw new Error(apiError(error, 'Your plan could not be saved. Your reply has already been recorded.'));
    }
  }

  if (!proposal) return (
    <div className="letter-experience">
      <section className="letter-paper">
        <h1 className="letter-title">{loadError === 'unavailable' ? 'This letter is unavailable' : loadError ? 'We couldn’t open this letter' : 'Opening your letter…'}</h1>
        {loadError === 'retry' && <button className="site-button" onClick={() => { setLoadError(null); setAttempt((value) => value + 1); }}>Try again</button>}
        {loadError === 'unavailable' && <Link className="text-button" to="/">Back to Speciallyo</Link>}
      </section>
    </div>
  );
  return <ProposalLetter proposal={proposal} onReply={sendReply} onPlan={savePlan} />;
}

export default function PublicProposal() {
  const { slug } = useParams();
  return <OpenProposal key={slug} slug={slug} />;
}
