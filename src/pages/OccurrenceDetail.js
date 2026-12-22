import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../components/badges';
import { Check, SelectField, TextArea, TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import Modal from '../components/Modal';
import ReasonDialog from '../components/ReasonDialog';
import RefreshError from '../components/RefreshError';
import { useToast } from '../contexts/ToastContext';
import { useFetch } from '../hooks/useFetch';
import { api } from '../lib/api';
import {
  HISTORY_LABEL,
  MILESTONES,
  URGENCY_TEXT,
  cleanText,
  elapsedSince,
  formatCpf,
  formatDateTime,
  formatDuration,
  formatPhone,
  mapsUrl,
  placeText,
} from '../lib/format';

/** Maior id que o banco guarda (Int4): acima disso o registro não existe e a API nem precisa ser consultada. */
const MAX_ID = 2147483647;

function DispatchDialog({ open, occurrence, onClose, onDone }) {
  const toast = useToast();
  const { data, error: loadError, reload } = useFetch(
    (signal) => (open ? api('/vehicles', { signal }) : Promise.resolve(null)),
    [open],
  );
  const [selected, setSelected] = useState([]);
  const [noVehicle, setNoVehicle] = useState(false);
  const [departed, setDeparted] = useState(true);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [busy, setBusy] = useState(false);

  const vehicles = data ? data.items : [];
  const reasonUnavailable = (v) => {
    if (!v.active) return 'Inativa';
    if (v.status === 'EM_ATENDIMENTO') return 'Em atendimento';
    if (v.status === 'MANUTENCAO') return 'Em manutenção';
    return null;
  };

  const toggle = (id) => {
    setNoVehicle(false);
    setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  };

  const close = () => {
    setSelected([]);
    setNoVehicle(false);
    setDescription('');
    setError('');
    setDescriptionError('');
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!noVehicle && selected.length === 0) {
      setError('Escolha ao menos uma viatura ou marque "Sem deslocamento de viatura".');
      return;
    }
    setBusy(true);
    setError('');
    setDescriptionError('');
    try {
      await api(`/occurrences/${occurrence.id}/dispatch`, {
        method: 'POST',
        body: { vehicleIds: noVehicle ? [] : selected, description: cleanText(description) || undefined, departed },
      });
      toast.success('Despacho registrado.');
      setSelected([]);
      setDescription('');
      onDone();
    } catch (err) {
      // Erro de validação do campo "Observação do despacho" fica junto dele; os demais, no alerta
      if (err.field === 'description') setDescriptionError(err.message);
      else setError(err.message);
      if (err.code === 'VIATURA_INDISPONIVEL') {
        setSelected([]);
        reload();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      size="lg"
      title={`Despachar ocorrência #${occurrence.id}`}
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={close}>Voltar</button>
          <button type="submit" form="dispatch-form" className="btn btn-primary" disabled={busy}>
            {busy ? 'Despachando…' : 'Confirmar despacho'}
          </button>
        </>
      }
    >
      <form id="dispatch-form" onSubmit={submit} noValidate className="stack" style={{ gap: 12 }}>
        <p>{occurrence.natOco} · {placeText(occurrence)}</p>
        {error ? <div className="alert alert-danger" role="alert">{error}</div> : null}
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="field-label" style={{ marginBottom: 8 }}>Viaturas disponíveis</legend>
          {loadError ? <div className="alert alert-danger" role="alert">{loadError.message}</div> : null}
          <div className="stack" style={{ gap: 8 }}>
            {vehicles.map((v) => {
              const blocked = reasonUnavailable(v);
              const isSelected = selected.includes(v.id);
              return (
                <label key={v.id} className={`vehicle-option ${isSelected ? 'is-selected' : ''} ${blocked ? 'is-disabled' : ''}`}>
                  <input type="checkbox" checked={isSelected} disabled={Boolean(blocked)} onChange={() => toggle(v.id)} />
                  <span style={{ flex: 1 }}>
                    <strong>{v.prefix || v.placa}</strong> · {v.type}
                    <span className="cell-sub" style={{ display: 'block' }}>Placa {v.placa}{v.model ? ` · ${v.model}` : ''}</span>
                  </span>
                  <span className={`badge ${blocked ? 'badge-warning' : 'badge-success'}`}>{blocked || 'Disponível'}</span>
                </label>
              );
            })}
            {data && vehicles.length === 0 ? <p className="cell-sub">Nenhuma viatura cadastrada.</p> : null}
          </div>
        </fieldset>
        <Check
          label="Sem deslocamento de viatura (orientação ou registro apenas)"
          checked={noVehicle}
          onChange={(e) => {
            setNoVehicle(e.target.checked);
            if (e.target.checked) setSelected([]);
          }}
        />
        <Check label="A viatura já saiu do quartel (registra a saída agora)" checked={departed} onChange={(e) => setDeparted(e.target.checked)} />
        <TextArea label="Observação do despacho" value={description} onChange={(e) => { setDescription(e.target.value); setDescriptionError(''); }} error={descriptionError} maxLength={1000} counter hint="Opcional" />
      </form>
    </Modal>
  );
}

function NoteDialog({ open, responseId, onClose, onDone }) {
  const toast = useToast();
  const [type, setType] = useState('OBSERVACAO');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setText('');
    setError('');
    onClose();
  };
  const submit = async (event) => {
    event.preventDefault();
    const description = cleanText(text);
    if (description.length < 3) {
      setError('Descreva em pelo menos 3 caracteres.');
      return;
    }
    setBusy(true);
    try {
      await api(`/incident-responses/${responseId}/notes`, { method: 'POST', body: { type, description } });
      toast.success('Registro adicionado ao histórico.');
      setText('');
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Registrar no histórico"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={close}>Voltar</button>
          <button type="submit" form="note-form" className="btn btn-primary" disabled={busy}>Registrar</button>
        </>
      }
    >
      <form id="note-form" onSubmit={submit} noValidate className="stack" style={{ gap: 12 }}>
        <SelectField label="Tipo" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="OBSERVACAO">Observação</option>
          <option value="COMUNICACAO">Comunicação (rádio ou mensagem)</option>
          <option value="LIGACAO">Ligação</option>
        </SelectField>
        <TextArea
          label="Descrição"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
          error={error}
          required
          maxLength={1000}
          counter
        />
      </form>
    </Modal>
  );
}

