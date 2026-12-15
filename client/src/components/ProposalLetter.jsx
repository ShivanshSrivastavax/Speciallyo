import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Heart, Mail, Music2 } from 'lucide-react';
import ConfettiFx from './ConfettiFx';
import './ProposalLetter.css';

const activities = ['Coffee', 'Dinner', 'Movie', 'Picnic', 'A walk', 'Surprise me'];

function mediaUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function spotifyEmbed(value) {
  const source = mediaUrl(value);
  if (!source) return '';
  const url = new URL(source);
  if (url.hostname !== 'open.spotify.com' || !/^\/(embed\/)?(track|album|playlist|show|episode)\/[\w-]+\/?$/.test(url.pathname)) return '';
  return `https://open.spotify.com/embed/${url.pathname.replace(/^\/(embed\/)?/, '')}`;
}

function LetterPlan({ followUp, onSave, onSkip, saving, error }) {
  const [plan, setPlan] = useState({ date: '', time: '', activity: '', location: '', choice: '' });
  const change = (field) => (event) => setPlan((value) => ({ ...value, [field]: event.target.value }));
  const choices = [followUp.option1, followUp.option2].filter(Boolean);
  const submit = (event) => {
    event.preventDefault();
    onSave({ type: followUp.type, ...plan });
  };

  return (
    <form className="letter-plan" onSubmit={submit}>
      <fieldset disabled={saving}>
        <legend>{followUp.type === 'two_options' ? followUp.twoOptionsPrompt || 'What should we do?' : 'Plan a date together'}</legend>
        {followUp.type === 'two_options' ? (
          choices.map((choice) => (
            <label className="letter-choice" key={choice}>
              <input type="radio" value={choice} checked={plan.choice === choice} onChange={change('choice')} required />
              {choice}
            </label>
          ))
        ) : (
          <div className="letter-plan-grid">
            <label>Date<input type="date" value={plan.date} onChange={change('date')} required /></label>
            <label>Time<input type="time" value={plan.time} onChange={change('time')} required /></label>
            <label>Activity<select value={plan.activity} onChange={change('activity')} required>
              <option value="">Choose an activity</option>
              {activities.map((activity) => <option key={activity}>{activity}</option>)}
            </select></label>
            <label>Location or note<input value={plan.location} onChange={change('location')} maxLength={250} /></label>
          </div>
        )}
      </fieldset>
      {error && <p className="letter-error" role="alert">{error}</p>}
      <div className="letter-actions">
        <button type="submit" className="site-button" disabled={saving}>{saving ? 'Saving…' : 'Send plan'}</button>
        <button type="button" className="site-button site-button-light" onClick={onSkip} disabled={saving}>Skip for now</button>
      </div>
    </form>
  );
}

