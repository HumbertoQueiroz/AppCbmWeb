import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiCalls, go, internalUser, listReply, mockApi, occurrence, reply, startSession } from '../testUtils';

const postCall = () => apiCalls().find((c) => c.method === 'POST' && c.path === '/admin/users');
const patchCall = () => apiCalls().find((c) => c.method === 'PATCH');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  startSession('ADMIN');
});

function setup(extra = {}) {
  mockApi({
    'GET /occurrences': listReply([occurrence()]),
    'GET /admin/users': reply(200, { items: [internalUser()], total: 1 }),
    'POST /admin/users': reply(201, internalUser({ id: 30 })),
    'PATCH /admin/users/21': reply(200, internalUser()),
    'GET /ws/78000000/json/': reply(200, { logradouro: 'Rua das Flores', bairro: 'Centro', localidade: 'Campo Verde', uf: 'mt' }),
    ...extra,
  });
  return go('/usuarios');
}

async function openNew(user) {
  await user.click(await screen.findByRole('button', { name: 'Novo usuário' }));
  const dialog = await screen.findByRole('dialog', { name: /Novo usuário/ });
  return { dialog, field: (name) => within(dialog).getByLabelText(name) };
}

async function fillValid(user, field, overrides = {}) {
  const values = {
    name: 'Carlos Eduardo Lima',
    cpf: '52998224725',
    phone: '66999112233',
    email: 'carlos@cbm.mt.gov.br',
    password: 'Senha@1234',
    matricula: '123456',
    position: 'Soldado',
    cep: '78000000',
    number: '100',
    ...overrides,
  };
  await user.type(field(/^Nome completo/), values.name);
  await user.type(field(/^CPF/), values.cpf);
  await user.type(field(/^Telefone/), values.phone);
  await user.type(field(/^E-mail/), values.email);
  await user.type(field(/^Senha inicial/), values.password);
  await user.type(field(/^Matrícula/), values.matricula);
  await user.type(field(/^Cargo ou função/), values.position);
  await user.type(field(/^CEP/), values.cep);
  await waitFor(() => expect(field(/^Rua/)).toHaveValue('Rua das Flores'));
  await user.type(field(/^Número/), values.number);
}

describe('novo usuário: limites e máscaras iguais aos da API', () => {
  it('limita o tamanho de cada campo', async () => {
    const user = userEvent.setup();
    setup();
    const { field } = await openNew(user);
    expect(field(/^Nome completo/)).toHaveAttribute('maxlength', '50');
    expect(field(/^Cargo ou função/)).toHaveAttribute('maxlength', '60');
    expect(field(/^Rua/)).toHaveAttribute('maxlength', '150');
    expect(field(/^Número/)).toHaveAttribute('maxlength', '20');
    expect(field(/^Bairro/)).toHaveAttribute('maxlength', '80');
    expect(field(/^Cidade/)).toHaveAttribute('maxlength', '80');
    expect(field(/^Estado/)).toHaveAttribute('maxlength', '2');
    expect(field(/^Senha inicial/)).toHaveAttribute('maxlength');
  });

  it('UF aceita só letras e fica em maiúsculas', async () => {
    const user = userEvent.setup();
    setup();
    const { field } = await openNew(user);
    await user.type(field(/^Estado/), 'm1t');
    expect(field(/^Estado/)).toHaveValue('MT');
    await user.clear(field(/^Estado/));
    await user.type(field(/^Estado/), '12');
    expect(field(/^Estado/)).toHaveValue('');
  });

  it('CEP tem máscara de 8 dígitos e matrícula só dígitos (até 20)', async () => {
    const user = userEvent.setup();
    setup();
    const { field } = await openNew(user);
    await user.type(field(/^CEP/), 'abc 12345-6789012');
    expect(field(/^CEP/)).toHaveValue('12345-678');
    await user.type(field(/^Matrícula/), '12a34');
    expect(field(/^Matrícula/)).toHaveValue('1234');
    await user.clear(field(/^Matrícula/));
    await user.click(field(/^Matrícula/));
    await user.paste('1'.repeat(30));
    expect(field(/^Matrícula/)).toHaveValue('1'.repeat(20));
  });

  it('telefone colado com +55 vira o número certo; com dígitos demais é recusado', async () => {
    const user = userEvent.setup();
    setup();
    const { dialog, field } = await openNew(user);
    await user.click(field(/^Telefone/));
    await user.paste('+55 66 99999-9999');
    expect(field(/^Telefone/)).toHaveValue('(66) 99999-9999');
    await user.clear(field(/^Telefone/));
    await user.paste('66 9999-99999999999');
    expect(field(/^Telefone/)).toHaveValue('');
    expect(within(dialog).getByText('O telefone deve ter no máximo 11 dígitos (DDD + número).')).toBeInTheDocument();
  });

  it('a busca por nome ou e-mail limita a 100 caracteres', async () => {
    setup();
    expect(await screen.findByLabelText('Buscar por nome ou e-mail')).toHaveAttribute('maxlength', '100');
  });
});

