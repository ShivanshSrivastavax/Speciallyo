import React from 'react';
import { Gem, Heart, Sprout, Sun } from 'lucide-react';
import './ProposalLetter.css';

const seals = { rose: Heart, garden: Sprout, golden: Sun, midnight: Gem };

export default function LetterEnvelope({ theme }) {
  const Seal = seals[theme] || Heart;
  return <div className="letter-envelope" aria-hidden="true"><span><Seal size={22} fill={theme === 'rose' ? 'currentColor' : 'none'} /></span></div>;
}