function DuplicateDialog({ open, occurrence, onClose, onDone }) {
  const toast = useToast();
  const [ofId, setOfId] = useState(occurrence.possibleDuplicateOfId ? String(occurrence.possibleDuplicateOfId) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const original = Number(ofId);
    if (!/^\d{1,10}$/.test(ofId) || original < 1 || original > MAX_ID) {
      setError('Informe o número da ocorrência original.');
      return;
    }
    if (original === occurrence.id) {
      setError('Uma ocorrência não pode ser duplicada dela mesma.');
      return;
    }
    setBusy(true);
    try {
      await api(`/occurrences/${occurrence.id}/duplicate`, { method: 'POST', body: { ofId: original } });
      toast.success('Ocorrência marcada como duplicada.');
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Marcar como duplicada"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Voltar</button>
          <button type="submit" form="dup-form" className="btn btn-primary" disabled={busy}>Marcar como duplicada</button>
        </>
      }
    >
      <form id="dup-form" onSubmit={submit} noValidate className="stack" style={{ gap: 12 }}>
        <p>A ocorrência não será despachada. Ela fica registrada e vinculada à original.</p>
        <TextField
          label="Número da ocorrência original"
          inputMode="numeric"
          maxLength={10}
          value={ofId}
          onChange={(e) => {
            setOfId(e.target.value.replace(/\D/g, ''));
            setError('');
          }}
          error={error}
          required
        />
      </form>
    </Modal>
  );
}

