import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useFetch } from '../hooks/useFetch';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { api } from '../lib/api';
import { ROLE_LABEL, formatDateTime } from '../lib/format';
import IdleGuard from './IdleGuard';
import { beep, isSoundEnabled, setSoundEnabled } from '../lib/sound';

const LiveContext = createContext({ counts: { open: 0, registrado: 0, atendendo: 0 }, setPageTitle: () => {} });

/**
 * Título da aba: "(3) Ocorrências - App193 CBM", com o número de ocorrências aguardando despacho.
 * Também informa o título à tela, que o anuncia ao leitor de tela quando a página muda.
 */
export function usePageTitle(title) {
  const { counts, setPageTitle } = useContext(LiveContext);
  useEffect(() => {
    document.title = `${counts.registrado > 0 ? `(${counts.registrado}) ` : ''}${title} - App193 CBM`;
  }, [title, counts.registrado]);
  useEffect(() => {
    setPageTitle(title);
  }, [title, setPageTitle]);
}

const NAV = [
  { to: '/ocorrencias', label: 'Ocorrências', badge: true },
  { to: '/nova-ocorrencia', label: 'Nova ocorrência' },
  { to: '/viaturas', label: 'Viaturas' },
  { to: '/indicadores', label: 'Indicadores' },
  { to: '/relatorios', label: 'Relatórios' },
  { to: '/usuarios', label: 'Usuários', admin: true },
  { to: '/auditoria', label: 'Auditoria', admin: true },
  { to: '/conta', label: 'Minha conta' },
];

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Abaixo disto o menu vira gaveta (mesmo valor do CSS). */
export const NARROW_QUERY = '(max-width: 900px)';

