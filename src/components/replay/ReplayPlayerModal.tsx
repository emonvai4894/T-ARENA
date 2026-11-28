import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  FastForward,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { formatNum, type Lang } from '../../lib/i18n';
import type { MatchReplay } from '../../types/tournament';

interface ReplayPlayerModalProps {
  replay: MatchReplay | null;
  lang?: Lang;
  onClose: () => void;
}

export function ReplayPlayerModal({ replay, lang = 'bn', onClose }: ReplayPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showControls, setShowControls] = useState(true);

  useEffect(() => {
    if (!replay) {
      setIsPlaying(false);
      setCurrentTime(0);
    }
  }, [replay]);

  if (!replay) return null;

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  };

  const handleToggleMute = () => {
    if (!videoRef.current) return;
    const next = !isMuted;
    setIsMuted(next);
    videoRef.current.muted = next;
  };

  const handleToggleFullscreen = () => {
    if (!videoRef.current) return;
    const container = videoRef.current.parentElement;
    if (container) {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else {
        container.requestFullscreen().catch(() => {});
      }
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-slate-900 border border-white/10 rounded-3xl w-full max-w-4xl text-white shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10 bg-slate-950/60">
          <div>
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <span className="text-amber-400 font-bold">{replay.tournamentTitle}</span>
              <span className="text-white/20">·</span>
              <span>{replay.roundLabel} #{replay.matchNumber}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {replay.player1Username} vs {replay.player2Username} · {lang === 'bn' ? 'ফাইনাল স্কোর' : 'Final'}: {replay.finalScore.player1Points} - {replay.finalScore.player2Points}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/10 text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Video Player Container */}
        <div
          onMouseEnter={() => setShowControls(true)}
          className="relative aspect-video w-full bg-black overflow-hidden flex items-center justify-center group"
        >
          <video
            ref={videoRef}
            src={replay.videoUrl}
            playsInline
            onTimeUpdate={() => {
              if (videoRef.current) {
                setCurrentTime(videoRef.current.currentTime);
                setDuration(videoRef.current.duration || replay.durationSeconds || 0);
              }
            }}
            onEnded={() => setIsPlaying(false)}
            onClick={togglePlay}
            className="w-full h-full object-contain cursor-pointer"
          />

          {/* Big Play Overlay if Paused */}
          {!isPlaying && (
            <button
              type="button"
              onClick={togglePlay}
              className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#15965B]/90 hover:bg-[#15965B] text-white flex items-center justify-center shadow-2xl transition-transform active:scale-90"
              aria-label="Play video"
            >
              <Play className="w-8 h-8 translate-x-0.5 fill-white" />
            </button>
          )}

          {/* Bottom Custom Player Controls Bar */}
          <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/95 via-black/60 to-transparent flex flex-col gap-2 transition-opacity">
            {/* Seek Bar */}
            <input
              type="range"
              min={0}
              max={duration || replay.durationSeconds || 100}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              className="w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-[#15965B]"
            />

            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>

                <span className="text-[11px] font-mono-nums text-slate-300">
                  {formatTime(currentTime)} / {formatTime(duration || replay.durationSeconds)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* Speed buttons */}
                {[1, 1.25, 1.5, 2].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleSpeedChange(s)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      playbackSpeed === s
                        ? 'bg-[#15965B] text-white'
                        : 'bg-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {s}x
                  </button>
                ))}

                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Replay Details Footer */}
        <div className="p-4 sm:p-5 bg-slate-900 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-white/10 text-xs">
          <div className="space-y-1">
            <span className="text-slate-400">{lang === 'bn' ? 'ম্যাচ ফলাফল' : 'Result'}:</span>
            <p className="font-bold text-white text-sm">
              {replay.winnerUsername
                ? `${replay.winnerUsername} ${lang === 'bn' ? 'জয়ী হয়েছেন' : 'Won'}`
                : lang === 'bn'
                  ? 'ড্র / ম্যাচ সম্পন্ন'
                  : 'Completed'}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-slate-400">{lang === 'bn' ? 'বোর্ড সিরিজ' : 'Boards'}:</span>
            <p className="font-bold text-white text-sm font-mono-nums">
              {replay.finalScore.player1BoardsWon} - {replay.finalScore.player2BoardsWon}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-slate-400">{lang === 'bn' ? 'রেকর্ডিং তারিখ' : 'Recorded Date'}:</span>
            <p className="font-bold text-white text-sm">
              {formatDateTime(replay.recordedAt, lang)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
