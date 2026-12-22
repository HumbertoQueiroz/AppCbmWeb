import { ApiError, api, configureApi, isNetworkError } from './api';

const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe('cliente da API', () => {
  let onUnauthorized;

  beforeEach(() => {
    onUnauthorized = jest.fn();
    configureApi({ tokenProvider: () => 'TOKEN', onUnauthorized });
  });

  it('envia o token e o corpo em JSON', async () => {
    global.fetch = jest.fn(async () => reply(200, { ok: true }));
    await api('/x', { method: 'POST', body: { a: 1 }, query: { q: 'abc', vazio: '' } });
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/x\?q=abc$/);
    expect(options.headers.Authorization).toBe('Bearer TOKEN');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({ a: 1 });
  });

  it('derruba a sessão em 401, mas não no login', async () => {
    global.fetch = jest.fn(async () => reply(401, { message: 'Sessão inválida' }));
    await expect(api('/privada')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    await expect(api('/login-admin', { method: 'POST', body: {}, auth: false })).rejects.toThrow('Sessão inválida');
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('traduz falha de rede e erros sem mensagem', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(api('/x')).rejects.toMatchObject({ code: 'REDE', message: expect.stringContaining('193') });

    global.fetch = jest.fn(async () => reply(500, null));
    await expect(api('/x')).rejects.toMatchObject({ status: 500, message: expect.stringContaining('Erro no servidor') });
  });

  it('expõe o código e os dados do erro (ex.: possível duplicidade)', async () => {
    global.fetch = jest.fn(async () => reply(409, { message: 'Semelhante', code: 'POSSIVEL_DUPLICIDADE', similar: { id: 7 } }));
    await expect(api('/x')).rejects.toMatchObject({ code: 'POSSIVEL_DUPLICIDADE', data: { similar: { id: 7 } } });
  });

  it('repassa o código e o campo dos erros de validação (400)', async () => {
    global.fetch = jest.fn(async () => reply(400, { message: 'Informe o nome de quem ligou.', code: 'VALIDACAO', field: 'callerName' }));
    await expect(api('/x', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDACAO',
      field: 'callerName',
      message: 'Informe o nome de quem ligou.',
    });
  });

  it('erros sem campo trazem field indefinido', async () => {
    global.fetch = jest.fn(async () => reply(409, { message: 'Viatura indisponível.', code: 'VIATURA_INDISPONIVEL' }));
    const error = await api('/x').catch((e) => e);
    expect(error.field).toBeUndefined();
    expect(error.code).toBe('VIATURA_INDISPONIVEL');
  });

  it('não mostra mensagem técnica (body/…) nem texto vazio: usa a frase padrão do status', async () => {
    global.fetch = jest.fn(async () => reply(400, { message: 'body/reason String must contain at most 500 character(s)' }));
    await expect(api('/x')).rejects.toMatchObject({ status: 400, message: 'Dados inválidos. Confira o que foi preenchido.' });
    global.fetch = jest.fn(async () => reply(400, { message: '' }));
    await expect(api('/x')).rejects.toMatchObject({ message: 'Dados inválidos. Confira o que foi preenchido.' });
  });

  it('413 e 431 têm mensagem em português', async () => {
    global.fetch = jest.fn(async () => reply(431, { message: 'Exceeded maximum allowed HTTP header size' }));
    const longText = await api('/x').catch((e) => e);
    expect(longText.status).toBe(431);
    expect(longText.message).toMatch(/grande demais/);

    global.fetch = jest.fn(async () => reply(431, null));
    await expect(api('/x')).rejects.toMatchObject({ message: expect.stringMatching(/grande demais/) });
    global.fetch = jest.fn(async () => reply(413, null));
    await expect(api('/x')).rejects.toMatchObject({ message: expect.stringMatching(/grande demais/) });
  });

  it('só o erro de rede é "sem conexão": erro HTTP não é', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(isNetworkError(await api('/x').catch((e) => e))).toBe(true);
    global.fetch = jest.fn(async () => reply(500, null));
    expect(isNetworkError(await api('/x').catch((e) => e))).toBe(false);
    expect(isNetworkError(undefined)).toBe(false);
  });
});