export default function Layout() {
  const { user, isAdmin, logout, loginInfo, dismissLoginInfo } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const narrow = useMediaQuery(NARROW_QUERY);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sound, setSound] = useState(isSoundEnabled);
  const [pageTitle, setPageTitle] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const previousRegistered = useRef(null);
  const [counts, setCounts] = useState({ open: 0, registrado: 0, atendendo: 0 });
  const sidebarRef = useRef(null);
  const toggleRef = useRef(null);
  const mainRef = useRef(null);
  const restoreFocus = useRef(false);
  const lastPath = useRef(location.pathname);
  const lastAnnounced = useRef('');

  // Gaveta aberta (só em tela estreita): o resto da página fica inerte e o foco circula no menu.
  const drawerOpen = narrow && menuOpen;
  // Gaveta fechada: fora da ordem de Tab e da árvore de acessibilidade.
  const drawerHidden = narrow && !menuOpen;

  const onCounts = useCallback(
    (data) => {
      setCounts(data.counts);
      // Nova ocorrência aguardando despacho: avisa com som (se ligado) e mensagem
      if (previousRegistered.current !== null && data.counts.registrado > previousRegistered.current) {
        beep();
        toast.info('Nova ocorrência aguardando despacho.');
      }
      previousRegistered.current = data.counts.registrado;
    },
    [toast],
  );

  useFetch((signal) => api('/occurrences', { query: { status: 'open', pageSize: 1 }, signal }), [], {
    interval: 20000,
    onData: onCounts,
  });

  const closeMenu = useCallback(() => {
    restoreFocus.current = true;
    setMenuOpen(false);
  }, []);

  // Depois de fechar, devolve o foco ao botão que abriu o menu
  useEffect(() => {
    if (!menuOpen && restoreFocus.current) {
      restoreFocus.current = false;
      if (toggleRef.current) toggleRef.current.focus();
    }
  }, [menuOpen]);

  // Tela alargada ou troca de página: a gaveta fecha
  useEffect(() => {
    if (!narrow) setMenuOpen(false);
  }, [narrow]);
  useEffect(() => setMenuOpen(false), [location.pathname]);

  // Ao abrir, o foco vai para dentro do menu
  useEffect(() => {
    if (!drawerOpen || !sidebarRef.current) return;
    const first = sidebarRef.current.querySelector('nav a[aria-current="page"]') || sidebarRef.current.querySelector('nav a');
    if (first) first.focus();
  }, [drawerOpen]);

  // Esc fecha; Tab e Shift+Tab circulam dentro do menu
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
        return;
      }
      if (event.key !== 'Tab' || !sidebarRef.current) return;
      const items = [...sidebarRef.current.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!sidebarRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, closeMenu]);

  // Troca de tela: o foco vai para o título (ou para o conteúdo) e a página nova é anunciada.
  useEffect(() => {
    if (lastPath.current === location.pathname) return; // carga inicial (ou refazer o efeito): não mexe no foco
    lastPath.current = location.pathname;
    const main = mainRef.current;
    if (!main) return;
    const heading = main.querySelector('h1');
    if (heading) heading.setAttribute('tabindex', '-1');
    const target = heading || main;
    target.focus();
    // Se o menu em gaveta ainda estava inerte neste instante, tenta de novo logo depois
    if (document.activeElement !== target) setTimeout(() => target.focus(), 0);
  }, [location.pathname]);

  useEffect(() => {
    if (!pageTitle || pageTitle === lastAnnounced.current) return;
    // A primeira página (carregamento) já é lida pelo navegador; só as trocas são anunciadas.
    if (lastAnnounced.current) setAnnouncement(pageTitle);
    lastAnnounced.current = pageTitle;
  }, [pageTitle]);

  const toggleSound = () => {
    const next = !sound;
    setSoundEnabled(next);
    setSound(next);
    if (next) beep(); // o clique libera o áudio no navegador e confirma que está funcionando
  };

  const soundLabel = `Som ${sound ? 'ligado' : 'desligado'}`;

  return (
    <LiveContext.Provider value={{ counts, setPageTitle }}>
      <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>
      <div className="app-shell">
        <aside
          id="menu"
          ref={sidebarRef}
          className={`sidebar ${menuOpen ? 'is-open' : ''}`}
          aria-label="Menu principal"
          aria-hidden={drawerHidden ? 'true' : undefined}
          inert={drawerHidden}
        >
          <div className="sidebar-brand">
            <img src="/CBMMT_00.png" alt="" />
            <div>
              <strong>App193</strong>
              <span>CBM Campo Verde</span>
            </div>
            {narrow ? (
              <button type="button" className="btn btn-sm menu-close" onClick={closeMenu}>
                Fechar menu
              </button>
            ) : null}
          </div>
          <nav aria-label="Navegação" onClick={(event) => { if (narrow && event.target.closest('a')) closeMenu(); }}>
            <ul className="nav-list">
              {NAV.filter((item) => !item.admin || isAdmin).map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={!item.badge}>
                    {item.label}
                    {item.badge && counts.open > 0 ? (
                      <>
                        <span className="nav-badge" aria-hidden="true">{counts.open}</span>
                        <span className="sr-only"> ({counts.open} em aberto)</span>
                      </>
                    ) : null}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="sidebar-foot">Desenvolvido por TADS - IFMT</div>
        </aside>
        {drawerOpen ? <div className="sidebar-overlay" onClick={closeMenu} aria-hidden="true" data-testid="menu-overlay" /> : null}

        <div className="main" inert={drawerOpen}>
          <header className="topbar">
            <button
              type="button"
              ref={toggleRef}
              className="btn btn-secondary btn-sm menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="menu"
              onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
            >
              Menu
            </button>
            <div className="spacer" />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label={`${soundLabel}. Aviso sonoro de nova ocorrência`}
              onClick={toggleSound}
            >
              {soundLabel}
            </button>
            <div className="topbar-user">
              <strong>{user.name}</strong>
              <span>{ROLE_LABEL[user.role] || user.role}</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => logout()}>
              Sair
            </button>
          </header>
          <main id="conteudo" ref={mainRef} className="content" tabIndex={-1}>
            {loginInfo ? (
              <div className={`alert ${loginInfo.failedAttempts > 0 ? 'alert-warning' : 'alert-info'} no-print`} role="status" style={{ marginBottom: 16 }}>
                <span className="grow">
                  {loginInfo.at ? `Seu último acesso foi em ${formatDateTime(loginInfo.at)}.` : 'Este é o seu primeiro acesso registrado.'}
                  {loginInfo.failedAttempts > 0
                    ? ` Houve ${loginInfo.failedAttempts} tentativa${loginInfo.failedAttempts === 1 ? '' : 's'} de entrar na sua conta sem sucesso desde então. Se não foi você, troque a senha em Minha conta e avise o administrador.`
                    : ''}
                </span>{' '}
                <button type="button" className="btn btn-secondary btn-sm" onClick={dismissLoginInfo}>Entendi</button>
              </div>
            ) : null}
            <Outlet />
          </main>
        </div>
      </div>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
      <IdleGuard />
    </LiveContext.Provider>
  );
}
