import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Mail, Music2 } from 'lucide-react';
import ConfettiFx from './ConfettiFx';
import LetterEnvelope from './LetterEnvelope';
import StoryMedia from './StoryMedia';
import CalendarDownload from './CalendarDownload';
import { getLetterTheme } from '../proposals/presets';
import { localDateInput, localTimeZone } from '../proposals/schedule';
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
  const [timeError, setTimeError] = useState('');
  const change = (field) => (event) => setPlan((value) => ({ ...value, [field]: event.target.value }));
  const choices = [followUp.option1, followUp.option2].filter(Boolean);
  const submit = (event) => {
    event.preventDefault();
    if (followUp.type === 'two_options') {
      onSave({ type: followUp.type, choice: plan.choice });
      return;
    }
    const local = `${plan.date}T${plan.time}`;
    const date = new Date(local);
    if (localDateInput(date) !== local) {
      setTimeError('Choose a valid date and time in your time zone.');
      return;
    }
    setTimeError('');
    onSave({ type: followUp.type, ...plan, calendar: { timeZone: localTimeZone, startsAt: date.toISOString() } });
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
      {followUp.type === 'date_plan' && <p className="site-muted text-sm mt-2">Time zone: {localTimeZone}</p>}
      {timeError && <p className="letter-error" role="alert">{timeError}</p>}
      {error && <p className="letter-error" role="alert">{error}</p>}
      <div className="letter-actions">
        <button type="submit" className="site-button" disabled={saving}>{saving ? 'Saving…' : 'Send plan'}</button>
        <button type="button" className="site-button site-button-light" onClick={onSkip} disabled={saving}>Skip for now</button>
      </div>
    </form>
  );
}

