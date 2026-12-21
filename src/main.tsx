import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import UpdateBanner from './components/UpdateBanner.tsx';
import {installTauriBridge} from './tauriBridge.ts';
import './index.css';

// Must run before <App /> renders so the app sees the desktop bridge.
installTauriBridge();

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <UpdateBanner />
  </>,
);
