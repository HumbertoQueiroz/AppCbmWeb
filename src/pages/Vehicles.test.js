import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiCalls, go, listReply, mockApi, occurrence, reply, startSession, vehicle } from '../testUtils';

// eslint-disable-next-line testing-library/prefer-screen-queries
const label = (text, scope = screen) => scope.getByLabelText(text);
const patchCall = () => apiCalls().find((c) => c.method === 'PATCH');
const postCall = () => apiCalls().find((c) => c.method === 'POST');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  startSession('ADMIN');
});

function setup(items, extra = {}) {
  mockApi({
    'GET /occurrences': listReply([occurrence()]),
    'GET /vehicles': reply(200, { items }),
    'POST /vehicles': reply(201, vehicle({ id: 9 })),
    'PATCH /vehicles/1': reply(200, vehicle()),
    'PATCH /vehicles/2': reply(200, vehicle({ id: 2 })),
    ...extra,
  });
  return go('/viaturas');
}

describe('placa', () => {
  async function openNew(user) {
    await user.click(await screen.findByRole('button', { name: 'Nova viatura' }));
    return screen.findByRole('dialog', { name: 'Nova viatura' });
  }

  it('vai para maiúsculas e sem hífen já no campo', async () => {
    const user = userEvent.setup();
    setup([vehicle()]);
    const dialog = await openNew(user);
    await user.type(label(/^Placa/, within(dialog)), 'abc-1d23');
    expect(label(/^Placa/, within(dialog))).toHaveValue('ABC1D23');
  });

  it.each(['1234567', 'AAAAAAA', 'ABC1D2', 'AB1C234'])('placa "%s" é recusada com a mensagem do padrão', async (placa) => {
    const user = userEvent.setup();
    setup([vehicle()]);
    const dialog = await openNew(user);
    await user.type(label(/^Placa/, within(dialog)), placa);
    await user.selectOptions(label(/^Tipo/, within(dialog)), 'Ambulância');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Placa inválida (ex.: ABC1D23).')).toBeInTheDocument();
    expect(label(/^Placa/, within(dialog))).toHaveFocus();
    expect(postCall()).toBeUndefined();
  });

  it('placa no padrão Mercosul é enviada em maiúsculas', async () => {
    const user = userEvent.setup();
    setup([vehicle()]);
    const dialog = await openNew(user);
    await user.type(label(/^Placa/, within(dialog)), 'qwe4r56');
    await user.selectOptions(label(/^Tipo/, within(dialog)), 'Ambulância');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(postCall()).toBeDefined());
    expect(postCall().body).toMatchObject({ placa: 'QWE4R56', type: 'Ambulância' });
  });
});

