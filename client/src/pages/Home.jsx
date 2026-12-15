import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function Home() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  return (
    <section className="site-shell min-h-[75svh] grid lg:grid-cols-[1fr_0.9fr] gap-8 lg:gap-16 items-center py-10 md:py-18">
      <div>
        <h1 className="site-heading home-title">Ask with a letter.</h1>
        <p className="site-muted max-w-[37ch] my-5 text-lg leading-relaxed">
          Write a personal note, add your question, and share it as a link or QR code. Their reply comes back to you.
        </p>
        <div className="flex flex-wrap gap-3 items-center">
          <Link className="site-button" to={isAuthenticated ? '/create' : '/register'} state={{ from: '/create' }}>Create a proposal <ArrowRight size={17} /></Link>
        </div>
      </div>
      <div className="rounded-[1.5rem] bg-[#f3e3d8] p-6 sm:p-10">
        <div aria-label="Sample proposal for Maya" className="mx-auto max-w-sm border border-[#dfc8b6] rounded-sm bg-[#fffaf0] px-6 py-8 sm:py-11 text-center shadow-xl shadow-[#79364e18]">
          <p className="mb-3 text-sm text-[#75514e] italic">For Maya, from Alex</p>
          <span className="inline-grid place-items-center w-14 h-14 rounded-full bg-[#f6e4dc] text-[#882440] text-2xl" aria-hidden="true">♡</span>
          <p className="my-5 text-3xl sm:text-4xl leading-tight font-[family-name:var(--site-serif)]">Would you go on a date with me?</p>
          <Link className="site-button site-button-light" to="/demo">Try this letter <ArrowRight size={17} /></Link>
        </div>
      </div>
    </section>
  );
}
