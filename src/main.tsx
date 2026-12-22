import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Prevent pinch/gesture zoom on iOS & touch browsers
document.addEventListener(
  'gesturestart',
  (e) => e.preventDefault(),
  {passive: false},
);
document.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  },
  {passive: false},
);
// Prevent Ctrl/Cmd + wheel zoom on desktop
document.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
    }
  },
  {passive: false},
);
// Prevent Ctrl/Cmd + (+ / - / 0) keyboard zoom
document.addEventListener('keydown', (e) => {
  if (
    (e.ctrlKey || e.metaKey) &&
    (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')
  ) {
    e.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(<App />);
