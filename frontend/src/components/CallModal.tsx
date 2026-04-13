'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useSocket } from '@/context/SocketContext';
import { useAuth } from '@/context/AuthContext';
import { WebRTCManager } from '@/lib/webrtc';
import { messagesApi } from '@/lib/api';
import { Message } from '@/types';
import Avatar from './Avatar';
import { startRinging, stopRinging } from '@/lib/sounds';

interface CallModalProps {
  callType: 'audio' | 'video';
  targetUserId: string;
  targetUserName: string;
  conversationId?: string;
  mode: 'outgoing' | 'incoming';
  onClose: () => void;
  onCallLogged?: (msg: Message) => void;
}

type CallStatus = 'ringing' | 'connecting' | 'connected' | 'rejected' | 'ended';

export default function CallModal({
  callType, targetUserId, targetUserName, conversationId,
  mode, onClose, onCallLogged,
}: CallModalProps) {
  const { socket } = useSocket();
  const { user: me } = useAuth();

  const [status, setStatus] = useState<CallStatus>('ringing');
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [showDeviceTester, setShowDeviceTester] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [callDuration, setCallDuration] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const webrtcRef = useRef<WebRTCManager | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const durationTimerRef = useRef<NodeJS.Timeout | null>(null);
  const audioAnalyserRef = useRef<{ analyser: AnalyserNode; data: Uint8Array; raf: number } | null>(null);

  // ── Duration timer ────────────────────────────────────────────────────────
  function startDurationTimer() {
    startTimeRef.current = Date.now();
    durationTimerRef.current = setInterval(() => {
      if (startTimeRef.current) {
        setCallDuration(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }
    }, 1000);
  }

  function stopDurationTimer() {
    if (durationTimerRef.current) clearInterval(durationTimerRef.current);
  }

  // ── Audio level meter ─────────────────────────────────────────────────────
  function startAudioMeter(stream: MediaStream) {
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setAudioLevel(Math.min(100, avg * 2));
        audioAnalyserRef.current!.raf = requestAnimationFrame(tick);
      };
      audioAnalyserRef.current = { analyser, data, raf: requestAnimationFrame(tick) };
    } catch { /* no AudioContext support */ }
  }

  function stopAudioMeter() {
    if (audioAnalyserRef.current) {
      cancelAnimationFrame(audioAnalyserRef.current.raf);
    }
  }

  // ── Log call to chat ──────────────────────────────────────────────────────
  async function logCall(status: 'COMPLETED' | 'MISSED' | 'DECLINED', duration: number) {
    if (!conversationId) return;
    try {
      const msg = await messagesApi.logCall(conversationId, callType, status, duration);
      onCallLogged?.(msg);
    } catch { /* non-critical */ }
  }

  const handleRemoteStream = useCallback((stream: MediaStream) => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
    setStatus('connected');
    startDurationTimer();
  }, []);

  const handleCallEnded = useCallback(() => {
    setStatus('ended');
    stopDurationTimer();
    setTimeout(onClose, 1500);
  }, [onClose]);

  const initWebRTC = useCallback(async (onReady: (manager: WebRTCManager) => void) => {
    if (!socket || !me) return;
    const manager = new WebRTCManager({ targetUserId, onRemoteStream: handleRemoteStream, onCallEnded: handleCallEnded });
    webrtcRef.current = manager;

    try {
      const stream = await manager.getUserMedia(callType === 'video', true);
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      const hasMic = stream.getAudioTracks().length > 0;
      setMicActive(hasMic);
      if (hasMic) startAudioMeter(stream);
      onReady(manager);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Could not access microphone/camera');
      onReady(manager);
    }
  }, [socket, me, targetUserId, callType, handleRemoteStream, handleCallEnded]);

  // ── Outgoing ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (mode !== 'outgoing' || !socket || !me) return;
    initWebRTC(() => {
      socket.emit('call-user', { targetUserId, callerName: me.name, callType, conversationId });
      setStatus('ringing');
      startRinging();
    });
    return () => { webrtcRef.current?.destroy(); stopDurationTimer(); stopAudioMeter(); stopRinging(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Incoming ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (mode !== 'incoming' || !socket) return;
    setStatus('connecting');
    initWebRTC(() => {
      socket.emit('accept-call', { callerId: targetUserId });
    });
    return () => { webrtcRef.current?.destroy(); stopDurationTimer(); stopAudioMeter(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Socket events ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const onCallAccepted = async ({ accepterId }: { accepterId: string }) => {
      if (accepterId !== targetUserId) return;
      stopRinging();
      setStatus('connecting');
      try { await webrtcRef.current?.createOffer(); } catch (e) { console.warn('createOffer', e); }
    };

    const onCallRejected = ({ reason }: { reason?: string }) => {
      stopRinging();
      setStatus('rejected');
      const status = reason === 'User is offline' ? 'MISSED' : 'DECLINED';
      logCall(status, 0);
      setTimeout(onClose, 2000);
    };

    const onWebRTCOffer = async ({ offer }: { offer: RTCSessionDescriptionInit }) => {
      try { await webrtcRef.current?.handleOffer(offer); } catch (e) { console.warn('handleOffer', e); }
    };

    const onWebRTCAnswer = async ({ answer }: { answer: RTCSessionDescriptionInit }) => {
      try {
        await webrtcRef.current?.handleAnswer(answer);
        setStatus('connected');
        startDurationTimer();
      } catch (e) { console.warn('handleAnswer', e); }
    };

    const onIceCandidate = async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
      try { await webrtcRef.current?.addIceCandidate(candidate); } catch { /* ignore stale candidates */ }
    };

    const onCallEnded = () => {
      // Other side ended — they already logged it in their endCall(), we don't log here
      setStatus('ended');
      stopDurationTimer();
      setTimeout(onClose, 1500);
    };

    socket.on('call-accepted', onCallAccepted);
    socket.on('call-rejected', onCallRejected);
    socket.on('webrtc-offer', onWebRTCOffer);
    socket.on('webrtc-answer', onWebRTCAnswer);
    socket.on('ice-candidate', onIceCandidate);
    socket.on('call-ended', onCallEnded);

    return () => {
      socket.off('call-accepted', onCallAccepted);
      socket.off('call-rejected', onCallRejected);
      socket.off('webrtc-offer', onWebRTCOffer);
      socket.off('webrtc-answer', onWebRTCAnswer);
      socket.off('ice-candidate', onIceCandidate);
      socket.off('call-ended', onCallEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, targetUserId, onClose]);

  function endCall() {
    const dur = startTimeRef.current ? Math.floor((Date.now() - startTimeRef.current) / 1000) : 0;
    socket?.emit('end-call', { targetUserId, conversationId, duration: dur });
    stopRinging();
    // Only the side that presses End logs — the other side's onCallEnded does NOT log
    if (status === 'connected') {
      logCall('COMPLETED', dur);
    } else if (mode === 'outgoing' && status === 'ringing') {
      logCall('MISSED', 0);
    }
    // incoming side ending a connected call is covered by status === 'connected' above
    webrtcRef.current?.destroy();
    stopDurationTimer();
    stopAudioMeter();
    onClose();
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    webrtcRef.current?.toggleAudio(next);
  }

  function toggleVideo() {
    const next = !videoOff;
    setVideoOff(next);
    webrtcRef.current?.toggleVideo(next);
  }

  function formatDur(s: number) {
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
  }

  const statusLabel: Record<CallStatus, string> = {
    ringing: mode === 'outgoing' ? 'Calling...' : 'Incoming call...',
    connecting: 'Connecting...',
    connected: formatDur(callDuration),
    rejected: 'Call rejected',
    ended: 'Call ended',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Remote audio always present */}
      <video ref={remoteVideoRef} autoPlay playsInline className="hidden" />

      {callType === 'video' ? (
        /* ── VIDEO CALL ─────────────────────────────────────────────────── */
        <div className="absolute inset-0 bg-gray-950">
          {/* Remote video */}
          <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />

          {/* Overlay when not connected */}
          {status !== 'connected' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70">
              <Avatar name={targetUserName} size="lg" />
              <p className="text-white text-2xl font-semibold mt-4">{targetUserName}</p>
              <p className="text-gray-400 mt-2">{statusLabel[status]}</p>
            </div>
          )}

          {/* Local PiP */}
          <div className="absolute top-4 right-4 w-28 h-40 rounded-2xl overflow-hidden border-2 border-white/20 bg-gray-800 shadow-2xl">
            <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          </div>

          {/* Status bar */}
          {status === 'connected' && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/50 backdrop-blur rounded-full px-4 py-1.5">
              <span className="text-white text-sm font-medium">{formatDur(callDuration)}</span>
            </div>
          )}

          {/* Controls */}
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-4">
            <CtrlBtn active={muted} red={muted} onClick={toggleMute} label={muted ? 'Unmute' : 'Mute'}>
              <MicIcon muted={muted} />
            </CtrlBtn>
            <CtrlBtn active={videoOff} red={videoOff} onClick={toggleVideo} label={videoOff ? 'Camera on' : 'Camera off'}>
              <CamIcon />
            </CtrlBtn>
            <CtrlBtn red onClick={endCall} label="End call" large>
              <PhoneIcon />
            </CtrlBtn>
          </div>
        </div>
      ) : (
        /* ── AUDIO CALL ─────────────────────────────────────────────────── */
        <div className="absolute inset-0 bg-gradient-to-b from-gray-900 via-gray-900 to-gray-950 flex flex-col">
          {/* Top: name + status */}
          <div className="flex-1 flex flex-col items-center justify-center">
            {/* Pulsing rings when ringing */}
            <div className="relative mb-6">
              {status === 'ringing' && (
                <>
                  <span className="absolute inset-0 rounded-full bg-blue-500/20 animate-ping" style={{ animationDuration: '1.5s' }} />
                  <span className="absolute -inset-4 rounded-full bg-blue-500/10 animate-ping" style={{ animationDuration: '2s' }} />
                </>
              )}
              <div className="relative w-28 h-28 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-2xl">
                <span className="text-white text-4xl font-bold">
                  {targetUserName.charAt(0).toUpperCase()}
                </span>
              </div>
            </div>

            <p className="text-white text-2xl font-bold">{targetUserName}</p>
            <p className={`mt-2 text-sm font-medium ${status === 'connected' ? 'text-green-400' : 'text-gray-400'}`}>
              {statusLabel[status]}
            </p>

            {/* Audio level meter */}
            {micActive && status === 'connected' && (
              <div className="mt-4 flex items-end gap-0.5 h-6">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="w-1.5 rounded-full transition-all duration-75"
                    style={{
                      height: `${Math.max(20, Math.min(100, audioLevel > (i * 8) ? 60 + Math.random() * 40 : 20))}%`,
                      backgroundColor: audioLevel > i * 8 ? '#34d399' : '#374151',
                    }} />
                ))}
              </div>
            )}
          </div>

          {/* Device tester */}
          {showDeviceTester && (
            <div className="mx-6 mb-4 bg-white/10 backdrop-blur rounded-2xl p-4 text-white">
              <p className="text-sm font-semibold mb-3">Device Check</p>
              <div className="space-y-2 text-xs text-gray-300">
                <div className="flex items-center justify-between">
                  <span>Microphone</span>
                  <span className={micActive ? 'text-green-400' : 'text-red-400'}>
                    {micActive ? '✓ Active' : '✗ Not detected'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Audio level</span>
                  <div className="w-24 h-2 bg-white/20 rounded-full overflow-hidden">
                    <div className="h-full bg-green-400 rounded-full transition-all duration-75"
                      style={{ width: `${audioLevel}%` }} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {mediaError && (
            <div className="mx-6 mb-3 bg-red-900/60 border border-red-700 rounded-xl px-4 py-2.5 text-red-200 text-xs text-center">
              {mediaError}
            </div>
          )}

          {/* Controls */}
          <div className="pb-12 flex flex-col items-center gap-4">
            <div className="flex items-center gap-5">
              <CtrlBtn active={muted} red={muted} onClick={toggleMute} label={muted ? 'Unmute' : 'Mute'}>
                <MicIcon muted={muted} />
              </CtrlBtn>
              <CtrlBtn red onClick={endCall} label="End call" large>
                <PhoneIcon />
              </CtrlBtn>
              <CtrlBtn onClick={() => setShowDeviceTester(p => !p)} active={showDeviceTester} label="Device test">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
                </svg>
              </CtrlBtn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Small reusable control button ─────────────────────────────────────────────
function CtrlBtn({ onClick, label, children, red, active, large }: {
  onClick: () => void; label: string; children: React.ReactNode;
  red?: boolean; active?: boolean; large?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={`${large ? 'w-16 h-16' : 'w-12 h-12'} rounded-full flex items-center justify-center transition shadow-lg ${
        red
          ? 'bg-red-500 hover:bg-red-600 text-white'
          : active
          ? 'bg-white/20 text-white'
          : 'bg-white/10 hover:bg-white/20 text-gray-300'
      }`}
    >
      {children}
    </button>
  );
}

function MicIcon({ muted }: { muted: boolean }) {
  return muted ? (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
    </svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
    </svg>
  );
}

function CamIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0 00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1 1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
    </svg>
  );
}
