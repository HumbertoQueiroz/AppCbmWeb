/* Estes testes conferem estrutura do DOM (atributos, foco, papéis); por isso olham elementos diretamente. */
/* eslint-disable testing-library/no-node-access */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiCalls, counts, go, listReply, mockApi, occurrence, reply, startSession } from '../testUtils';

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

/** Chamadas da lista (a do menu lateral, só com as contagens, tem pageSize=1). */
const listCalls = () => apiCalls().filter((c) => c.path === '/occurrences' && c.query.pageSize === '25');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  startSession();
});

describe('tabela da lista', () => {
  it('declara os papéis de tabela (a versão em cartões usa display:block e os perderia)', async () => {
    mockApi({ 'GET /occurrences': listReply([occurrence(), occurrence({ id: 149 })]) });
    go('/ocorrencias');
    const table = await screen.findByRole('table', { name: /Lista de ocorrências/ });
    expect(table).toHaveAttribute('role', 'table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(9);
    within(table).getAllByRole('columnheader').forEach((h) => expect(h).toHaveAttribute('role', 'columnheader'));
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3); // cabeçalho + 2 ocorrências
    rows.forEach((row) => expect(row).toHaveAttribute('role', 'row'));
    within(table).getAllByRole('cell').forEach((cell) => expect(cell).toHaveAttribute('role', 'cell'));
    // O "Ações" é só para leitor de tela
    expect(within(table).getByRole('columnheader', { name: 'Ações' })).toBeInTheDocument();
  });

  it('o endereço completo aparece inteiro (title e texto)', async () => {
    const address = 'Rua das Acácias, 123 - Jardim Primavera - Campo Verde (ref.: portão azul)';
    mockApi({ 'GET /occurrences': listReply([occurrence({ address })]) });
    go('/ocorrencias');
    const place = await screen.findByText(address);
    expect(place).toHaveAttribute('title', address);
  });

  it('tempo de espera longo tem texto escondido para quem não enxerga a cor', async () => {
    mockApi({
      'GET /occurrences': listReply([
        occurrence({ id: 1, createdAt: minutesAgo(4) }),
        occurrence({ id: 2, createdAt: minutesAgo(15) }),
        occurrence({ id: 3, createdAt: minutesAgo(30) }),
      ]),
    });
    go('/ocorrencias');
    const row = async (id) => (await screen.findByText(`#${id}`)).closest('tr');
    const calm = await row(1);
    const warn = await row(2);
    const danger = await row(3);
    expect(within(calm).getByText('4 min')).toBeInTheDocument();
    expect(within(calm).queryByText(/\(atenção\)|\(urgente\)/)).not.toBeInTheDocument();
    expect(within(warn).getByText('15 min')).toBeInTheDocument();
    expect(within(warn).getByText('(atenção)')).toHaveClass('sr-only');
    expect(within(danger).getByText('30 min')).toBeInTheDocument();
    expect(within(danger).getByText('(urgente)')).toHaveClass('sr-only');
  });
});

describe('subtítulo da lista', () => {
  it('só as contagens são anunciadas; o horário da atualização não fica numa região ao vivo', async () => {
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
    go('/ocorrencias');
    await screen.findByText('#148');
    const live = screen.getByText(/1 em aberto · 1 aguardando despacho · 0 em atendimento/);
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live.textContent).not.toMatch(/atualizado/);
    // O horário continua visível, fora da região ao vivo
    const subtitle = live.parentElement;
    expect(subtitle.textContent).toMatch(/atualizado às \d{2}:\d{2}:\d{2}/);
    expect(subtitle).not.toHaveAttribute('aria-live');
  });
});

