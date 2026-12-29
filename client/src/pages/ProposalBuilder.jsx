import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ProposalLetter from '../components/ProposalLetter';
import ShareProposal from '../components/ShareProposal';
import StoryEditor from '../components/StoryEditor';
import { api, apiError } from '../services/api';
import { proposalLink } from '../services/proposalLink';
import { getLetterTemplate, getLetterTheme, letterTemplates, letterThemes } from '../proposals/presets';
import { formatLetterTime, localDateInput, localTimeZone } from '../proposals/schedule';
import './ProposalBuilder.css';

const questionIdeas = [
  'Would you go on a date with me?',
  'Will you be my Valentine?',
  'Can I take you out for coffee?',
  'Will you be my girlfriend?',
  'Will you be my boyfriend?',
  'Will you marry me?',
];
const originalGifs = [
  ['Beating heart', 'beating-heart'],
  ['Love note', 'love-note'],
  ['Flower bouquet', 'flower-bouquet'],
  ['Love confetti', 'love-confetti'],
  ['Blowing a kiss', 'blowing-a-kiss'],
];
const gifs = [
  ...originalGifs.map(([name, file]) => {
    const thumbnail = `/reactions/${file}.gif`;
    return [name, `https://speciallyo.web.app${thumbnail}`, thumbnail];
  }),
  ['Love bear', 'https://media.giphy.com/media/c76IJLufpNwSULPk77/giphy.gif'],
  ['Hugging cats', 'https://media.giphy.com/media/MDJ9IbxxvDUQM/giphy.gif'],
  ['Peach & Goma', 'https://media.giphy.com/media/LHZyixOnHwDDy/giphy.gif'],
  ['Puppy eyes', 'https://media.giphy.com/media/uw0KqTWZPAhuU/giphy.gif'],
  ['Anime love', 'https://media.giphy.com/media/26FLdmIp6wJr91JAI/giphy.gif'],
];
const symbols = [
  ['♡', 'Heart'], ['💖', 'Sparkling heart'], ['🌹', 'Rose'], ['💌', 'Love letter'],
  ['💍', 'Ring'], ['🧸', 'Teddy bear'], ['✨', 'Sparkles'], ['🥰', 'Smiling face with hearts'],
  ['🍓', 'Strawberry'], ['🍫', 'Chocolate'], ['🎀', 'Ribbon'],
];
const animations = [
  ['none', 'None', 'Skip the extra playful No button.'],
  ['evader', 'Full-Screen Runaway', 'No moves to a new spot across the screen.'],
  ['shrink', 'Shrinking No', 'No gets smaller each time it is approached.'],
  ['grow', 'Growing Yes', 'Yes gets bigger each time No is approached.'],
  ['teleport', 'Screen Teleportation', 'No jumps between the corners of the screen.'],
];
const replyOptions = [
  ['letter_only', 'Show confirmation'],
  ['date_plan', 'Offer a date planner'],
  ['two_options', 'Offer two choices'],
];
const defaultFollowUp = { type: 'letter_only', note: '', option1: '', option2: '', twoOptionsPrompt: '' };
const newProposal = {
  recipientName: '', senderName: '', intro: '', signature: '', question: questionIdeas[0], slug: '',
  icon: '♡', gifUrl: '', spotifyUrl: '', buttonAnimation: 'none', followUp: defaultFollowUp,
};
const steps = ['Write', 'Personalize', 'Share'];

function ChoiceChips({ label, name, value, onChange, options, description }) {
  return (
    <fieldset className="builder-choices" aria-describedby={description ? `${name}-description` : undefined}>
      <legend>{label}</legend>
      <div className="builder-chips">
        {options.map(({ id, label: text, icon, image, theme }) => (
          <label key={id} className="builder-chip" data-letter-theme={theme}>
            <input type="radio" name={name} value={id} checked={value === id} onChange={onChange}
              aria-label={icon ? text : undefined} />
            <span className="builder-chip-face">
              {theme && <span className="builder-chip-swatch" aria-hidden="true" />}
              {image && <img src={image} alt="" loading="lazy" />}
              {icon ? <span className="builder-chip-symbol" aria-hidden="true">{icon}</span> : text}
            </span>
          </label>
        ))}
      </div>
      {description && <p className="builder-choice-hint" id={`${name}-description`}>{description}</p>}
    </fieldset>
  );
}

