import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ProposalLetter from '../components/ProposalLetter';
import { getLetterTemplate, templatePath } from '../proposals/presets';
import { useAuthStore } from '../store/authStore';

export default function Demo() {
  const [params] = useSearchParams();
  const template = getLetterTemplate(params.get('template'));
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const demo = {
    recipientName: 'Maya', senderName: 'Alex', signature: 'Always, Alex',
    intro: template.example || template.intro, question: template.question,
    icon: '♡', theme: template.theme, buttonAnimation: template.id === 'classic-letter' ? 'evader' : 'none',
  };
  return (
    <div className="site-shell site-page grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link className="text-button" to="/templates">All templates</Link>
        <Link className="site-button" to={isAuthenticated ? templatePath(template.id) : '/register'}
          state={{ from: templatePath(template.id) }}>Use {template.name}</Link>
      </div>
      <ProposalLetter key={template.id} preview proposal={demo} onReply={async (answer) => ({
        answer,
        followUp: answer === 'yes' ? { type: template.followUpType, note: 'I’m glad I asked.' } : null,
      })} onPlan={async () => {}} />
    </div>
  );
}
