import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';

const ACTIVITY_KEY = 'app193.lastActivity';
const EVENTS = ['mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'];
const CHECK_MS = 5000;

/** Minutos sem uso até sair (REACT_APP_IDLE_MINUTES, padrão 60). O aviso aparece 2 minutos antes. */
export function idleLimitMs() {
  const minutes = Number(process.env.REACT_APP_IDLE_MINUTES);
  return (Number.isFinite(minutes) && minutes > 0 ? minutes : 60) * 60000;
}
export const WARNING_MS = 2 * 60000;

function readActivity() {
  try {
    const value = Number(localStorage.getItem(ACTIVITY_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeActivity(time) {
  try {
    localStorage.setItem(ACTIVITY_KEY, String(time));
  } catch {
    /* sem armazenamento: vale só esta aba */
  }
}

/**
 * Saída por inatividade (computador compartilhado na central). O uso em qualquer aba do painel conta,
 * pois a última atividade fica no armazenamento local. A atualização automática da lista não conta como uso.
 */
export default function IdleGuard() {
  const { logout } = useAuth();
  const limit = idleLimitMs();
  const lastLocal = useRef(Date.now());
  const [remaining, setRemaining] = useState(null);

  const touch = useCallback(() => {
    const now = Date.now();
    // Grava no máximo a cada 5 s (eventos de rolagem são muitos)
    if (now - lastLocal.current > CHECK_MS || remaining !== null) {
      writeActivity(now);
      setRemaining(null);
    }
    lastLocal.current = now;
  }, [remaining]);

  useEffect(() => {
    writeActivity(Date.now());
  }, []);

  useEffect(() => {
    EVENTS.forEach((name) => window.addEventListener(name, touch, { passive: true, capture: true }));
    return () => EVENTS.forEach((name) => window.removeEventListener(name, touch, { capture: true }));
  }, [touch]);

  useEffect(() => {
    const check = () => {
      const last = Math.max(readActivity(), lastLocal.current);
      const left = limit - (Date.now() - last);
      if (left <= 0) {
        logout('Sua sessão foi encerrada por inatividade. Entre novamente.');
        return;
      }
      setRemaining(left <= WARNING_MS ? left : null);
    };
    const timer = setInterval(check, CHECK_MS > limit / 4 ? Math.max(250, limit / 4) : CHECK_MS);
    return () => clearInterval(timer);
  }, [limit, logout]);

  const stay = () => {
    const now = Date.now();
    lastLocal.current = now;
    writeActivity(now);
    setRemaining(null);
  };

  const seconds = remaining === null ? 0 : Math.ceil(remaining / 1000);
  const text = seconds > 60 ? `${Math.ceil(seconds / 60)} minutos` : `${seconds} segundos`;

  return (
    <Modal
      open={remaining !== null}
      title="Sessão prestes a encerrar"
      onClose={stay}
      footer={<button type="button" className="btn btn-primary" onClick={stay} data-autofocus>Continuar conectado</button>}
    >
      <p>Por segurança, o painel encerra a sessão depois de um tempo sem uso. Ela termina em cerca de {text}.</p>
    </Modal>
  );
}
