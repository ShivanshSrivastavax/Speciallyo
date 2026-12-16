import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ProposalLetter from '../components/ProposalLetter';
import { api, apiError } from '../services/api';
import { formatLetterTime } from '../proposals/schedule';

function accessError(error) {
  const { status, data } = error.response || {};
  if (data?.code === 'passcode_required') return 'protected';
  if (data?.code === 'scheduled') return 'scheduled';
  return status === 404 ? 'unavailable' : null;
}

function OpenProposal({ slug }) {
  const [proposal, setProposal] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [schedule, setSchedule] = useState(null);
  const [passcode, setPasscode] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const token = useRef(null);
  const loadMedia = useCallback((id, signal) => api.getLetterMedia(slug, id, token.current, signal), [slug]);
  const submissionKey = useRef(null);
  const visitRecorded = useRef(false);

  const retry = useCallback(() => {
    setLoadError(null);
    setSchedule(null);
    setAttempt((value) => value + 1);
  }, []);

  const showAccessError = useCallback((error, reason) => {
    setLoadError(reason);
    setSchedule(reason === 'scheduled' ? error.response.data : null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.getPublicProposal(slug, controller.signal, token.current).then(({ proposal }) => {
      if (controller.signal.aborted) return;
      setProposal(proposal);
      if (!visitRecorded.current) {
        visitRecorded.current = true;
        api.recordVisit(slug, token.current).catch(() => {});
      }
    }).catch((error) => {
      if (controller.signal.aborted) return;
      showAccessError(error, accessError(error) || 'retry');
    });
    return () => controller.abort();
  }, [slug, attempt, showAccessError]);

  useEffect(() => {
    if (!schedule) return;
    const remaining = Date.parse(schedule.opensAt) - Date.parse(schedule.serverTime);
    const timer = setTimeout(() => setAttempt((value) => value + 1),
      Math.min(60_000, Math.max(1_000, remaining + 150)));
    return () => clearTimeout(timer);
  }, [schedule]);

  async function unlock(event) {
    event.preventDefault();
    setUnlocking(true);
    setUnlockError('');
    try {
      const result = await api.unlockLetter(slug, passcode);
      token.current = result.token;
      setPasscode('');
      retry();
    } catch (error) {
      const reason = accessError(error);
      if (reason === 'unavailable' || reason === 'scheduled') showAccessError(error, reason);
      else setUnlockError(apiError(error, 'Could not unlock the letter. Try again.'));
    } finally {
      setUnlocking(false);
    }
  }

  function handleAccessFailure(error) {
    const reason = accessError(error);
    if (reason) {
      token.current = null;
      showAccessError(error, reason);
      setProposal(null);
    }
  }

  async function sendReply(answer) {
    submissionKey.current ||= crypto.randomUUID();
    try {
      return await api.sendReply(slug, answer, submissionKey.current, token.current);
    } catch (error) {
      handleAccessFailure(error);
      throw new Error(apiError(error, 'Your reply could not be saved. Check your connection and retry.'));
    }
  }

  async function savePlan(plan) {
    try {
      return await api.savePlan(slug, plan, submissionKey.current, token.current);
    } catch (error) {
      handleAccessFailure(error);
      throw new Error(apiError(error, 'Your plan could not be saved. Your reply has already been recorded.'));
    }
  }

  if (!proposal) return (
    <div className="letter-experience">
      <section className="letter-paper">
        <h1 className="letter-title">
          {{ scheduled: 'This letter opens later', protected: 'A private letter', unavailable: 'This letter is unavailable',
            retry: 'We couldn’t open this letter' }[loadError] || 'Opening your letter…'}
        </h1>
        {schedule && (
          <>
            <p className="letter-message"><time dateTime={schedule.opensAt}>{formatLetterTime(schedule.opensAt)}</time></p>
            <button type="button" className="site-button site-button-light" onClick={retry}>Check again</button>
          </>
        )}
        {loadError === 'protected' && (
          <form className="letter-plan grid gap-3" onSubmit={unlock}>
            <label className="site-field">Letter passcode
              <input type="password" value={passcode} onChange={(event) => setPasscode(event.target.value)}
                autoComplete="off" maxLength={72} required />
            </label>
            {unlockError && <p className="site-error" role="alert">{unlockError}</p>}
            <button type="submit" className="site-button" disabled={unlocking}>{unlocking ? 'Unlocking…' : 'Unlock letter'}</button>
          </form>
        )}
        {loadError === 'retry' && <button className="site-button" onClick={retry}>Try again</button>}
        {loadError === 'unavailable' && <Link className="text-button" to="/">Back to Speciallyo</Link>}
      </section>
    </div>
  );
  return <ProposalLetter proposal={proposal} loadMedia={loadMedia} onReply={sendReply} onPlan={savePlan} />;
}

export default function PublicProposal() {
  const { slug } = useParams();
  return <OpenProposal key={slug} slug={slug} />;
}
