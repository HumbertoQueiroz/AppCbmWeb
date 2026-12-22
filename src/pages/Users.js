import React, { useEffect, useRef, useState } from 'react';
import { Check, SelectField, TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import Modal from '../components/Modal';
import ReasonDialog from '../components/ReasonDialog';
import RefreshError from '../components/RefreshError';
import { ResponsiveTable, TBody, TD, TH, THead, TR } from '../components/table';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useFetch } from '../hooks/useFetch';
import { useFocusOnError } from '../hooks/useFocusOnError';
import { api } from '../lib/api';
import { fieldForError } from '../lib/formErrors';
import {
  PASSWORD_HINT,
  PASSWORD_INPUT_MAX,
  PHONE_TOO_LONG,
  ROLE_LABEL,
  cleanText,
  formatDateTime,
  isValidCpf,
  maskCep,
  maskCpf,
  maskPhone,
  onlyDigits,
  passwordProblem,
  readPhone,
} from '../lib/format';

// Limites iguais aos da API
const LIMITS = { userName: 50, position: 60, street: 150, number: 20, district: 80, city: 80, matricula: 20, search: 100 };
const MATRICULA_PROBLEM = 'A matrícula deve ter de 3 a 20 dígitos.';

const EMPTY = {
  userName: '', cpf: '', phone: '', email: '', password: '', matricula: '', position: '', role: 'ATENDENTE',
  addressCEP: '', addressStreet: '', addressNumber: '', addressDistrict: '', addressCity: '', addressState: '',
};
const NEW_FIELDS = Object.keys(EMPTY);
const NEW_CODES = { CPF_DUPLICADO: 'cpf', EMAIL_DUPLICADO: 'email', MATRICULA_DUPLICADA: 'matricula', TELEFONE_DUPLICADO: 'phone', SENHA_FRACA: 'password' };

const EDIT_FIELDS = ['userName', 'phone', 'position', 'matricula', 'role', 'active', 'newPassword'];
const EDIT_CODES = { MATRICULA_DUPLICADA: 'matricula', TELEFONE_DUPLICADO: 'phone', SENHA_FRACA: 'newPassword' };

