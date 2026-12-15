import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, QrCode, X } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { proposalLink } from '../services/proposalLink';

export default function ShareProposal({ proposal }) {
  const [status, setStatus] = useState('');
  const dialog = useRef(null);
  const canvas = useRef(null);
  const link = proposalLink(proposal.slug);

  useEffect(() => {
    const current = dialog.current;
    return () => { if (current?.open) current.close(); };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus('Link copied.');
    } catch {
      setStatus('Select the link above to copy it.');
    }
  }

  function download() {
    if (!canvas.current) return;
    const anchor = document.createElement('a');
    anchor.href = canvas.current.toDataURL('image/png');
    anchor.download = `speciallyo-${proposal.slug.replace(/[^a-z0-9-]+/gi, '-')}.png`;
    anchor.click();
  }

  return (
    <div className="grid gap-3">
      <label className="site-field">Share link<input readOnly value={link} onFocus={(event) => event.target.select()} /></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="site-button" onClick={copy}><Copy size={17} /> Copy link</button>
        <button type="button" className="site-button site-button-light" onClick={() => dialog.current?.showModal()}><QrCode size={17} /> QR code</button>
      </div>
      {status && <p role="status" className="text-sm site-muted">{status}</p>}
      <dialog ref={dialog} aria-label={`QR code for ${proposal.recipientName}`} className="site-panel fixed inset-0 m-auto w-[min(23rem,calc(100%_-_2rem))] backdrop:bg-[#40202a66]">
        <div className="flex justify-between gap-2 items-center">
          <h2 className="font-semibold">Share by QR code</h2>
          <button type="button" className="site-button site-button-light" aria-label="Close QR code" onClick={() => dialog.current?.close()}><X size={17} /></button>
        </div>
        <QRCodeCanvas ref={canvas} value={link} size={384} marginSize={4} level="M" className="my-4 max-w-full h-auto!" />
        <button type="button" className="site-button" onClick={download}><Download size={17} /> Download PNG</button>
      </dialog>
    </div>
  );
}
