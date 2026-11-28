import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  Monitor,
  Radio,
  Share2,
  StopCircle,
  Video,
  X,
  Zap,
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
  const [activeSession, setActiveSession] = useState<LiveStreamSession | null>(null);
  const [liveScore, setLiveScore] = useState<LiveCarromScore | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [viewerCount, setViewerCount] = useState(1);
  const [streamHealth, setStreamHealth] = useState<'good' | 'fair' | 'poor'>('good');
  const [fpsCount, setFpsCount] = useState(30);

  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const socketRef = useRef<WebSocket | null>(null);

  // Clean up media tracks and websocket on close/unmount
  const stopLocalTracks = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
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
    if (!open) {
      if (isStreaming) {
        // Prompt or keep stream in background
      } else {
        stopLocalTracks();
      }
    }
  }, [open, isStreaming]);

  if (!open) return null;

  const handleStartScreenShareLive = async () => {
    if (starting || isStreaming) return;
    setStarting(true);

    try {
      // 1. Request Android / Browser Screen Sharing MediaProjection
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        throw new Error(
          lang === 'bn'
            ? 'আপনার ব্রাউজারে স্ক্রিন ক্যাপচার সমর্থন করে না। অনুগ্রহ করে Google Chrome বা মোবাইল ক্রোম ব্যবহার করুন।'
            : 'Screen capture is not supported in this browser. Please use Chrome on Android or Desktop.'
        );
      }

      const captureStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'monitor',
          frameRate: { ideal: 30, max: 30 },
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
        },
        audio: true,
      });

      mediaStreamRef.current = captureStream;
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = captureStream;
        videoPreviewRef.current.play().catch(() => {});
      }

      // 2. Start Live Stream Session on Server
      const res = await api.startLiveStream({
        matchId: match.id,
        streamerPlayerId: currentUserId || match.player1CarromId,
        streamerName: currentUsername,
        streamTitle: `${match.tournamentTitle || 'T ARENA'} - ${match.roundLabel}`,
      });

      const session = res.session;
      setActiveSession(session);
      setLiveScore(session.score);

      // 3. Connect Streamer WebSocket
      const wsUrl = api.getLiveWebSocketUrl(session.id, 'streamer', currentUsername);
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onopen = () => {
        setIsStreaming(true);
        setStreamHealth('good');
        onSuccess(
          lang === 'bn' ? 'লাইভ ব্রডকাস্ট শুরু হয়েছে!' : 'Live Broadcast Started!',
          lang === 'bn'
            ? 'আপনার স্ক্রিন এখন T ARENA-তে লাইভ চলছে। খেলা চালিয়ে যান এবং পয়েন্ট কন্ট্রোল করুন।'
            : 'Your screen is now streaming on T ARENA. Play your match and update scores.'
        );

        // 4. Start MediaRecorder to encode chunks
        let preferredMime = 'video/webm;codecs=vp8,opus';
        if (!MediaRecorder.isTypeSupported(preferredMime)) {
          preferredMime = 'video/webm';
        }

        const recorder = new MediaRecorder(captureStream, {
          mimeType: preferredMime,
          videoBitsPerSecond: 1200000, // 1.2 Mbps optimized for mobile networks
        });
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = async (e) => {
          if (e.data && e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
            try {
              const buffer = await e.data.arrayBuffer();
              ws.send(buffer);
            } catch {
              // Ignore drop
            }
          }
        };

        // Emit chunks every 600ms for low latency streaming
        recorder.start(600);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'score:updated' && msg.score) {
            setLiveScore(msg.score);
          } else if (msg.type === 'viewer:count') {
            setViewerCount(msg.viewerCount || 1);
          }
        } catch {
          // Ignore
        }
      };

      ws.onerror = () => {
        setStreamHealth('poor');
      };

      // Detect if user stopped screen sharing via Android system button
      captureStream.getVideoTracks()[0].onended = () => {
        handleStopLive();
      };
    } catch (err) {
      onError(
        lang === 'bn' ? 'লাইভ শুরু করা যায়নি' : 'Unable to start live stream',
        err instanceof Error ? err.message : undefined
      );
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
      const res = await api.stopLiveStream(activeSession.id);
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
      // Send real-time WebSocket update for sub-100ms response
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(
          JSON.stringify({
            type: 'score:update',
            score: patch,
          })
        );
      }
      // Also sync HTTP
      const res = await api.updateLiveScore(activeSession.id, patch);
      if (res.score) {
        setLiveScore(res.score);
      }
    } catch (err) {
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
                <span className="text-amber-400">{fpsCount} FPS</span>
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
                  <Monitor className="w-8 h-8" />
                </div>
                <div className="max-w-md">
                  <h3 className="font-bold text-sm sm:text-base text-white">
                    {lang === 'bn' ? 'ক্যারম পুল স্ক্রিন লাইভ ব্রডকাস্ট' : 'Carrom Screen Broadcast'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {lang === 'bn'
                      ? 'Android 14+ ও সব ডিভাইসে সহজে স্ক্রিন শেয়ার করে T ARENA-তে লাইভ শুরু করুন। খেলা শুরু হলে লাইভ দর্শকরা সরাসরি দেখতে পাবেন।'
                      : 'Stream your match live on T ARENA with professional TV esports broadcast graphics.'}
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

          {/* Action Bar: Start / Stop Button & Android Guidance */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-950/40 p-3.5 rounded-2xl border border-white/10">
            <div>
              <p className="text-xs font-semibold text-white">
                {isStreaming
                  ? lang === 'bn'
                    ? '🔴 আপনার খেলা এখন লাইভ সম্প্রচার হচ্ছে!'
                    : '🔴 Live broadcast in progress'
                  : lang === 'bn'
                    ? 'স্ক্রিন শেয়ার অনুমতি দিয়ে লাইভ চালু করুন'
                    : 'Grant screen capture permission to broadcast'}
              </p>
              <p className="text-[11px] text-slate-400">
                {isStreaming
                  ? lang === 'bn'
                    ? 'ম্যাচ চলাকালীন নিচে গুটি পকেট করার সাথে সাথে বোতাম চাপুন।'
                    : 'Update pucks pocketed below to change points in real time on the TV overlay.'
                  : lang === 'bn'
                    ? 'Android ফোনে "Entire Screen" অথবা Carrom গেম উইন্ডো সিলেক্ট করুন।'
                    : 'Select Carrom Pool screen or entire screen when prompted.'}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {!isStreaming ? (
                <button
                  type="button"
                  disabled={starting}
                  onClick={handleStartScreenShareLive}
                  className="w-full sm:w-auto min-h-[42px] px-6 py-2 bg-gradient-to-r from-[#15965B] to-[#087443] hover:opacity-95 text-white font-bold text-sm rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Radio className="w-4 h-4 text-rose-300 animate-pulse" />
                  <span>{starting ? (lang === 'bn' ? 'সংযোগ হচ্ছে...' : 'Connecting...') : (lang === 'bn' ? 'স্ক্রিন শেয়ার করে লাইভ শুরু করুন' : 'Start Live Broadcast')}</span>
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

          {/* Real-time Carrom Score Controller (Active while streaming or for referee) */}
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
