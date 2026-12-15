import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ProposalLetter from '../components/ProposalLetter';
import ShareProposal from '../components/ShareProposal';
import { api, apiError } from '../services/api';
import { proposalLink } from '../services/proposalLink';

const templates = [
  'Would you go on a date with me?',
  'Will you be my Valentine?',
  'Can I take you out for coffee?',
  'Will you be my girlfriend?',
  'Will you be my boyfriend?',
  'Will you marry me?',
];
const gifs = [
  ['Love bear', 'https://media.giphy.com/media/c76IJLufpNwSULPk77/giphy.gif'],
  ['Hugging cats', 'https://media.giphy.com/media/MDJ9IbxxvDUQM/giphy.gif'],
  ['Peach & Goma', 'https://media.giphy.com/media/LHZyixOnHwDDy/giphy.gif'],
  ['Puppy eyes', 'https://media.giphy.com/media/uw0KqTWZPAhuU/giphy.gif'],
  ['Anime love', 'https://media.giphy.com/media/26FLdmIp6wJr91JAI/giphy.gif'],
];
const defaultFollowUp = { type: 'letter_only', note: '', option1: '', option2: '', twoOptionsPrompt: '' };
const newProposal = {
  recipientName: '', senderName: '', intro: '', question: templates[0], slug: '',
  icon: '♡', gifUrl: '', spotifyUrl: '', buttonAnimation: 'none', followUp: defaultFollowUp,
};
const steps = ['Write', 'Personalize', 'Share'];

