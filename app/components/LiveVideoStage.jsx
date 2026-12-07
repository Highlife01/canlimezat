'use client';

import { useEffect, useRef, useState } from 'react';
import { Gavel, Radio, Video, VideoOff, Volume2, VolumeX } from 'lucide-react';
import { apiRequest } from '../lib-client/api';

export default function LiveVideoStage({
  lot,
  livekitEnabled,
  canBroadcast,
  onVideoStateChange,
}) {
  const videoSlotRef = useRef(null);
  const audioSlotRef = useRef(null);
  const roomRef = useRef(null);
  const mutedRef = useRef(true);
  const publishingRef = useRef(false);
  const lotIdRef = useRef(lot?.id || '');

  const [connected, setConnected] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishBusy, setPublishBusy] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [muted, setMuted] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');

  lotIdRef.current = lot?.id || '';
  mutedRef.current = muted;
  publishingRef.current = publishing;

  useEffect(() => {
    return () => {
      if (roomRef.current) {
        try {
          roomRef.current.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        roomRef.current = null;
      }
      if (publishingRef.current && lotIdRef.current) {
        fetch(`/api/lots/${lotIdRef.current}`, {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'video', videoActive: false }),
          keepalive: true,
        }).catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const shouldAutoWatch = Boolean(
      livekitEnabled && lot?.status === 'live' && lot?.videoActive && !canBroadcast,
    );

    if (!shouldAutoWatch) {
      return () => {
        active = false;
      };
    }

    async function connectViewer() {
      let room = null;
      try {
        const tokenRes = await apiRequest('/api/livekit/token', {
          method: 'POST',
          body: { lotId: lot.id, role: 'viewer' },
        });
        if (!active || !tokenRes.configured || !tokenRes.token) return;

        const { Room, RoomEvent } = await import('livekit-client');
        if (!active) return;

        room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;

        room.on(RoomEvent.TrackSubscribed, (track) => {
          if (!active) return;
          if (track.kind === 'video' && videoSlotRef.current) {
            const el = track.attach();
            el.playsInline = true;
            videoSlotRef.current.replaceChildren(el);
            setHasRemoteVideo(true);
          } else if (track.kind === 'audio' && audioSlotRef.current) {
            const audioEl = track.attach();
            audioEl.muted = mutedRef.current;
            audioSlotRef.current.appendChild(audioEl);
          }
        });

        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach().forEach((el) => el.remove());
          if (track.kind === 'video' && active) setHasRemoteVideo(false);
        });

        room.on(RoomEvent.Disconnected, () => {
          if (active) {
            setConnected(false);
            setHasRemoteVideo(false);
          }
        });

        await room.connect(tokenRes.url, tokenRes.token);
        if (!active) {
          room.disconnect();
          roomRef.current = null;
          return;
        }
        setConnected(true);
      } catch {
        if (room) {
          try {
            room.disconnect();
          } catch {
            // Ignore cleanup failure
          }
          if (roomRef.current === room) roomRef.current = null;
        }
        if (active) {
          setStatusMessage('Canlı video bağlantısı kurulamadı; ürün görseli gösteriliyor.');
        }
      }
    }

    connectViewer();

    return () => {
      active = false;
      if (roomRef.current && !publishingRef.current) {
        try {
          roomRef.current.disconnect();
        } catch {
          // Ignore
        }
        roomRef.current = null;
      }
    };
  }, [livekitEnabled, lot?.id, lot?.status, lot?.videoActive, canBroadcast]);

  function toggleMute() {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    if (audioSlotRef.current) {
      audioSlotRef.current.querySelectorAll('audio').forEach((el) => {
        el.muted = next;
        if (!next) el.play().catch(() => {});
      });
    }
  }

  async function togglePublish() {
    if (publishBusy) return;
    setPublishBusy(true);

    if (publishing) {
      if (roomRef.current) {
        try {
          roomRef.current.disconnect();
        } catch {
          // Ignore
        }
        roomRef.current = null;
      }
      if (videoSlotRef.current) videoSlotRef.current.replaceChildren();
      setPublishing(false);
      publishingRef.current = false;
      setConnected(false);
      setHasRemoteVideo(false);
      setStatusMessage('Kamera yayını kapatıldı.');
      try {
        await apiRequest(`/api/lots/${lot.id}`, {
          method: 'PATCH',
          body: { action: 'video', videoActive: false },
        });
        if (onVideoStateChange) onVideoStateChange(false);
      } catch {
        // Ignore cleanup errors
      } finally {
        setPublishBusy(false);
      }
      return;
    }

    setStatusMessage('');
    let room = null;
    try {
      const tokenRes = await apiRequest('/api/livekit/token', {
        method: 'POST',
        body: { lotId: lot.id, role: 'publisher' },
      });
      if (!tokenRes.configured || !tokenRes.token) {
        setStatusMessage(
          tokenRes.reason || 'LiveKit yapılandırılmadı; ürün görseli ile mezat devam ediyor.',
        );
        return;
      }
      const { Room } = await import('livekit-client');
      room = new Room();
      roomRef.current = room;
      await room.connect(tokenRes.url, tokenRes.token);
      await room.localParticipant.setCameraEnabled(true);
      await room.localParticipant.setMicrophoneEnabled(true);

      const camPub = Array.from(room.localParticipant.videoTrackPublications.values())[0];
      if (camPub?.track && videoSlotRef.current) {
        const el = camPub.track.attach();
        el.muted = true;
        el.playsInline = true;
        videoSlotRef.current.replaceChildren(el);
        setHasRemoteVideo(true);
      }

      setPublishing(true);
      publishingRef.current = true;
      setConnected(true);
      await apiRequest(`/api/lots/${lot.id}`, {
        method: 'PATCH',
        body: { action: 'video', videoActive: true },
      });
      if (onVideoStateChange) onVideoStateChange(true);
    } catch (err) {
      if (room) {
        try {
          room.disconnect();
        } catch {
          // Ignore
        }
        if (roomRef.current === room) roomRef.current = null;
      }
      setStatusMessage(err?.message || 'Kamera veya mikrofon izni alınamadı.');
    } finally {
      setPublishBusy(false);
    }
  }

  return (
    <div className="room-stage">
      <div className="room-media">
        <div
          ref={videoSlotRef}
          style={{
            position: 'absolute',
            inset: 0,
            display: hasRemoteVideo ? 'block' : 'none',
          }}
        />
        <div ref={audioSlotRef} className="visually-hidden" aria-hidden="true" />
        {!hasRemoteVideo &&
          (lot.image ? (
            <img src={lot.image} alt={lot.title} referrerPolicy="no-referrer" />
          ) : (
            <div className="lot-card__placeholder">
              <Gavel size={32} aria-hidden="true" />
              <span>Bu ürün için görsel eklenmemiş. Detaylar aşağıda yer alır.</span>
            </div>
          ))}
        {lot.status === 'live' && (
          <div className="lot-card__badges">
            <span className="badge badge--live">
              <Radio size={11} aria-hidden="true" />
              {hasRemoteVideo ? 'CANLI YAYIN' : 'CANLI MEZAT'}
            </span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span className="field__help" aria-live="polite">
          {statusMessage ||
            (hasRemoteVideo
              ? 'Canlı video akışı aktif.'
              : 'Mezat süresi video bağlantısından bağımsız olarak sunucu saatine göre işler.')}
        </span>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {connected && !publishing && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={toggleMute}>
              {muted ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
              {muted ? 'Sesi aç' : 'Sesi kapat'}
            </button>
          )}
          {canBroadcast && lot.status === 'live' && (
            <button
              type="button"
              className={`btn btn--sm ${publishing ? 'btn--danger' : 'btn--secondary'}`}
              disabled={publishBusy}
              aria-busy={publishBusy}
              onClick={togglePublish}
            >
              {publishing ? <VideoOff size={15} aria-hidden="true" /> : <Video size={15} aria-hidden="true" />}
              {publishing ? 'Yayını durdur' : 'Kamera yayını aç'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