describe('novo usuário: erros e foco', () => {
  it('enviar vazio leva o foco ao primeiro campo inválido e marca todos', async () => {
    const user = userEvent.setup();
    setup();
    const { dialog, field } = await openNew(user);
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    expect(await within(dialog).findByText('CPF inválido.')).toBeInTheDocument();
    await waitFor(() => expect(field(/^Nome completo/)).toHaveFocus());
    expect(field(/^Nome completo/)).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByText('A matrícula deve ter de 3 a 20 dígitos.')).toBeInTheDocument();
    expect(within(dialog).getByText('Informe a UF com 2 letras (ex.: MT).')).toBeInTheDocument();
    expect(postCall()).toBeUndefined();
  });

  it('senha com espaço no fim é aparada antes de validar e de enviar', async () => {
    const user = userEvent.setup();
    setup();
    const { dialog, field } = await openNew(user);
    await fillValid(user, field, { password: 'Senha@12 ' }); // 8 caracteres + espaço
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    await waitFor(() => expect(postCall()).toBeDefined());
    expect(postCall().body).toMatchObject({ password: 'Senha@12', addressState: 'MT', matricula: '123456' });
  });

  it('senha de 7 caracteres mais um espaço é recusada (o espaço não conta)', async () => {
    const user = userEvent.setup();
    setup();
    const { dialog, field } = await openNew(user);
    await fillValid(user, field, { password: 'Senha@1 ' });
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    expect(await within(dialog).findByText('A senha deve ter no mínimo 8 caracteres.')).toBeInTheDocument();
    await waitFor(() => expect(field(/^Senha inicial/)).toHaveFocus());
    expect(postCall()).toBeUndefined();
  });

  it('SENHA_FRACA da API aparece no campo da senha, e não só no topo', async () => {
    const user = userEvent.setup();
    setup({ 'POST /admin/users': reply(400, { message: 'A senha deve ter um caractere especial.', code: 'SENHA_FRACA' }) });
    const { dialog, field } = await openNew(user);
    await fillValid(user, field);
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    const message = await within(dialog).findByText('A senha deve ter um caractere especial.', { selector: '#novo-pw-ajuda' });
    expect(message).toHaveAttribute('role', 'alert');
    expect(field(/^Senha inicial/)).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(field(/^Senha inicial/)).toHaveFocus());
  });

  it('erro de validação da API com o campo vai junto do campo', async () => {
    const user = userEvent.setup();
    setup({ 'POST /admin/users': reply(400, { message: 'O cargo deve ter no máximo 60 caracteres.', code: 'VALIDACAO', field: 'position' }) });
    const { dialog, field } = await openNew(user);
    await fillValid(user, field);
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    expect(await within(dialog).findByText('O cargo deve ter no máximo 60 caracteres.', { selector: '.error-text' })).toBeInTheDocument();
    await waitFor(() => expect(field(/^Cargo ou função/)).toHaveFocus());
  });

  it('e-mail repetido (código da API) vai para o campo do e-mail', async () => {
    const user = userEvent.setup();
    setup({ 'POST /admin/users': reply(409, { message: 'E-mail já cadastrado.', code: 'EMAIL_DUPLICADO' }) });
    const { dialog, field } = await openNew(user);
    await fillValid(user, field);
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar' }));
    expect(await within(dialog).findByText('E-mail já cadastrado.', { selector: '.error-text' })).toBeInTheDocument();
    await waitFor(() => expect(field(/^E-mail/)).toHaveFocus());
  });
});

