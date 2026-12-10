import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import './index.css';
import { StandaloneFlashNotesApp } from './flashnotes/StandaloneFlashNotesApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StandaloneFlashNotesApp />
  </StrictMode>,
);
