import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { setupInstall } from './lib/install';
import { setupSmoothDetails } from './lib/smoothDetails';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/room.css';
import './styles/screens.css';

// iOS Safari は user-scalable=no を無視するので 2本指の拡大はここで止める
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

setupInstall();
setupSmoothDetails('details.more-card');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