export default function ProposalLetter({ proposal, onReply, onPlan, preview = false }) {
  const [scene, setScene] = useState('envelope');
  const [reply, setReply] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [failedAnswer, setFailedAnswer] = useState(null);
  const [planSaved, setPlanSaved] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const title = useRef(null);
  const pending = useRef(false);

  useEffect(() => {
    if (scene !== 'envelope') title.current?.focus({ preventScroll: preview });
  }, [scene, preview]);

  const sendReply = async (answer) => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      const result = await onReply(answer);
      setReply(result);
      setFailedAnswer(null);
      setScene('reply');
    } catch (error) {
      setFailedAnswer(answer);
      setError(error.message || 'Your reply could not be saved. Try again.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const sendPlan = async (plan) => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      await onPlan(plan);
      setPlanSaved(true);
      setScene('complete');
    } catch (error) {
      setError(error.message || 'Your plan could not be saved. Try again.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const { recipientName, senderName, intro, question, icon, buttonAnimation } = proposal;
  const visual = mediaUrl(proposal.gifUrl || proposal.photos?.[0]?.url);
  const song = spotifyEmbed(proposal.spotifyUrl);
  const followUp = reply?.followUp;
  const accepted = reply?.answer === 'yes';
  const playful = buttonAnimation && buttonAnimation !== 'none';
  const canAnimate = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moveButton = () => { if (canAnimate()) setAttempts((count) => count + 1); };
  const isFinished = scene === 'reply' || scene === 'complete';
  const hasPlanOptions = followUp?.type === 'date_plan' || (followUp?.type === 'two_options' && !!followUp.option1 && !!followUp.option2);

  return (
    <div className={`letter-experience${preview ? ' letter-experience-preview' : ''}`}>
      <article className="letter-paper" data-scene={scene}>
        <div className="letter-corner letter-corner-top" aria-hidden="true" />
        <div className="letter-corner letter-corner-bottom" aria-hidden="true" />
        {scene === 'envelope' && (
          <>
            <div className="letter-envelope" aria-hidden="true"><span><Heart fill="currentColor" size={22} /></span></div>
            <h1 className="letter-title">A letter for {recipientName}</h1>
            {senderName && <p className="letter-byline">With love, {senderName}</p>}
            <button className="site-button" onClick={() => setScene(intro ? 'intro' : 'question')}><Mail size={18} /> Open letter</button>
          </>
        )}
        {scene === 'intro' && (
          <>
            <h1 className="letter-title" tabIndex={-1} ref={title}>Dear {recipientName},</h1>
            <p className="letter-message">{intro}</p>
            <button className="site-button" onClick={() => setScene('question')}>Continue <ArrowRight size={18} /></button>
          </>
        )}
        {scene === 'question' && (
          <>
            {visual ? <img className="letter-photo" src={visual} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />
              : <div className="letter-emblem" aria-hidden="true">{icon || '♡'}</div>}
            <h1 className="letter-title" tabIndex={-1} ref={title}>{question}</h1>
            <div className="letter-actions" aria-busy={saving}>
              <button type="button" className="site-button" data-grow={buttonAnimation === 'grow' && attempts > 0} onClick={() => sendReply('yes')} disabled={saving || failedAnswer === 'not_now'}>Yes</button>
              <button type="button" className="site-button site-button-light" onClick={() => sendReply('not_now')} disabled={saving || failedAnswer === 'yes'}>Not now</button>
            </div>
            {saving && <p className="letter-status" role="status">Saving your reply…</p>}
            {error && <div className="letter-error" role="alert">{error} <button type="button" className="text-button" onClick={() => sendReply(failedAnswer)} disabled={saving}>Retry</button></div>}
            {playful && (
              <div className="letter-play-area" data-animation={buttonAnimation} data-position={attempts % 4}
                style={{ '--toy-scale': Math.max(0.65, 1 - attempts * 0.07) }}>
                <button type="button" className="letter-play-button" onPointerEnter={(event) => { if (event.pointerType === 'mouse' && buttonAnimation === 'evader') moveButton(); }} onClick={moveButton}>Catch the heart <span aria-hidden="true">♡</span></button>
              </div>
            )}
            {song && (playing ? <iframe className="letter-spotify" src={song} title="Spotify player" allow="encrypted-media" loading="lazy" /> :
              <button type="button" className="text-button letter-music" onClick={() => setPlaying(true)}><Music2 size={16} /> Open Spotify player</button>)}
          </>
        )}
        {isFinished && (
          <>
            {accepted && !preview && <ConfettiFx trigger={canAnimate()} duration={2800} />}
            <div className="letter-confirm-mark" aria-hidden="true"><Check size={25} /></div>
            <h1 className="letter-title" tabIndex={-1} ref={title}>{planSaved ? 'Plan sent' : preview ? 'Preview reply' : 'Reply sent'}</h1>
            <p className="letter-status" role="status">{preview ? 'This is what your recipient will see.' : planSaved ? 'Your reply and date plan have been saved.' : 'Your reply has been saved.'}</p>
            {accepted && followUp?.note && <p className="letter-message letter-note">{followUp.note}</p>}
            {accepted && scene === 'reply' && hasPlanOptions &&
              <LetterPlan followUp={followUp} onSave={sendPlan} onSkip={() => setScene('complete')} saving={saving} error={error} />}
          </>
        )}
      </article>
    </div>
  );
}
