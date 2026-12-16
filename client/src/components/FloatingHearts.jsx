import React from 'react';
import { useLocation } from 'react-router-dom';

const symbols = ['💖', '💕', '✨', '🌸', '💘', '🌹', '💌', '🧸', '🍓'];
const hearts = Array.from({ length: 22 }, (_, index) => ({
  symbol: symbols[index % symbols.length],
  left: `${(index * 37 + 4) % 96}%`,
  fontSize: `${16 + (index * 7) % 20}px`,
  animationDelay: `-${(index * 3) % 19}s`,
  animationDuration: `${10 + (index * 5) % 12}s`,
}));

export default function FloatingHearts() {
  const { pathname } = useLocation();
  if (/^\/(p|propose)\//.test(pathname) || pathname === '/demo') return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden motion-reduce:hidden">
      {hearts.map(({ symbol, ...style }, index) => <span key={index} className="floating-heart" style={style}>{symbol}</span>)}
    </div>
  );
}