function Timeline({ responses }) {
  const entries = useMemo(
    () =>
      responses
        .flatMap((r) => r.history.map((h) => ({ ...h, attendant: r.attendant.name })))
        .sort((a, b) => new Date(a.date) - new Date(b.date)),
    [responses],
  );
  if (entries.length === 0) return <p className="cell-sub">Ainda sem registros de atendimento.</p>;
  const isMilestone = (type) => ['SAIDA', 'CHEGADA_LOCAL', 'HOSPITAL', 'RETORNO', 'FINALIZACAO'].includes(type);
  return (
    <ol className="timeline">
      {entries.map((h) => (
        <li key={h.id} className={`${isMilestone(h.type) ? 'milestone' : ''} ${['CANCELAMENTO', 'REABERTURA'].includes(h.type) ? 'warn' : ''}`}>
          <time dateTime={h.date}>{formatDateTime(h.date)} · {h.attendant}</time>
          <div className="t-title">{HISTORY_LABEL[h.type] || h.type}</div>
          {h.description && h.description !== HISTORY_LABEL[h.type] ? <div className="t-desc">{h.description}</div> : null}
        </li>
      ))}
    </ol>
  );
}

/** Tela de falha (ocorrência inexistente ou erro ao carregar), com título para o foco e o leitor de tela. */
function LoadFailure({ message, onRetry }) {
  return (
    <div className="stack">
      <h1 className="sr-only">Ocorrência</h1>
      <div className="alert alert-danger" role="alert">
        <span className="grow">{message}</span>
        {onRetry ? <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>Tentar de novo</button> : null}
      </div>
      <Link className="hit" to="/ocorrencias">Voltar para a lista</Link>
    </div>
  );
}

