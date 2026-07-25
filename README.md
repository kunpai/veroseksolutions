# Verosek Solutions - Sprite Poop Collector Game

A fast-paced, retro-style arcade game built for Reddit Devvit.

## Overview
**Sprite Poop Collector** is a fun arcade experience where players navigate using keyboard (WASD / Arrow keys) or mobile touch controls to collect items while avoiding dynamic laser hazards (`💸`), collecting Verosek logo powerups (`pics/verosek.svg`) that spawn bouncing helper sprites, and picking up heart items (`❤️`) to restore lives.

## Features
- **Responsive Layout**: Designed for seamless gameplay across mobile and web iframe views on Reddit.
- **Audio Synthesizer & SFX**: Features Web Audio API ukulele background melody loop alongside retro sound effects.
- **High Score Tracking**: Persistent high score saved locally.
- **Fluid Mechanics**: Frame-rate independent movement physics with smooth acceleration and friction damping.

## Tech Stack
- **Frontend**: React 19, HTML5 Canvas, Tailwind CSS, Vite
- **Backend & Server**: Node.js v22 (Devvit serverless environment), Hono, tRPC v11

## Commands
- `npm run dev`: Starts Vite watch mode for development
- `npm run type-check`: Type checks TypeScript code
- `npm run lint`: Checks ESLint code quality
- `npm run build`: Compiles production assets for client and server
