import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import StoryMedia from '../components/StoryMedia';
import { api, apiError } from '../services/api';
import './Keepsake.css';

function PrintableLetter({ id }) {
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState([]);
  const [includeNote, setIncludeNote] = useState(false);
  const loadMedia = useCallback((mediaId, signal) => api.getOwnerMedia(id, mediaId, signal), [id]);

  useEffect(() => {
    let active = true;
    api.getProposal(id).then(({ proposal }) => { if (active) setResult({ proposal }); }).catch((error) => {
      if (active) setResult({ error: apiError(error, 'Could not load this keepsake.') });
    });
    return () => { active = false; };
  }, [id]);

  if (!result) return <p className="page-status" role="status">Loading your letter…</p>;
  if (result.error) return <p className="site-error site-shell mt-5" role="alert">{result.error}</p>;

  const { proposal } = result;
  const photos = proposal.media?.filter(({ kind }) => kind === 'photo') || [];
  const note = proposal.followUp?.note;
  const togglePhoto = (id) => setSelected((current) => current.includes(id)
    ? current.filter((item) => item !== id) : [...current, id]);

  return (
    <div className="keepsake site-shell site-page">
      <div className="keepsake-controls">
        <Link className="text-button" to="/dashboard"><ArrowLeft size={16} aria-hidden="true" /> Your proposals</Link>
        <div className="site-panel grid gap-3">
          <h1 className="site-heading">Print a keepsake</h1>
          <p className="site-muted text-sm">Print the letter or save it as a PDF from your browser.</p>
          {(photos.length > 0 || note) && (
            <fieldset className="grid gap-2 text-sm">
              <legend className="font-semibold mb-2">Include in the keepsake</legend>
              {photos.map((photo) => (
                <label key={photo.id} className="flex gap-2 items-start">
                  <input className="mt-1" type="checkbox" checked={selected.includes(photo.id)} onChange={() => togglePhoto(photo.id)} />
                  <span className="wrap-anywhere">{photo.text}</span>
                </label>
              ))}
              {note && <label className="flex gap-2 items-center">
                <input type="checkbox" checked={includeNote} onChange={(event) => setIncludeNote(event.target.checked)} />
                Surprise note
              </label>}
            </fieldset>
          )}
          <button type="button" className="site-button justify-self-start" onClick={() => window.print()}>
            <Printer size={17} aria-hidden="true" /> Print or save PDF
          </button>
        </div>
      </div>
      <article className="keepsake-paper" aria-label="Printable letter">
        <span aria-hidden="true" className="keepsake-heart">♡</span>
        <h2>A letter for {proposal.recipientName}</h2>
        {proposal.senderName && <p className="keepsake-sender">From {proposal.senderName}</p>}
        {proposal.intro && <p>{proposal.intro}</p>}
        <p className="keepsake-question">{proposal.question}</p>
        {proposal.signature && <p className="keepsake-sender">{proposal.signature}</p>}
        {photos.filter(({ id }) => selected.includes(id)).map((photo) => (
          <figure key={photo.id}>
            <StoryMedia item={photo} load={loadMedia} />
            <figcaption>{photo.date && <time dateTime={photo.date}>{photo.date} · </time>}{photo.text}</figcaption>
          </figure>
        ))}
        {includeNote && note && <section className="keepsake-note"><h3>Surprise note</h3><p>{note}</p></section>}
      </article>
    </div>
  );
}

export default function Keepsake() {
  const { id } = useParams();
  return <PrintableLetter key={id} id={id} />;
}
