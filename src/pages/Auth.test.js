import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiCalls, fakeToken, go, listReply, mockApi, occurrence, reply, startSession } from '../testUtils';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('Entrar: erro por campo', () => {
  it('sem e-mail nem senha, marca os dois campos e leva o foco ao primeiro', async () => {
    const user = userEvent.setup();
    mockApi({});
    go('/entrar');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument();
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument();
    const email = screen.getByLabelText(/E-mail/);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/Senha/)).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(email).toHaveFocus());
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('só com o e-mail, a mensagem fica junto da senha e o foco vai para ela', async () => {
    const user = userEvent.setup();
    mockApi({});
    go('/entrar');
    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    const message = await screen.findByText('Informe a senha.');
    expect(message).toHaveAttribute('role', 'alert');
    expect(screen.queryByText('Informe o e-mail.')).not.toBeInTheDocument();
    const password = screen.getByLabelText(/Senha/);
    expect(password).toHaveAttribute('aria-describedby', message.id);
    await waitFor(() => expect(password).toHaveFocus());
  });

  it('só com a senha, a mensagem fica junto do e-mail', async () => {
    const user = userEvent.setup();
    mockApi({});
    go('/entrar');
    await user.type(screen.getByLabelText(/Senha/), 'Senha@123');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument();
    expect(screen.queryByText('Informe a senha.')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/E-mail/)).toHaveFocus());
  });

  it('e-mail só com espaços ou senha só com espaços contam como vazios', async () => {
    const user = userEvent.setup();
    mockApi({});
    go('/entrar');
    await user.type(screen.getByLabelText(/E-mail/), '   ');
    await user.type(screen.getByLabelText(/Senha/), '   ');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument();
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument();
  });

  it('digitar no campo tira a mensagem dele', async () => {
    const user = userEvent.setup();
    mockApi({});
    go('/entrar');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await screen.findByText('Informe o e-mail.');
    await user.type(screen.getByLabelText(/E-mail/), 'h');
    expect(screen.queryByText('Informe o e-mail.')).not.toBeInTheDocument();
    expect(screen.getByText('Informe a senha.')).toBeInTheDocument();
  });

  it('erro da API (senha errada) continua no alerta do formulário', async () => {
    const user = userEvent.setup();
    mockApi({ 'POST /login-admin': reply(401, { message: 'Usuário ou senha incorretos.' }) });
    go('/entrar');
    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.type(screen.getByLabelText(/Senha/), 'errada{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Usuário ou senha incorretos.');
  });
});

describe('Entrar: confirmação de e-mail no primeiro acesso', () => {
  it('pede o código, confirma e entra com a mesma senha', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    mockApi({
      'POST /login-admin': () => {
        attempts += 1;
        return attempts === 1
          ? reply(403, { message: 'Confirme o seu e-mail para entrar.', code: 'EMAIL_NAO_VERIFICADO' })
          : reply(200, { token: fakeToken(), expiresIn: '12h', user: { id: 3, name: 'Henrique Duarte', email: 'h@cbm.mt.gov.br', role: 'ATENDENTE' }, lastAccess: null });
      },
      'POST /verify-email': (options) =>
        JSON.parse(options.body).code === '123456'
          ? reply(200, { message: 'E-mail confirmado.' })
          : reply(400, { message: 'Código inválido ou expirado. Peça um novo código.', code: 'CODIGO_INVALIDO' }),
      'GET /occurrences': listReply([]),
    });
    go('/entrar');
    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.type(screen.getByLabelText(/Senha/), 'Senha@123{Enter}');

    const codeField = await screen.findByLabelText(/Código de 6 dígitos/);
    expect(screen.getByRole('status')).toHaveTextContent('Confirme o seu e-mail');

    await user.type(codeField, '000000{Enter}');
    expect(await screen.findByText(/Código inválido ou expirado/)).toBeInTheDocument();

    await user.clear(codeField);
    await user.type(codeField, '12a3456{Enter}');
    await waitFor(() => expect(attempts).toBe(2));
    const verify = apiCalls().filter((call) => call.path === '/verify-email');
    expect(verify.at(-1).body).toEqual({ email: 'h@cbm.mt.gov.br', code: '123456' });
  });
});

