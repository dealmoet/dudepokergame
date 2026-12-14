import { io } from 'socket.io-client';

const SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').trim();

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io(SERVER_URL || undefined, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

export function emitAsync(event, payload) {
  const s = getSocket();
  return new Promise((resolve) => {
    if (payload === undefined) {
      s.emit(event, (res) => resolve(res || { ok: false, error: 'Нет ответа' }));
    } else {
      s.emit(event, payload, (res) => resolve(res || { ok: false, error: 'Нет ответа' }));
    }
  });
}
