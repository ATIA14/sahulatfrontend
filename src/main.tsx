import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Old tabs from port 3000 cannot reach the API after the app moved to 3001.
// Redirect them once so register/login requests hit the running server.
if (
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
  window.location.port === '3000'
) {
  window.location.replace(
    `${window.location.protocol}//${window.location.hostname}:3001${window.location.pathname}${window.location.search}${window.location.hash}`
  );
} else {
  createRoot(document.getElementById('root')!).render(<App />);
}