export default function ProposalLetter({ proposal, onReply, onPlan, loadMedia, preview = false }) {
  const [scene, setScene] = useState('envelope');
  const [reply, setReply] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [failedAnswer, setFailedAnswer] = useState(null);
  const [planSaved, setPlanSaved] = useState(false);
  const [calendarPlan, setCalendarPlan] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [noPosition, setNoPosition] = useState(null);
  const [momentIndex, setMomentIndex] = useState(0);
  const [listen, setListen] = useState(false);
  const title = useRef(null);
  const pending = useRef(false);

  useEffect(() => {
    if (scene !== 'envelope') title.current?.focus({ preventScroll: preview });
  }, [scene, preview, momentIndex]);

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
      const result = await onPlan(plan);
      setCalendarPlan(result?.calendar ?? null);
      setPlanSaved(true);
      setScene('complete');
    } catch (error) {
      setError(error.message || 'Your plan could not be saved. Try again.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const { recipientName, senderName, intro, signature, question, icon, buttonAnimation } = proposal;
  const theme = getLetterTheme(proposal.theme);
  const visual = mediaUrl(proposal.gifUrl || proposal.photos?.[0]?.url);
  const song = spotifyEmbed(proposal.spotifyUrl);
  const followUp = reply?.followUp;
  const accepted = reply?.answer === 'yes';
  const playful = buttonAnimation && buttonAnimation !== 'none';
  const canAnimate = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function moveNo(event) {
    if (!canAnimate()) return;
    setAttempts((count) => count + 1);
    if (buttonAnimation === 'evader' || buttonAnimation === 'teleport') {
      const { width, height } = event.currentTarget.getBoundingClientRect();
      const right = Math.max(12, window.innerWidth - width - 12);
      const bottom = Math.max(12, window.innerHeight - height - 12);
      if (buttonAnimation === 'teleport') {
        const corner = ((noPosition?.corner ?? 0) + 1 + Math.floor(Math.random() * 3)) % 4;
        setNoPosition({ corner, left: corner % 2 ? right : 12, top: corner >= 2 ? bottom : 12 });
      } else {
        setNoPosition({ left: 12 + Math.random() * (right - 12), top: 12 + Math.random() * (bottom - 12) });
      }
    }
  }
  const isFinished = scene === 'reply' || scene === 'complete';
  const hasPlanOptions = followUp?.type === 'date_plan' || (followUp?.type === 'two_options' && !!followUp.option1 && !!followUp.option2);
  const memories = (proposal.media || []).filter(({ kind }) => kind === 'photo');
  const voice = proposal.media?.find(({ kind }) => kind === 'voice');
  if (voice) memories.push(voice);
  const moment = memories[momentIndex];
  const afterIntro = memories.length ? 'story' : 'question';

  return (
    <div className={`letter-experience${preview ? ' letter-experience-preview' : ''}`} data-letter-theme={theme.id}>
      <article className="letter-paper" data-scene={scene}>
        <div className="letter-corner letter-corner-top" aria-hidden="true" />
        <div className="letter-corner letter-corner-bottom" aria-hidden="true" />
        {scene === 'envelope' && (
          <>
            <LetterEnvelope theme={theme.id} />
            <h1 className="letter-title">A letter for {recipientName}</h1>
            {senderName && <p className="letter-byline">With love, {senderName}</p>}
            <button className="site-button" onClick={() => setScene(intro ? 'intro' : afterIntro)}><Mail size={18} /> Open letter</button>
          </>
        )}
        {scene === 'intro' && (
          <>
            <h1 className="letter-title" tabIndex={-1} ref={title}>Dear {recipientName},</h1>
            <p className="letter-message">{intro}</p>
            {signature && <p className="letter-signature">{signature}</p>}
            <button className="site-button" onClick={() => setScene(afterIntro)}>Continue <ArrowRight size={18} /></button>
          </>
        )}
        {scene === 'story' && (
          <>
            <h1 className="letter-title" tabIndex={-1} ref={title}>
              {moment?.kind === 'voice' ? 'A voice note for you' : `Memory ${momentIndex + 1}`}
            </h1>
            {moment?.kind === 'photo' && <>
              <StoryMedia key={moment.id || moment.key} item={moment} load={loadMedia} />
              {moment.date && <time dateTime={moment.date} className="text-sm block mt-3">{moment.date}</time>}
            </>}
            {moment?.kind === 'voice' && (listen
              ? <StoryMedia key={moment.id || moment.key} item={moment} load={loadMedia} />
              : <button className="site-button site-button-light" onClick={() => setListen(true)}>Load voice note</button>)}
            {moment && <p className="letter-message">{moment.text}</p>}
            <div className="letter-actions">
              {momentIndex > 0 && <button className="site-button site-button-light" onClick={() => setMomentIndex(momentIndex - 1)}>Previous</button>}
              {momentIndex < memories.length - 1 && <button className="site-button" onClick={() => setMomentIndex(momentIndex + 1)}>Next memory</button>}
              <button className={`site-button${momentIndex < memories.length - 1 ? ' site-button-light' : ''}`} onClick={() => setScene('question')}>Go to the question</button>
            </div>
          </>
        )}
        {scene === 'question' && (
          <>
            {visual ? <img className="letter-photo" src={visual} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />
              : <div className="letter-emblem" aria-hidden="true">{icon || '♡'}</div>}
            <h1 className="letter-title" tabIndex={-1} ref={title}>{question}</h1>
            {!intro && signature && <p className="letter-signature">{signature}</p>}
            <div className="letter-actions" aria-busy={saving}>
              <button type="button" className="site-button letter-yes"
                style={{ '--yes-scale': buttonAnimation === 'grow' ? Math.min(1.24, 1 + attempts * 0.06) : 1 }}
                onClick={() => sendReply('yes')} disabled={saving || failedAnswer === 'not_now'}>Yes</button>
              <button type="button" className="site-button site-button-light" onClick={() => sendReply('not_now')} disabled={saving || failedAnswer === 'yes'}>Not now</button>
            </div>
            {saving && <p className="letter-status" role="status">Saving your reply…</p>}
            {error && <div className="letter-error" role="alert">{error} <button type="button" className="text-button" onClick={() => sendReply(failedAnswer)} disabled={saving}>Retry</button></div>}
            {playful && (
              <div className="letter-play-area">
                <button type="button" className="letter-play-button" data-animation={buttonAnimation}
                  data-moving={Boolean(noPosition)} aria-label="Playful No"
                  style={{ '--no-left': `${noPosition?.left ?? 0}px`, '--no-top': `${noPosition?.top ?? 0}px`,
                    '--no-scale': buttonAnimation === 'shrink' ? Math.max(0.35, 1 - attempts * 0.12) : 1 }}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse') moveNo(event); }}
                  onClick={(event) => { if (event.detail === 0 || event.pointerType !== 'mouse') moveNo(event); }}>
                  No
                </button>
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
            {!preview && calendarPlan && <CalendarDownload plan={calendarPlan} />}
            {accepted && scene === 'reply' && hasPlanOptions &&
              <LetterPlan followUp={followUp} onSave={sendPlan} onSkip={() => setScene('complete')} saving={saving} error={error} />}
          </>
        )}
      </article>
    </div>
  );
}
