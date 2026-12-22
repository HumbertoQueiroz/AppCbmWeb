import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { TextField } from '../components/fields';
import { useAuth } from '../contexts/AuthContext';
import { useFocusOnError } from '../hooks/useFocusOnError';
import { api } from '../lib/api';
import { fieldForError } from '../lib/formErrors';
import { PASSWORD_HINT, PASSWORD_INPUT_MAX, passwordProblem } from '../lib/format';

const RESEND_SECONDS = 60;
const FIELDS = ['email', 'code', 'password', 'confirm'];
const ALIASES = { newPassword: 'password' };
const CODES = { SENHA_FRACA: 'password' };

/** Recuperação de senha em dois passos: pede o código por e-mail e define a nova senha. */
export default function ForgotPassword() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState('email'); // email | code
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [formRef, focusFirstError] = useFocusOnError();

  useEffect(() => {
    document.title = 'Recuperar senha - App193 CBM';
  }, []);

  // Contagem para poder pedir outro código
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (isAuthenticated) return <Navigate to="/conta" replace />;

  const clearError = (field) => setErrors((current) => ({ ...current, [field]: undefined }));

  /** Mostra o erro da API no campo certo (se houver) ou no alerta do formulário. */
  const showApiError = (err) => {
    const field = fieldForError(err, FIELDS, { aliases: ALIASES, codes: CODES });
    if (field) {
      setErrors({ [field]: err.message });
      focusFirstError();
    } else {
      setFormError(err.message);
    }
  };

  const requestCode = async (event) => {
    if (event) event.preventDefault();
    if (busy) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErrors({ email: 'Informe um e-mail válido.' });
      focusFirstError();
      return;
    }
    setBusy(true);
    setFormError('');
    setErrors({});
    try {
      const data = await api('/forgot-password', { method: 'POST', body: { email: email.trim() }, auth: false });
      setInfo(data.message);
      setStep('code');
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      showApiError(err);
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    if (busy) return;
    // A senha é aparada (a API também apara): um espaço no fim não conta como caractere
    const newPassword = password.trim();
    const e = {};
    if (!/^\d{6}$/.test(code)) e.code = 'Informe o código de 6 dígitos que chegou por e-mail.';
    const problem = passwordProblem(newPassword);
    if (problem) e.password = problem;
    if (confirm.trim() !== newPassword) e.confirm = 'A confirmação não confere com a nova senha.';
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError('');
      focusFirstError();
      return;
    }

    setBusy(true);
    setFormError('');
    try {
      await api('/reset-password', {
        method: 'POST',
        body: { email: email.trim(), code, newPassword },
        auth: false,
      });
      navigate('/entrar', { replace: true, state: { notice: 'Senha redefinida. Entre com a nova senha.' } });
    } catch (err) {
      showApiError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-form-side">
        <main className="login-card">
          <h1>Recuperar senha</h1>
          <p className="page-sub" style={{ marginBottom: 16 }}>
            {step === 'email' ? 'Enviaremos um código para o seu e-mail.' : 'Digite o código e escolha a nova senha.'}
          </p>

          {formError ? <div className="alert alert-danger" role="alert" style={{ marginBottom: 12 }}>{formError}</div> : null}
          {step === 'code' && info ? <div className="alert alert-info" role="status" style={{ marginBottom: 12 }}>{info}</div> : null}

          {step === 'email' ? (
            <form ref={formRef} onSubmit={requestCode} noValidate className="stack" style={{ gap: 14 }}>
              <TextField
                label="E-mail"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(ev) => {
                  setEmail(ev.target.value);
                  clearError('email');
                }}
                error={errors.email}
                autoFocus
                required
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Enviando…' : 'Enviar código'}</button>
            </form>
          ) : (
            <form ref={formRef} onSubmit={resetPassword} noValidate className="stack" style={{ gap: 14 }}>
              <TextField label="E-mail" type="email" value={email} readOnly />
              <TextField
                label="Código de 6 dígitos"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(ev) => {
                  setCode(ev.target.value.replace(/\D/g, '').slice(0, 6));
                  clearError('code');
                }}
                error={errors.code}
                autoFocus
                required
              />
              <div className="field">
                <label htmlFor="nova-senha">Nova senha <span className="req" aria-hidden="true">*</span></label>
                <div className="pw-wrap">
                  <input
                    id="nova-senha"
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    maxLength={PASSWORD_INPUT_MAX}
                    onChange={(ev) => {
                      setPassword(ev.target.value);
                      clearError('password');
                    }}
                    aria-invalid={errors.password ? 'true' : undefined}
                    aria-describedby="nova-senha-ajuda"
                  />
                  <button type="button" className="btn btn-secondary btn-sm pw-toggle" aria-pressed={showPassword} onClick={() => setShowPassword((v) => !v)}>
                    {showPassword ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                <span id="nova-senha-ajuda" className={errors.password ? 'error-text' : 'hint'} role={errors.password ? 'alert' : undefined}>
                  {errors.password || PASSWORD_HINT}
                </span>
              </div>
              <TextField
                label="Confirmar nova senha"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={PASSWORD_INPUT_MAX}
                value={confirm}
                onChange={(ev) => {
                  setConfirm(ev.target.value);
                  clearError('confirm');
                }}
                error={errors.confirm}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Redefinir senha'}</button>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <button type="button" className="btn btn-link" disabled={cooldown > 0 || busy} onClick={() => requestCode()}>
                  {cooldown > 0 ? `Reenviar código em ${cooldown} s` : 'Reenviar código'}
                </button>
                <button type="button" className="btn btn-link" onClick={() => { setStep('email'); setCode(''); setErrors({}); setFormError(''); }}>
                  Usar outro e-mail
                </button>
              </div>
            </form>
          )}

          <p style={{ marginTop: 16 }}><Link className="hit" to="/entrar">Voltar para o login</Link></p>
        </main>
      </div>
      <div className="login-art">
        <img src="/CBMMT_00.png" alt="Brasão do Corpo de Bombeiros Militar de Mato Grosso" />
      </div>
    </div>
  );
}
