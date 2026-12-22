import React from 'react';
import { PRIORITY, STATUS, VEHICLE_STATUS } from '../lib/format';

const toneClass = (tone) => (tone && tone !== 'neutral' ? `badge-${tone}` : '');

export function StatusBadge({ status }) {
  const info = STATUS[status] || { label: status, tone: 'neutral' };
  return <span className={`badge ${toneClass(info.tone)}`}>{info.label}</span>;
}

export function PriorityBadge({ priority }) {
  if (!priority || priority === 'BAIXA') return null;
  return (
    <span className={`badge ${priority === 'ALTA' ? 'badge-solid-danger' : 'badge-warning'}`}>
      {PRIORITY[priority].label}
    </span>
  );
}

export function VehicleStatusBadge({ vehicle }) {
  const key = vehicle.active === false ? 'INATIVA' : vehicle.status;
  const info = VEHICLE_STATUS[key] || { label: key, tone: 'neutral' };
  return <span className={`badge ${toneClass(info.tone)}`}>{info.label}</span>;
}
