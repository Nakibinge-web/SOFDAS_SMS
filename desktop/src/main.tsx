import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './desktop.css';
import { App } from '../../web/src/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App routerType="hash" />
  </StrictMode>
);