describe('editar usuário', () => {
  async function openEdit(user) {
    await user.click(await screen.findByRole('button', { name: 'Editar Carlos Eduardo Lima' }));
    const dialog = await screen.findByRole('dialog', { name: /Editar/ });
    return { dialog, field: (name) => within(dialog).getByLabelText(name) };
  }

  it('só envia o que mudou', async () => {
    const user = userEvent.setup();
    setup();
    const { dialog, field } = await openEdit(user);
    await user.clear(field(/^Cargo ou função/));
    await user.type(field(/^Cargo ou função/), 'Cabo');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchCall()).toBeDefined());
    expect(patchCall().path).toBe('/admin/users/21');
    expect(patchCall().body).toEqual({ position: 'Cabo' });
  });

  it('sem nenhuma alteração não chama a API e avisa', async () => {
    const user = userEvent.setup();
    setup();
    const { dialog } = await openEdit(user);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Nenhuma alteração para salvar.')).toBeInTheDocument();
    expect(patchCall()).toBeUndefined();
  });

  it('redefinir senha: aparada, validada e com SENHA_FRACA no campo certo', async () => {
    const user = userEvent.setup();
    setup({ 'PATCH /admin/users/21': reply(400, { message: 'Essa senha é muito comum. Escolha outra.', code: 'SENHA_FRACA' }) });
    const { dialog, field } = await openEdit(user);

    // Fraca pelas regras da tela: recusada antes de chamar a API
    await user.type(field(/^Redefinir senha/), 'senha@1234');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('A senha deve ter uma letra maiúscula.', { selector: '.error-text' })).toBeInTheDocument();
    expect(patchCall()).toBeUndefined();

    // Boa pelas regras da tela (com um espaço no fim): a API recusa e a mensagem vai para o campo da senha
    await user.clear(field(/^Redefinir senha/));
    await user.type(field(/^Redefinir senha/), 'Senha@1234 ');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Essa senha é muito comum. Escolha outra.', { selector: '.error-text' })).toBeInTheDocument();
    expect(patchCall().body).toEqual({ newPassword: 'Senha@1234' });
    expect(field(/^Redefinir senha/)).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(field(/^Redefinir senha/)).toHaveFocus());
  });

  it('nome curto leva o foco ao campo do nome', async () => {
    const user = userEvent.setup();
    setup();
    const { dialog, field } = await openEdit(user);
    await user.clear(field(/^Nome completo/));
    await user.type(field(/^Nome completo/), 'Ana');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('O nome completo deve ter no mínimo 8 caracteres.')).toBeInTheDocument();
    await waitFor(() => expect(field(/^Nome completo/)).toHaveFocus());
  });
});

describe('lista de usuários', () => {
  it('nome de 50 caracteres sem espaço fica inteiro na tela e a tabela tem papéis', async () => {
    const long = 'N'.repeat(50);
    setup({ 'GET /admin/users': reply(200, { items: [internalUser({ name: long })], total: 1 }) });
    const table = await screen.findByRole('table', { name: 'Usuários' });
    expect(within(table).getByText(long)).toBeInTheDocument();
    expect(table).toHaveAttribute('role', 'table');
  });

  it('erro de busca mostra a mensagem real e não a lista anterior', async () => {
    const user = userEvent.setup();
    setup({
      'GET /admin/users': (options, url) =>
        url.searchParams.get('q') === 'ruim'
          ? reply(400, { message: 'Busca inválida.', code: 'VALIDACAO', field: 'q' })
          : reply(200, { items: [internalUser()], total: 1 }),
    });
    await screen.findByText('Carlos Eduardo Lima');
    await user.type(screen.getByLabelText('Buscar por nome ou e-mail'), 'ruim');
    expect(await screen.findByText('Busca inválida.')).toBeInTheDocument();
    expect(screen.queryByText('Carlos Eduardo Lima')).not.toBeInTheDocument();
  });
});
