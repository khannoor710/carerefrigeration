import '@fontsource-variable/manrope/index.css';
import './site.css';
import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import { trackTraffic } from './services/traffic';
const root = document.getElementById('root')!;
const path = location.pathname
  .replace(/\/index\.html$/, '/')
  .replace(/^\/admin\.html$/, '/admin')
  .toLowerCase();
const app = (
  <React.StrictMode>
    <App path={path} />
  </React.StrictMode>
);
if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);
if (!path.startsWith('/admin')) trackTraffic();
