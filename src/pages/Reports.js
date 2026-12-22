import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, FieldActions, SelectField, TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import { ResponsiveTable, TBody, TD, TH, THead, TR } from '../components/table';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useFocusOnError } from '../hooks/useFocusOnError';
import { api } from '../lib/api';
import { OCCURRENCE_TYPES, STATUS, dayProblem, formatDateTime, formatDuration, isoDay } from '../lib/format';

const toBr = (day) => (day ? day.split('-').reverse().join('/') : '');

/** Período padrão: os últimos 30 dias, sem tipo nem situação. */
const defaultFilters = () => ({ from: isoDay(-30), to: isoDay(0), type: '', status: '' });

function Bars({ title, rows }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <section className="card" aria-label={title}>
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="cell-sub">Sem dados no período.</p> : null}
      {rows.map((r) => (
        <div className="bar-row" key={r.key}>
          <span>{r.key}</span>
          <div className="bar-track" aria-hidden="true"><div className="bar-fill" style={{ width: `${(r.total / max) * 100}%` }} /></div>
          <strong>{r.total}</strong>
        </div>
      ))}
    </section>
  );
}

export default function Reports() {
  usePageTitle('Relatórios');
  const toast = useToast();
  const { user } = useAuth();
  const [includePersonal, setIncludePersonal] = useState(false);
  const [generatedAt, setGeneratedAt] = useState(null);
  const [filters, setFilters] = useState(defaultFilters);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [formRef, focusFirstError] = useFocusOnError();

  const set = (field) => (event) => {
    setFilters((f) => ({ ...f, [field]: event.target.value }));
    setErrors({});
  };

  const clearFilters = () => {
    setFilters(defaultFilters());
    setErrors({});
  };

  const query = () => ({ from: filters.from, to: filters.to, type: filters.type, status: filters.status });

  /** Datas com ano de 5 ou 6 dígitos ou impossíveis, ou período invertido: erro no campo, sem chamar a API. */
  const validate = () => {
    const e = {};
    const fromProblem = dayProblem(filters.from);
    const toProblem = dayProblem(filters.to);
    if (fromProblem) e.from = fromProblem;
    if (toProblem) e.to = toProblem;
    if (!e.from && !e.to && filters.from && filters.to && filters.from > filters.to) {
      e.from = 'A data final é anterior à inicial. Corrija o período.';
    }
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstError();
      return false;
    }
    return true;
  };

  const generate = async (event) => {
    if (event) event.preventDefault();
    if (loading || !validate()) return;
    setLoading(true);
    setError('');
    try {
      setResult(await api('/reports/occurrences', { query: query() }));
      setGeneratedAt(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = async () => {
    try {
      const response = await api('/reports/occurrences', { query: { ...query(), format: 'csv', includePersonal: includePersonal ? 'true' : undefined }, raw: true });
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `relatorio-ocorrencias-${filters.from}-a-${filters.to}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const s = result ? result.summary : null;

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1>Relatório de ocorrências</h1>
          <p className="page-sub">Filtre por período, tipo e situação. Os tempos são calculados a partir dos marcos registrados.</p>
        </div>
      </div>

      <form ref={formRef} className="card filters no-print" onSubmit={generate} noValidate style={{ marginBottom: 16 }}>
        <TextField label="De" type="date" value={filters.from} max={filters.to && !dayProblem(filters.to) ? filters.to : undefined} onChange={set('from')} error={errors.from} />
        <TextField label="Até" type="date" value={filters.to} min={filters.from && !dayProblem(filters.from) ? filters.from : undefined} onChange={set('to')} error={errors.to} />
        <SelectField label="Tipo" value={filters.type} onChange={set('type')}>
          <option value="">Todos</option>
          {OCCURRENCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </SelectField>
        <SelectField label="Situação" value={filters.status} onChange={set('status')}>
          <option value="">Todas</option>
          {Object.entries(STATUS).map(([value, info]) => <option key={value} value={value}>{info.label}</option>)}
        </SelectField>
        <FieldActions className="span-2">
          <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Gerando…' : 'Gerar relatório'}</button>
          <button type="button" className="btn btn-secondary" onClick={clearFilters}>Limpar filtros</button>
        </FieldActions>
      </form>

      {error ? <div className="alert alert-danger" role="alert" style={{ marginBottom: 12 }}><span className="grow">{error}</span> <button type="button" className="btn btn-secondary btn-sm" onClick={generate}>Tentar de novo</button></div> : null}

      {!result && !error ? <div className="card empty"><strong>Escolha os filtros e gere o relatório</strong>O resultado aparece aqui, com opção de exportar em CSV ou imprimir.</div> : null}

      {result ? (
        <div className="stack">
          {/* Só o resumo é anunciado ao leitor de tela; a página inteira do relatório não é uma região ao vivo */}
          <p className="sr-only" role="status">
            {s.total === 0 ? 'Relatório gerado: nenhuma ocorrência no filtro.' : `Relatório gerado: ${s.total} ocorrência${s.total === 1 ? '' : 's'}.`}
          </p>
          <div className="row no-print">
            <button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={s.total === 0}>Exportar CSV</button>
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>Imprimir</button>
            <Check
              label="Incluir o nome do solicitante no CSV (dado pessoal: a exportação fica registrada)"
              checked={includePersonal}
              onChange={(e) => setIncludePersonal(e.target.checked)}
            />
          </div>
          <div className="print-only">
            <strong>App193 · Corpo de Bombeiros Militar de Campo Verde (MT) · Relatório de ocorrências</strong>
            <p className="cell-sub">
              Gerado por {user ? user.name : '—'} em {generatedAt ? formatDateTime(generatedAt) : '—'}.
              Documento de uso interno: pode conter endereços e dados de vítimas. Não compartilhe fora do CBM (LGPD).
            </p>
          </div>

          <p className="cell-sub">Período: {toBr(filters.from) || 'início'} a {toBr(filters.to) || 'hoje'}{filters.type ? ` · ${filters.type}` : ''}{filters.status ? ` · ${STATUS[filters.status].label}` : ''}</p>
          {result.truncated ? <div className="alert alert-warning">O relatório mostra só as 5.000 ocorrências mais recentes. Reduza o período.</div> : null}

          {s.total === 0 ? (
            <div className="card empty"><strong>Nenhuma ocorrência no filtro</strong>Altere o período, o tipo ou a situação.</div>
          ) : (
            <>
              <div className="grid-cards">
                <div className="stat"><div className="n">{s.total}</div><div className="l">Ocorrências</div></div>
                <div className="stat"><div className="n">{s.trotes}</div><div className="l">Trotes</div></div>
                <div className="stat"><div className="n">{formatDuration(s.avgDispatchSeconds)}</div><div className="l">Tempo médio até o despacho</div></div>
                <div className="stat"><div className="n">{formatDuration(s.avgResponseSeconds)}</div><div className="l">Tempo médio de resposta</div></div>
                <div className="stat"><div className="n">{formatDuration(s.medianResponseSeconds)}</div><div className="l">Resposta: mediana</div></div>
                <div className="stat"><div className="n">{formatDuration(s.p90ResponseSeconds)}</div><div className="l">Resposta: 9 em cada 10 em até</div></div>
                <div className="stat"><div className="n">{formatDuration(s.avgTotalSeconds)}</div><div className="l">Duração média</div></div>
              </div>

              <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
                <Bars title="Por tipo" rows={s.byType} />
                <Bars title="Por situação" rows={s.byStatus} />
                {s.byDistrict ? <Bars title="Por bairro (15 com mais ocorrências)" rows={s.byDistrict} /> : null}
              </div>

              <div className="card">
                <h2>Ocorrências</h2>
                <ResponsiveTable caption="Ocorrências do período">
                  <THead>
                    <TR>
                      <TH>Nº</TH><TH>Data</TH><TH>Tipo</TH><TH>Local</TH>
                      <TH>Situação</TH><TH>Viaturas</TH><TH>Até despacho</TH><TH>Resposta</TH><TH>Duração</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {result.items.map((i) => (
                      <TR key={i.id}>
                        <TD label="Nº"><Link className="hit" to={`/ocorrencias/${i.id}`}>#{i.id}</Link></TD>
                        <TD label="Data">{formatDateTime(i.createdAt)}</TD>
                        <TD label="Tipo">{i.natOco}</TD>
                        <TD label="Local"><span className="clamp" title={i.address || undefined}>{i.address || '—'}</span></TD>
                        <TD label="Situação">{i.statusLabel}{i.isTrote ? ' (trote)' : ''}</TD>
                        <TD label="Viaturas">{i.vehicles.length ? i.vehicles.join(', ') : '—'}</TD>
                        <TD label="Até despacho">{formatDuration(i.dispatchSeconds)}</TD>
                        <TD label="Resposta">{formatDuration(i.responseSeconds)}</TD>
                        <TD label="Duração">{formatDuration(i.totalSeconds)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </ResponsiveTable>
              </div>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}
