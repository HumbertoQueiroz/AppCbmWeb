import React, { useState } from 'react';
import { TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useFocusOnError } from '../hooks/useFocusOnError';
import { api } from '../lib/api';
import { fieldForError } from '../lib/formErrors';
import { PASSWORD_HINT, PASSWORD_INPUT_MAX, ROLE_LABEL, passwordProblem } from '../lib/format';

const FIELDS = ['currentPassword', 'newPassword', 'confirm'];
const CODES = { SENHA_ATUAL_INCORRETA: 'currentPassword', SENHA_FRACA: 'newPassword' };

export default function Account() {
  usePageTitle('Minha conta');
  const { user, logout } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [formRef, focusFirstError] = useFocusOnError();

  const set = (field) => (event) => {
    setForm((f) => ({ ...f, [field]: event.target.value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    // As senhas são aparadas (a API também apara): "Aa1!aaa " não conta o espaço como caractere
    const currentPassword = form.currentPassword.trim();
    const newPassword = form.newPassword.trim();
    const e = {};
    if (!currentPassword) e.currentPassword = 'Informe a senha atual.';
    const problem = passwordProblem(newPassword);
    if (problem) e.newPassword = problem;
    if (form.confirm.trim() !== newPassword) e.confirm = 'A confirmação não confere com a nova senha.';
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError('');
      focusFirstError();
      return;
    }

    setBusy(true);
    setFormError('');
    try {
      await api('/me/password', { method: 'POST', body: { currentPassword, newPassword } });
      toast.success('Senha alterada. Entre de novo com a nova senha.');
      logout('Senha alterada. Entre novamente com a nova senha.');
    } catch (err) {
      const field = fieldForError(err, FIELDS, { codes: CODES, aliases: {} });
      if (field) {
        setErrors({ [field]: err.message });
        focusFirstError();
      } else {
        setFormError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head"><div className="grow"><h1>Minha conta</h1></div></div>
      <div className="stack" style={{ maxWidth: 620 }}>
        <section className="card" aria-labelledby="h-dados">
          <h2 id="h-dados">Meus dados</h2>
          <dl className="kv">
            <dt>Nome</dt><dd>{user.name}</dd>
            <dt>E-mail</dt><dd>{user.email}</dd>
            <dt>Perfil</dt><dd>{ROLE_LABEL[user.role]}</dd>
          </dl>
        </section>

        <form ref={formRef} className="card stack" onSubmit={submit} noValidate aria-labelledby="h-senha">
          <h2 id="h-senha">Trocar senha</h2>
          {formError ? <div className="alert alert-danger" role="alert">{formError}</div> : null}
          <TextField label="Senha atual" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} maxLength={PASSWORD_INPUT_MAX} required />
          <TextField label="Nova senha" type="password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword} hint={PASSWORD_HINT} maxLength={PASSWORD_INPUT_MAX} required />
          <TextField label="Confirmar nova senha" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} maxLength={PASSWORD_INPUT_MAX} required />
          <div className="form-actions"><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Trocar senha'}</button></div>
        </form>
      </div>
    </>
  );
}
