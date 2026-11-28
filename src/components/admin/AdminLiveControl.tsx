import { useState } from 'react';
import {
  AlertTriangle,
  Eye,
  Play,
  Radio,
  StopCircle,
  Trash2,
  Trophy,
  Video,
  Zap,
} from 'lucide-react';
import { api, formatDateTime } from '../../lib/api';
import { formatNum, type Lang } from '../../lib/i18n';
import type { LiveCarromScore, LiveStreamSession, MatchReplay } from '../../types/tournament';
import { CarromScoreController } from '../live/CarromScoreController';
import { ReplayPlayerModal } from '../replay/ReplayPlayerModal';

interface AdminLiveControlProps {
  liveStreams?: LiveStreamSession[];
  replays?: MatchReplay[];
  lang?: Lang;
  onRefresh: () => Promise<void>;
  onSuccess: (title: string, message?: string) => void;
  onError: (title: string, message?: string) => void;
}

export function AdminLiveControl({
  liveStreams = [],
  replays = [],
  lang = 'bn',
  onRefresh,
  onSuccess,
  onError,
}: AdminLiveControlProps) {
  const [selectedStreamId, setSelectedStreamId] = useState<string>(liveStreams[0]?.id || '');
  const [selectedReplay, setSelectedReplay] = useState<MatchReplay | null>(null);
  const [terminating, setTerminating] = useState(false);

  const activeStream = liveStreams.find((s) => s.id === selectedStreamId) || liveStreams[0];

  const handleTerminateStream = async (streamId: string) => {
    if (
      !confirm(
        lang === 'bn'
          ? 'আপনি কি নিশ্চিত যে এই লাইভ স্ট্রিমটি জোরপূর্বক বন্ধ করতে চান?'
          : 'Are you sure you want to force terminate this stream?'
      )
    ) {
      return;
    }

    setTerminating(true);
    try {
      await api.terminateLiveStream(streamId);
      onSuccess(
        lang === 'bn' ? 'লাইভ স্ট্রিম বন্ধ করা হয়েছে' : 'Stream Terminated',
        lang === 'bn' ? 'ম্যাচ রেকর্ডিং রিপ্লে সেন্টারে সেভ করা হয়েছে।' : 'Saved to replays.'
      );
      await onRefresh();
    } catch (err) {
      onError(lang === 'bn' ? 'অ্যাকশন ব্যর্থ' : 'Action failed');
    } finally {
      setTerminating(false);
    }
  };

  const handleDeleteReplay = async (replayId: string) => {
    if (
      !confirm(
        lang === 'bn'
          ? 'আপনি কি এই ম্যাচ রেকর্ডিং স্থায়ীভাবে মুছে ফেলতে চান?'
          : 'Permanently delete this match replay recording?'
      )
    ) {
      return;
    }

    try {
      await api.deleteReplay(replayId);
      onSuccess(lang === 'bn' ? 'রিপ্লে মুছে ফেলা হয়েছে' : 'Replay Deleted');
      await onRefresh();
    } catch {
      onError(lang === 'bn' ? 'মুছতে ব্যর্থ' : 'Delete failed');
    }
  };

  const handleUpdateScore = async (patch: Partial<LiveCarromScore>) => {
    if (!activeStream) return;
    try {
      await api.updateLiveScore(activeStream.id, patch);
      await onRefresh();
    } catch {
      onError(lang === 'bn' ? 'স্কোর আপডেট ব্যর্থ' : 'Failed to update score');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Radio className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#111827]">
              {lang === 'bn' ? 'লাইভ স্ট্রিম ও রেফারি কন্ট্রোল' : 'Live Broadcast & Referee Control'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'সক্রিয় লাইভ ম্যাচ পর্যবেক্ষণ করুন, সরাসরি গুটি পকেট স্কোর কন্ট্রোল করুন এবং রিপ্লে ম্যানেজ করুন।'
                : 'Monitor active streams, referee point updates, and manage replays.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 bg-[#E6F5ED] text-[#087443] rounded-xl text-xs font-bold font-mono-nums">
            {formatNum(liveStreams.length, lang)} {lang === 'bn' ? 'সক্রিয় লাইভ' : 'Active Live'}
          </span>
          <span className="px-3 py-1 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold font-mono-nums">
            {formatNum(replays.length, lang)} {lang === 'bn' ? 'সংরক্ষিত রিপ্লে' : 'Replays'}
          </span>
        </div>
      </div>

      {/* Section 1: Active Live Matches Control */}
      <div className="space-y-3">
        <h3 className="font-bold text-sm text-[#111827] flex items-center gap-2">
          <Radio className="w-4 h-4 text-rose-500" />
          <span>{lang === 'bn' ? 'সক্রিয় লাইভ সম্প্রচার তালিকা' : 'Active Live Streams'}</span>
        </h3>

        {liveStreams.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500 space-y-1">
            <p className="font-bold text-slate-700">
              {lang === 'bn' ? 'বর্তমানে কোনো ম্যাচ লাইভ নেই' : 'No active live streams'}
            </p>
            <p className="text-slate-400">
              {lang === 'bn'
                ? 'প্লেয়াররা ম্যাচ থেকে লাইভ শুরু করলে তাদের স্ট্রিম ও রিয়েল-টাইম স্কোর এখানে দেখা যাবে।'
                : 'Active streams will appear here when players broadcast their matches.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Stream List */}
            <div className="lg:col-span-5 space-y-2.5">
              {liveStreams.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedStreamId(s.id)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    s.id === activeStream?.id
                      ? 'bg-[#F6FBF8] border-[#15965B] shadow-xs'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-[#087443] truncate max-w-[160px]">
                      {s.tournamentTitle}
                    </span>
                    <span className="text-[10px] bg-rose-500 text-white font-extrabold px-1.5 py-0.5 rounded flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                      LIVE
                    </span>
                  </div>

                  <p className="font-bold text-sm text-[#111827]">
                    {s.player1Username} VS {s.player2Username}
                  </p>

                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 font-mono-nums">
                    <span>
                      {lang === 'bn' ? 'স্কোর' : 'Score'}: {s.score.player1Points} - {s.score.player2Points}
                    </span>
                    <span className="flex items-center gap-1 text-emerald-600 font-bold">
                      <Eye className="w-3.5 h-3.5" />
                      {formatNum(s.viewerCount, lang)} {lang === 'bn' ? 'দর্শক' : 'viewers'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Selected Stream Referee & Management */}
            {activeStream && (
              <div className="lg:col-span-7 space-y-3">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div>
                      <h4 className="font-bold text-sm text-[#111827]">
                        {activeStream.player1Username} vs {activeStream.player2Username}
                      </h4>
                      <p className="text-xs text-slate-500">
                        {activeStream.roundLabel} · Streamer: {activeStream.streamerName}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={terminating}
                      onClick={() => handleTerminateStream(activeStream.id)}
                      className="px-3 py-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'স্ট্রিম বন্ধ করুন' : 'Force Terminate'}</span>
                    </button>
                  </div>

                  {/* Referee Score Controller */}
                  <CarromScoreController
                    session={activeStream}
                    currentScore={activeStream.score}
                    onUpdateScore={handleUpdateScore}
                    lang={lang}
                    isAdminOrReferee={true}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 2: Replays & Recordings Library Management */}
      <div className="space-y-3 pt-4 border-t border-slate-200">
        <h3 className="font-bold text-sm text-[#111827] flex items-center gap-2">
          <Video className="w-4 h-4 text-[#15965B]" />
          <span>{lang === 'bn' ? 'ম্যাচ রেকর্ডিং ও রিপ্লে ব্যবস্থাপনা' : 'Recorded Replays Management'}</span>
        </h3>

        {replays.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            {lang === 'bn' ? 'এখনও কোনো রেকর্ডিং সংরক্ষিত নেই।' : 'No recordings saved yet.'}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs divide-y divide-slate-100">
            {replays.map((r) => (
              <div
                key={r.id}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2 text-[11px] text-[#087443] font-bold">
                    <span>{r.tournamentTitle}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500 font-medium">{r.roundLabel}</span>
                  </div>
                  <p className="font-bold text-sm text-[#111827] mt-0.5">
                    {r.player1Username} VS {r.player2Username}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {formatDateTime(r.recordedAt, lang)} · {r.finalScore.player1Points} - {r.finalScore.player2Points}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedReplay(r)}
                    className="px-3 py-1.5 bg-[#E6F5ED] hover:bg-[#D5EFE1] text-[#087443] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-[#087443]" />
                    <span>{lang === 'bn' ? 'প্লে করুন' : 'Play'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteReplay(r.id)}
                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                    title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete Replay'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ReplayPlayerModal
        replay={selectedReplay}
        lang={lang}
        onClose={() => setSelectedReplay(null)}
      />
    </div>
  );
}
