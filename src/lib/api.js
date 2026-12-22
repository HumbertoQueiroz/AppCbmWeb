import { API_URL } from '../config/api';

const NETWORK_MESSAGE =
  'Não foi possível conectar ao servidor. Verifique a conexão e tente novamente. Em caso de urgência, ligue 193.';

const DEFAULT_MESSAGES = {
  400: 'Dados inválidos. Confira o que foi preenchido.',
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Você não tem permissão para esta ação.',
  404: 'Registro não encontrado.',
  409: 'A operação não pôde ser concluída porque o registro mudou. Atualize a tela.',
  413: 'O conteúdo enviado é grande demais. Reduza o texto e tente novamente.',
  429: 'Muitas tentativas. Aguarde um minuto e tente novamente.',
  431: 'O texto digitado é grande demais. Reduza e tente novamente.',
  500: 'Erro no servidor. Tente novamente em instantes.',
  503: 'Serviço indisponível no momento. Tente novamente em instantes.',
};

/** Status cuja mensagem do servidor não é usada (texto em inglês do próprio servidor HTTP). */
const ALWAYS_DEFAULT = [413, 431];

/** Código do erro de rede (sem resposta do servidor); os demais erros trazem `status` HTTP. */
export const NETWORK_ERROR_CODE = 'REDE';

/**
 * Erro da API. `code` identifica a regra de negócio (ex.: POSSIVEL_DUPLICIDADE) e `field`,
 * nos erros de validação (400), o campo do corpo que deve receber a mensagem.
 */
export class ApiError extends Error {
  constructor(message, { status = 0, code, field, data } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.field = field;
    this.data = data;
  }
}

/** Erro sem resposta do servidor (offline, API fora do ar, bloqueio de CORS). */
export const isNetworkError = (error) => Boolean(error) && error.code === NETWORK_ERROR_CODE;

let getToken = () => null;
let handleUnauthorized = () => {};

/** Liga o cliente à sessão: de onde vem o token e o que fazer quando a API responde 401. */
export function configureApi({ tokenProvider, onUnauthorized }) {
  getToken = tokenProvider;
  handleUnauthorized = onUnauthorized;
}

function buildUrl(path, query) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, value);
  });
  const qs = params.toString();
  return `${API_URL}${path}${qs ? `?${qs}` : ''}`;
}

/** Mensagem técnica de validação ("body/reason ...") não serve ao usuário: cai na frase padrão do status. */
const isTechnicalMessage = (message) => /^(body|querystring|params|headers)\//i.test(message);

/**
 * Chamada à API com token, JSON e erros normalizados (ApiError).
 * - `auth: false` não envia token e não derruba a sessão em caso de 401 (login).
 * - `raw: true` devolve a Response (download de CSV).
 */
export async function api(path, { method = 'GET', body, query, signal, auth = true, raw = false } = {}) {
  const headers = { Accept: 'application/json' };
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      signal,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(NETWORK_MESSAGE, { status: 0, code: NETWORK_ERROR_CODE });
  }

  if (raw && response.ok) return response;

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && token) handleUnauthorized();
    // 413 e 431 vêm do servidor HTTP, em inglês: a frase em português do painel vale mais
    const usable = data && typeof data.message === 'string' && data.message && !isTechnicalMessage(data.message) && !ALWAYS_DEFAULT.includes(response.status);
    const fromServer = usable ? data.message : '';
    const message = fromServer || DEFAULT_MESSAGES[response.status] || DEFAULT_MESSAGES[500];
    throw new ApiError(message, {
      status: response.status,
      code: data && data.code,
      field: data && typeof data.field === 'string' ? data.field : undefined,
      data,
    });
  }
  return data;
}