export default function OccurrenceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const [busyMilestone, setBusyMilestone] = useState(false);
  // Dados do cadastro do solicitante (CPF completo, e-mail, endereço): só com motivo, e ficam na auditoria
  const [registration, setRegistration] = useState(null);

  // Id fora do que o banco guarda não vai para a API
  const validId = /^\d{1,10}$/.test(id) && Number(id) >= 1 && Number(id) <= MAX_ID;
  const { data, error, reload, stale } = useFetch((signal) => api(`/occurrences/${id}`, { signal }), [id], {
    interval: 20000,
    enabled: validId,
  });
  // Dados de outra ocorrência (o id mudou e a nova ainda não chegou) não são mostrados como desta
  const o = data && !stale ? data : null;
  if (registration && o && registration.id !== o.id) setRegistration(null);
  usePageTitle(o ? `Ocorrência #${o.id}` : validId ? `Ocorrência #${id}` : 'Ocorrência não encontrada');

  if (!validId) return <LoadFailure message="Ocorrência não encontrada." />;
  if (!o && !error) {
    return (
      <div aria-busy="true" className="card">
        <h1 className="sr-only">Ocorrência #{id}</h1>
        <span className="sr-only" role="status">Carregando a ocorrência…</span>
        <div className="skeleton" style={{ height: 28, marginBottom: 12 }} aria-hidden="true" />
        <div className="skeleton" style={{ height: 120 }} aria-hidden="true" />
      </div>
    );
  }
  if (!o) return <LoadFailure message={error.status === 404 ? 'Ocorrência não encontrada.' : error.message} onRetry={reload} />;

  const open = o.statusOccurrence === 'REGISTRADO' || o.statusOccurrence === 'ATENDENDO';
  const latest = o.responses.length ? o.responses[o.responses.length - 1] : null;
  const wait = elapsedSince(o.createdAt);
  const map = mapsUrl(o);
  const hasCoords = o.geoLat != null && o.geoLong != null;

  const done = (field) => latest && latest[field] != null;
  const nextMilestone = latest && o.statusOccurrence === 'ATENDENDO'
    ? MILESTONES.filter((m) => !m.optional).find((m) => !done(m.field))
    : null;
  const hospitalAvailable = latest && o.statusOccurrence === 'ATENDENDO' && done('dateArrivalOccurrence') && !done('arrivalHospital') && !done('dateReturn');

  const finished = async () => {
    setDialog(null);
    await reload();
  };

  const registerMilestone = async (type) => {
    setBusyMilestone(true);
    try {
      await api(`/incident-responses/${latest.id}/milestones`, { method: 'POST', body: { type } });
      toast.success('Marco registrado.');
      await reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyMilestone(false);
    }
  };

  const postAction = (path, body, success) => async (text) => {
    await api(`/occurrences/${o.id}/${path}`, { method: 'POST', body: body(text) });
    toast.success(success);
    await finished();
  };

  const whatsapp = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    [`Ocorrência #${o.id} - ${o.natOco}`, `Local: ${placeText(o)}`, o.hasVictim ? `Vítimas: ${o.victimsQuantity} (${o.conditionVictim})` : 'Sem vítimas', `Descrição: ${o.description}`, map ? `Mapa: ${map}` : ''].filter(Boolean).join('\n'),
  )}`;

  return (
    <>
      <nav className="breadcrumb" aria-label="Você está em">
        <Link className="hit" to="/ocorrencias">Ocorrências</Link> / Ocorrência #{o.id}
      </nav>

      <div className="page-head">
        <div className="grow">
          <h1>#{o.id} · {o.natOco}</h1>
          <div className="row" style={{ marginTop: 6 }}>
            <StatusBadge status={o.statusOccurrence} />
            <PriorityBadge priority={open ? o.priority : null} />
            {o.isTrote ? <span className="badge badge-warning">Trote</span> : null}
            {o.source === 'MANUAL' ? <span className="badge">Chamado por telefone</span> : null}
            <span className={open ? `elapsed-${wait.level}` : 'cell-sub'}>
              {open ? `Aberta há ${wait.text}` : `Aberta em ${formatDateTime(o.createdAt)}`}
            </span>
            {open && URGENCY_TEXT[wait.level] ? <span className="sr-only">({URGENCY_TEXT[wait.level]})</span> : null}
          </div>
        </div>
      </div>

      {error ? <RefreshError error={error} onRetry={reload} shown="os últimos dados carregados" /> : null}

      {o.cancelRequestedAt && o.statusOccurrence === 'ATENDENDO' ? (
        <div className="alert alert-warning" role="alert" style={{ marginBottom: 12 }}>
          <span className="grow"><strong>O solicitante pediu o cancelamento</strong> em {formatDateTime(o.cancelRequestedAt)}. Confirme com a equipe e decida.</span>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setDialog('cancel')}>Cancelar ocorrência</button>
        </div>
      ) : null}

      {o.possibleDuplicateOfId && o.statusOccurrence === 'REGISTRADO' ? (
        <div className="alert alert-warning" role="alert" style={{ marginBottom: 12 }}>
          <span className="grow">
            <strong>Possível duplicada</strong> da ocorrência <Link to={`/ocorrencias/${o.possibleDuplicateOfId}`}>#{o.possibleDuplicateOfId}</Link>. Confira antes de despachar.
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog('duplicate')}>Marcar como duplicada</button>
        </div>
      ) : null}

      {o.duplicateOfId ? <div className="alert alert-info" style={{ marginBottom: 12 }}><span className="grow">Duplicada da ocorrência <Link to={`/ocorrencias/${o.duplicateOfId}`}>#{o.duplicateOfId}</Link>.</span></div> : null}
      {o.closeReason && !open ? <div className="alert alert-info" style={{ marginBottom: 12 }}><span className="grow"><strong>Motivo do encerramento:</strong> {o.closeReason}</span></div> : null}

      <div className="action-bar" role="group" aria-label="Ações da ocorrência">
        {o.statusOccurrence === 'REGISTRADO' ? (
          <>
            <button type="button" className="btn btn-primary" onClick={() => setDialog('dispatch')}>Despachar viatura</button>
            <button type="button" className="btn btn-secondary" onClick={() => setDialog('duplicate')}>Duplicada</button>
            <button type="button" className="btn btn-secondary" onClick={() => setDialog('trote')}>Trote</button>
            <button type="button" className="btn btn-danger" onClick={() => setDialog('cancel')}>Cancelar</button>
          </>
        ) : null}
        {o.statusOccurrence === 'ATENDENDO' ? (
          <>
            {nextMilestone ? (
              <button type="button" className="btn btn-primary" disabled={busyMilestone} onClick={() => registerMilestone(nextMilestone.type)}>
                {nextMilestone.label}
              </button>
            ) : null}
            {hospitalAvailable ? (
              <button type="button" className="btn btn-secondary" disabled={busyMilestone} onClick={() => registerMilestone('HOSPITAL')}>
                Registrar chegada ao hospital
              </button>
            ) : null}
            <button type="button" className="btn btn-secondary" onClick={() => setDialog('note')}>Registrar no histórico</button>
            <button type="button" className="btn btn-success" onClick={() => setDialog('finish')}>Encerrar atendimento</button>
            <button type="button" className="btn btn-secondary" onClick={() => setDialog('trote')}>Trote</button>
            <button type="button" className="btn btn-danger" onClick={() => setDialog('cancel')}>Cancelar</button>
          </>
        ) : null}
        {o.statusOccurrence === 'FINALIZADO' ? (
          <button type="button" className="btn btn-secondary" onClick={() => setDialog('reopen')}>Reabrir ocorrência</button>
        ) : null}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/ocorrencias')}>Voltar à lista</button>
      </div>

      <div className="grid-2">
        <div className="stack">
          <section className="card" aria-labelledby="h-solicitante">
            <h2 id="h-solicitante">Solicitante</h2>
            <dl className="kv">
              <dt>Nome</dt><dd>{o.informant.name}</dd>
              <dt>Telefone</dt>
              <dd>
                {o.informant.phone ? <a className="hit" href={`tel:+55${o.informant.phone}`}>{formatPhone(o.informant.phone)}</a> : '—'}
              </dd>
              {o.informant.cpf ? <><dt>CPF</dt><dd>{formatCpf(registration ? registration.cpf : o.informant.cpf)}</dd></> : null}
              {registration ? (
                <>
                  <dt>E-mail</dt><dd>{registration.email}</dd>
                  <dt>Endereço do cadastro</dt><dd>{registration.address || '—'}</dd>
                </>
              ) : null}
            </dl>
            {o.informant.hasRegistration && !registration ? (
              <div className="row" style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog('reveal')}>
                  Mostrar dados do cadastro
                </button>
                <span className="cell-sub">CPF completo, e-mail e endereço. Pede motivo e fica registrado.</span>
              </div>
            ) : null}
          </section>

          <section className="card" aria-labelledby="h-ocorrencia">
            <h2 id="h-ocorrencia">Ocorrência</h2>
            <dl className="kv">
              <dt>Descrição</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{o.description}</dd>
              <dt>Local</dt><dd>{placeText(o)}{o.addressCEP ? ` · CEP ${o.addressCEP}` : ''}</dd>
              {hasCoords ? <><dt>Coordenadas</dt><dd>{o.geoLat.toFixed(6)}, {o.geoLong.toFixed(6)}</dd></> : null}
              <dt>Vítimas</dt>
              <dd>{o.hasVictim ? `${o.victimsQuantity} · condição: ${o.conditionVictim}` : 'Sem vítimas informadas'}</dd>
            </dl>
            <div className="row" style={{ marginTop: 12 }}>
              {map ? <a className="btn btn-secondary btn-sm" href={map} target="_blank" rel="noreferrer">Abrir no Google Maps</a> : null}
              <a className="btn btn-secondary btn-sm" href={whatsapp} target="_blank" rel="noreferrer">Compartilhar por WhatsApp</a>
            </div>
            {hasCoords ? (
              <iframe
                className="map-frame"
                style={{ marginTop: 12 }}
                title={`Mapa do local da ocorrência ${o.id}`}
                loading="lazy"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${o.geoLong - 0.004},${o.geoLat - 0.003},${o.geoLong + 0.004},${o.geoLat + 0.003}&layer=mapnik&marker=${o.geoLat},${o.geoLong}`}
              />
            ) : (
              <p className="cell-sub" style={{ marginTop: 12 }}>Sem coordenadas: a localização foi informada como texto.</p>
            )}
          </section>
        </div>

        <div className="stack">
          <section className="card" aria-labelledby="h-tempos">
            <h2 id="h-tempos">Tempos</h2>
            <dl className="kv">
              <dt>Até o despacho</dt><dd>{formatDuration(o.times.dispatchSeconds)}</dd>
              <dt>Resposta (até o local)</dt><dd>{formatDuration(o.times.responseSeconds)}</dd>
              <dt>Duração total</dt><dd>{formatDuration(o.times.totalSeconds)}</dd>
            </dl>
          </section>

          <section className="card" aria-labelledby="h-viaturas">
            <h2 id="h-viaturas">Viaturas empenhadas</h2>
            {o.responses.length === 0 ? <p className="cell-sub">Nenhuma viatura despachada ainda.</p> : null}
            {o.responses.map((r) => (
              <div key={r.id} style={{ marginBottom: 8 }}>
                <p>
                  {r.vehicles.length ? r.vehicles.map((v) => `${v.prefix || v.placa} (${v.type})`).join(', ') : 'Sem deslocamento de viatura'}
                </p>
                <p className="cell-sub">Atendente: {r.attendant.name} · despacho em {formatDateTime(r.dateInit)}</p>
              </div>
            ))}
          </section>

          <section className="card" aria-labelledby="h-historico">
            <h2 id="h-historico">Histórico do atendimento</h2>
            <Timeline responses={o.responses} />
          </section>
        </div>
      </div>

      {dialog === 'dispatch' ? <DispatchDialog open occurrence={o} onClose={() => setDialog(null)} onDone={finished} /> : null}
      {dialog === 'note' && latest ? <NoteDialog open responseId={latest.id} onClose={() => setDialog(null)} onDone={finished} /> : null}
      {dialog === 'duplicate' ? <DuplicateDialog open occurrence={o} onClose={() => setDialog(null)} onDone={finished} /> : null}

      <ReasonDialog
        open={dialog === 'finish'}
        title="Encerrar atendimento"
        label="Descrição final do atendimento"
        confirmLabel="Encerrar atendimento"
        intro="As viaturas deste atendimento ficam disponíveis de novo."
        maxLength={2000}
        onClose={() => setDialog(null)}
        onSubmit={postAction('finish', (description) => ({ description }), 'Atendimento encerrado.')}
      />
      <ReasonDialog
        open={dialog === 'reopen'}
        title="Reabrir ocorrência"
        label="Motivo da reabertura"
        confirmLabel="Reabrir"
        maxLength={2000}
        onClose={() => setDialog(null)}
        onSubmit={postAction('reopen', (reason) => ({ reason }), 'Ocorrência reaberta.')}
      />
      <ReasonDialog
        open={dialog === 'trote'}
        title="Marcar como trote"
        label="Motivo"
        confirmLabel="Marcar como trote"
        danger
        intro="A ocorrência é encerrada e as viaturas, se houver, ficam disponíveis. O motivo fica registrado."
        maxLength={500}
        onClose={() => setDialog(null)}
        onSubmit={postAction('trote', (reason) => ({ value: true, reason }), 'Ocorrência marcada como trote.')}
      />
      <ReasonDialog
        open={dialog === 'reveal'}
        title="Mostrar dados do cadastro"
        label="Motivo do acesso"
        confirmLabel="Mostrar dados"
        intro="Os dados pessoais do cadastro só devem ser vistos quando necessários ao atendimento (LGPD). O acesso e o motivo ficam registrados na auditoria."
        minLength={10}
        maxLength={300}
        onClose={() => setDialog(null)}
        onSubmit={async (reason) => {
          const data = await api(`/occurrences/${o.id}/reveal`, { method: 'POST', body: { reason } });
          setRegistration({ ...data, id: o.id });
          setDialog(null);
        }}
      />
      <ReasonDialog
        open={dialog === 'cancel'}
        title="Cancelar ocorrência"
        label="Motivo do cancelamento"
        confirmLabel="Cancelar ocorrência"
        danger
        intro="A ocorrência fica cancelada e o histórico é mantido."
        maxLength={500}
        onClose={() => setDialog(null)}
        onSubmit={postAction('cancel', (reason) => ({ reason }), 'Ocorrência cancelada.')}
      />
    </>
  );
}
