import { useEffect, useRef, useState } from 'react';
import {
  Crown,
  Eye,
  Maximize2,
  MessageSquare,
  Play,
  Radio,
  Send,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../../lib/api';
import { formatNum, type Lang } from '../../lib/i18n';
import type {
  LiveCarromScore,
  LiveChatMessage,
  LiveStreamSession,
  UserProfile,
} from '../../types/tournament';
import { CarromScoreController } from './CarromScoreController';
import { TarenaBroadcastOverlay } from './TarenaBroadcastOverlay';

interface LiveStreamViewProps {
  currentUser: UserProfile | null;
  lang?: Lang;
  initialLiveStreams?: LiveStreamSession[];
  onOpenTournament?: (id: string) => void;
  onSuccess?: (title: string, message?: string) => void;
  onError?: (title: string, message?: string) => void;
}

export function LiveStreamView({
  currentUser,
  lang = 'bn',
  initialLiveStreams = [],
  onOpenTournament,
  onSuccess,
  onError,
}: LiveStreamViewProps) {
  const [streams, setStreams] = useState<LiveStreamSession[]>(initialLiveStreams);
  const [selectedStreamId, setSelectedStreamId] = useState<string>(
    initialLiveStreams[0]?.id || ''
  );
  const [loading, setLoading] = useState(false);
  const [liveScore, setLiveScore] = useState<LiveCarromScore | null>(null);
  const [viewerCount, setViewerCount] = useState<number>(1);
  const [chatMessages, setChatMessages] = useState<LiveChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [activeTab, setActiveTab] = useState<'chat' | 'score' | 'referee'>('chat');
  const [isMuted, setIsMuted] = useState(true);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaSourceRef = useRef<MediaSource | null>(null);
  const sourceBufferRef = useRef<SourceBuffer | null>(null);
  const chunkQueueRef = useRef<ArrayBuffer[]>([]);
  const socketRef = useRef<WebSocket | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const activeStream = streams.find((s) => s.id === selectedStreamId) || streams[0];

  const fetchLiveStreams = async () => {
    try {
      const res = await api.getLiveStreams();
      setStreams(res.streams);
      if (!selectedStreamId && res.streams.length > 0) {
        setSelectedStreamId(res.streams[0].id);
      }
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    fetchLiveStreams();
    const interval = setInterval(fetchLiveStreams, 4000);
    return () => clearInterval(interval);
  }, []);

  // Connect Viewer WebSocket and setup MediaSource for active stream
  useEffect(() => {
    if (!activeStream) return;

    setLiveScore(activeStream.score);
    setViewerCount(activeStream.viewerCount || 1);

    chunkQueueRef.current = [];
    const flushQueue = () => {
      const sb = sourceBufferRef.current;
      if (!sb || sb.updating || chunkQueueRef.current.length === 0) return;
      const next = chunkQueueRef.current.shift();
      if (next) {
        try {
          sb.appendBuffer(next);
        } catch {
          // Drop corrupted/stale chunk and keep going
        }
      }
    };

    const resolveSupportedSourceMime = (preferred?: string): string => {
      if (typeof MediaSource === 'undefined') return '';
      const list = [
        preferred,
        'video/webm;codecs=vp8',
        'video/webm; codecs="vp8"',
        'video/webm;codecs=vp8,opus',
        'video/webm; codecs="vp8,opus"',
        'video/webm',
      ].filter((x): x is string => Boolean(x));
      for (const candidate of list) {
        if (MediaSource.isTypeSupported(candidate)) return candidate;
      }
      return '';
    };

    const sourceMime = resolveSupportedSourceMime(activeStream.videoMimeType);
    if (sourceMime) {
      const ms = new MediaSource();
      mediaSourceRef.current = ms;

      if (videoRef.current) {
        videoRef.current.src = URL.createObjectURL(ms);
      }

      ms.addEventListener('sourceopen', () => {
        try {
          const sb = ms.addSourceBuffer(sourceMime);
          sb.mode = 'sequence';
          sourceBufferRef.current = sb;
          sb.addEventListener('updateend', flushQueue);
          flushQueue();
        } catch {
          // MediaSource fallback
        }
      });
    }

    // Connect viewer WebSocket
    const wsUrl = api.getLiveWebSocketUrl(
      activeStream.id,
      'viewer',
      currentUser?.username || 'Guest'
    );
    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onmessage = async (e) => {
      // Binary Video Chunks received from streamer
      if (e.data instanceof Blob || e.data instanceof ArrayBuffer) {
        const arrayBuffer =
          e.data instanceof ArrayBuffer ? e.data : await (e.data as Blob).arrayBuffer();

        chunkQueueRef.current.push(arrayBuffer);
        flushQueue();

        if (videoRef.current && videoRef.current.paused) {
          videoRef.current.play().catch(() => {});
        }
        return;
      }

      // JSON protocol events
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'stream:init') {
          if (msg.stream?.score) setLiveScore(msg.stream.score);
          if (Array.isArray(msg.chat)) setChatMessages(msg.chat);
        } else if (msg.type === 'score:updated' && msg.score) {
          setLiveScore(msg.score);
        } else if (msg.type === 'viewer:count') {
          setViewerCount(msg.viewerCount || 1);
        } else if (msg.type === 'chat:message' && msg.message) {
          setChatMessages((prev) => [...prev, msg.message]);
        } else if (msg.type === 'stream:ended') {
          fetchLiveStreams();
        }
      } catch {
        // Ignore
      }
    };

    return () => {
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
      sourceBufferRef.current = null;
      if (videoRef.current) {
        videoRef.current.src = '';
      }
    };
  }, [activeStream?.id]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !socketRef.current || socketRef.current.readyState !== WebSocket.OPEN)
      return;

    socketRef.current.send(
      JSON.stringify({
        type: 'chat:send',
        senderName: currentUser?.username || 'Guest',
        senderRole: currentUser?.role === 'admin' ? 'admin' : 'viewer',
        message: chatInput.trim(),
      })
    );
    setChatInput('');
  };

  const handleUpdateRefereeScore = async (patch: Partial<LiveCarromScore>) => {
    if (!activeStream) return;
    try {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(
          JSON.stringify({
            type: 'score:update',
            score: patch,
          })
        );
      }
      const res = await api.updateLiveScore(activeStream.id, patch);
      if (res.score) setLiveScore(res.score);
    } catch {
      // Ignore
    }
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

  if (streams.length === 0) {
    return (
      <div className="card-elevated p-10 text-center space-y-4 max-w-xl mx-auto my-6 bg-white rounded-2xl border border-slate-200">
        <div className="w-14 h-14 rounded-2xl bg-[#E6F5ED] text-[#15965B] flex items-center justify-center mx-auto">
          <Radio className="w-7 h-7" />
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-[#111827]">
            {lang === 'bn' ? 'বর্তমানে কোনো লাইভ ম্যাচ নেই' : 'No Live Matches Currently'}
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
            {lang === 'bn'
              ? 'খেলোয়াড়রা টুর্নামেন্ট ম্যাচে অংশ নিয়ে লাইভ শুরু করলে এখানে সরাসরি সম্প্রচার দেখতে পাবেন।'
              : 'When players start streaming their scheduled matches, the live broadcast will appear here.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Active Stream Selector (if multiple matches are live) */}
      {streams.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {streams.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedStreamId(s.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${
                s.id === activeStream?.id
                  ? 'bg-[#15965B] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:border-[#15965B]/40'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping inline-block" />
              <span>
                {s.player1Username} vs {s.player2Username}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Main Grid: Video Player with TV Overlay + Live Chat / Score Tabs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Live Video with Broadcast Overlay */}
        <div className="lg:col-span-8 flex flex-col space-y-2.5">
          <div className="relative aspect-video w-full bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-xl flex items-center justify-center group">
            <video
              ref={videoRef}
              playsInline
              autoPlay
              muted={isMuted}
              className="w-full h-full object-contain"
            />

            {/* Broadcast Overlay Component */}
            {activeStream && (
              <TarenaBroadcastOverlay
                session={activeStream}
                currentScore={liveScore || activeStream.score}
                viewerCount={viewerCount}
                lang={lang}
              />
            )}

            {/* Bottom Controls Bar (Mute, Fullscreen) */}
            <div className="absolute bottom-3 right-3 z-30 flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                className="w-8 h-8 rounded-xl bg-slate-900/80 backdrop-blur-md text-white border border-white/10 flex items-center justify-center hover:bg-slate-800 transition-colors"
                aria-label="Toggle mute"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="w-8 h-8 rounded-xl bg-slate-900/80 backdrop-blur-md text-white border border-white/10 flex items-center justify-center hover:bg-slate-800 transition-colors"
                aria-label="Fullscreen"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Stream Match Info Header */}
          {activeStream && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#087443] uppercase tracking-wide">
                    {activeStream.tournamentTitle}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-xs font-medium text-slate-500">
                    {activeStream.roundLabel}
                  </span>
                </div>
                <h1 className="font-display text-base sm:text-lg font-extrabold text-[#111827] mt-0.5">
                  {activeStream.player1Username} ({activeStream.player1CarromId}) VS{' '}
                  {activeStream.player2Username} ({activeStream.player2CarromId})
                </h1>
              </div>

              <div className="flex items-center gap-3">
                <div className="px-3 py-1 bg-[#E6F5ED] rounded-xl text-xs font-bold text-[#087443] flex items-center gap-1.5 font-mono-nums">
                  <Eye className="w-3.5 h-3.5 text-[#15965B]" />
                  <span>
                    {formatNum(viewerCount, lang)} {lang === 'bn' ? 'দর্শক দেখছেন' : 'watching'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Live Chat & Real-Time Scorecard */}
        <div className="lg:col-span-4 flex flex-col bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs h-[480px] lg:h-auto">
          {/* Tab Headers */}
          <div className="flex items-center border-b border-slate-100 bg-slate-50/60 p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'chat'
                  ? 'bg-white text-[#087443] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'লাইভ চ্যাট' : 'Live Chat'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('score')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'score'
                  ? 'bg-white text-[#087443] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'স্কোরকার্ড' : 'Scorecard'}</span>
            </button>

            {(currentUser?.role === 'admin' ||
              currentUser?.carromPoolId === activeStream?.streamerPlayerId) && (
              <button
                type="button"
                onClick={() => setActiveTab('referee')}
                className={`py-1.5 px-3 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1 ${
                  activeTab === 'referee'
                    ? 'bg-[#15965B] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{lang === 'bn' ? 'কন্ট্রোল' : 'Control'}</span>
              </button>
            )}
          </div>

          {/* Tab 1: Live Chat */}
          {activeTab === 'chat' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div
                ref={chatScrollRef}
                className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs"
              >
                {chatMessages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 text-center px-4">
                    {lang === 'bn'
                      ? 'লাইভ চ্যাটে অংশ নিন এবং আপনার পছন্দের খেলোয়াড়কে উৎসাহিত করুন!'
                      : 'Join the live match chat!'}
                  </div>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id} className="leading-snug break-words">
                      <span
                        className={`font-bold mr-1.5 ${
                          m.senderRole === 'admin'
                            ? 'text-amber-600'
                            : m.senderRole === 'player'
                              ? 'text-[#15965B]'
                              : 'text-slate-800'
                        }`}
                      >
                        {m.senderName}:
                      </span>
                      <span className="text-slate-700">{m.message}</span>
                    </div>
                  ))
                )}
              </div>

              {/* Chat Input Bar */}
              <form
                onSubmit={handleSendChat}
                className="p-2 border-t border-slate-100 flex items-center gap-2 bg-slate-50"
              >
                <input
                  type="text"
                  maxLength={180}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={lang === 'bn' ? 'চ্যাটে মেসেজ লিখুন...' : 'Type a chat message...'}
                  className="flex-1 min-h-[36px] px-3 py-1 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#15965B]"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-[#15965B] hover:bg-[#087443] text-white disabled:opacity-40 transition-colors shrink-0 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          {/* Tab 2: Live Carrom Scoreboard Details */}
          {activeTab === 'score' && activeStream && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="bg-[#F6FBF8] border border-[#15965B]/20 rounded-2xl p-4 text-center space-y-2">
                <span className="text-[11px] font-bold text-[#087443] uppercase tracking-wider">
                  {lang === 'bn' ? 'লাইভ ম্যাচ স্কোর' : 'Live Match Score'}
                </span>
                <div className="flex items-center justify-center gap-4 font-mono-nums">
                  <div className="text-right">
                    <p className="text-xs font-bold text-slate-800">
                      {activeStream.player1Username}
                    </p>
                    <p className="text-2xl font-black text-[#15965B]">
                      {formatNum(liveScore?.player1Points || 0, lang)}
                    </p>
                  </div>
                  <span className="text-lg font-bold text-slate-400">:</span>
                  <div className="text-left">
                    <p className="text-xs font-bold text-slate-800">
                      {activeStream.player2Username}
                    </p>
                    <p className="text-2xl font-black text-[#15965B]">
                      {formatNum(liveScore?.player2Points || 0, lang)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'চলমান বোর্ড' : 'Current Board'}:
                  </span>
                  <span className="font-bold text-slate-800 font-mono-nums">
                    #{formatNum(liveScore?.currentBoard || 1, lang)} / {formatNum(liveScore?.bestOfBoards || 3, lang)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'বোর্ড জয়ী সিরিজ' : 'Boards Won Series'}:
                  </span>
                  <span className="font-bold text-slate-800 font-mono-nums">
                    {activeStream.player1Username} ({liveScore?.player1BoardsWon || 0}) -{' '}
                    {activeStream.player2Username} ({liveScore?.player2BoardsWon || 0})
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'বোর্ডে সাদা গুটি' : 'White Pucks'}:
                  </span>
                  <span className="font-bold text-slate-800 font-mono-nums">
                    {formatNum(liveScore?.whitePucksRemaining || 9, lang)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'বোর্ডে কালো গুটি' : 'Black Pucks'}:
                  </span>
                  <span className="font-bold text-slate-800 font-mono-nums">
                    {formatNum(liveScore?.blackPucksRemaining || 9, lang)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'রেড কুইন অবস্থা' : 'Queen Status'}:
                  </span>
                  <span className="font-bold text-amber-600 flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5" />
                    <span>
                      {liveScore?.queenPocketed
                        ? lang === 'bn'
                          ? 'পকেটেড'
                          : 'Pocketed'
                        : lang === 'bn'
                          ? 'বোর্ডে আছে'
                          : 'On Board'}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Referee / Admin Live Score Controls */}
          {activeTab === 'referee' && activeStream && liveScore && (
            <div className="flex-1 overflow-y-auto p-3">
              <CarromScoreController
                session={activeStream}
                currentScore={liveScore}
                onUpdateScore={handleUpdateRefereeScore}
                lang={lang}
                isAdminOrReferee={true}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
