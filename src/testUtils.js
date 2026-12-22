import { render } from '@testing-library/react';
import React from 'react';
import App from './App';

const base64url = (obj) => btoa(JSON.stringify(obj)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Token de mentira só com a data de validade, suficiente para o painel considerar a sessão válida. */
export function fakeToken(expiresInSeconds = 3600) {
  return `${base64url({ alg: 'HS256' })}.${base64url({ sub: '1', exp: Math.floor(Date.now() / 1000) + expiresInSeconds })}.assinatura`;
}

export function startSession(role = 'ATENDENTE') {
  localStorage.setItem(
    'app193.session',
    JSON.stringify({ token: fakeToken(), user: { id: 9, name: 'Henrique Duarte', email: 'h@cbm.mt.gov.br', role } }),
  );
}

export const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

/**
 * Simula a API: chaves "MÉTODO /caminho" com a resposta ou uma função `(options, url)` que a gera.
 * Sem mock para a rota, responde 404 com o nome da rota (ajuda a achar o que faltou).
 */
export function mockApi(routes) {
  global.fetch = jest.fn(async (url, options = {}) => {
    const parsed = new URL(url);
    const handler = routes[`${options.method || 'GET'} ${parsed.pathname}`];
    if (!handler) return reply(404, { message: `sem mock para ${options.method || 'GET'} ${parsed.pathname}` });
    return typeof handler === 'function' ? handler(options, parsed) : handler;
  });
}

/** Chamadas feitas à API (método, caminho, consulta e corpo), na ordem. */
export function apiCalls() {
  return global.fetch.mock.calls.map(([url, options = {}]) => {
    const parsed = new URL(url);
    return {
      method: options.method || 'GET',
      path: parsed.pathname,
      query: Object.fromEntries(parsed.searchParams.entries()),
      body: options.body ? JSON.parse(options.body) : undefined,
    };
  });
}

export const occurrence = (overrides = {}) => ({
  id: 148,
  createdAt: new Date(Date.now() - 4 * 60000).toISOString(),
  natOco: 'Incêndio',
  description: 'Fogo na cozinha',
  statusOccurrence: 'REGISTRADO',
  priority: 'ALTA',
  isTrote: false,
  address: 'Rua H2, 1577',
  geoLat: null,
  geoLong: null,
  hasVictim: true,
  victimsQuantity: 2,
  conditionVictim: 'Ferida (Grave)',
  informant: { id: 1, name: 'Maria Souza', phone: '66999112233', email: null, cpf: '***.456.789-**', address: null },
  times: { dispatchSeconds: null, responseSeconds: null, totalSeconds: null },
  responses: [],
  ...overrides,
});

export const counts = { open: 1, registrado: 1, atendendo: 0 };
export const listReply = (items) => reply(200, { items, total: items.length, page: 1, pageSize: 25, counts });

export const vehicle = (overrides = {}) => ({
  id: 1,
  placa: 'ABC1D23',
  prefix: 'ABT-01',
  type: 'Auto Bomba',
  model: 'Atego',
  description: null,
  status: 'DISPONIVEL',
  active: true,
  ...overrides,
});

export const internalUser = (overrides = {}) => ({
  id: 21,
  name: 'Carlos Eduardo Lima',
  email: 'carlos@cbm.mt.gov.br',
  cpf: '***.982.247-**',
  phone: '66999112233',
  role: 'ATENDENTE',
  matricula: '123456',
  position: 'Soldado',
  active: true,
  createdBy: null,
  ...overrides,
});

/** Abre o painel já nesse endereço. */
export function go(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

/** Simula a largura da janela: `matches` diz se "(max-width: 900px)" vale (celular e tablet). */
export function mockNarrowScreen(narrow) {
  window.matchMedia = jest.fn((query) => ({
    matches: narrow && query.includes('max-width: 900px'),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }));
}

export function resetScreen() {
  delete window.matchMedia;
}
