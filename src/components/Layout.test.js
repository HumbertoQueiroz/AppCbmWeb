/* Estes testes conferem estrutura do DOM (atributos, foco, papéis); por isso olham elementos diretamente. */
/* eslint-disable testing-library/no-node-access */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { go, listReply, mockApi, mockNarrowScreen, occurrence, reply, resetScreen, startSession } from '../testUtils';

const sidebar = () => document.getElementById('menu');
const menuButton = () => screen.getByRole('button', { name: 'Menu' });
const mainArea = () => document.querySelector('.main');
const announcer = () => document.querySelector('[role="status"][aria-live="polite"].sr-only');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  startSession();
  mockApi({
    'GET /occurrences': listReply([occurrence()]),
    'GET /vehicles': reply(200, { items: [] }),
    'GET /reports/occurrences': reply(404, { message: 'sem relatório' }),
  });
});

afterEach(() => {
  resetScreen();
});

describe('menu lateral em tela estreita (celular e tablet)', () => {
  beforeEach(() => mockNarrowScreen(true));

  it('fechado, fica fora da ordem de Tab e da árvore de acessibilidade', async () => {
    go('/ocorrencias');
    await screen.findByText('#148');
    expect(sidebar()).toHaveAttribute('aria-hidden', 'true');
    expect(sidebar()).toHaveAttribute('inert');
    // Sem o aria-hidden, os links do menu seriam lidos; com ele, o leitor de tela só vê a página
    expect(screen.queryByRole('link', { name: 'Viaturas' })).not.toBeInTheDocument();
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    expect(mainArea()).not.toHaveAttribute('inert');
  });

  it('ao abrir, o foco vai para dentro do menu e o resto da página fica inerte', async () => {
    const user = userEvent.setup();
    go('/ocorrencias');
    await screen.findByText('#148');
    await user.click(menuButton());

    expect(sidebar()).not.toHaveAttribute('aria-hidden');
    expect(sidebar()).not.toHaveAttribute('inert');
    expect(mainArea()).toHaveAttribute('inert');
    // O foco cai no link da página atual
    const current = within(sidebar()).getByRole('link', { name: /Ocorrências/ });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current).toHaveFocus();
  });

  it('prende o foco: Tab no último item volta ao primeiro e Shift+Tab no primeiro vai ao último', async () => {
    const user = userEvent.setup();
    go('/ocorrencias');
    await screen.findByText('#148');
    await user.click(menuButton());

    const first = within(sidebar()).getByRole('button', { name: 'Fechar menu' });
    const last = within(sidebar()).getByRole('link', { name: 'Minha conta' });

    last.focus();
    await user.tab();
    expect(first).toHaveFocus();

    await user.tab({ shift: true });
    expect(last).toHaveFocus();
  });

  it('Esc fecha o menu e devolve o foco ao botão que o abriu', async () => {
    const user = userEvent.setup();
    go('/ocorrencias');
    await screen.findByText('#148');
    await user.click(menuButton());
    expect(menuButton()).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(menuButton()).toHaveAttribute('aria-expanded', 'false'));
    expect(sidebar()).toHaveAttribute('aria-hidden', 'true');
    expect(menuButton()).toHaveFocus();
  });

  it('clicar fora (na área escura) fecha o menu e devolve o foco ao botão', async () => {
    const user = userEvent.setup();
    go('/ocorrencias');
    await screen.findByText('#148');
    await user.click(menuButton());

    await user.click(screen.getByTestId('menu-overlay'));
    await waitFor(() => expect(sidebar()).toHaveAttribute('aria-hidden', 'true'));
    expect(menuButton()).toHaveFocus();
  });

  it('o botão "Fechar menu" também fecha', async () => {
    const user = userEvent.setup();
    go('/ocorrencias');
    await screen.findByText('#148');
    await user.click(menuButton());
    await user.click(within(sidebar()).getByRole('button', { name: 'Fechar menu' }));
    await waitFor(() => expect(sidebar()).toHaveAttribute('aria-hidden', 'true'));
    expect(menuButton()).toHaveFocus();
  });

  it('escolher uma página fecha o menu e leva o foco ao título da nova tela', async () => {
    const user = userEvent.setup();
    go('/ocorrencias');
    await screen.findByText('#148');
    await user.click(menuButton());
    await user.click(within(sidebar()).getByRole('link', { name: 'Viaturas' }));

    const heading = await screen.findByRole('heading', { level: 1, name: 'Viaturas' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(sidebar()).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('menu lateral em tela larga', () => {
  it('fica sempre visível, sem inert nem aria-hidden', async () => {
    mockNarrowScreen(false);
    go('/ocorrencias');
    await screen.findByText('#148');
    expect(sidebar()).not.toHaveAttribute('aria-hidden');
    expect(sidebar()).not.toHaveAttribute('inert');
    expect(screen.getByRole('link', { name: 'Viaturas' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fechar menu' })).not.toBeInTheDocument();
  });
});

describe('troca de tela', () => {
  it('leva o foco ao título e anuncia a nova página, sem mexer no foco da primeira carga', async () => {
    const user = userEvent.setup();
    go('/ocorrencias');
    await screen.findByText('#148');
    // Primeira carga: o foco não é tirado de onde está
    expect(document.body).toHaveFocus();
    expect(announcer()).toHaveTextContent('');

    await user.click(screen.getByRole('link', { name: 'Viaturas' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Viaturas' });
    await waitFor(() => expect(heading).toHaveFocus());
    await waitFor(() => expect(announcer()).toHaveTextContent('Viaturas'));
    // O título da aba leva o número de ocorrências aguardando despacho
    expect(document.title).toBe('(1) Viaturas - App193 CBM');

    await user.click(screen.getByRole('link', { name: 'Minha conta' }));
    const account = await screen.findByRole('heading', { level: 1, name: 'Minha conta' });
    await waitFor(() => expect(account).toHaveFocus());
    await waitFor(() => expect(announcer()).toHaveTextContent('Minha conta'));
  });

  it('a página de acesso restrito também tem título e foco (e vale para o botão Voltar do navegador)', async () => {
    go('/ocorrencias');
    await screen.findByText('#148');
    await act(async () => {
      window.history.pushState({}, '', '/usuarios');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    const heading = await screen.findByRole('heading', { level: 1, name: 'Acesso restrito' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(announcer()).toHaveTextContent('Acesso restrito');
  });
});

describe('menu: contador de ocorrências em aberto', () => {
  it('o número visível fica escondido do leitor de tela e o nome do link diz "em aberto"', async () => {
    go('/ocorrencias');
    await screen.findByText('#148');
    expect(screen.getByRole('link', { name: 'Ocorrências (1 em aberto)' })).toBeInTheDocument();
  });
});

describe('em modo estrito (como no desenvolvimento)', () => {
  it('a carga inicial não tira o foco de lugar e a troca de tela leva o foco ao título', async () => {
    const user = userEvent.setup();
    const { default: App } = await import('../App');
    window.history.pushState({}, '', '/ocorrencias');
    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );
    await screen.findByText('#148');
    expect(document.body).toHaveFocus();
    await user.click(screen.getByRole('link', { name: 'Viaturas' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Viaturas' });
    await waitFor(() => expect(heading).toHaveFocus());
  });
});

describe('botão do aviso sonoro', () => {
  it('o nome acessível começa com o texto visível (WCAG 2.5.3) e acompanha o estado', async () => {
    const user = userEvent.setup();
    go('/ocorrencias');
    await screen.findByText('#148');

    const button = screen.getByRole('button', { name: /^Som desligado/ });
    expect(button).toHaveTextContent('Som desligado');
    expect(button.getAttribute('aria-label').startsWith(button.textContent)).toBe(true);

    await user.click(button);
    const on = screen.getByRole('button', { name: /^Som ligado/ });
    expect(on).toHaveTextContent('Som ligado');
    expect(on.getAttribute('aria-label').startsWith(on.textContent)).toBe(true);
  });
});
