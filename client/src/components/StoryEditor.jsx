import React, { useEffect, useRef, useState } from 'react';
import StoryMedia from './StoryMedia';

const photoTypes = 'image/jpeg,image/png,image/webp';
const voiceTypes = 'audio/*,.m4a,.webm';

async function preparePhoto(file) {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('Could not resize photo.')), 'image/webp', 0.86
    ));
  } finally {
    image.close();
  }
}

function VoiceRecorder({ onFile }) {
  const session = useRef(null);
  const mounted = useRef(false);
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const active = session.current;
      if (!active) return;
      clearTimeout(active.timer);
      active.stream.getTracks().forEach((track) => track.stop());
      session.current = null;
    };
  }, []);

  async function record() {
    setError('');
    setState('starting');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      const active = { recorder, stream, timer: null };
      const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
      recorder.addEventListener('dataavailable', ({ data }) => { if (data.size) chunks.push(data); });
      recorder.addEventListener('stop', () => {
        clearTimeout(active.timer);
        stream.getTracks().forEach((track) => track.stop());
        if (session.current !== active) return;
        session.current = null;
        setState('idle');
        const blob = new Blob(chunks, { type: recorder.mimeType });
        if (blob.size) onFile(blob);
        else setError('The recording was empty. Try again or upload a file.');
      });
      session.current = active;
      recorder.start();
      active.timer = setTimeout(stop, 45_000);
      setState('recording');
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      session.current = null;
      if (mounted.current) {
        setState('idle');
        setError('Microphone unavailable. You can upload an audio file.');
      }
    }
  }

  return (
    <div className="grid gap-2">
      {typeof MediaRecorder !== 'undefined' && navigator.mediaDevices?.getUserMedia &&
        <button type="button" className="site-button site-button-light justify-self-start" disabled={state === 'starting'}
          onClick={state === 'recording' ? () => session.current?.recorder.stop() : record}>
          {state === 'starting' ? 'Opening microphone…' : state === 'recording' ? 'Stop recording' : 'Record voice note'}
        </button>}
      {error && <p className="site-error" role="alert">{error}</p>}
    </div>
  );
}

export default function StoryEditor({ media, onChange, load }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const photos = media.filter(({ kind }) => kind === 'photo');
  const voice = media.find(({ kind }) => kind === 'voice');
  const setPhotos = (items) => onChange((current) => [...items, ...current.filter(({ kind }) => kind === 'voice')]);
  const update = (item, patch) => onChange((current) => current.map((entry) => entry === item ? { ...entry, ...patch } : entry));
  const remove = (item) => onChange((current) => current.filter((entry) => entry !== item));
  function move(index, offset) {
    const ordered = [...photos];
    [ordered[index], ordered[index + offset]] = [ordered[index + offset], ordered[index]];
    setPhotos(ordered);
  }

  async function addPhoto(file, replacement) {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      if (!photoTypes.split(',').includes(file.type) || file.size > 15 * 1024 * 1024) throw new Error();
      const image = await preparePhoto(file);
      if (image.size > 3 * 1024 * 1024) throw new Error();
      const key = crypto.randomUUID();
      onChange((current) => {
        const item = { key, kind: 'photo', file: image, text: replacement?.text || '', date: replacement?.date };
        if (replacement) return current.map((entry) => (entry.id || entry.key) === (replacement.id || replacement.key)
          ? { ...entry, key: entry.key || entry.id, id: undefined, file: image } : entry);
        return current.filter(({ kind }) => kind === 'photo').length < 5 ? [...current, item] : current;
      });
    } catch {
      setError('Choose a JPEG, PNG, or WebP photo under 15 MB.');
    } finally {
      setBusy(false);
    }
  }

  function addVoice(file) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setError('Choose an audio file under 3 MB.');
      return;
    }
    setError('');
    const key = crypto.randomUUID();
    onChange((current) => [...current.filter(({ kind }) => kind === 'photo'), {
      key, kind: 'voice', file, text: current.find(({ kind }) => kind === 'voice')?.text || '',
    }]);
  }

  return (
    <details className="rounded-xl border border-rose-200 p-3" onInvalid={(event) => { event.currentTarget.open = true; }}>
      <summary className="font-semibold cursor-pointer">Photo story and voice note</summary>
      <div className="grid gap-4 mt-4">
        {error && <p className="site-error" role="alert">{error}</p>}
        {photos.map((item, index) => (
          <fieldset key={item.key || item.id} disabled={busy} className="grid gap-2 rounded-xl border border-rose-100 p-3">
            <legend className="font-semibold px-1">Memory {index + 1}</legend>
            <StoryMedia key={item.id || item.key} item={item} load={load} />
            <label className="site-field">Caption<input value={item.text} maxLength={300} required
              onChange={(event) => update(item, { text: event.target.value })} /></label>
            <label className="site-field">Date (optional)<input type="date" value={item.date || ''} onChange={(event) => update(item, { date: event.target.value })} /></label>
            <label className="site-field">Replace photo<input type="file" accept={photoTypes} onChange={(event) => { addPhoto(event.target.files[0], item); event.target.value = ''; }} /></label>
            <div className="flex flex-wrap gap-3 text-sm">
              {index > 0 && <button type="button" className="text-button" onClick={() => move(index, -1)}>Move up</button>}
              {index < photos.length - 1 && <button type="button" className="text-button" onClick={() => move(index, 1)}>Move down</button>}
              <button type="button" className="text-button" onClick={() => remove(item)}>Remove photo</button>
            </div>
          </fieldset>
        ))}
        {photos.length < 5 && <label className="site-field">Add photo<input type="file" accept={photoTypes} disabled={busy} onChange={(event) => { addPhoto(event.target.files[0]); event.target.value = ''; }} /></label>}
        {busy && <p role="status">Preparing photo…</p>}
        <VoiceRecorder onFile={addVoice} />
        <label className="site-field">{voice ? 'Replace voice note' : 'Upload voice note'}<input type="file" accept={voiceTypes} onChange={(event) => { addVoice(event.target.files[0]); event.target.value = ''; }} /></label>
        {voice && <>
          <StoryMedia key={voice.key || voice.id} item={voice} load={load} />
          <label className="site-field">Voice note transcript<textarea value={voice.text} maxLength={2000} rows={3} required
            onChange={(event) => update(voice, { text: event.target.value })} /></label>
          <button type="button" className="text-button justify-self-start" onClick={() => remove(voice)}>Remove voice note</button>
        </>}
      </div>
    </details>
  );
}