/** Telefone digitado ou colado: máscara, ou aviso (e valor anterior mantido) se passar de 11 dígitos. */
function phoneHandler(form, setForm, setErrors, field) {
  return (event) => {
    const result = readPhone(event.target.value, form[field]);
    if (result.tooLong) {
      setErrors((e) => ({ ...e, [field]: PHONE_TOO_LONG }));
      return;
    }
    setForm((f) => ({ ...f, [field]: result.value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
}

function NewUserDialog({ onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [cepStatus, setCepStatus] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [formRef, focusFirstError] = useFocusOnError();
  const lastCep = useRef('');

  const set = (field, transform) => (event) => {
    const value = transform ? transform(event.target.value) : event.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const setPhone = phoneHandler(form, setForm, setErrors, 'phone');

  // Busca o endereço sozinho quando o CEP chega a 8 dígitos
  useEffect(() => {
    const cep = onlyDigits(form.addressCEP);
    if (cep.length !== 8 || cep === lastCep.current) return undefined;
    lastCep.current = cep;
    const controller = new AbortController();
    setCepStatus('Buscando endereço…');
    fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: controller.signal })
      .then((r) => r.json())
      .then((d) => {
        if (d.erro) {
          setCepStatus('');
          setErrors((e) => ({ ...e, addressCEP: 'CEP não encontrado. Confira o número.' }));
          return;
        }
        setCepStatus('Endereço preenchido pelo CEP. Informe o número.');
        setForm((f) => ({
          ...f,
          addressStreet: (d.logradouro || f.addressStreet).slice(0, LIMITS.street),
          addressDistrict: (d.bairro || f.addressDistrict).slice(0, LIMITS.district),
          addressCity: (d.localidade || '').slice(0, LIMITS.city),
          addressState: (d.uf || '').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2),
        }));
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setCepStatus('Não foi possível consultar o CEP. Preencha o endereço manualmente.');
      });
    return () => controller.abort();
  }, [form.addressCEP]);

  const validate = (password) => {
    const e = {};
    if (cleanText(form.userName).length < 8) e.userName = 'O nome completo deve ter no mínimo 8 caracteres.';
    if (!isValidCpf(form.cpf)) e.cpf = 'CPF inválido.';
    const phone = onlyDigits(form.phone);
    if (phone.length < 10 || phone.length > 11) e.phone = 'Informe o telefone com DDD.';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'E-mail inválido.';
    const pw = passwordProblem(password);
    if (pw) e.password = pw;
    const matricula = onlyDigits(form.matricula);
    if (matricula.length < 3 || matricula.length > LIMITS.matricula) e.matricula = MATRICULA_PROBLEM;
    if (!cleanText(form.position)) e.position = 'Informe o cargo ou função.';
    if (onlyDigits(form.addressCEP).length !== 8) e.addressCEP = 'Informe o CEP com 8 dígitos.';
    if (!cleanText(form.addressStreet)) e.addressStreet = 'Informe a rua.';
    if (!cleanText(form.addressNumber)) e.addressNumber = 'Informe o número.';
    if (!cleanText(form.addressDistrict)) e.addressDistrict = 'Informe o bairro.';
    if (!cleanText(form.addressCity)) e.addressCity = 'Informe a cidade.';
    if (form.addressState.length !== 2) e.addressState = 'Informe a UF com 2 letras (ex.: MT).';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    // A senha é aparada (a API também apara): um espaço no fim não conta como caractere
    const password = form.password.trim();
    if (!validate(password)) {
      setFormError('Confira os campos destacados.');
      focusFirstError();
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      await api('/admin/users', {
        method: 'POST',
        body: {
          ...form,
          userName: cleanText(form.userName),
          email: form.email.trim(),
          password,
          position: cleanText(form.position),
          addressStreet: cleanText(form.addressStreet),
          addressNumber: cleanText(form.addressNumber),
          addressDistrict: cleanText(form.addressDistrict),
          addressCity: cleanText(form.addressCity),
        },
      });
      toast.success('Usuário cadastrado.');
      onSaved();
    } catch (err) {
      // A API informa o campo (ou o código do problema): a mensagem vai junto do campo, se ele existe na tela
      const field = fieldForError(err, NEW_FIELDS, { codes: NEW_CODES });
      if (field) {
        setErrors({ [field]: err.message });
        setFormError('Confira os campos destacados.');
        focusFirstError();
      } else {
        setFormError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      size="lg"
      title="Novo usuário do painel"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" form="user-form" className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Cadastrar'}</button>
        </>
      }
    >
      <form id="user-form" ref={formRef} onSubmit={submit} noValidate className="stack" style={{ gap: 14 }}>
        {formError ? <div className="alert alert-danger" role="alert">{formError}</div> : null}
        <div className="form-grid">
          <TextField label="Nome completo" required value={form.userName} onChange={set('userName')} error={errors.userName} maxLength={LIMITS.userName} className="span-all" />
          <TextField label="CPF" required inputMode="numeric" autoComplete="off" value={form.cpf} onChange={set('cpf', maskCpf)} error={errors.cpf} />
          <TextField label="Telefone" required inputMode="tel" autoComplete="off" value={form.phone} onChange={setPhone} error={errors.phone} placeholder="(66) 99999-9999" />
          <TextField label="E-mail" required type="email" autoComplete="off" value={form.email} onChange={set('email')} error={errors.email} maxLength={254} />
          <div className="field">
            <label htmlFor="novo-pw">Senha inicial <span className="req" aria-hidden="true">*</span></label>
            <div className="pw-wrap">
              <input id="novo-pw" className="input" type={showPassword ? 'text' : 'password'} autoComplete="new-password" maxLength={PASSWORD_INPUT_MAX} value={form.password} onChange={set('password')} aria-invalid={errors.password ? 'true' : undefined} aria-describedby="novo-pw-ajuda" />
              <button type="button" className="btn btn-secondary btn-sm pw-toggle" aria-pressed={showPassword} onClick={() => setShowPassword((v) => !v)}>{showPassword ? 'Ocultar' : 'Mostrar'}</button>
            </div>
            <span className={errors.password ? 'error-text' : 'hint'} id="novo-pw-ajuda" role={errors.password ? 'alert' : undefined}>
              {errors.password || PASSWORD_HINT}
            </span>
          </div>
          <TextField label="Matrícula" required inputMode="numeric" autoComplete="off" value={form.matricula} onChange={set('matricula', (v) => onlyDigits(v).slice(0, LIMITS.matricula))} error={errors.matricula} hint="Somente números (de 3 a 20 dígitos)." />
          <TextField label="Cargo ou função" required value={form.position} onChange={set('position')} error={errors.position} maxLength={LIMITS.position} />
          <SelectField label="Perfil" required value={form.role} onChange={set('role')} error={errors.role} hint="Administrador gerencia usuários e viaturas; atendente despacha e atende.">
            <option value="ATENDENTE">Atendente</option>
            <option value="ADMIN">Administrador</option>
          </SelectField>
        </div>

        <h3>Endereço</h3>
        <div className="form-grid">
          <TextField label="CEP" required inputMode="numeric" autoComplete="off" value={form.addressCEP} onChange={set('addressCEP', maskCep)} error={errors.addressCEP} hint={cepStatus || 'O endereço é preenchido ao digitar o CEP'} placeholder="00000-000" />
          <TextField label="Rua" required value={form.addressStreet} onChange={set('addressStreet')} error={errors.addressStreet} maxLength={LIMITS.street} />
          <TextField label="Número" required value={form.addressNumber} onChange={set('addressNumber')} error={errors.addressNumber} maxLength={LIMITS.number} />
          <TextField label="Bairro" required value={form.addressDistrict} onChange={set('addressDistrict')} error={errors.addressDistrict} maxLength={LIMITS.district} />
          <TextField label="Cidade" required value={form.addressCity} onChange={set('addressCity')} error={errors.addressCity} maxLength={LIMITS.city} />
          <TextField label="Estado (UF)" required maxLength={2} autoCapitalize="characters" autoComplete="off" value={form.addressState} onChange={set('addressState', (v) => v.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2))} error={errors.addressState} placeholder="MT" />
        </div>
      </form>
    </Modal>
  );
}

function EditUserDialog({ user, onClose, onSaved }) {
  const toast = useToast();
  const { user: me } = useAuth();
  const [initial] = useState(() => ({
    userName: user.name, phone: maskPhone(user.phone), position: user.position || '', matricula: user.matricula || '',
    role: user.role, active: user.active, newPassword: '',
  }));
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [formRef, focusFirstError] = useFocusOnError();
  const self = me && me.id === user.id;

  const set = (field, transform) => (event) => {
    const raw = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((f) => ({ ...f, [field]: transform ? transform(raw) : raw }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const setPhone = phoneHandler(form, setForm, setErrors, 'phone');

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const newPassword = form.newPassword.trim();
    const userName = cleanText(form.userName);
    const position = cleanText(form.position);
    const matricula = onlyDigits(form.matricula);
    const e = {};
    if (userName.length < 8) e.userName = 'O nome completo deve ter no mínimo 8 caracteres.';
    const phone = onlyDigits(form.phone);
    if (phone.length < 10 || phone.length > 11) e.phone = 'Informe o telefone com DDD.';
    if (form.position !== initial.position && !position) e.position = 'Informe o cargo ou função.';
    if (form.matricula !== initial.matricula && (matricula.length < 3 || matricula.length > LIMITS.matricula)) e.matricula = MATRICULA_PROBLEM;
    if (newPassword) {
      const pw = passwordProblem(newPassword);
      if (pw) e.newPassword = pw;
    }
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError('');
      focusFirstError();
      return;
    }

    // Só vai para a API o que mudou (um campo antigo vazio ou fora do padrão não impede salvar o resto)
    const body = {};
    if (form.userName !== initial.userName) body.userName = userName;
    if (form.phone !== initial.phone) body.phone = form.phone;
    if (form.position !== initial.position) body.position = position;
    if (form.matricula !== initial.matricula) body.matricula = matricula;
    if (form.role !== initial.role) body.role = form.role;
    if (form.active !== initial.active) body.active = form.active;
    if (newPassword) body.newPassword = newPassword;
    if (Object.keys(body).length === 0) {
      toast.info('Nenhuma alteração para salvar.');
      onClose();
      return;
    }

    setBusy(true);
    setFormError('');
    try {
      await api(`/admin/users/${user.id}`, { method: 'PATCH', body });
      toast.success('Usuário atualizado.');
      onSaved();
    } catch (err) {
      const field = fieldForError(err, EDIT_FIELDS, { codes: EDIT_CODES });
      if (field) {
        setErrors({ [field]: err.message });
        setFormError('Confira os campos destacados.');
        focusFirstError();
      } else {
        setFormError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={`Editar ${user.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" form="edit-user-form" className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
        </>
      }
    >
      <form id="edit-user-form" ref={formRef} onSubmit={submit} noValidate className="stack" style={{ gap: 12 }}>
        {formError ? <div className="alert alert-danger" role="alert">{formError}</div> : null}
        <p className="cell-sub">{user.email} · CPF {user.cpf}</p>
        <div className="form-grid">
          <TextField label="Nome completo" className="span-all" required value={form.userName} onChange={set('userName')} error={errors.userName} maxLength={LIMITS.userName} />
          <TextField label="Telefone" required inputMode="tel" autoComplete="off" value={form.phone} onChange={setPhone} error={errors.phone} />
          <TextField label="Matrícula" inputMode="numeric" autoComplete="off" value={form.matricula} onChange={set('matricula', (v) => onlyDigits(v).slice(0, LIMITS.matricula))} error={errors.matricula} />
          <TextField label="Cargo ou função" value={form.position} onChange={set('position')} error={errors.position} maxLength={LIMITS.position} />
          <SelectField label="Perfil" value={form.role} onChange={set('role')}>
            <option value="ATENDENTE">Atendente</option>
            <option value="ADMIN">Administrador</option>
          </SelectField>
          <TextField className="span-all" label="Redefinir senha (opcional)" type="password" autoComplete="new-password" maxLength={PASSWORD_INPUT_MAX} value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword} hint={`Deixe em branco para manter a senha atual. ${PASSWORD_HINT}`} />
          <Check className="span-all" label={self ? 'Usuário ativo (você não pode desativar a si mesmo)' : 'Usuário ativo (pode entrar no painel)'} checked={form.active} disabled={self} onChange={set('active')} />
        </div>
      </form>
    </Modal>
  );
}

export default function Users() {
  usePageTitle('Usuários');
  const [kind, setKind] = useState('internal');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null); // 'new' ou o usuário em edição
  const [anonymizing, setAnonymizing] = useState(null); // cidadão a anonimizar (LGPD)
  const toast = useToast();

  /** LGPD, art. 18: cópia dos dados do titular em JSON (o acesso fica na auditoria). */
  const exportData = async (u) => {
    try {
      const response = await api(`/admin/users/${u.id}/export`, { raw: true });
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dados-titular-${u.id}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('Dados do titular exportados.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Busca com atraso para não consultar a cada tecla
  useEffect(() => {
    if (search === q) return undefined;
    const timer = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search, q]);

  const { data, error, loading, reload, stale } = useFetch(
    (signal) => api('/admin/users', { query: { kind, q: q.trim(), page, pageSize: 25 }, signal }),
    [kind, q, page],
  );
  // Erro de uma nova consulta não vem junto da lista da consulta anterior
  const failed = error && (!data || stale);
  const shown = data && !failed ? data : null;
  const items = shown ? shown.items : [];
  const totalPages = shown ? Math.max(1, Math.ceil(shown.total / 25)) : 1;
  const internal = kind === 'internal';

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1>Usuários</h1>
          <p className="page-sub">Controle quem acessa o painel e com qual perfil.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setDialog('new')}>Novo usuário</button>
      </div>

      <div className="card filters" style={{ marginBottom: 16 }}>
        <SelectField label="Exibir" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
          <option value="internal">Usuários do painel (militares)</option>
          <option value="citizen">Cidadãos cadastrados no aplicativo</option>
        </SelectField>
        <TextField label="Buscar por nome ou e-mail" type="search" value={search} maxLength={LIMITS.search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="card">
        {failed ? (
          <div className="alert alert-danger" role="alert">
            <span className="grow">{error.message}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>Tentar de novo</button>
          </div>
        ) : null}
        {error && !failed ? <RefreshError error={error} onRetry={reload} shown="a última lista carregada" /> : null}
        {loading && !data ? <div aria-busy="true" className="skeleton" style={{ height: 80 }}><span className="sr-only" role="status">Carregando usuários…</span></div> : null}
        {shown && items.length === 0 ? <div className="empty"><strong>Nenhum usuário encontrado</strong></div> : null}

        {items.length > 0 ? (
          <ResponsiveTable caption="Usuários">
            <THead>
              <TR>
                <TH>Nome</TH>
                <TH>E-mail</TH>
                <TH>Telefone</TH>
                {internal ? <TH>Perfil</TH> : null}
                {internal ? <TH>Matrícula</TH> : null}
                {!internal ? <TH>Aceite dos termos</TH> : null}
                <TH>Situação</TH>
                <TH hidden>Ações</TH>
              </TR>
            </THead>
            <TBody>
              {items.map((u) => (
                <TR key={u.id}>
                  <TD label="Nome"><div><span className="cell-main">{u.name}</span>{u.createdBy ? <div className="cell-sub">Criado por {u.createdBy}</div> : null}</div></TD>
                  <TD label="E-mail">{u.email}</TD>
                  <TD label="Telefone">{maskPhone(u.phone)}</TD>
                  {internal ? <TD label="Perfil">{ROLE_LABEL[u.role]}</TD> : null}
                  {internal ? <TD label="Matrícula">{u.matricula || '—'}</TD> : null}
                  {!internal ? <TD label="Aceite dos termos">{u.acceptedTermsAt ? formatDateTime(u.acceptedTermsAt) : <span className="badge badge-warning">Pendente</span>}</TD> : null}
                  <TD label="Situação">
                    {u.anonymizedAt
                      ? <span className="badge">Anonimizado</span>
                      : <span className={`badge ${u.active ? 'badge-success' : ''}`}>{u.active ? 'Ativo' : 'Inativo'}</span>}
                    {!u.anonymizedAt && u.emailVerifiedAt === null ? (
                      <span className="badge badge-warning" style={{ marginLeft: 6 }} title="Recebe o código no primeiro acesso">E-mail não confirmado</span>
                    ) : null}
                  </TD>
                  {internal ? (
                    <TD className="cell-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog(u)} aria-label={`Editar ${u.name}`}>Editar</button>
                    </TD>
                  ) : (
                    <TD className="cell-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => exportData(u)} aria-label={`Exportar dados de ${u.name}`}>Exportar dados</button>
                      {!u.anonymizedAt ? (
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => setAnonymizing(u)} aria-label={`Anonimizar ${u.name}`}>Anonimizar</button>
                      ) : null}
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </ResponsiveTable>
        ) : null}

        {shown && shown.total > 25 ? (
          <nav className="pager" aria-label="Paginação">
            <span>{shown.total} usuários · página {page} de {totalPages}</span>
            <span className="row">
              <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Próxima</button>
            </span>
          </nav>
        ) : null}
      </div>

      {dialog === 'new' ? <NewUserDialog onClose={() => setDialog(null)} onSaved={() => { setDialog(null); reload(); }} /> : null}
      <ReasonDialog
        open={Boolean(anonymizing)}
        title="Anonimizar cadastro do cidadão"
        label="Motivo (ex.: pedido do titular recebido em 22/12 por e-mail)"
        confirmLabel="Anonimizar"
        danger
        intro={anonymizing ? `Nome, CPF, e-mail, telefone e endereço de ${anonymizing.name} serão substituídos e a conta ficará inativa. As ocorrências continuam registradas, sem identificar a pessoa. Não é possível desfazer. Exporte os dados antes, se o titular pediu uma cópia.` : ''}
        minLength={10}
        maxLength={300}
        onClose={() => setAnonymizing(null)}
        onSubmit={async (reason) => {
          await api(`/admin/users/${anonymizing.id}/anonymize`, { method: 'POST', body: { reason } });
          setAnonymizing(null);
          toast.success('Cadastro anonimizado.');
          reload();
        }}
      />
      {dialog && dialog !== 'new' ? <EditUserDialog user={dialog} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); reload(); }} /> : null}
    </>
  );
}