function Editor({ proposal, template, showPreview = false }) {
  const initial = proposal ? {
    ...newProposal, ...proposal, senderName: proposal.senderName || '', intro: proposal.intro || '',
    signature: proposal.signature || '', theme: getLetterTheme(proposal.theme).id,
    gifUrl: proposal.gifUrl || '', spotifyUrl: proposal.spotifyUrl || '',
    followUp: proposal.followUp || defaultFollowUp,
  } : {
    ...newProposal, question: template.question, intro: template.intro, theme: template.theme,
    followUp: { ...defaultFollowUp, type: template.followUpType },
  };
  const [form, setForm] = useState(initial);
  const [starter, setStarter] = useState(template);
  const [record, setRecord] = useState(proposal);
  const [media, setMedia] = useState(proposal?.media || []);
  const [mediaChanged, setMediaChanged] = useState(false);
  const ownerMedia = useCallback((mediaId, signal) => api.getOwnerMedia(record?.id, mediaId, signal), [record?.id]);
  const [opening, setOpening] = useState(() => localDateInput(proposal?.opensAt));
  const [expiry, setExpiry] = useState(() => localDateInput(proposal?.expiresAt));
  const [passcode, setPasscode] = useState('');
  const [removePasscode, setRemovePasscode] = useState(false);
  const [step, setStep] = useState(0);
  const [previewKey, setPreviewKey] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(showPreview);
  const [published, setPublished] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const heading = useRef(null);
  const pending = useRef(false);
  const navigate = useNavigate();

  const field = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  function selectTemplate(event) {
    const nextTemplate = getLetterTemplate(event.target.value);
    setForm((value) => ({
      ...value,
      question: value.question === starter.question ? nextTemplate.question : value.question,
      intro: value.intro === starter.intro ? nextTemplate.intro : value.intro,
      theme: value.theme === starter.theme ? nextTemplate.theme : value.theme,
      followUp: value.followUp.type === starter.followUpType ? { ...value.followUp, type: nextTemplate.followUpType } : value.followUp,
    }));
    setStarter(nextTemplate);
  }

  function selectTheme(event) {
    const theme = event.target.value;
    setForm((value) => ({ ...value, theme }));
    setPreviewOpen(true);
  }
  const followUp = (key) => (event) => setForm((value) => ({
    ...value, followUp: { ...value.followUp, [key]: event.target.value },
  }));
  const move = (nextStep) => {
    setError('');
    setStep(nextStep);
    heading.current?.focus();
  };

  async function save(publish) {
    if (pending.current) return;
    if (!form.recipientName.trim() || !form.question.trim()) {
      move(0);
      setError('Enter a recipient name and a question.');
      return;
    }
    if (media.some(({ text }) => !text.trim())) {
      move(1);
      setError('Add a caption to each photo and a transcript to the voice note.');
      return;
    }
    const changedOpening = opening !== localDateInput(record?.opensAt);
    const changedExpiry = expiry !== localDateInput(record?.expiresAt);
    const opensAt = changedOpening ? opening && new Date(opening) : record?.opensAt && new Date(record.opensAt);
    const expiresAt = changedExpiry ? expiry && new Date(expiry) : record?.expiresAt && new Date(record.expiresAt);
    if ((changedOpening && opening && localDateInput(opensAt) !== opening)
        || (changedExpiry && expiry && localDateInput(expiresAt) !== expiry)) {
      setError('Choose a valid time in your time zone.');
      return;
    }
    if (opensAt && expiresAt && opensAt >= expiresAt) {
      setError('Opening time must be before link expiry.');
      return;
    }
    setError('');
    pending.current = true;
    setSaving(true);
    try {
      const payload = {
        recipientName: form.recipientName, senderName: form.senderName || null, intro: form.intro || null,
        signature: form.signature.trim() || null, theme: form.theme,
        question: form.question, slug: record?.publishedAt ? undefined : form.slug.trim() || undefined,
        icon: form.icon, gifUrl: form.gifUrl.trim() || null, spotifyUrl: form.spotifyUrl.trim() || null,
        buttonAnimation: form.buttonAnimation, followUp: form.followUp,
        opensAt: changedOpening ? opensAt ? opensAt.toISOString() : null : undefined,
        expiresAt: changedExpiry ? expiresAt ? expiresAt.toISOString() : null : undefined,
        passcode: removePasscode ? null : passcode.trim() || undefined,
        notifyOnReply: Boolean(form.notifyOnReply),
      };
      const saved = record ? await api.updateProposal(record.id, payload) : await api.createProposal(payload);
      setRecord(saved.proposal);
      setPasscode('');
      setRemovePasscode(false);
      if (mediaChanged) {
        const result = await api.saveMedia(saved.proposal.id, media);
        setMedia(result.media);
        setMediaChanged(false);
      }
      if (publish) {
        const result = saved.proposal.published ? saved : await api.setStatus(saved.proposal.id, 'published');
        setRecord(result.proposal);
        setPublished(result.proposal);
      } else {
        navigate('/dashboard');
      }
    } catch (error) {
      setError(apiError(error, 'Could not save the proposal. Try again.'));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function next(event) {
    event.preventDefault();
    if (step === 2) save(true);
    else move(step + 1);
  }

  const previewProposal = { ...form, media, recipientName: form.recipientName.trim() || 'Maya' };

  return (
    <div className="site-shell site-page proposal-builder">
      <Link to="/dashboard" className="text-button mb-5"><ArrowLeft size={16} /> Your proposals</Link>
      <h1 ref={heading} tabIndex={-1} className="site-heading mb-5">
        {published ? 'Your letter is ready' : proposal ? 'Edit your proposal' : 'Write your proposal'}
      </h1>
      {published ? (
        <div className="site-panel max-w-xl">
          <p className="mb-4 flex items-center gap-2"><Check size={19} /> Published for {published.recipientName}</p>
          {published.opensAt && <p className="site-muted mb-4">Opening time <time dateTime={published.opensAt}>{formatLetterTime(published.opensAt)}</time></p>}
          <ShareProposal proposal={published} />
          <a className="text-button mt-4" href={proposalLink(published.slug)} target="_blank" rel="noreferrer">Open recipient page</a>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
          <form className="site-panel builder-form grid gap-5 min-w-0" onSubmit={next}>
            <ol className="builder-progress">
              {steps.map((label, index) => (
                <li key={label} aria-current={index === step ? 'step' : undefined}>{label}</li>
              ))}
            </ol>
            {error && <p role="alert" className="site-error">{error}</p>}
            <fieldset className="grid gap-4 min-w-0" disabled={saving}>
              {step === 0 && (
                <>
                  {!proposal && <ChoiceChips label="Template" name="template" value={starter.id} onChange={selectTemplate}
                    options={letterTemplates.map(({ id, name }) => ({ id, label: name }))} />}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="site-field">To<input value={form.recipientName} onChange={field('recipientName')} required maxLength={80} placeholder="Maya" /></label>
                    <label className="site-field">From (optional)<input value={form.senderName} onChange={field('senderName')} maxLength={80} placeholder="Alex" /></label>
                  </div>
                  <ChoiceChips label="Question ideas" name="question-idea" value={form.question} onChange={field('question')}
                    options={questionIdeas.map((question) => ({ id: question, label: question }))} />
                  <label className="site-field">Your question<input value={form.question} onChange={field('question')} required maxLength={250} placeholder="Write your own question" /></label>
                  <label className="site-field">Opening message (optional)<textarea rows={2} value={form.intro} onChange={field('intro')} maxLength={1000} /></label>
                </>
              )}
              {step === 1 && (
                <>
                  <ChoiceChips label="Letter theme" name="letter-theme" value={form.theme} onChange={selectTheme}
                    options={letterThemes.map(({ id, label }) => ({ id, label, theme: id }))} />
                  <ChoiceChips label="Letter symbol" name="letter-symbol" value={form.icon || '♡'} onChange={field('icon')}
                    options={(form.icon && !symbols.some(([icon]) => icon === form.icon)
                      ? [[form.icon, `Current symbol ${form.icon}`], ...symbols] : symbols)
                      .map(([icon, label]) => ({ id: icon, label, icon }))} />
                  <ChoiceChips label="No button evasion mode" name="no-animation" value={form.buttonAnimation || 'none'}
                    onChange={field('buttonAnimation')} options={animations.map(([id, label]) => ({ id, label }))}
                    description={animations.find(([id]) => id === (form.buttonAnimation || 'none'))?.[2]} />
                  <ChoiceChips label="After a Yes" name="reply-option" value={form.followUp.type} onChange={followUp('type')}
                    options={replyOptions.map(([id, label]) => ({ id, label }))} />
                  {form.followUp.type === 'two_options' && (
                    <>
                      <label className="site-field">Prompt<input maxLength={200} value={form.followUp.twoOptionsPrompt} onChange={followUp('twoOptionsPrompt')} /></label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="site-field">First choice<input required maxLength={120} value={form.followUp.option1} onChange={followUp('option1')} /></label>
                        <label className="site-field">Second choice<input required maxLength={120} value={form.followUp.option2} onChange={followUp('option2')} /></label>
                      </div>
                    </>
                  )}
                  <label className="site-field">Signature (optional)<input value={form.signature} onChange={field('signature')} maxLength={80} placeholder="Always, Alex" /></label>
                  <label className="site-field">Surprise note (optional)<textarea rows={3} value={form.followUp.note} onChange={followUp('note')} maxLength={5000} placeholder="A note to reveal after they say Yes" /></label>
                  <ChoiceChips label="Reaction GIF" name="reaction-gif" value={form.gifUrl} onChange={field('gifUrl')}
                    options={[{ id: '', label: 'None' }, ...gifs.map(([label, url, image = url]) => ({ id: url, label, image }))]} />
                  <label className="site-field">Image or GIF URL<input type="url" value={form.gifUrl} onChange={field('gifUrl')} placeholder="https://" /></label>
                  <label className="site-field">Spotify link<input type="url" value={form.spotifyUrl} onChange={field('spotifyUrl')} placeholder="https://open.spotify.com/…" /></label>
                  <StoryEditor media={media} load={ownerMedia} onChange={(update) => {
                    setMedia(update);
                    setMediaChanged(true);
                  }} />
                </>
              )}
              {step === 2 && (
                <>
                  <div>
                    <h2 className="font-semibold">Review and share</h2>
                  </div>
                  <label className="site-field">Custom link (optional)
                    <input value={form.slug} onChange={field('slug')} readOnly={Boolean(record?.publishedAt)}
                      pattern={record?.publishedAt ? undefined : '[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*'}
                      maxLength={64} minLength={3} placeholder="a-letter-for-maya" />
                  </label>
                  <label className="site-field">Passcode (optional)
                    <input type="password" value={passcode} minLength={6} maxLength={72}
                      autoComplete="new-password" disabled={removePasscode} onChange={(event) => setPasscode(event.target.value)}
                      placeholder={record?.hasPasscode ? 'Enter a new passcode to change it' : 'At least six characters'} />
                  </label>
                  {record?.hasPasscode && <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={removePasscode} onChange={(event) => setRemovePasscode(event.target.checked)} />
                    Remove existing passcode
                  </label>}
                  <label className="site-field">Opening time (optional)
                    <input type="datetime-local" value={opening} onChange={(event) => setOpening(event.target.value)} />
                  </label>
                  <label className="site-field">Link expiry (optional)
                    <input type="datetime-local" value={expiry} onChange={(event) => setExpiry(event.target.value)} />
                  </label>
                  <p className="site-muted text-sm">Times use your device’s time zone ({localTimeZone}). Leave the opening time blank to open immediately. Send any passcode separately from the link.</p>
                  <label className="flex items-start gap-2 text-sm">
                    <input className="mt-1" type="checkbox" checked={Boolean(form.notifyOnReply)}
                      onChange={(event) => { const checked = event.target.checked; setForm((value) => ({ ...value, notifyOnReply: checked })); }} />
                    Email me when this letter receives a reply
                  </label>
                </>
              )}
            </fieldset>
            <div className="flex flex-wrap gap-2 pt-2">
              {step > 0 && <button type="button" className="site-button site-button-light" onClick={() => move(step - 1)} disabled={saving}><ArrowLeft size={17} /> Back</button>}
              <button type="submit" className="site-button" disabled={saving}>{saving ? 'Saving…' : step < 2 ? 'Continue' : record?.published ? 'Save and share' : 'Publish proposal'} <ArrowRight size={17} /></button>
              {step === 2 && !record?.published && <button type="submit" className="site-button site-button-light" disabled={saving}
                onClick={(event) => { if (event.currentTarget.form.reportValidity()) { event.preventDefault(); save(false); } }}>Save draft</button>}
            </div>
          </form>
          <section className="grid gap-3 min-w-0 lg:sticky lg:top-24" aria-label="Letter preview">
            <button type="button" className="site-button site-button-light justify-self-start" onClick={() => setPreviewOpen((open) => !open)}>
              <Eye size={17} /> {previewOpen ? 'Hide preview' : 'Preview letter'}
            </button>
            {previewOpen && (
              <>
                <ProposalLetter key={previewKey} proposal={previewProposal} loadMedia={ownerMedia} preview
                  onReply={async (answer) => ({ answer, followUp: answer === 'yes' ? form.followUp : null })}
                  onPlan={async () => {}} />
                <button type="button" className="text-button justify-self-start" onClick={() => setPreviewKey((key) => key + 1)}>Restart preview</button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function EditProposal({ id, showPreview }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    api.getProposal(id).then(({ proposal }) => { if (active) setResult({ proposal }); }).catch((error) => {
      if (active) setResult({ error: apiError(error, 'Could not load this proposal.') });
    });
    return () => { active = false; };
  }, [id]);
  if (!result) return <p className="page-status" role="status">Loading your proposal…</p>;
  if (result.error) return <div className="site-shell site-page"><p role="alert" className="site-error">{result.error}</p><Link className="text-button mt-4" to="/dashboard">Your proposals</Link></div>;
  return <Editor proposal={result.proposal} showPreview={showPreview} />;
}

export default function ProposalBuilder() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const template = getLetterTemplate(params.get('template'));
  return id ? <EditProposal key={`${id}-${params.has('preview')}`} id={id} showPreview={params.has('preview')} />
    : <Editor key={`new-${template.id}`} template={template} />;
}
