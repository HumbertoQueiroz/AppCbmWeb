import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { TextField } from '../components/fields';
import { useAuth } from '../contexts/AuthContext';
import { useFocusOnError } from '../hooks/useFocusOnError';
import { api } from '../lib/api';

export default function Login() {
  const { isAuthenticated, login, notice } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [formRef, focusFirstError] = useFocusOnError();
  // Primeiro acesso de quem ainda não confirmou o e-mail: a API mandou um código e o login pede para digitá-lo
  const [verifying, setVerifying] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [info, setInfo] = useState('');
  // Mensagem vinda de outra tela (ex.: "Senha redefinida")
  const flash = location.state && location.state.notice ? location.state.notice : '';

  useEffect(() => {
    document.title = 'Entrar - App193 CBM';
  }, []);

  if (isAuthenticated) {
    const from = location.state && location.state.from ? location.state.from : '/ocorrencias';
    return <Navigate to={from} replace />;
  }

  const submit = async (event) => {
    event.preventDefault();
    if (loading) return;
    const found = {};
    if (!email.trim()) found.email = 'Informe o e-mail.';
    if (!password.trim()) found.password = 'Informe a senha.';
    setErrors(found);
    if (Object.keys(found).length) {
      setError('');
      focusFirstError();
      return;
    }
    setError('');
    setLoading(true);
    try {
      await login(email, password.trim());
    } catch (err) {
      if (err.code === 'EMAIL_NAO_VERIFICADO') {
        setVerifying(true);
        setCode('');
        setCodeError('');
        setInfo(err.message);
      } else {
        setError(err.message || 'Não foi possível entrar.');
      }
      setLoading(false);
    }
  };

  const confirmCode = async (event) => {
    event.preventDefault();
    if (loading) return;
    if (!/^\d{6}$/.test(code)) {
      setCodeError('Informe o código de 6 dígitos que chegou por e-mail.');
      return;
    }
    setLoading(true);
    setCodeError('');
    setError('');
    try {
      await api('/verify-email', { method: 'POST', body: { email: email.trim(), code }, auth: false });
    } catch (err) {
      setCodeError(err.message || 'Não foi possível confirmar o código.');
      setLoading(false);
      return;
    }
    try {
      await login(email, password.trim());
    } catch (err) {
      setVerifying(false);
      setError(err.message || 'Não foi possível entrar.');
      setLoading(false);
    }
  };

  const resendCode = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const data = await api('/resend-verification', { method: 'POST', body: { email: email.trim() }, auth: false });
      setInfo(data.message);
      setCode('');
      setCodeError('');
    } catch (err) {
      setCodeError(err.message || 'Não foi possível reenviar o código.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-form-side">
        <main className="login-card">
          <h1>Entrar</h1>
          <p className="page-sub" style={{ marginBottom: 16 }}>Painel de despacho do CBM Campo Verde</p>

          {flash ? <div className="alert alert-success" role="status" style={{ marginBottom: 12 }}>{flash}</div> : null}
          {notice ? <div className="alert alert-warning" role="status" style={{ marginBottom: 12 }}>{notice}</div> : null}
          {error ? <div className="alert alert-danger" role="alert" style={{ marginBottom: 12 }}>{error}</div> : null}

          {verifying ? (
            <form onSubmit={confirmCode} noValidate className="stack" style={{ gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Confirme o seu e-mail</h2>
              {info ? <div className="alert alert-info" role="status">{info}</div> : null}
              <TextField
                label="Código de 6 dígitos"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setCodeError('');
                }}
                error={codeError}
                autoFocus
                required
              />
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Confirmando…' : 'Confirmar e entrar'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={resendCode} disabled={loading}>
                Reenviar código
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setVerifying(false);
                  setInfo('');
                }}
              >
                Voltar
              </button>
            </form>
          ) : (
          <form ref={formRef} onSubmit={submit} noValidate className="stack" style={{ gap: 14 }}>
            <TextField
              label="E-mail"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((current) => ({ ...current, email: undefined }));
              }}
              error={errors.email}
              autoFocus
              required
            />
            <div className="field">
              <label htmlFor="senha">Senha <span className="req" aria-hidden="true">*</span></label>
              <div className="pw-wrap">
                <input
                  id="senha"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrors((current) => ({ ...current, password: undefined }));
                  }}
                  aria-invalid={errors.password ? 'true' : undefined}
                  aria-describedby={errors.password ? 'senha-erro' : undefined}
                  required
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm pw-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                >
                  {showPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              {errors.password ? <span className="error-text" id="senha-erro" role="alert">{errors.password}</span> : null}
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
          )}
          <p style={{ marginTop: 16 }}>
            <Link className="hit" to="/esqueci-a-senha">Esqueci a senha</Link>
          </p>
        </main>
      </div>
      <div className="login-art">
        <img src="/CBMMT_00.png" alt="Brasão do Corpo de Bombeiros Militar de Mato Grosso" />
      </div>
    </div>
  );
}
