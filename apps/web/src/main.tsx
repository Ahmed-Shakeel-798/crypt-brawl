import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { unlockAudio } from './lib/sfx.js';
// Card typography (self-hosted, open licence): Cinzel for names, EB Garamond for rules text.
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/800.css';
import '@fontsource/eb-garamond/500.css';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// Browsers only allow sound after a click or key press: switch it on at the first one.
const unlock = () => {
  unlockAudio();
  window.removeEventListener('pointerdown', unlock);
  window.removeEventListener('keydown', unlock);
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
