import React from 'react';
import { Flower2, Gem, Heart, MoonStar, Sprout, Sun } from 'lucide-react';
import './ProposalLetter.css';

const seals = {
  rose: Heart, garden: Sprout, golden: Sun, midnight: Gem,
  'cherry-blossom': Flower2, 'red-velvet': Heart, 'lavender-dream': MoonStar,
};

export default function LetterEnvelope({ theme }) {
  const Seal = seals[theme] || Heart;
  return <div className="letter-envelope" aria-hidden="true"><span><Seal size={22} fill={theme === 'rose' || theme === 'red-velvet' ? 'currentColor' : 'none'} /></span></div>;
}
