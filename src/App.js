import React, { useState } from 'react';
import { Link, Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from 'react-router-dom';
import Layout, { usePageTitle } from './components/Layout';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import Account from './pages/Account';
import Audit from './pages/Audit';
import ForgotPassword from './pages/ForgotPassword';
import Insights from './pages/Insights';
import Login from './pages/Login';
import NewOccurrence from './pages/NewOccurrence';
import OccurrenceDetail from './pages/OccurrenceDetail';
import OccurrenceList from './pages/OccurrenceList';
import Reports from './pages/Reports';
import Users from './pages/Users';
import Vehicles from './pages/Vehicles';

function RequireAuth({ children }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/entrar" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return children;
}

function Restricted() {
  usePageTitle('Acesso restrito');
  return (
    <>
      <div className="page-head"><div className="grow"><h1>Acesso restrito</h1></div></div>
      <div className="alert alert-danger" role="alert">
        Esta área é restrita a administradores. <Link to="/ocorrencias">Voltar às ocorrências</Link>
      </div>
    </>
  );
}

function RequireAdmin({ children }) {
  const { isAdmin } = useAuth();
  return isAdmin ? children : <Restricted />;
}

function NotFound() {
  usePageTitle('Página não encontrada');
  return (
    <div className="card empty">
      <h1 className="empty-title">Página não encontrada</h1>
      <Link className="hit" to="/ocorrencias">Ir para as ocorrências</Link>
    </div>
  );
}

/** Sessão e avisos para todas as rotas (o roteador de dados exige os provedores dentro das rotas). */
function Root() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Outlet />
      </ToastProvider>
    </AuthProvider>
  );
}

const FUTURE = {
  v7_relativeSplatPath: true,
  v7_fetcherPersist: true,
  v7_normalizeFormMethod: true,
  v7_partialHydration: true,
  v7_skipActionErrorRevalidation: true,
};

const routes = [
  {
    element: <Root />,
    children: [
      { path: '/entrar', element: <Login /> },
      { path: '/esqueci-a-senha', element: <ForgotPassword /> },
      { path: '/primeiro-acesso', element: <ForgotPassword firstAccess /> },
      {
        element: (
          <RequireAuth>
            <Layout />
          </RequireAuth>
        ),
        children: [
          { path: '/', element: <Navigate to="/ocorrencias" replace /> },
          { path: '/ocorrencias', element: <OccurrenceList /> },
          { path: '/ocorrencias/:id', element: <OccurrenceDetail /> },
          { path: '/nova-ocorrencia', element: <NewOccurrence /> },
          { path: '/viaturas', element: <Vehicles /> },
          { path: '/indicadores', element: <Insights /> },
          { path: '/relatorios', element: <Reports /> },
          { path: '/usuarios', element: <RequireAdmin><Users /></RequireAdmin> },
          { path: '/auditoria', element: <RequireAdmin><Audit /></RequireAdmin> },
          { path: '/conta', element: <Account /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
];

/**
 * Roteador de dados (e não <BrowserRouter>) porque só ele permite bloquear a saída de uma
 * tela com alterações não salvas (useBlocker), como a "Nova ocorrência". É criado ao montar,
 * para ler o endereço atual da janela.
 */
export default function App() {
  const [router] = useState(() => createBrowserRouter(routes, { future: FUTURE }));
  return <RouterProvider router={router} future={{ v7_startTransition: true }} />;
}
