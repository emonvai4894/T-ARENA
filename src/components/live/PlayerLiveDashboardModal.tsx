import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  Monitor,
  Radio,
  Sliders,
  StopCircle,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { formatNum, type Lang } from '../../lib/i18n';
import type { LiveCarromScore, LiveStreamSession, MatchRecord } from '../../types/tournament';
import { CarromScoreController } from './CarromScoreController';
import { TarenaBroadcastOverlay } from './TarenaBroadcastOverlay';

interface PlayerLiveDashboardModalProps {
  open: boolean;
  match: MatchRecord;
  currentUserId?: string;
  currentUsername?: string;
  lang?: Lang;
  onClose: () => void;
  onSuccess: (title: string, message?: string) => void;
  onError: (title: string, message?: string) => void;
}

type BroadcastSourceMode = 'screen' | 'camera' | 'scoreboard';

function pickSupportedRecorderMime(hasAudio: boolean): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = hasAudio
    ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm']
    : ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function PlayerLiveDashboardModal({
  open,
  match,
  currentUserId,
  currentUsername = 'Player',
  lang = 'bn',
  onClose,
  onSuccess,
  onError,
}: PlayerLiveDashboardModalProps) {
  const canScreenShare =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');
  const canCamera =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

  const [sourceMode, setSourceMode] = useState<BroadcastSourceMode>(
    canScreenShare ? 'screen' : 'scoreboard'
  );
  const [activeSession, setActiveSession] = useState<LiveStreamSession | null>(null);
  const [liveScore, setLiveScore] = useState<LiveCarromScore | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [viewerCount, setViewerCount] = useState(1);
  const [streamHealth, setStreamHealth] = useState<'good' | 'fair' | 'poor'>('good');
  const [fpsCount] = useState(30);

  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const canvasTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const liveScoreRef = useRef<LiveCarromScore | null>(null);

  useEffect(() => {
    liveScoreRef.current = liveScore;
  }, [liveScore]);

  const stopLocalTracks = () => {
    if (canvasTimerRef.current !== null) {
      window.clearInterval(canvasTimerRef.current);
      canvasTimerRef.current = null;
    }
    if (pingTimerRef.current !== null) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (socketRef.current) {
      try {
        socketRef.current.close();
      } catch {
        // Ignore
      }
      socketRef.current = null;
    }
  };

  useEffect(() => {
    if (!open && !isStreaming) {
      stopLocalTracks();
    }
  }, [open, isStreaming]);

  useEffect(() => {
    return () => {
      stopLocalTracks();
    };
  }, []);

  if (!open) return null;

  const createScoreboardCanvasStream = (): MediaStream | null => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') return null;

    const drawFrame = () => {
      const s = liveScoreRef.current || {
        player1Points: match.player1Score || 0,
        player2Points: match.player2Score || 0,
        player1BoardsWon: 0,
        player2BoardsWon: 0,
        currentBoard: 1,
        bestOfBoards: 3,
        whitePucksRemaining: 9,
        blackPucksRemaining: 9,
        queenPocketed: false,
        queenCovered: false,
      };

      // Deep emerald arena gradient
      const bg = ctx.createLinearGradient(0, 0, 1280, 720);
      bg.addColorStop(0, '#041f14');
      bg.addColorStop(0.5, '#073623');
      bg.addColorStop(1, '#03150e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1280, 720);

      // Subtle Carrom board outline center graphic
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
      ctx.lineWidth = 4;
      ctx.strokeRect(390, 145, 500, 420);
      ctx.beginPath();
      ctx.arc(640, 355, 85, 0, Math.PI * 2);
      ctx.stroke();

      // Corner pockets
      const corners = [
        [415, 170],
        [865, 170],
        [415, 540],
        [865, 540],
      ];
      ctx.fillStyle = '#020b07';
      corners.forEach(([cx, cy]) => {
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      });

      // Header bar
      ctx.fillStyle = '#d4af37';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${match.tournamentTitle || 'T ARENA CARROM POOL'}  ·  ${match.roundLabel} #${match.matchNumber}`,
        640,
        92
      );

      // Scoreboard cards
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(110, 220, 320, 250);
      ctx.fillRect(850, 220, 320, 250);

      // Player 1
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(match.player1Username, 270, 275);
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 88px monospace';
      ctx.fillText(String(s.player1Points), 270, 375);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`BOARDS: ${s.player1BoardsWon}`, 270, 430);

      // Player 2
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(match.player2Username || 'Opponent', 1010, 275);
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 88px monospace';
      ctx.fillText(String(s.player2Points), 1010, 375);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`BOARDS: ${s.player2BoardsWon}`, 1010, 430);

      // Center board status
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(`BOARD ${s.currentBoard} / ${s.bestOfBoards}`, 640, 345);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '18px sans-serif';
      ctx.fillText(
        `White: ${s.whitePucksRemaining}  |  Black: ${s.blackPucksRemaining}`,
        640,
        382
      );
      if (s.queenCovered || s.queenPocketed) {
        ctx.fillStyle = '#f43f5e';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText(s.queenCovered ? 'QUEEN COVERED (+3)' : 'QUEEN POCKETED', 640, 415);
      }

      // Live timestamp
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '16px monospace';
      ctx.fillText(`T ARENA LIVE · ${new Date().toLocaleTimeString()}`, 640, 645);
    };

    drawFrame();
    canvasTimerRef.current = window.setInterval(drawFrame, 150);
    return canvas.captureStream(15);
  };

  const acquireMediaStream = async (
    mode: BroadcastSourceMode
  ): Promise<{ stream: MediaStream | null; actualMode: BroadcastSourceMode }> => {
    if (mode === 'screen') {
      if (!canScreenShare) {
        throw new Error(
          lang === 'bn'
            ? 'এই মোবাইল ব্রাউজারে স্ক্রিন শেয়ার অনুমতি নেই। অনুগ্রহ করে "ম্যাচ লাইভ ব্রডকাস্ট" বা "ক্যামেরা লাইভ" ব্যবহার করুন।'
            : 'Screen capture is not available in this mobile browser. Please use Camera Live or Match Scoreboard Live.'
        );
      }
      try {
        const s = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30, max: 30 } },
          audio: true,
        });
        return { stream: s, actualMode: 'screen' };
      } catch (err) {
        // Retry video-only if audio capture failed or is unsupported
        if (err instanceof Error && err.name !== 'NotAllowedError') {
          const s = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false,
          });
          return { stream: s, actualMode: 'screen' };
        }
        throw err;
      }
    }

    if (mode === 'camera') {
      if (!canCamera) {
        throw new Error(
          lang === 'bn'
            ? 'আপনার ব্রাউজারে ক্যামেরা অনুমতি পাওয়া যায়নি।'
            : 'Camera access is not supported in this browser.'
        );
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: true,
        });
        return { stream: s, actualMode: 'camera' };
      } catch {
        const s = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
        return { stream: s, actualMode: 'camera' };
      }
    }

    return { stream: createScoreboardCanvasStream(), actualMode: 'scoreboard' };
  };

  const handleStartLive = async (overrideMode?: BroadcastSourceMode) => {
    if (starting || isStreaming) return;
    const chosenMode = overrideMode || sourceMode;
    setStarting(true);

    try {
      // 1. Acquire video stream (screen, camera, or scoreboard canvas)
      const { stream: captureStream, actualMode } = await acquireMediaStream(chosenMode);
      setSourceMode(actualMode);

      if (captureStream) {
        mediaStreamRef.current = captureStream;
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = captureStream;
          videoPreviewRef.current.play().catch(() => {});
        }
      }

      const hasAudio = captureStream ? captureStream.getAudioTracks().length > 0 : false;
      const preferredMime = pickSupportedRecorderMime(hasAudio);

      // 2. Start Live Stream Session on Server
      const res = await api.startLiveStream({
        matchId: match.id,
        streamerPlayerId: currentUserId || match.player1CarromId,
        streamerName: currentUsername,
        streamTitle: `${match.tournamentTitle || 'T ARENA'} - ${match.roundLabel}`,
        videoMimeType: preferredMime || 'video/webm',
      });

      const session = res.session;
      setActiveSession(session);
      setLiveScore(session.score);

      // 3. Connect Streamer WebSocket and wait for connection
      const wsUrl = api.getLiveWebSocketUrl(session.id, 'streamer', currentUsername);
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => resolve(), 3500);
        ws.onopen = () => {
          window.clearTimeout(timeout);
          resolve();
        };
        ws.onerror = () => {
          window.clearTimeout(timeout);
          setStreamHealth('fair');
          resolve();
        };
      });

      setIsStreaming(true);
      if (ws.readyState === WebSocket.OPEN) {
        setStreamHealth('good');
        pingTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 15000);
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'score:updated' && msg.score) {
            setLiveScore(msg.score);
          } else if (msg.type === 'viewer:count') {
            setViewerCount(msg.viewerCount || 1);
          }
        } catch {
          // Ignore non-JSON frames
        }
      };

      ws.onerror = () => {
        setStreamHealth('poor');
      };

      // 4. Start MediaRecorder to encode & stream chunks if supported
      if (captureStream && typeof MediaRecorder !== 'undefined') {
        try {
          const recorder = preferredMime
            ? new MediaRecorder(captureStream, {
                mimeType: preferredMime,
                videoBitsPerSecond: 1000000,
              })
            : new MediaRecorder(captureStream);

          mediaRecorderRef.current = recorder;

          recorder.ondataavailable = async (e) => {
            if (e.data && e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
              try {
                const buffer = await e.data.arrayBuffer();
                ws.send(buffer);
              } catch {
                // Ignore dropped chunk
              }
            }
          };

          recorder.start(600);
        } catch {
          // Live session & real-time scoreboard still run smoothly over WebSocket/HTTP
        }
      }

      if (captureStream && captureStream.getVideoTracks()[0]) {
        captureStream.getVideoTracks()[0].onended = () => {
          handleStopLive();
        };
      }

      onSuccess(
        lang === 'bn' ? 'লাইভ ব্রডকাস্ট শুরু হয়েছে!' : 'Live Broadcast Started!',
        lang === 'bn'
          ? 'দর্শকরা এখন লাইভ পেজে ম্যাচটি দেখতে পাচ্ছেন। গুটি পকেট হলে নিচে পয়েন্ট আপডেট করুন।'
          : 'Your match is now live on T ARENA. Update scores below as pucks are pocketed.'
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'NotAllowedError'
            ? lang === 'bn'
              ? 'স্ক্রিন বা ক্যামেরার অনুমতি বাতিল করা হয়েছে। চাইলে নিচের "ম্যাচ স্কোরবোর্ড লাইভ" দিয়ে সরাসরি লাইভ শুরু করতে পারেন।'
              : 'Permission was denied. You can start immediately using Match Scoreboard Live.'
            : err.message
          : undefined;
      onError(lang === 'bn' ? 'লাইভ শুরু করা যায়নি' : 'Unable to start live stream', message);
      stopLocalTracks();
    } finally {
      setStarting(false);
    }
  };

  const handleStopLive = async () => {
    if (!activeSession) {
      stopLocalTracks();
      setIsStreaming(false);
      onClose();
      return;
    }

    try {
      await api.stopLiveStream(activeSession.id);
      onSuccess(
        lang === 'bn' ? 'লাইভ সম্প্রচার সমাপ্ত' : 'Broadcast Ended',
        lang === 'bn'
          ? 'সম্পূর্ণ ম্যাচের ভিডিও রেকর্ড করা হয়েছে এবং রিপ্লে সেন্টারে সংরক্ষিত হয়েছে।'
          : 'Match video has been recorded and saved to Replay Center.'
      );
    } catch {
      // Ignore
    } finally {
      stopLocalTracks();
      setIsStreaming(false);
      setActiveSession(null);
      onClose();
    }
  };

  const handleUpdateScore = async (patch: Partial<LiveCarromScore>) => {
    if (!activeSession) return;
    try {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(
          JSON.stringify({
            type: 'score:update',
            score: patch,
          })
        );
      }
      const res = await api.updateLiveScore(activeSession.id, patch);
      if (res.score) {
        setLiveScore(res.score);
      }
    } catch {
      onError(lang === 'bn' ? 'স্কোর আপডেট ব্যর্থ' : 'Failed to update score');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-4xl text-white shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10 bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#15965B] flex items-center justify-center text-white">
              <Radio className={`w-4 h-4 ${isStreaming ? 'animate-pulse text-rose-400' : ''}`} />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <span>{lang === 'bn' ? 'T ARENA প্লেয়ার লাইভ ব্রডকাস্ট' : 'Player Live Broadcast'}</span>
                {isStreaming && (
                  <span className="text-[10px] bg-rose-500 text-white font-extrabold px-2 py-0.5 rounded-full flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                    LIVE
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                {match.player1Username} VS {match.player2Username} · {match.roundLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isStreaming && (
              <div className="hidden sm:flex items-center gap-3 px-3 py-1 bg-white/5 rounded-xl text-xs font-mono-nums">
                <span className="flex items-center gap-1 text-emerald-400">
                  <Eye className="w-3.5 h-3.5" />
                  {formatNum(viewerCount, lang)} {lang === 'bn' ? 'দর্শক' : 'viewers'}
                </span>
                <span className="text-slate-400">·</span>
                <span className={streamHealth === 'good' ? 'text-amber-400' : 'text-rose-400'}>
                  {fpsCount} FPS
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={isStreaming ? handleStopLive : onClose}
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/10 text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {/* Broadcast Source Mode Picker (Before Live Starts) */}
          {!isStreaming && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSourceMode('scoreboard')}
                className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                  sourceMode === 'scoreboard'
                    ? 'bg-[#15965B]/20 border-[#15965B] text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Sliders className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold">
                    {lang === 'bn' ? 'ম্যাচ স্কোরবোর্ড লাইভ' : 'Match Scoreboard Live'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {lang === 'bn'
                      ? 'সব মোবাইল ও ব্রাউজারে ১ ক্লিকেই লাইভ চালু হয়'
                      : 'Works on all Android, iOS & Desktop browsers'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSourceMode('camera')}
                disabled={!canCamera}
                className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 disabled:opacity-40 ${
                  sourceMode === 'camera'
                    ? 'bg-[#15965B]/20 border-[#15965B] text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Camera className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold">
                    {lang === 'bn' ? 'ক্যামেরা দিয়ে লাইভ' : 'Camera Live Stream'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {lang === 'bn'
                      ? 'মোবাইল ক্যামেরা দিয়ে খেলা বা বোর্ড লাইভ করুন'
                      : 'Stream live using phone/webcam camera'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSourceMode('screen')}
                disabled={!canScreenShare}
                className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 disabled:opacity-40 ${
                  sourceMode === 'screen'
                    ? 'bg-[#15965B]/20 border-[#15965B] text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Monitor className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold">
                    {lang === 'bn' ? 'স্ক্রিন শেয়ার লাইভ' : 'Screen Share Live'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {canScreenShare
                      ? lang === 'bn'
                        ? 'ডেস্কটপ ক্রোম/কম্পিউটার থেকে স্ক্রিন শেয়ার'
                        : 'Capture game window or entire screen'
                      : lang === 'bn'
                        ? 'মোবাইল ক্রোমে সাপোর্ট নেই (উপরের ২টি ব্যবহার করুন)'
                        : 'Desktop browser only (mobile Chrome restricts screen capture)'}
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Stream Preview Box with Live Overlay */}
          <div className="relative aspect-video w-full bg-black rounded-2xl overflow-hidden border border-white/10 shadow-inner flex items-center justify-center">
            <video
              ref={videoPreviewRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-contain ${!isStreaming ? 'hidden' : 'block'}`}
            />

            {/* Standby Placeholder when not streaming */}
            {!isStreaming && (
              <div className="flex flex-col items-center justify-center text-center p-6 space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-emerald-400">
                  {sourceMode === 'camera' ? (
                    <Camera className="w-8 h-8" />
                  ) : sourceMode === 'screen' ? (
                    <Monitor className="w-8 h-8" />
                  ) : (
                    <Radio className="w-8 h-8 animate-pulse" />
                  )}
                </div>
                <div className="max-w-md">
                  <h3 className="font-bold text-sm sm:text-base text-white">
                    {lang === 'bn' ? 'ক্যারম পুল লাইভ ব্রডকাস্ট' : 'Carrom Pool Live Broadcast'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {!canScreenShare && lang === 'bn'
                      ? 'মোবাইল ব্রাউজারে Chrome স্ক্রিন-শেয়ার ব্লক করে রাখে, তাই "ম্যাচ স্কোরবোর্ড লাইভ" বা "ক্যামেরা দিয়ে লাইভ" দিয়ে সরাসরি লাইভ শুরু করুন।'
                      : lang === 'bn'
                        ? 'নিচের বাটনে ক্লিক করে T ARENA টিভি ওভারলে সহ লাইভ সম্প্রচার শুরু করুন।'
                        : 'Start streaming your match live on T ARENA with real-time TV esports graphics.'}
                  </p>
                </div>
              </div>
            )}

            {/* TV Broadcast Overlay Layer */}
            {isStreaming && activeSession && (
              <TarenaBroadcastOverlay
                session={activeSession}
                currentScore={liveScore || activeSession.score}
                viewerCount={viewerCount}
                lang={lang}
              />
            )}
          </div>

          {/* Action Bar: Start / Stop Button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-950/40 p-3.5 rounded-2xl border border-white/10">
            <div>
              <p className="text-xs font-semibold text-white">
                {isStreaming
                  ? lang === 'bn'
                    ? '🔴 আপনার খেলা এখন লাইভ সম্প্রচার হচ্ছে!'
                    : '🔴 Live broadcast in progress'
                  : lang === 'bn'
                    ? 'লাইভ সম্প্রচার শুরু করতে প্রস্তুত'
                    : 'Ready to go live'}
              </p>
              <p className="text-[11px] text-slate-400">
                {isStreaming
                  ? lang === 'bn'
                    ? 'ম্যাচ চলাকালীন নিচে গুটি পকেট করার সাথে সাথে পয়েন্ট বোতাম চাপুন।'
                    : 'Update pucks pocketed below to change points in real time on the TV overlay.'
                  : lang === 'bn'
                    ? 'লাইভ চালু হলে দর্শকরা সরাসরি লাইভ পেজে দেখতে ও চ্যাট করতে পারবেন।'
                    : 'Viewers can watch live and chat once your stream starts.'}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {!isStreaming ? (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => handleStartLive()}
                  className="w-full sm:w-auto min-h-[42px] px-6 py-2 bg-gradient-to-r from-[#15965B] to-[#087443] hover:opacity-95 text-white font-bold text-sm rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Radio className="w-4 h-4 text-rose-300 animate-pulse" />
                  <span>
                    {starting
                      ? lang === 'bn'
                        ? 'চালু হচ্ছে...'
                        : 'Starting...'
                      : lang === 'bn'
                        ? 'লাইভ শুরু করুন'
                        : 'Start Live Broadcast'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopLive}
                  className="w-full sm:w-auto min-h-[42px] px-6 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-xl transition-all shadow-lg flex items-center justify-center gap-2"
                >
                  <StopCircle className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'লাইভ বন্ধ করুন' : 'Stop Live Broadcast'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Real-time Carrom Score Controller */}
          {activeSession && liveScore && (
            <CarromScoreController
              session={activeSession}
              currentScore={liveScore}
              onUpdateScore={handleUpdateScore}
              lang={lang}
            />
          )}
        </div>
      </div>
    </div>
  );
}
