// Endereço base da API. Definido pela variável de ambiente REACT_APP_API_URL
// (veja .env.example). Sem ela, usa a API local de desenvolvimento.
export const API_URL = (process.env.REACT_APP_API_URL || 'http://localhost:8080').replace(/\/+$/, '');
