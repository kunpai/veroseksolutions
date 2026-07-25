import './index.css';

import { context, navigateTo, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

export const Splash = () => {
  return (
    <div className="flex relative flex-col justify-between items-center min-h-screen p-4 bg-neutral-950 text-white font-sans overflow-hidden">
      {/* Header / Greeting */}
      <header className="flex items-center justify-between w-full max-w-md py-2 border-b border-neutral-800">
        <div className="flex items-center gap-2">
          <span className="text-xl">💩</span>
          <span className="font-bold text-orange-400 text-sm">Verosek Fun</span>
        </div>
        <span className="text-xs text-neutral-400">
          {context.username ? `Hey ${context.username} 👋` : 'Welcome Player 👋'}
        </span>
      </header>

      {/* Hero Card */}
      <main className="flex flex-col items-center justify-center my-auto p-6 bg-neutral-900/90 rounded-2xl border border-orange-500/30 shadow-2xl max-w-sm text-center backdrop-blur">
        <div className="relative mb-3 flex items-center justify-center">
          <div className="text-6xl animate-bounce">💩</div>
          <span className="absolute -top-2 -right-4 text-2xl">💸</span>
        </div>
        
        <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-amber-300 to-emerald-400 mb-2">
          Sprite Poop Collector
        </h1>

        <p className="text-xs text-neutral-300 mb-6 leading-relaxed">
          Collect items, grab Verosek logo powerups, and dodge money emoji lasers in this retro arcade challenge!
        </p>

        <button
          className="w-full py-3.5 px-6 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-lg rounded-xl shadow-lg transition-transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          <span>🎮</span>
          <span>Tap to Play</span>
        </button>
      </main>

      {/* Footer Nav */}
      <footer className="w-full flex justify-center gap-4 py-2 text-xs text-neutral-500 border-t border-neutral-800">
        <button
          className="hover:text-neutral-300 transition-colors cursor-pointer"
          onClick={() => navigateTo('https://verosek.solutions')}
        >
          Verosek.solutions
        </button>
        <span>|</span>
        <button
          className="hover:text-neutral-300 transition-colors cursor-pointer"
          onClick={() => navigateTo('https://developers.reddit.com/docs')}
        >
          Docs
        </button>
        <span>|</span>
        <button
          className="hover:text-neutral-300 transition-colors cursor-pointer"
          onClick={() => navigateTo('https://www.reddit.com/r/Devvit')}
        >
          r/Devvit
        </button>
      </footer>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
