import React from 'react';
import { Link } from 'react-router-dom';
import ProposalLetter from '../components/ProposalLetter';

const demo = {
  recipientName: 'Maya',
  senderName: 'Alex',
  intro: 'I still think about that afternoon we got caught in the rain and stayed out anyway.',
  question: 'Would you go on a date with me?',
  icon: '♡',
  buttonAnimation: 'evader',
};

export default function Demo() {
  return (
    <div className="site-shell site-page grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link className="text-button" to="/">Speciallyo</Link>
        <Link className="site-button" to="/create">Create a proposal</Link>
      </div>
      <ProposalLetter preview proposal={demo} onReply={async (answer) => ({
        answer,
        followUp: answer === 'yes' ? { type: 'two_options', note: 'I’m glad I asked.', twoOptionsPrompt: 'What sounds good?', option1: 'Coffee and a walk', option2: 'Dinner and a movie' } : null,
      })} onPlan={async () => {}} />
    </div>
  );
}