describe('Esqueci a senha', () => {
  async function toCodeStep(user) {
    mockApi({
      'POST /forgot-password': reply(200, { message: 'Enviamos um código de 6 dígitos.' }),
      'POST /reset-password': reply(200, { message: 'ok' }),
    });
    go('/esqueci-a-senha');
    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    await screen.findByLabelText(/Código de 6 dígitos/);
  }

  it('e-mail inválido leva o foco ao campo do e-mail', async () => {
    const user = userEvent.setup();
    mockApi({});
    go('/esqueci-a-senha');
    await user.type(screen.getByLabelText(/E-mail/), 'abc');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByText('Informe um e-mail válido.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/E-mail/)).toHaveFocus());
  });

  it('envio com erro leva o foco ao primeiro campo inválido (código)', async () => {
    const user = userEvent.setup();
    await toCodeStep(user);
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    expect(await screen.findByText(/código de 6 dígitos que chegou/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/Código de 6 dígitos/)).toHaveFocus());
  });

  it('com o código certo, o foco vai para a senha inválida', async () => {
    const user = userEvent.setup();
    await toCodeStep(user);
    await user.type(screen.getByLabelText(/Código de 6 dígitos/), '123456');
    await user.type(screen.getByLabelText(/^Nova senha/), 'fraca');
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    await waitFor(() => expect(screen.getByLabelText(/^Nova senha/)).toHaveFocus());
  });

  it('a senha é aparada: oito caracteres mais um espaço valem 8, e o espaço não vai para a API', async () => {
    const user = userEvent.setup();
    await toCodeStep(user);
    await user.type(screen.getByLabelText(/Código de 6 dígitos/), '123456');
    await user.type(screen.getByLabelText(/^Nova senha/), 'Aa1!aaaa ');
    await user.type(screen.getByLabelText(/Confirmar nova senha/), 'Aa1!aaaa');
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    await waitFor(() => expect(apiCalls().some((c) => c.path === '/reset-password')).toBe(true));
    expect(apiCalls().find((c) => c.path === '/reset-password').body).toEqual({
      email: 'h@cbm.mt.gov.br',
      code: '123456',
      newPassword: 'Aa1!aaaa',
    });
  });

  it('senha de sete caracteres mais um espaço é recusada', async () => {
    const user = userEvent.setup();
    await toCodeStep(user);
    await user.type(screen.getByLabelText(/Código de 6 dígitos/), '123456');
    await user.type(screen.getByLabelText(/^Nova senha/), 'Aa1!aaa ');
    await user.type(screen.getByLabelText(/Confirmar nova senha/), 'Aa1!aaa');
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    expect(await screen.findByText('A senha deve ter no mínimo 8 caracteres.')).toBeInTheDocument();
    expect(apiCalls().some((c) => c.path === '/reset-password')).toBe(false);
  });

  it('SENHA_FRACA da API aparece junto do campo da senha, com o foco nele', async () => {
    const user = userEvent.setup();
    mockApi({
      'POST /forgot-password': reply(200, { message: 'Enviamos um código.' }),
      'POST /reset-password': reply(400, { message: 'Essa senha é muito comum.', code: 'SENHA_FRACA', field: 'newPassword' }),
    });
    go('/esqueci-a-senha');
    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    await screen.findByLabelText(/Código de 6 dígitos/);
    await user.type(screen.getByLabelText(/Código de 6 dígitos/), '123456');
    await user.type(screen.getByLabelText(/^Nova senha/), 'Senha@1234');
    await user.type(screen.getByLabelText(/Confirmar nova senha/), 'Senha@1234');
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    const message = await screen.findByText('Essa senha é muito comum.');
    expect(message).toHaveAttribute('id', 'nova-senha-ajuda');
    expect(screen.getByLabelText(/^Nova senha/)).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(screen.getByLabelText(/^Nova senha/)).toHaveFocus());
  });
});

describe('Minha conta', () => {
  beforeEach(() => {
    startSession();
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
  });

  it('enviar com erro leva o foco ao primeiro campo inválido', async () => {
    const user = userEvent.setup();
    go('/conta');
    await screen.findByRole('heading', { level: 1, name: 'Minha conta' });
    await user.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('Informe a senha atual.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/Senha atual/)).toHaveFocus());
    expect(screen.getByLabelText(/Senha atual/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('senha atual só com espaços conta como vazia (e não chega à API em inglês)', async () => {
    const user = userEvent.setup();
    go('/conta');
    await screen.findByRole('heading', { level: 1, name: 'Minha conta' });
    await user.type(screen.getByLabelText(/Senha atual/), '   ');
    await user.type(screen.getByLabelText(/^Nova senha/), 'Senha@1234');
    await user.type(screen.getByLabelText(/Confirmar nova senha/), 'Senha@1234');
    await user.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('Informe a senha atual.')).toBeInTheDocument();
    expect(apiCalls().some((c) => c.path === '/me/password')).toBe(false);
  });

  it('a dica de senha informa o limite de 72 caracteres', async () => {
    go('/conta');
    await screen.findByRole('heading', { level: 1, name: 'Minha conta' });
    expect(screen.getByText(/De 8 a 72 caracteres/)).toBeInTheDocument();
  });

  it('SENHA_FRACA e SENHA_ATUAL_INCORRETA vão para os campos certos', async () => {
    const user = userEvent.setup();
    let answer = { message: 'Essa senha é muito comum.', code: 'SENHA_FRACA' };
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'POST /me/password': () => reply(400, answer),
    });
    go('/conta');
    await screen.findByRole('heading', { level: 1, name: 'Minha conta' });
    await user.type(screen.getByLabelText(/Senha atual/), 'Antiga@123');
    await user.type(screen.getByLabelText(/^Nova senha/), 'Senha@1234');
    await user.type(screen.getByLabelText(/Confirmar nova senha/), 'Senha@1234');
    await user.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('Essa senha é muito comum.')).toHaveAttribute('id', expect.stringMatching(/-error$/));
    await waitFor(() => expect(screen.getByLabelText(/^Nova senha/)).toHaveFocus());

    answer = { message: 'A senha atual está incorreta.', code: 'SENHA_ATUAL_INCORRETA' };
    await user.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('A senha atual está incorreta.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/Senha atual/)).toHaveFocus());
  });

  it('troca com sucesso envia as senhas aparadas e encerra a sessão', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'POST /me/password': reply(200, { message: 'ok' }),
    });
    go('/conta');
    await screen.findByRole('heading', { level: 1, name: 'Minha conta' });
    await user.type(screen.getByLabelText(/Senha atual/), 'Antiga@123 ');
    await user.type(screen.getByLabelText(/^Nova senha/), 'Senha@1234 ');
    await user.type(screen.getByLabelText(/Confirmar nova senha/), 'Senha@1234');
    await user.click(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(apiCalls().find((c) => c.path === '/me/password').body).toEqual({ currentPassword: 'Antiga@123', newPassword: 'Senha@1234' });
  });
});