describe('limites dos campos', () => {
  it('prefixo 30, tipo 60, modelo 60 e observações 500 (com contador), iguais aos da API', async () => {
    const user = userEvent.setup();
    setup([vehicle()]);
    await user.click(await screen.findByRole('button', { name: 'Nova viatura' }));
    const dialog = await screen.findByRole('dialog');
    expect(label(/^Prefixo/, within(dialog))).toHaveAttribute('maxlength', '30');
    // Tipo fora da lista: "Outro" abre o campo de texto, com o mesmo limite da API
    await user.selectOptions(label(/^Tipo/, within(dialog)), 'Outro (digitar)');
    expect(label(/^Qual tipo/, within(dialog))).toHaveAttribute('maxlength', '60');
    expect(label(/^Modelo/, within(dialog))).toHaveAttribute('maxlength', '60');
    expect(label(/^Observações/, within(dialog))).toHaveAttribute('maxlength', '500');
    expect(within(dialog).getByText('0/500')).toBeInTheDocument();
  });

  it('erro de validação da API (com o campo) aparece junto do campo, com o foco nele', async () => {
    const user = userEvent.setup();
    setup([vehicle()], {
      'POST /vehicles': reply(400, { message: 'O tipo deve ter no máximo 60 caracteres.', code: 'VALIDACAO', field: 'type' }),
    });
    await user.click(await screen.findByRole('button', { name: 'Nova viatura' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(label(/^Placa/, within(dialog)), 'ABC1D23');
    await user.selectOptions(label(/^Tipo/, within(dialog)), 'Ambulância');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('O tipo deve ter no máximo 60 caracteres.')).toHaveAttribute('role', 'alert');
    await waitFor(() => expect(label(/^Tipo/, within(dialog))).toHaveFocus());
  });

  it('placa duplicada vai para o campo da placa', async () => {
    const user = userEvent.setup();
    setup([vehicle()], { 'POST /vehicles': reply(409, { message: 'Já existe uma viatura com esta placa.', code: 'PLACA_DUPLICADA' }) });
    await user.click(await screen.findByRole('button', { name: 'Nova viatura' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(label(/^Placa/, within(dialog)), 'ABC1D23');
    await user.selectOptions(label(/^Tipo/, within(dialog)), 'Ambulância');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Já existe uma viatura com esta placa.')).toBeInTheDocument();
    expect(label(/^Placa/, within(dialog))).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('editar viatura', () => {
  it('viatura inativa: "Situação" fica desabilitada e o status não é enviado', async () => {
    const user = userEvent.setup();
    const inactive = vehicle({ id: 2, prefix: 'OLD-02', placa: 'QWE4R56', active: false, status: 'DISPONIVEL' });
    setup([vehicle(), inactive]);
    await user.click(await screen.findByRole('checkbox', { name: 'Mostrar viaturas inativas' }));
    await user.click(await screen.findByRole('button', { name: 'Editar viatura OLD-02' }));
    const dialog = await screen.findByRole('dialog');
    const situation = label(/^Situação/, within(dialog));
    expect(situation).toBeDisabled();
    expect(within(dialog).getByText(/reative-a para alterar a situação/)).toBeInTheDocument();

    await user.type(label(/^Modelo/, within(dialog)), ' 2');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchCall()).toBeDefined());
    expect(patchCall().path).toBe('/vehicles/2');
    expect(patchCall().body).not.toHaveProperty('status');
    expect(patchCall().body.model).toBe('Atego 2');
  });

  it('viatura ativa: só envia o status quando ele mudou', async () => {
    const user = userEvent.setup();
    setup([vehicle()]);
    await user.click(await screen.findByRole('button', { name: 'Editar viatura ABT-01' }));
    let dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchCall()).toBeDefined());
    expect(patchCall().body).not.toHaveProperty('status');
    expect(patchCall().body).not.toHaveProperty('placa'); // a placa não mudou

    await user.click(await screen.findByRole('button', { name: 'Editar viatura ABT-01' }));
    dialog = await screen.findByRole('dialog');
    await user.selectOptions(label(/^Situação/, within(dialog)), 'MANUTENCAO');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(apiCalls().filter((c) => c.method === 'PATCH')).toHaveLength(2));
    expect(apiCalls().filter((c) => c.method === 'PATCH')[1].body.status).toBe('MANUTENCAO');
  });

  it('viatura em atendimento: situação desabilitada e sem status no corpo', async () => {
    const user = userEvent.setup();
    setup([vehicle({ status: 'EM_ATENDIMENTO' })]);
    await user.click(await screen.findByRole('button', { name: 'Editar viatura ABT-01' }));
    const dialog = await screen.findByRole('dialog');
    expect(label(/^Situação/, within(dialog))).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchCall()).toBeDefined());
    expect(patchCall().body).not.toHaveProperty('status');
  });

  it('placa antiga fora do padrão não impede editar o resto, mas a placa nova é conferida', async () => {
    const user = userEvent.setup();
    setup([vehicle({ placa: '1234567' })]);
    await user.click(await screen.findByRole('button', { name: 'Editar viatura ABT-01' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(label(/^Modelo/, within(dialog)), 'X');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(patchCall()).toBeDefined());
    expect(patchCall().body).not.toHaveProperty('placa');

    // Trocar a placa por outra inválida é recusado
    await user.click(await screen.findByRole('button', { name: 'Editar viatura ABT-01' }));
    const again = await screen.findByRole('dialog');
    await user.clear(label(/^Placa/, within(again)));
    await user.type(label(/^Placa/, within(again)), 'AAAAAAA');
    await user.click(within(again).getByRole('button', { name: 'Salvar' }));
    expect(await within(again).findByText('Placa inválida (ex.: ABC1D23).')).toBeInTheDocument();
    expect(apiCalls().filter((c) => c.method === 'PATCH')).toHaveLength(1);
  });
});

describe('tabela de viaturas', () => {
  it('tem papéis de tabela e quebra texto longo (tipo de 60 caracteres sem espaço)', async () => {
    const long = 'T'.repeat(60);
    setup([vehicle({ type: long })]);
    const table = await screen.findByRole('table', { name: 'Frota de viaturas' });
    expect(table).toHaveAttribute('role', 'table');
    expect(within(table).getByText(long)).toBeInTheDocument();
    expect(within(table).getAllByRole('row')[0]).toHaveAttribute('role', 'row');
  });
});
