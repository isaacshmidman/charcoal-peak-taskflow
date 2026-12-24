// @ts-nocheck
/**
 * @file Starts the app on the page. There is one of these for each design:
 * asked for as `@/start.jsx?earlier`, every import below is the earlier
 * design's own file where it has one (vite.earlier.js).
 */
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/styles/zephyrly.css'
import '@/index.css'
import { chosenDesign } from '@/lib/design'
import { listenForErrors } from '@/lib/report-error'
import { hydrateOfflineCopy } from '@/lib/offlineCache'
import { syncOfflineQueryCache } from '@/lib/query-client'

listenForErrors();

if ('serviceWorker' in navigator) {
  const register = () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
    // The worker keeps the present design for offline; the earlier one only
    // where it is used.
    if (chosenDesign() === "earlier") {
      navigator.serviceWorker.ready.then((worker) => worker.active?.postMessage({ type: "keep-earlier-design" })).catch(() => {});
    }
  };
  // This file is fetched by main.jsx, so the page may have loaded already.
  if (document.readyState === "complete") register();
  else window.addEventListener('load', register);
}

// The lists kept on this device are read into memory first (they are in
// IndexedDB, which answers a moment later), so the first screen is drawn
// with them rather than empty and then filled.
const root = ReactDOM.createRoot(document.getElementById('root'));
hydrateOfflineCopy().then((fromDisk) => {
  if (fromDisk) syncOfflineQueryCache();
  root.render(<App />);
});
