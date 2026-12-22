import React, { useState } from 'react';
import { FieldActions, TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import RefreshError from '../components/RefreshError';
import { ResponsiveTable, TBody, TD, TH, THead, TR } from '../components/table';
import { useFetch } from '../hooks/useFetch';
import { api } from '../lib/api';
import { dayProblem, formatDuration, isoDay } from '../lib/format';

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const SHORT_WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const PRESETS = [
  { days: 7, label: '7 dias' },
  { days: 30, label: '30 dias' },
  { days: 90, label: '90 dias' },
  { days: 365, label: '12 meses' },
];

const toBr = (day) => (day ? day.split('-').reverse().join('/') : '');
const pct = (value) => (value == null ? '—' : `${String(value).replace('.', ',')}%`);

/**
 * Variação em relação ao período anterior. `better` diz se subir é bom ("up"), ruim ("down") ou neutro.
 * O texto sempre diz a direção (não depende só da cor).
 */
export function Delta({ current, previous, better = 'neutral', format = (v) => v, unit = '' }) {
  if (current == null || previous == null) return <span className="delta">sem comparação</span>;
  const diff = current - previous;
  if (diff === 0) return <span className="delta">igual ao período anterior</span>;
  const up = diff > 0;
  const good = better === 'neutral' ? null : (better === 'up') === up;
  const tone = good === null ? '' : good ? 'delta-good' : 'delta-bad';
  const amount = previous !== 0 && unit === '' ? ` (${up ? '+' : '−'}${Math.round(Math.abs(diff / previous) * 100)}%)` : '';
  return (
    <span className={`delta ${tone}`}>
      {up ? '▲ ' : '▼ '}
      {up ? 'mais' : 'menos'} {format(Math.abs(diff))}
      {unit}
      {amount} que no período anterior
    </span>
  );
}

function Kpi({ label, value, children }) {
  return (
    <div className="stat">
      <div className="n">{value}</div>
      <div className="l">{label}</div>
      {children}
    </div>
  );
}

/** Colunas por dia, com o valor no título (passar o mouse) e tabela equivalente para leitor de tela. */
function DailyChart({ daily }) {
  const max = Math.max(1, ...daily.map((d) => d.total));
  const [showTable, setShowTable] = useState(false);
  const step = daily.length > 60 ? 14 : daily.length > 14 ? 7 : 1;
  return (
    <section className="card" aria-labelledby="h-diario">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 id="h-diario">Ocorrências por dia</h2>
        <button type="button" className="btn btn-secondary btn-sm no-print" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
          {showTable ? 'Ver gráfico' : 'Ver tabela'}
        </button>
      </div>
      {showTable ? (
        <ResponsiveTable caption="Ocorrências por dia">
          <THead><TR><TH>Dia</TH><TH>Ocorrências</TH><TH>Trotes</TH></TR></THead>
          <TBody>
            {daily.map((d) => (
              <TR key={d.date}><TD label="Dia">{toBr(d.date)}</TD><TD label="Ocorrências">{d.total}</TD><TD label="Trotes">{d.trotes}</TD></TR>
            ))}
          </TBody>
        </ResponsiveTable>
      ) : (
        <div className="day-chart" role="img" aria-label={`Gráfico de colunas com ${daily.length} dias; máximo de ${max} ocorrências em um dia. Use "Ver tabela" para os valores.`}>
          <div className="day-bars">
            {daily.map((d) => (
              <div key={d.date} className="day-col" title={`${toBr(d.date)}: ${d.total} ocorrência${d.total === 1 ? '' : 's'}${d.trotes ? ` (${d.trotes} trote${d.trotes === 1 ? '' : 's'})` : ''}`}>
                <div className="day-bar" style={{ height: `${(d.total / max) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="day-axis" aria-hidden="true">
            {daily.map((d, i) => (
              <span key={d.date}>{i % step === 0 ? toBr(d.date).slice(0, 5) : ''}</span>
            ))}
          </div>
          <p className="cell-sub" aria-hidden="true">Máximo no período: {max} por dia.</p>
        </div>
      )}
    </section>
  );
}

/** Mapa de calor dia da semana × hora (um só tom, do claro ao escuro), com o número em cada célula no título. */
function Heatmap({ heatmap, peak }) {
  const max = Math.max(1, ...heatmap.flat());
  const level = (n) => (n === 0 ? 0 : Math.min(5, Math.ceil((n / max) * 5)));
  const [showTable, setShowTable] = useState(false);
  return (
    <section className="card" aria-labelledby="h-calor">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 id="h-calor">Dias e horários com mais ocorrências</h2>
        <button type="button" className="btn btn-secondary btn-sm no-print" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
          {showTable ? 'Ver mapa' : 'Ver tabela'}
        </button>
      </div>
      <p className="cell-sub">
        {peak
          ? `Pico: ${WEEKDAYS[peak.weekday].toLowerCase()} das ${peak.hour}h às ${peak.hour + 1}h (${peak.total} ocorrência${peak.total === 1 ? '' : 's'}). Horário de Mato Grosso, sem trotes.`
          : 'Sem ocorrências no período.'}
      </p>
      {showTable ? (
        <ResponsiveTable caption="Ocorrências por dia da semana e hora">
          <THead><TR><TH>Dia</TH>{Array.from({ length: 24 }, (_, h) => <TH key={h}>{h}h</TH>)}</TR></THead>
          <TBody>
            {heatmap.map((hours, day) => (
              <TR key={day}>
                <TD label="Dia">{WEEKDAYS[day]}</TD>
                {hours.map((n, h) => <TD key={h} label={`${h}h`}>{n}</TD>)}
              </TR>
            ))}
          </TBody>
        </ResponsiveTable>
      ) : (
        <div className="heatmap" role="img" aria-label="Mapa de calor por dia da semana e hora. Use Ver tabela para os valores.">
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="hm-hour">{h % 3 === 0 ? h : ''}</span>)}
          {heatmap.map((hours, day) => (
            <React.Fragment key={day}>
              <span className="hm-day">{SHORT_WEEKDAYS[day]}</span>
              {hours.map((n, h) => (
                <span key={h} className={`hm-cell hm-${level(n)}`} title={`${WEEKDAYS[day]}, ${h}h: ${n}`} />
              ))}
            </React.Fragment>
          ))}
        </div>
      )}
      <div className="hm-legend" aria-hidden="true">
        <span>menos</span>
        {[0, 1, 2, 3, 4, 5].map((l) => <span key={l} className={`hm-cell hm-${l}`} />)}
        <span>mais</span>
      </div>
    </section>
  );
}

function RankBars({ title, rows, extra }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <section className="card" aria-label={title}>
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="cell-sub">Sem dados no período.</p> : null}
      <ul className="rank-list">
        {rows.map((r) => (
          <li key={r.key} className="bar-row">
            <span className="clamp" title={r.key}>{r.key}</span>
            <div className="bar-track" aria-hidden="true"><div className="bar-fill bar-fill-info" style={{ width: `${(r.total / max) * 100}%` }} /></div>
            <strong>{r.total}</strong>
            {extra ? <span className="cell-sub rank-extra">{extra(r)}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Insights() {
  usePageTitle('Indicadores');
  const [range, setRange] = useState({ from: isoDay(-29), to: isoDay(0) });
  const [draft, setDraft] = useState(range);
  const [target, setTarget] = useState('');
  const invalid = dayProblem(draft.from) || dayProblem(draft.to) || (draft.from && draft.to && draft.from > draft.to);

  const { data, error, loading, reload, stale } = useFetch(
    (signal) => api('/reports/insights', { query: { from: range.from, to: range.to, targetMinutes: target || undefined }, signal }),
    [range.from, range.to, target],
  );

  const apply = (event) => {
    event.preventDefault();
    if (!invalid) setRange(draft);
  };
  const preset = (days) => {
    const next = { from: isoDay(-(days - 1)), to: isoDay(0) };
    setDraft(next);
    setRange(next);
  };

  const d = data && !stale ? data : null;
  const c = d ? d.current : null;
  const p = d ? d.previous : null;

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1>Indicadores</h1>
          <p className="page-sub">Tendências do período e comparação com o período anterior de mesma duração. Trotes ficam fora dos tempos e dos rankings.</p>
        </div>
        <button type="button" className="btn btn-secondary no-print" onClick={() => window.print()} disabled={!d}>Imprimir</button>
      </div>

      <form className="card filters no-print" onSubmit={apply} noValidate style={{ marginBottom: 16 }}>
        <FieldActions className="span-all" label="Períodos prontos" role="group" aria-label="Períodos prontos">
          {PRESETS.map((item) => (
            <button key={item.days} type="button" className="btn btn-secondary btn-sm" onClick={() => preset(item.days)}>{item.label}</button>
          ))}
        </FieldActions>
        <TextField label="De" type="date" value={draft.from} onChange={(e) => setDraft((r) => ({ ...r, from: e.target.value }))} error={dayProblem(draft.from) || (draft.from && draft.to && draft.from > draft.to ? 'A data final é anterior à inicial.' : null)} />
        <TextField label="Até" type="date" value={draft.to} onChange={(e) => setDraft((r) => ({ ...r, to: e.target.value }))} error={dayProblem(draft.to)} />
        <TextField label="Meta de resposta (min)" type="number" min={1} max={240} inputMode="numeric" value={target} placeholder={d ? String(d.targetMinutes) : '15'} onChange={(e) => setTarget(e.target.value.replace(/\D/g, '').slice(0, 3))} hint="Tempo da abertura até a chegada ao local." />
        <FieldActions>
          <button type="submit" className="btn btn-primary" disabled={Boolean(invalid)}>Aplicar período</button>
        </FieldActions>
      </form>

      {error ? <RefreshError error={error} onRetry={reload} shown={d ? 'os últimos indicadores carregados' : undefined} /> : null}
      {loading && !d ? <div className="card empty" role="status">Calculando indicadores…</div> : null}

      {d ? (
        <div className="stack">
          <p className="cell-sub">
            Período: {toBr(range.from)} a {toBr(range.to)} · Comparado com {new Date(d.previousPeriod.from).toLocaleDateString('pt-BR')} a {new Date(d.previousPeriod.to).toLocaleDateString('pt-BR')}
            {' '}· Em aberto agora: <strong>{d.openNow}</strong>
          </p>
          {d.truncated ? <div className="alert alert-warning">Período com muitas ocorrências: só as 50.000 primeiras entraram no cálculo. Reduza o período.</div> : null}

          <div className="grid-cards">
            <Kpi label="Ocorrências" value={c.total}><Delta current={c.total} previous={p.total} /></Kpi>
            <Kpi label="Trotes" value={`${c.trotes} (${pct(c.trotePercent)})`}><Delta current={c.trotes} previous={p.trotes} better="down" /></Kpi>
            <Kpi label="Ocorrências com vítimas" value={`${c.withVictims} · ${c.victims} vítima${c.victims === 1 ? '' : 's'}`}><Delta current={c.withVictims} previous={p.withVictims} /></Kpi>
            <Kpi label="Tempo até o despacho (mediana)" value={formatDuration(c.medianDispatchSeconds)}>
              <Delta current={c.medianDispatchSeconds} previous={p.medianDispatchSeconds} better="down" format={formatDuration} unit=" " />
            </Kpi>
            <Kpi label="Tempo de resposta (mediana)" value={formatDuration(c.medianResponseSeconds)}>
              <Delta current={c.medianResponseSeconds} previous={p.medianResponseSeconds} better="down" format={formatDuration} unit=" " />
            </Kpi>
            <Kpi label="Tempo de resposta: 9 em cada 10 chegaram em até" value={formatDuration(c.p90ResponseSeconds)}>
              <Delta current={c.p90ResponseSeconds} previous={p.p90ResponseSeconds} better="down" format={formatDuration} unit=" " />
            </Kpi>
            <Kpi label={`Chegada em até ${d.targetMinutes} min (${c.measuredResponses} com chegada registrada)`} value={pct(c.withinTargetPercent)}>
              <Delta current={c.withinTargetPercent} previous={p.withinTargetPercent} better="up" format={(v) => `${Math.round(v * 10) / 10}`.replace('.', ',')} unit=" pontos percentuais" />
            </Kpi>
          </div>

          {c.measuredResponses === 0 && c.total > 0 ? (
            <div className="alert alert-info">Nenhuma chegada ao local foi registrada no período: os tempos de resposta dependem do marco "Chegada ao local".</div>
          ) : null}

          <DailyChart daily={d.daily} />
          <Heatmap heatmap={d.heatmap} peak={d.peak} />

          <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
            <RankBars
              title="Bairros com mais ocorrências"
              rows={d.districts}
              extra={(r) => `antes: ${r.previousTotal} · resposta mediana: ${formatDuration(r.medianResponseSeconds)}`}
            />
            <RankBars
              title="Tipos de ocorrência"
              rows={d.types}
              extra={(r) => `${r.withVictims} com vítimas · resposta mediana: ${formatDuration(r.medianResponseSeconds)}`}
            />
          </div>

          <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
            <section className="card" aria-labelledby="h-viaturas">
              <h2 id="h-viaturas">Uso das viaturas</h2>
              {d.vehicles.length === 0 ? <p className="cell-sub">Nenhum despacho no período.</p> : (
                <ResponsiveTable caption="Despachos e tempo ocupado por viatura">
                  <THead><TR><TH>Viatura</TH><TH>Tipo</TH><TH>Saídas</TH><TH>Tempo ocupada</TH></TR></THead>
                  <TBody>
                    {d.vehicles.map((v) => (
                      <TR key={v.id}>
                        <TD label="Viatura">{v.label}</TD>
                        <TD label="Tipo">{v.type}</TD>
                        <TD label="Saídas">{v.dispatches}</TD>
                        <TD label="Tempo ocupada">{formatDuration(v.busySeconds)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </ResponsiveTable>
              )}
            </section>
            <section className="card" aria-labelledby="h-origem">
              <h2 id="h-origem">Origem e vítimas</h2>
              <dl className="kv">
                <dt>Pelo aplicativo</dt><dd>{d.sources.app}</dd>
                <dt>Por telefone (registradas pelo atendente)</dt><dd>{d.sources.manual}</dd>
                {d.conditions.map((cond) => (
                  <React.Fragment key={cond.key}><dt>Vítima: {cond.key}</dt><dd>{cond.total}</dd></React.Fragment>
                ))}
              </dl>
            </section>
          </div>
        </div>
      ) : null}
    </>
  );
}
