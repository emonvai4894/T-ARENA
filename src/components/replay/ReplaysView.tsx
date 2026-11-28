import { useState } from 'react';
import { Calendar, Clock, Play, Search, Trophy, Video } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { formatNum, type Lang } from '../../lib/i18n';
import type { MatchReplay } from '../../types/tournament';
import { ReplayPlayerModal } from './ReplayPlayerModal';

interface ReplaysViewProps {
  replays: MatchReplay[];
  lang?: Lang;
}

export function ReplaysView({ replays = [], lang = 'bn' }: ReplaysViewProps) {
  const [search, setSearch] = useState('');
  const [selectedReplay, setSelectedReplay] = useState<MatchReplay | null>(null);

  const filtered = replays.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.tournamentTitle.toLowerCase().includes(q) ||
      r.player1Username.toLowerCase().includes(q) ||
      r.player2Username.toLowerCase().includes(q) ||
      r.roundLabel.toLowerCase().includes(q)
    );
  });

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}m ${s}s`;
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header and Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#111827]">
            {lang === 'bn' ? 'ম্যাচ রিপ্লে সেন্টার' : 'Match Replay Center'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'সম্পন্ন হওয়া টুর্নামেন্ট ম্যাচের ফুল ভিডিও রেকর্ডিং ও ব্রডকাস্ট রিপ্লে দেখুন।'
              : 'Watch full recorded match broadcasts and championship replays.'}
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'প্লেয়ার বা টুর্নামেন্ট খুঁজুন...' : 'Search replays...'}
            className="w-full min-h-[36px] pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#15965B]"
          />
        </div>
      </div>

      {/* Replay Grid */}
      {filtered.length === 0 ? (
        <div className="card-elevated p-10 text-center space-y-3 bg-white rounded-2xl border border-slate-200">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Video className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-slate-700">
            {lang === 'bn' ? 'কোনো রিপ্লে পাওয়া যায়নি' : 'No Match Replays Available'}
          </p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {lang === 'bn'
              ? 'লাইভ ম্যাচ সম্প্রচার শেষ হলে ভিডিও স্বয়ংক্রিয়ভাবে এখানে রিপ্লে হিসেবে সংরক্ষিত হবে।'
              : 'When live matches conclude, their recordings will appear here automatically.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((r) => (
            <article
              key={r.id}
              onClick={() => setSelectedReplay(r)}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow cursor-pointer flex flex-col group"
            >
              {/* Thumbnail / Video Banner */}
              <div className="relative aspect-video bg-slate-950 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent z-10" />
                <div className="w-12 h-12 rounded-full bg-[#15965B]/90 text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform z-20">
                  <Play className="w-5 h-5 translate-x-0.5 fill-white" />
                </div>
                <div className="absolute bottom-2 left-3 right-3 z-20 flex items-center justify-between text-[11px] text-white/90">
                  <span className="font-semibold truncate">{r.roundLabel}</span>
                  <span className="bg-black/60 px-2 py-0.5 rounded font-mono-nums font-bold flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatDuration(r.durationSeconds)}
                  </span>
                </div>
              </div>

              {/* Match Details */}
              <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[10.5px] text-[#087443] font-bold uppercase truncate">
                    <Trophy className="w-3 h-3 text-amber-500 shrink-0" />
                    <span className="truncate">{r.tournamentTitle}</span>
                  </div>

                  <h3 className="font-display font-extrabold text-sm text-[#111827] mt-1 line-clamp-1">
                    {r.player1Username} VS {r.player2Username}
                  </h3>

                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1">
                    <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>{formatDateTime(r.recordedAt, lang)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-xs font-mono-nums font-bold text-slate-700">
                    {lang === 'bn' ? 'ফাইনাল স্কোর' : 'Score'}: {r.finalScore.player1Points} - {r.finalScore.player2Points}
                  </span>
                  <span className="text-xs font-bold text-[#15965B] flex items-center gap-1 group-hover:underline">
                    <span>{lang === 'bn' ? 'রিপ্লে দেখুন' : 'Watch Replay'}</span>
                    <Play className="w-3 h-3 fill-[#15965B]" />
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Replay Player Modal */}
      <ReplayPlayerModal
        replay={selectedReplay}
        lang={lang}
        onClose={() => setSelectedReplay(null)}
      />
    </div>
  );
}