function Editor({ proposal }) {
  const initial = proposal ? {
    ...newProposal, ...proposal, senderName: proposal.senderName || '', intro: proposal.intro || '',
    gifUrl: proposal.gifUrl || '', spotifyUrl: proposal.spotifyUrl || '',
    followUp: proposal.followUp || defaultFollowUp,
  } : newProposal;
  const [form, setForm] = useState(initial);
  const [record, setRecord] = useState(proposal);
  const [step, setStep] = useState(0);
  const [previewKey, setPreviewKey] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [published, setPublished] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const heading = useRef(null);
  const pending = useRef(false);
  const navigate = useNavigate();

  const field = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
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
    setError('');
    pending.current = true;
    setSaving(true);
    try {
      const payload = {
        recipientName: form.recipientName, senderName: form.senderName || null, intro: form.intro || null,
        question: form.question, slug: record?.publishedAt ? undefined : form.slug.trim() || undefined,
        icon: form.icon, gifUrl: form.gifUrl.trim() || null, spotifyUrl: form.spotifyUrl.trim() || null,
        buttonAnimation: form.buttonAnimation, followUp: form.followUp,
      };
      const saved = record ? await api.updateProposal(record.id, payload) : await api.createProposal(payload);
      setRecord(saved.proposal);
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

  const previewProposal = { ...form, recipientName: form.recipientName.trim() || 'Maya' };

  return (
    <div className="site-shell site-page">
      <Link to="/dashboard" className="text-button mb-5"><ArrowLeft size={16} /> Your proposals</Link>
      <h1 ref={heading} tabIndex={-1} className="site-heading mb-5">
        {published ? 'Your letter is ready' : proposal ? 'Edit your proposal' : 'Write your proposal'}
      </h1>
      {published ? (
        <div className="site-panel max-w-xl">
          <p className="mb-4 flex items-center gap-2"><Check size={19} /> Published for {published.recipientName}</p>
          <ShareProposal proposal={published} />
          <a className="text-button mt-4" href={proposalLink(published.slug)} target="_blank" rel="noreferrer">Open recipient page</a>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr] lg:items-start">
          <form className="site-panel grid gap-4" onSubmit={next}>
            <ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm border-b border-[#e8d5c9] pb-3">
              {steps.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined}
                className={index === step ? 'font-bold text-[#882440]' : 'site-muted'}>{label}</li>)}
            </ol>
            {error && <p role="alert" className="site-error">{error}</p>}
            <fieldset className="grid gap-4 min-w-0" disabled={saving}>
              {step === 0 && (
                <>
                  <label className="site-field">To<input value={form.recipientName} onChange={field('recipientName')} required maxLength={80} placeholder="Maya" /></label>
                  <label className="site-field">From (optional)<input value={form.senderName} onChange={field('senderName')} maxLength={80} placeholder="Alex" /></label>
                  <label className="site-field">Start with a question
                    <select value={templates.includes(form.question) ? form.question : ''} onChange={field('question')}>
                      <option value="">Custom question</option>
                      {templates.map((template) => <option key={template}>{template}</option>)}
                    </select>
                  </label>
                  <label className="site-field">Your question<input value={form.question} onChange={field('question')} required maxLength={250} /></label>
                  <label className="site-field">Opening message (optional)<textarea rows={2} value={form.intro} onChange={field('intro')} maxLength={1000} /></label>
                </>
              )}
              {step === 1 && (
                <>
                  <label className="site-field">Surprise note (optional)<textarea rows={4} value={form.followUp.note} onChange={followUp('note')} maxLength={5000} /></label>
                  <p className="text-sm site-muted">The note appears after the recipient replies Yes.</p>
                  <details className="rounded-lg border border-[#e8d5c9] p-3" onInvalid={(event) => { event.currentTarget.open = true; }}>
                    <summary className="font-semibold cursor-pointer">Media and reply options</summary>
                    <div className="mt-4 grid gap-4">
                      <label className="site-field">Letter symbol<select value={form.icon || '♡'} onChange={field('icon')}>
                        {[...new Set([form.icon, '♡', '💖', '🌹', '💌', '💍', '🧸', '✨', '🥰', '🍓', '🍫', '🎀'].filter(Boolean))].map((icon) => <option key={icon}>{icon}</option>)}
                      </select></label>
                      <label className="site-field">Choose a GIF<select value={gifs.some(([, url]) => form.gifUrl === url) ? form.gifUrl : ''} onChange={field('gifUrl')}>
                        <option value="">Custom or none</option>{gifs.map(([name, url]) => <option key={url} value={url}>{name}</option>)}
                      </select></label>
                      <label className="site-field">Image or GIF URL<input type="url" value={form.gifUrl} onChange={field('gifUrl')} placeholder="https://" /></label>
                      <label className="site-field">Spotify link<input type="url" value={form.spotifyUrl} onChange={field('spotifyUrl')} placeholder="https://open.spotify.com/…" /></label>
                      <label className="site-field">Playful heart<select value={form.buttonAnimation || 'none'} onChange={field('buttonAnimation')}>
                        <option value="none">None</option><option value="evader">Dodge</option><option value="shrink">Shrink</option>
                        <option value="grow">Grow the Yes button</option><option value="teleport">Jump</option>
                      </select></label>
                      <label className="site-field">After a Yes<select value={form.followUp.type} onChange={followUp('type')}>
                        <option value="letter_only">Show confirmation</option><option value="date_plan">Offer a date planner</option><option value="two_options">Offer two choices</option>
                      </select></label>
                      {form.followUp.type === 'two_options' && (
                        <>
                          <label className="site-field">Prompt<input maxLength={200} value={form.followUp.twoOptionsPrompt} onChange={followUp('twoOptionsPrompt')} /></label>
                          <label className="site-field">First choice<input required maxLength={120} value={form.followUp.option1} onChange={followUp('option1')} /></label>
                          <label className="site-field">Second choice<input required maxLength={120} value={form.followUp.option2} onChange={followUp('option2')} /></label>
                        </>
                      )}
                    </div>
                  </details>
                </>
              )}
              {step === 2 && (
                <>
                  <div>
                    <h2 className="font-semibold">Review and share</h2>
                    <p className="site-muted mt-1 text-sm">Anyone with the published link can open the letter and respond.</p>
                  </div>
                  <label className="site-field">Custom link (optional)
                    <input value={form.slug} onChange={field('slug')} readOnly={Boolean(record?.publishedAt)}
                      pattern={record?.publishedAt ? undefined : '[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*'}
                      maxLength={64} minLength={3} placeholder="a-letter-for-maya" />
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
          <section className="grid gap-3" aria-label="Letter preview">
            <button type="button" className="site-button site-button-light justify-self-start" onClick={() => setPreviewOpen((open) => !open)}>
              <Eye size={17} /> {previewOpen ? 'Hide preview' : 'Preview letter'}
            </button>
            {previewOpen && (
              <>
                <ProposalLetter key={previewKey} proposal={previewProposal} preview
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

function EditProposal({ id }) {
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
  return <Editor proposal={result.proposal} />;
}

export default function ProposalBuilder() {
  const { id } = useParams();
  return id ? <EditProposal key={id} id={id} /> : <Editor key="new" />;
}
