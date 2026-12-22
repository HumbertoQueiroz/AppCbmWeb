import React, { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate } from 'react-router-dom';
import { Check, SelectField, TextArea, TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import Modal from '../components/Modal';
import { useToast } from '../contexts/ToastContext';
import { useFocusOnError } from '../hooks/useFocusOnError';
import { api } from '../lib/api';
import { clearDraft, loadDraft, saveDraft } from '../lib/draft';
import { fieldForError } from '../lib/formErrors';
import {
  OCCURRENCE_TYPES,
  PHONE_TOO_LONG,
  STATUS,
  VICTIM_CONDITIONS,
  cleanText,
  isValidCpf,
  maskCpf,
  onlyDigits,
  parseCoordinate,
  readPhone,
  sanitizeCoordinate,
} from '../lib/format';

const DRAFT_KEY = 'nova-ocorrencia';

const EMPTY = {
  callerName: '',
  callerPhone: '',
  callerCpf: '',
  natOco: '',
  addressLog: '',
  addressNum: '',
  addressBairro: '',
  addressCity: 'Campo Verde',
  addressFull: '',
  geoLat: '',
  geoLong: '',
  hasVictim: false,
  victimsQuantity: '',
  conditionVictim: '',
  description: '',
};
const FIELDS = Object.keys(EMPTY);
const CODES = { COORDENADAS_INCOMPLETAS: 'geoLat', CPF_INVALIDO: 'callerCpf' };

const isDirty = (form) => FIELDS.some((field) => form[field] !== EMPTY[field]);

/** Rascunho guardado na aba: só campos conhecidos, com o tipo certo (texto ou sim/não). */
function restoreDraft() {
  const saved = loadDraft(DRAFT_KEY);
  if (!saved) return null;
  const form = { ...EMPTY };
  FIELDS.forEach((field) => {
    if (typeof saved[field] === typeof EMPTY[field]) form[field] = saved[field];
  });
  return isDirty(form) ? form : null;
}

export default function NewOccurrence() {
  usePageTitle('Nova ocorrência');
  const navigate = useNavigate();
  const toast = useToast();
  const [initial] = useState(() => {
    const draft = restoreDraft();
    return { form: draft || EMPTY, restored: Boolean(draft) };
  });
  const [form, setForm] = useState(initial.form);
  const [restored, setRestored] = useState(initial.restored);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [similar, setSimilar] = useState(null);
  const [formError, setFormError] = useState('');
  const [discarding, setDiscarding] = useState(false);
  const [formRef, focusFirstError] = useFocusOnError();
  const allowLeave = useRef(false); // true depois de registrar ou descartar: a saída não pede confirmação

  const dirty = isDirty(form);

  // Rascunho: guarda a cada alteração (sessionStorage, só nesta aba) e recupera ao recarregar
  useEffect(() => {
    if (dirty) saveDraft(DRAFT_KEY, form);
    else clearDraft(DRAFT_KEY);
  }, [form, dirty]);

  // Fechar a aba ou recarregar com chamado a meio: o navegador pede confirmação
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      if (allowLeave.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Trocar de tela (menu, voltar, links) com chamado a meio: pede confirmação
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && !allowLeave.current && currentLocation.pathname !== nextLocation.pathname,
  );

  const set = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const setPhone = (event) => {
    const result = readPhone(event.target.value, form.callerPhone);
    if (result.tooLong) {
      setErrors((e) => ({ ...e, callerPhone: PHONE_TOO_LONG }));
      return;
    }
    setForm((f) => ({ ...f, callerPhone: result.value }));
    setErrors((e) => ({ ...e, callerPhone: undefined }));
  };

  const validate = () => {
    const e = {};
    if (cleanText(form.callerName).length < 3) e.callerName = 'Informe o nome de quem ligou.';
    const phone = onlyDigits(form.callerPhone);
    if (phone.length < 10 || phone.length > 11) e.callerPhone = 'Informe o telefone com DDD.';
    // CPF é opcional: só é conferido quando preenchido
    if (onlyDigits(form.callerCpf) && !isValidCpf(form.callerCpf)) e.callerCpf = 'CPF inválido. Confira os números ou deixe em branco.';
    if (!form.natOco) e.natOco = 'Escolha o tipo de ocorrência.';

    const hasLat = form.geoLat.trim() !== '';
    const hasLong = form.geoLong.trim() !== '';
    const lat = hasLat ? parseCoordinate(form.geoLat) : null;
    const long = hasLong ? parseCoordinate(form.geoLong) : null;
    if (hasLat && (Number.isNaN(lat) || lat < -90 || lat > 90)) e.geoLat = 'Latitude inválida. Use números, como -15,5457 (entre -90 e 90).';
    if (hasLong && (Number.isNaN(long) || long < -180 || long > 180)) e.geoLong = 'Longitude inválida. Use números, como -55,1689 (entre -180 e 180).';
    if (hasLat && !hasLong && !e.geoLong) e.geoLong = 'Informe também a longitude: latitude e longitude vão juntas.';
    if (hasLong && !hasLat && !e.geoLat) e.geoLat = 'Informe também a latitude: latitude e longitude vão juntas.';

    const coordinates = !e.geoLat && !e.geoLong && hasLat && hasLong;
    const hasLocation = coordinates || cleanText(form.addressLog) || cleanText(form.addressBairro) || cleanText(form.addressFull);
    if (!hasLocation) e.addressLog = 'Informe o endereço, um ponto de referência ou as coordenadas.';
    if (form.hasVictim) {
      if (!Number(form.victimsQuantity) || Number(form.victimsQuantity) <= 0) e.victimsQuantity = 'Informe a quantidade de vítimas.';
      if (!form.conditionVictim) e.conditionVictim = 'Escolha a condição da vítima mais grave.';
    }
    setErrors(e);
    return { ok: Object.keys(e).length === 0, lat, long };
  };

  const send = async (confirmDuplicate) => {
    const { ok, lat, long } = validate();
    if (!ok) {
      setFormError('Confira os campos destacados.');
      focusFirstError();
      return;
    }
    setFormError('');
    setBusy(true);
    try {
      const created = await api('/occurrences/manual', {
        method: 'POST',
        body: {
          callerName: cleanText(form.callerName),
          callerPhone: form.callerPhone,
          callerCpf: onlyDigits(form.callerCpf) || undefined,
          natOco: form.natOco,
          description: cleanText(form.description) || undefined,
          addressLog: cleanText(form.addressLog) || undefined,
          addressNum: cleanText(form.addressNum) || undefined,
          addressBairro: cleanText(form.addressBairro) || undefined,
          addressCity: cleanText(form.addressCity) || undefined,
          addressFull: cleanText(form.addressFull) || undefined,
          geoLat: lat ?? undefined,
          geoLong: long ?? undefined,
          hasVictim: form.hasVictim,
          victimsQuantity: form.hasVictim ? Number(form.victimsQuantity) : undefined,
          conditionVictim: form.hasVictim ? form.conditionVictim : undefined,
          confirmDuplicate: confirmDuplicate || undefined,
        },
      });
      allowLeave.current = true;
      clearDraft(DRAFT_KEY);
      toast.success(`Ocorrência #${created.id} registrada.`);
      navigate(`/ocorrencias/${created.id}`);
    } catch (err) {
      if (err.code === 'POSSIVEL_DUPLICIDADE' && err.data && err.data.similar) {
        setSimilar(err.data.similar);
      } else {
        // A API diz em que campo está o problema: a mensagem vai junto do campo, se ele existe na tela
        const field = fieldForError(err, FIELDS, { codes: CODES });
        if (field) {
          setErrors({ [field]: err.message });
          setFormError('Confira os campos destacados.');
          focusFirstError();
        } else {
          setFormError(err.message);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (!busy) send(false);
  };

  const cancel = () => {
    if (dirty) setDiscarding(true);
    else navigate('/ocorrencias');
  };

  const discard = () => {
    allowLeave.current = true;
    clearDraft(DRAFT_KEY);
    setDiscarding(false);
    navigate('/ocorrencias');
  };

  const discardDraft = () => {
    clearDraft(DRAFT_KEY);
    setForm(EMPTY);
    setErrors({});
    setFormError('');
    setRestored(false);
  };

  return (
    <>
      <nav className="breadcrumb" aria-label="Você está em"><Link className="hit" to="/ocorrencias">Ocorrências</Link> / Nova ocorrência</nav>
      <div className="page-head">
        <div className="grow">
          <h1>Nova ocorrência</h1>
          <p className="page-sub">Chamado recebido por telefone ou outro meio.</p>
        </div>
      </div>

      <form ref={formRef} className="card stack" onSubmit={submit} noValidate>
        {restored ? (
          <div className="alert alert-info" role="status">
            <span className="grow">Recuperamos o que você tinha digitado e ainda não registrou.</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={discardDraft}>Descartar rascunho</button>
          </div>
        ) : null}
        {formError ? <div className="alert alert-danger" role="alert">{formError}</div> : null}

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend><h2>Quem ligou</h2></legend>
          <div className="form-grid">
            <TextField label="Nome" required value={form.callerName} onChange={set('callerName')} error={errors.callerName} maxLength={80} />
            <TextField label="Telefone" required inputMode="tel" autoComplete="off" placeholder="(66) 99999-9999" value={form.callerPhone} onChange={setPhone} error={errors.callerPhone} />
            <TextField
              label="CPF (opcional)"
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              value={form.callerCpf}
              onChange={(e) => set('callerCpf')({ target: { value: maskCpf(e.target.value) } })}
              error={errors.callerCpf}
              hint="Aparece mascarado na ocorrência."
            />
          </div>
        </fieldset>

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend><h2>A ocorrência</h2></legend>
          <div className="form-grid">
            <SelectField label="Tipo" required value={form.natOco} onChange={set('natOco')} error={errors.natOco}>
              <option value="">Selecione…</option>
              {OCCURRENCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </SelectField>
            {/* O local é obrigatório, mas basta uma das três formas: o asterisco fica no grupo, não em cada campo */}
            <div className="span-all stack" style={{ gap: 2 }}>
              <span className="field-label">
                Local da ocorrência <span className="req" aria-hidden="true">*</span>
              </span>
              <span className="group-hint">Preencha pelo menos um: rua ou avenida, ponto de referência ou latitude e longitude.</span>
            </div>
            <div className="span-all form-grid" style={{ padding: 0 }}>
              <TextField label="Rua ou avenida" value={form.addressLog} onChange={set('addressLog')} error={errors.addressLog} maxLength={200} />
              <TextField label="Número" value={form.addressNum} onChange={set('addressNum')} error={errors.addressNum} maxLength={30} />
              <TextField label="Bairro" value={form.addressBairro} onChange={set('addressBairro')} error={errors.addressBairro} maxLength={100} />
              <TextField label="Cidade" value={form.addressCity} onChange={set('addressCity')} error={errors.addressCity} maxLength={100} />
            </div>
            <TextField className="span-all" label="Ponto de referência ou endereço rural" hint="Ex.: Estrada do Rio Verde, km 12, próximo à porteira da fazenda" value={form.addressFull} onChange={set('addressFull')} error={errors.addressFull} maxLength={500} />
            {/* inputMode "text": o teclado numérico do iPhone não tem o sinal de menos, e as coordenadas de Mato Grosso são negativas */}
            <TextField
              label="Latitude (opcional)"
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              pattern="-?[0-9]+([.,][0-9]+)?"
              placeholder="-15.5457"
              hint="Negativa ao sul da linha do Equador. Ponto ou vírgula."
              value={form.geoLat}
              onChange={(e) => set('geoLat')({ target: { value: sanitizeCoordinate(e.target.value) } })}
              error={errors.geoLat}
              maxLength={20}
            />
            <TextField
              label="Longitude (opcional)"
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              pattern="-?[0-9]+([.,][0-9]+)?"
              placeholder="-55.1689"
              hint="Negativa a oeste de Greenwich. Ponto ou vírgula."
              value={form.geoLong}
              onChange={(e) => set('geoLong')({ target: { value: sanitizeCoordinate(e.target.value) } })}
              error={errors.geoLong}
              maxLength={20}
            />
          </div>
        </fieldset>

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend><h2>Vítimas</h2></legend>
          <div className="form-grid">
            <Check className="span-all" label="Há vítimas no local" checked={form.hasVictim} onChange={set('hasVictim')} />
            {form.hasVictim ? (
              <>
                <TextField label="Quantidade" required inputMode="numeric" value={form.victimsQuantity} onChange={(e) => set('victimsQuantity')({ target: { value: e.target.value.replace(/\D/g, '').slice(0, 4) } })} error={errors.victimsQuantity} />
                <SelectField label="Condição da vítima mais grave" required value={form.conditionVictim} onChange={set('conditionVictim')} error={errors.conditionVictim}>
                  <option value="">Selecione…</option>
                  {VICTIM_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                </SelectField>
              </>
            ) : null}
          </div>
        </fieldset>

        <TextArea label="Descrição" hint="Opcional" counter value={form.description} onChange={set('description')} error={errors.description} maxLength={1000} />

        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={cancel}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Registrando…' : 'Registrar ocorrência'}</button>
        </div>
      </form>

      <Modal
        open={Boolean(similar)}
        title="Possível ocorrência duplicada"
        onClose={() => setSimilar(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setSimilar(null)}>Voltar e revisar</button>
            <button type="button" className="btn btn-primary" onClick={() => { setSimilar(null); send(true); }}>Registrar mesmo assim</button>
          </>
        }
      >
        {similar ? (
          <div className="stack" style={{ gap: 10 }}>
            <p>Já existe uma ocorrência aberta parecida:</p>
            <dl className="kv">
              <dt>Número</dt><dd><Link to={`/ocorrencias/${similar.id}`} target="_blank">#{similar.id}</Link></dd>
              <dt>Tipo</dt><dd>{similar.natOco}</dd>
              <dt>Local</dt><dd>{similar.address || '—'}</dd>
              <dt>Situação</dt><dd>{STATUS[similar.status] ? STATUS[similar.status].label : similar.status}</dd>
              {similar.distanceMeters != null ? <><dt>Distância</dt><dd>cerca de {similar.distanceMeters} m</dd></> : null}
            </dl>
            <p>Se for o mesmo fato, não registre outra: acompanhe a ocorrência existente.</p>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={blocker.state === 'blocked'}
        title="Sair sem registrar a ocorrência?"
        onClose={() => blocker.reset && blocker.reset()}
        footer={
          <>
            <button type="button" className="btn btn-primary" onClick={() => blocker.reset && blocker.reset()}>Continuar preenchendo</button>
            <button type="button" className="btn btn-secondary" onClick={() => blocker.proceed && blocker.proceed()}>Sair e manter o rascunho</button>
          </>
        }
      >
        <p>
          O chamado ainda não foi registrado. Se sair agora, o que você digitou fica guardado como rascunho nesta aba
          e volta quando abrir “Nova ocorrência” de novo.
        </p>
      </Modal>

      <Modal
        open={discarding}
        title="Descartar o que foi digitado?"
        onClose={() => setDiscarding(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDiscarding(false)}>Continuar preenchendo</button>
            <button type="button" className="btn btn-danger" onClick={discard}>Descartar e sair</button>
          </>
        }
      >
        <p>O chamado não será registrado e o rascunho será apagado.</p>
      </Modal>
    </>
  );
}
