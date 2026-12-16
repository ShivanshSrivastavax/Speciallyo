import React, { useEffect, useState } from 'react';

export default function StoryMedia({ item, load }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let url;
    Promise.resolve(item.file || load(item.id, controller.signal)).then((blob) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setResult({ url });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ error: true });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.file, item.id, load]);

  if (!result) return <p className="text-sm" role="status">Loading {item.kind === 'photo' ? 'photo' : 'voice note'}…</p>;
  if (result.error) return <p className="text-sm" role="status">This media couldn’t be loaded.</p>;
  return item.kind === 'photo'
    ? <img src={result.url} className="mx-auto max-h-88 w-auto max-w-full rounded-2xl object-contain" alt="" />
    : <audio src={result.url} controls preload="none" className="mx-auto w-full max-w-sm" aria-label="Voice note" />;
}
