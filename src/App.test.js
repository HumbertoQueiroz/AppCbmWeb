import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeToken, go, listReply, mockApi, occurrence, reply, startSession } from './testUtils';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('acesso', () => {
  it('sem sessão, qualquer página leva ao login', async () => {
    mockApi({});
    go('/ocorrencias');
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('o Enter envia o formulário e abre a lista de ocorrências', async () => {
    const user = userEvent.setup();
    mockApi({
      'POST /login-admin': (options) => {
        expect(JSON.parse(options.body)).toEqual({ email: 'h@cbm.mt.gov.br', password: 'Senha@123' });
        return reply(200, { token: fakeToken(), user: { id: 9, name: 'Henrique Duarte', email: 'h@cbm.mt.gov.br', role: 'ATENDENTE' } });
      },
      'GET /occurrences': listReply([occurrence()]),
    });
    go('/entrar');

    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.type(screen.getByLabelText(/Senha/), 'Senha@123{Enter}');

    expect(await screen.findByRole('heading', { name: 'Ocorrências' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('app193.session')).user.name).toBe('Henrique Duarte');
  });

  it('mostra a mensagem do servidor quando a senha está errada', async () => {
    const user = userEvent.setup();
    mockApi({ 'POST /login-admin': reply(401, { message: 'Usuário ou senha incorretos.' }) });
    go('/entrar');
    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.type(screen.getByLabelText(/Senha/), 'errada{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuário ou senha incorretos.');
  });

  it('com a API fora do ar, orienta e lembra do 193', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    go('/entrar');
    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.type(screen.getByLabelText(/Senha/), 'Senha@123{Enter}');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Não foi possível conectar ao servidor/);
    expect(alert).toHaveTextContent(/193/);
  });

  it('a área de usuários é só para administrador', async () => {
    startSession('ATENDENTE');
    mockApi({ 'GET /occurrences': listReply([]) });
    go('/usuarios');
    expect(await screen.findByRole('alert')).toHaveTextContent(/restrita a administradores/);
  });
});

describe('lista de ocorrências', () => {
  it('mostra prioridade, tempo de espera, solicitante e um botão acessível por ocorrência', async () => {
    startSession();
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
    go('/ocorrencias');

    // eslint-disable-next-line testing-library/no-node-access
    const row = (await screen.findByText('#148')).closest('tr');
    expect(within(row).getByText('Prioridade alta')).toBeInTheDocument();
    expect(within(row).getByText('Aguardando despacho')).toBeInTheDocument();
    expect(within(row).getByText('4 min')).toBeInTheDocument();
    expect(within(row).getByText('Maria Souza')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Abrir ocorrência 148, Incêndio' })).toHaveAttribute('href', '/ocorrencias/148');
  });

  it('explica quando não há ocorrências abertas', async () => {
    startSession();
    mockApi({ 'GET /occurrences': listReply([]) });
    go('/ocorrencias');
    expect(await screen.findByText('Nenhuma ocorrência aberta')).toBeInTheDocument();
  });

  it('oferece tentar de novo quando o servidor falha', async () => {
    startSession();
    mockApi({ 'GET /occurrences': reply(503, { message: 'Serviço indisponível no momento.' }) });
    go('/ocorrencias');
    expect(await screen.findByText('Serviço indisponível no momento.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Tentar de novo' }).length).toBeGreaterThan(0);
  });
});

describe('despacho', () => {
  const vehicles = [
    { id: 1, placa: 'ABC1D23', prefix: 'ABT-01', type: 'Auto Bomba', model: '', status: 'DISPONIVEL', active: true },
    { id: 2, placa: 'QWE4R56', prefix: 'ASU-02', type: 'Ambulância', model: '', status: 'EM_ATENDIMENTO', active: true },
    { id: 3, placa: 'MNB2C34', prefix: 'CP-04', type: 'Caminhão Pipa', model: '', status: 'MANUTENCAO', active: true },
  ];

  it('bloqueia viatura ocupada ou em manutenção e envia a escolhida', async () => {
    const user = userEvent.setup();
    startSession();
    let dispatchBody = null;
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'GET /occurrences/148': reply(200, occurrence()),
      'GET /vehicles': reply(200, { items: vehicles }),
      'POST /occurrences/148/dispatch': (options) => {
        dispatchBody = JSON.parse(options.body);
        return reply(201, occurrence({ statusOccurrence: 'ATENDENDO' }));
      },
    });
    go('/ocorrencias/148');

    await user.click(await screen.findByRole('button', { name: 'Despachar viatura' }));
    const dialog = await screen.findByRole('dialog', { name: /Despachar ocorrência #148/ });

    const available = await within(dialog).findByRole('checkbox', { name: /ABT-01/ });
    expect(available).toBeEnabled();
    expect(within(dialog).getByRole('checkbox', { name: /ASU-02/ })).toBeDisabled();
    expect(within(dialog).getByRole('checkbox', { name: /CP-04/ })).toBeDisabled();
    expect(within(dialog).getByText('Em manutenção')).toBeInTheDocument();

    // Sem escolher nada, o despacho não segue
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar despacho' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/Escolha ao menos uma viatura/);
    expect(dispatchBody).toBeNull();

    await user.click(available);
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar despacho' }));
    await waitFor(() => expect(dispatchBody).toMatchObject({ vehicleIds: [1], departed: true }));
    expect(await screen.findByText('Despacho registrado.')).toBeInTheDocument();
  });

  it('mostra a mensagem do servidor quando a viatura foi levada por outro atendente', async () => {
    const user = userEvent.setup();
    startSession();
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'GET /occurrences/148': reply(200, occurrence()),
      'GET /vehicles': reply(200, { items: vehicles }),
      'POST /occurrences/148/dispatch': reply(409, { message: 'Viatura indisponível: ABT-01. Escolha outra.', code: 'VIATURA_INDISPONIVEL' }),
    });
    go('/ocorrencias/148');

    await user.click(await screen.findByRole('button', { name: 'Despachar viatura' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('checkbox', { name: /ABT-01/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar despacho' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Viatura indisponível: ABT-01. Escolha outra.');
  });
});

describe('recuperação de senha', () => {
  it('o login leva à recuperação, pede o código e redefine a senha', async () => {
    const user = userEvent.setup();
    const calls = {};
    mockApi({
      'POST /forgot-password': (options) => {
        calls.forgot = JSON.parse(options.body);
        return reply(200, { message: 'Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos para ele.' });
      },
      'POST /reset-password': (options) => {
        calls.reset = JSON.parse(options.body);
        return reply(200, { message: 'Senha redefinida. Entre com a nova senha.' });
      },
    });
    go('/entrar');

    await user.click(screen.getByRole('link', { name: 'Esqueci a senha' }));
    expect(await screen.findByRole('heading', { name: 'Recuperar senha' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(calls.forgot).toEqual({ email: 'h@cbm.mt.gov.br' });
    expect(await screen.findByText(/enviamos um código de 6 dígitos/)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Código de 6 dígitos/), '04a2917');
    expect(screen.getByLabelText(/Código de 6 dígitos/)).toHaveValue('042917');
    await user.type(screen.getByLabelText(/^Nova senha/), 'Nova@12345');
    await user.type(screen.getByLabelText(/Confirmar nova senha/), 'Nova@12345');
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));

    expect(calls.reset).toEqual({ email: 'h@cbm.mt.gov.br', code: '042917', newPassword: 'Nova@12345' });
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Senha redefinida. Entre com a nova senha.');
  });

  it('valida o código e a senha antes de chamar a API', async () => {
    const user = userEvent.setup();
    mockApi({ 'POST /forgot-password': reply(200, { message: 'ok' }) });
    go('/esqueci-a-senha');

    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    await screen.findByLabelText(/Código de 6 dígitos/);

    await user.type(screen.getByLabelText(/Código de 6 dígitos/), '123');
    await user.type(screen.getByLabelText(/^Nova senha/), 'fraca');
    await user.type(screen.getByLabelText(/Confirmar nova senha/), 'outra');
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));

    expect(await screen.findByText(/código de 6 dígitos que chegou/)).toBeInTheDocument();
    expect(screen.getByText(/no mínimo 8 caracteres/, { selector: '[role="alert"]' })).toBeInTheDocument();
    expect(screen.getByText(/não confere/)).toBeInTheDocument();
    expect(global.fetch.mock.calls.some(([url]) => url.endsWith('/reset-password'))).toBe(false);
  });

  it('mostra o aviso quando o envio de e-mail está indisponível', async () => {
    const user = userEvent.setup();
    mockApi({ 'POST /forgot-password': reply(503, { message: 'A recuperação de senha está indisponível no momento.' }) });
    go('/esqueci-a-senha');
    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A recuperação de senha está indisponível no momento.');
  });
});
