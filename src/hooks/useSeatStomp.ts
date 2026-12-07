import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import type { SeatUpdateMessage } from '../types/api';

export function useSeatStomp(
  eventId: string | undefined,
  onSeatUpdate: (msg: SeatUpdateMessage) => void,
  onReconnect: () => void
) {
  const [connected, setConnected] = useState(false);
  const onUpdateRef = useRef(onSeatUpdate);
  const onReconnectRef = useRef(onReconnect);
  onUpdateRef.current = onSeatUpdate;
  onReconnectRef.current = onReconnect;

  useEffect(() => {
    if (!eventId) return;
    let hasConnectedOnce = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const brokerURL = `${protocol}//${window.location.host}/ws`;

    const client = new Client({
      brokerURL,
      reconnectDelay: 2500,
      heartbeatIncoming: 0,
      heartbeatOutgoing: 0,
      onConnect: () => {
        setConnected(true);
        if (hasConnectedOnce) {
          onReconnectRef.current();
        }
        hasConnectedOnce = true;
        client.subscribe(`/topic/events/${eventId}/seats`, (frame) => {
          try {
            const payload = JSON.parse(frame.body) as SeatUpdateMessage;
            onUpdateRef.current(payload);
          } catch {
            // ignore malformed frame
          }
        });
      },
      onDisconnect: () => setConnected(false),
      onWebSocketClose: () => setConnected(false),
    });

    client.activate();
    return () => {
      client.deactivate();
      setConnected(false);
    };
  }, [eventId]);

  return { connected };
}
