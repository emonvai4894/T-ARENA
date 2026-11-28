import { Crown, Eye, Radio, Trophy, Users } from 'lucide-react';
import type { LiveCarromScore, LiveStreamSession } from '../../types/tournament';
import { formatNum, type Lang } from '../../lib/i18n';

interface TarenaBroadcastOverlayProps {
  session: LiveStreamSession;
  currentScore?: LiveCarromScore;
  viewerCount?: number;
  lang?: Lang;
  compact?: boolean;
}

export function TarenaBroadcastOverlay({
  session,
  currentScore,
  viewerCount = 1,
  lang = 'bn',
  compact = false,
}: TarenaBroadcastOverlayProps) {
  const score = currentScore || session.score;

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4 z-20 font-sans select-none">
      {/* Top Header: Logo, On Air Badge, Tournament Info & Viewers */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: T ARENA Logo & LIVE ON AIR */}
        <div className="flex items-center gap-2 bg-slate-900/85 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 shadow-lg pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping inline-block" />
            <span className="text-[10px] font-black tracking-wider text-rose-400 uppercase">
              {lang === 'bn' ? 'লাইভ অন এয়ার' : 'LIVE ON AIR'}
            </span>
          </div>
          <span className="text-white/20">|</span>
          <div className="flex items-center gap-1">
            <div className="w-5 h-5 rounded-md bg-[#15965B] flex items-center justify-center text-white font-extrabold text-[10px]">
              T
            </div>
            <span className="text-xs font-black tracking-tight text-white">ARENA</span>
          </div>
        </div>

        {/* Right: Tournament & Viewer Counter */}
        <div className="flex items-center gap-1.5 bg-slate-900/85 backdrop-blur-md px-2.5 py-1.5 rounded-xl border border-white/10 shadow-lg pointer-events-auto">
          <div className="flex items-center gap-1 text-[11px] font-bold text-amber-400">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span className="truncate max-w-[120px] sm:max-w-[180px] text-white">
              {session.tournamentTitle}
            </span>
          </div>
          <span className="text-white/20">·</span>
          <div className="flex items-center gap-1 text-[11px] font-mono-nums font-bold text-emerald-400">
            <Eye className="w-3.5 h-3.5" />
            <span>{formatNum(viewerCount, lang)}</span>
          </div>
        </div>
      </div>

      {/* Bottom Center: Professional TV Esports Score Bug */}
      <div className="w-full flex justify-center pb-1">
        <div className="bg-slate-950/90 backdrop-blur-md border border-[#15965B]/40 rounded-2xl p-2 sm:p-2.5 shadow-2xl flex flex-col items-center gap-1.5 max-w-xl w-full pointer-events-auto">
          {/* Subheader: Round & Best of Boards */}
          <div className="w-full flex items-center justify-between px-2 text-[10px] text-slate-300 font-semibold border-b border-white/10 pb-1">
            <span className="text-amber-400 font-bold uppercase tracking-wider">
              {session.roundLabel} · {lang === 'bn' ? 'ম্যাচ' : 'Match'} #{session.matchNumber}
            </span>
            <span className="bg-[#15965B]/20 text-[#22B573] px-2 py-0.5 rounded-full font-mono-nums">
              {lang === 'bn' ? 'বোর্ড' : 'Board'} {formatNum(score.currentBoard, lang)}/
              {formatNum(score.bestOfBoards, lang)} ({lang === 'bn' ? 'বেস্ট অব ৩' : 'Best of 3'})
            </span>
          </div>

          {/* Main Score Bar */}
          <div className="w-full grid grid-cols-12 items-center gap-1 sm:gap-2">
            {/* Player 1 Card (Left) */}
            <div className="col-span-5 flex items-center justify-end gap-2 text-right min-w-0">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-white truncate leading-tight">
                  {session.player1Username}
                </p>
                <p className="text-[10px] text-slate-400 font-mono-nums truncate">
                  ID: {session.player1CarromId}
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-slate-800 border border-[#15965B]/50 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-inner">
                {session.player1Username.slice(0, 2).toUpperCase()}
              </div>
            </div>

            {/* Score Center Display */}
            <div className="col-span-2 flex flex-col items-center justify-center">
              <div className="bg-gradient-to-r from-[#15965B] to-[#087443] px-3 py-1 rounded-xl shadow-md border border-white/20 flex items-center gap-1 font-mono-nums">
                <span className="text-base sm:text-lg font-black text-white">
                  {formatNum(score.player1Points, lang)}
                </span>
                <span className="text-xs font-bold text-amber-300 px-0.5">:</span>
                <span className="text-base sm:text-lg font-black text-white">
                  {formatNum(score.player2Points, lang)}
                </span>
              </div>
              <div className="mt-0.5 text-[9.5px] font-bold text-slate-400 flex items-center gap-1 font-mono-nums">
                <span className="text-emerald-400">{score.player1BoardsWon}</span>
                <span>{lang === 'bn' ? 'বোর্ড জয়' : 'Won'}</span>
                <span className="text-emerald-400">{score.player2BoardsWon}</span>
              </div>
            </div>

            {/* Player 2 Card (Right) */}
            <div className="col-span-5 flex items-center justify-start gap-2 text-left min-w-0">
              <div className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-inner">
                {session.player2Username.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-white truncate leading-tight">
                  {session.player2Username}
                </p>
                <p className="text-[10px] text-slate-400 font-mono-nums truncate">
                  ID: {session.player2CarromId}
                </p>
              </div>
            </div>
          </div>

          {/* Carrom Table Status Indicators (Queen & Pucks) */}
          <div className="flex items-center justify-center gap-4 text-[10px] text-slate-300 pt-0.5 border-t border-white/5 w-full">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-400 inline-block shadow-xs" />
              <span>{lang === 'bn' ? 'সাদা' : 'White'}: {formatNum(score.whitePucksRemaining, lang)}</span>
            </span>

            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-900 border border-slate-600 inline-block shadow-xs" />
              <span>{lang === 'bn' ? 'কালো' : 'Black'}: {formatNum(score.blackPucksRemaining, lang)}</span>
            </span>

            <span className="flex items-center gap-1 font-semibold">
              <Crown className={`w-3 h-3 ${score.queenPocketed ? 'text-amber-400 fill-amber-400' : 'text-slate-500'}`} />
              <span className={score.queenPocketed ? 'text-amber-300 font-bold' : 'text-slate-400'}>
                {score.queenPocketed
                  ? lang === 'bn'
                    ? 'রেড পকেটেড'
                    : 'Queen Pocketed'
                  : lang === 'bn'
                    ? 'রেড বোর্ডে আছে'
                    : 'Queen on Board'}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