describe('aviso de falha ao atualizar a lista', () => {
  it('"Sem conexão" só em erro de rede; erro do servidor mostra a mensagem real; some quando a carga seguinte dá certo', async () => {
    let mode = 'ok';
    global.fetch = jest.fn(async () => {
      if (mode === 'rede') throw new TypeError('Failed to fetch');
      if (mode === 'servidor') return reply(500, { message: 'Erro no servidor. Tente novamente em instantes.' });
      return listReply([occurrence()]);
    });
    go('/ocorrencias');
    await screen.findByText('#148');
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();

    mode = 'rede';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText('Sem conexão com o servidor. Mostrando a última lista carregada.')).toBeInTheDocument();
    expect(screen.getByText('#148')).toBeInTheDocument(); // a última lista continua na tela

    mode = 'servidor';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText(/Erro no servidor\. Tente novamente em instantes\. Mostrando a última lista carregada\./)).toBeInTheDocument();
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();

    mode = 'ok';
    await userEvent.setup().click(screen.getAllByRole('button', { name: 'Tentar de novo' })[0]);
    await waitFor(() => expect(screen.queryByText(/Mostrando a última lista carregada/)).not.toBeInTheDocument());
    expect(screen.getByText('#148')).toBeInTheDocument();
  });

  it('busca com erro HTTP mostra a mensagem real e não a lista da busca anterior', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /occurrences': (options, url) =>
        url.searchParams.get('q') === '66999990001'
          ? reply(400, { message: 'Busca inválida. Use até 100 caracteres.', code: 'VALIDACAO', field: 'q' })
          : listReply([occurrence()]),
    });
    go('/ocorrencias');
    await screen.findByText('#148');

    await user.type(screen.getByLabelText('Buscar'), '66999990001');
    expect(await screen.findByText('Busca inválida. Use até 100 caracteres.')).toBeInTheDocument();
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();
    expect(screen.queryByText('#148')).not.toBeInTheDocument();

    // A busca seguinte que dá certo limpa o erro
    await user.clear(screen.getByLabelText('Buscar'));
    await waitFor(() => expect(screen.queryByText('Busca inválida. Use até 100 caracteres.')).not.toBeInTheDocument());
    expect(await screen.findByText('#148')).toBeInTheDocument();
  });

  it('busca numérica longa (telefone) é enviada como texto, sem virar número da ocorrência', async () => {
    const user = userEvent.setup();
    mockApi({ 'GET /occurrences': listReply([]) });
    go('/ocorrencias');
    await screen.findByText('Nenhuma ocorrência aberta');
    await user.type(screen.getByLabelText('Buscar'), '66999990001');
    await waitFor(() => expect(listCalls().some((c) => c.query.q === '66999990001')).toBe(true));
    // Sempre como texto (q): a lista não tem parâmetro de id
    expect(listCalls().every((c) => !('id' in c.query))).toBe(true);
  });

  it('o campo de busca limita a 100 caracteres', async () => {
    mockApi({ 'GET /occurrences': listReply([]) });
    go('/ocorrencias');
    await screen.findByText('Nenhuma ocorrência aberta');
    expect(screen.getByLabelText('Buscar')).toHaveAttribute('maxlength', '100');
  });
});

describe('datas do filtro', () => {
  it('ano de 5 dígitos: erro no campo, nenhuma consulta de lista e nenhum banner enganoso', async () => {
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
    go('/ocorrencias?from=20266-01-01');
    expect(await screen.findAllByText('Data inválida. Use uma data entre 1900 e 2100.')).not.toHaveLength(0);
    expect(screen.getByLabelText('De')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Corrija as datas do filtro para ver as ocorrências.')).toBeInTheDocument();
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();
    expect(listCalls()).toHaveLength(0);
  });

  it('corrigir a data volta a consultar', async () => {
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
    go('/ocorrencias?from=20266-01-01');
    await screen.findByText('Corrija as datas do filtro para ver as ocorrências.');
    expect(listCalls()).toHaveLength(0);
    // Apaga a data errada, como a pessoa faria
    const user = userEvent.setup();
    const field = screen.getByLabelText('De');
    await user.clear(field);
    await waitFor(() => expect(listCalls().length).toBeGreaterThan(0));
    expect(await screen.findByText('#148')).toBeInTheDocument();
  });

  it('datas válidas vão para a API como início e fim do dia', async () => {
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
    go('/ocorrencias?from=2026-11-01&to=2026-11-25');
    await screen.findByText('#148');
    const [call] = listCalls();
    expect(call.query.from).toBe(new Date(2026, 10, 1, 0, 0, 0, 0).toISOString());
    expect(call.query.to).toBe(new Date(2026, 10, 25, 23, 59, 59, 999).toISOString());
  });
});

describe('limpar filtros', () => {
  it('não aparece sem filtros', async () => {
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
    go('/ocorrencias');
    await screen.findByText('#148');
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
  });

  it('com filtros, um clique desfaz todos, esvazia a busca e leva o foco ao campo de busca', async () => {
    const user = userEvent.setup();
    mockApi({ 'GET /occurrences': listReply([occurrence()]) });
    go('/ocorrencias?status=FINALIZADO&type=Inc%C3%AAndio&from=2026-11-01&to=2026-11-25&q=maria');
    await screen.findByText('#148');
    expect(screen.getByLabelText('Situação')).toHaveValue('FINALIZADO');
    expect(screen.getByLabelText('Buscar')).toHaveValue('maria');

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByLabelText('Situação')).toHaveValue('open');
    expect(screen.getByLabelText('Tipo')).toHaveValue('');
    expect(screen.getByLabelText('De')).toHaveValue('');
    expect(screen.getByLabelText('Até')).toHaveValue('');
    expect(screen.getByLabelText('Buscar')).toHaveValue('');
    expect(screen.getByLabelText('Buscar')).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
    await waitFor(() => {
      const last = listCalls()[listCalls().length - 1];
      expect(last.query).toEqual({ status: 'open', page: '1', pageSize: '25' });
    });
  });
});

describe('estado vazio', () => {
  it('com filtro, orienta a ampliar a busca', async () => {
    mockApi({ 'GET /occurrences': reply(200, { items: [], total: 0, page: 1, pageSize: 25, counts }) });
    go('/ocorrencias?type=Afogamento');
    expect(await screen.findByText('Nenhuma ocorrência encontrada')).toBeInTheDocument();
  });
});
