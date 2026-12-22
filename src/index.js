import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import * as serviceWorkerRegistration from './serviceWorkerRegistration';
import reportWebVitals from './reportWebVitals';

const root = ReactDOM.createRoot(document.getElementById('root'));

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// O registro do service worker fica desativado: o painel depende de dados ao vivo
// e uma versão antiga em cache poderia mostrar informação desatualizada.
serviceWorkerRegistration.unregister();

reportWebVitals();
