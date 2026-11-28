import { useState } from 'react';
import { Crown, Minus, Plus, RefreshCw, Trophy, Zap } from 'lucide-react';
import type { LiveCarromScore, LiveStreamSession } from '../../types/tournament';
import { formatNum, type Lang } from '../../lib/i18n';

interface CarromScoreControllerProps {
  session: LiveStreamSession;
  currentScore: LiveCarromScore;
  onUpdateScore: (newScore: Partial<LiveCarromScore>) => Promise<void>;
  lang?: Lang;
  isAdminOrReferee?: boolean;
}

export function CarromScoreController({
  session,
  currentScore,
  onUpdateScore,
  lang = 'bn',
  isAdminOrReferee = false,
}: CarromScoreControllerProps) {
  const [updating, setUpdating] = useState(false);

  const handleScoreChange = async (patch: Partial<LiveCarromScore>) => {
    if (updating) return;
    setUpdating(true);
    try {
      await onUpdateScore(patch);
    } finally {
      setUpdating(false);
    }
  };

  const handlePocketPuck = (player: 1 | 2, color: 'white' | 'black') => {
    if (player === 1) {
      const nextRemaining =
        color === 'white'
          ? Math.max(0, currentScore.whitePucksRemaining - 1)
          : currentScore.whitePucksRemaining;
      handleScoreChange({
        player1Points: currentScore.player1Points + 1,
        whitePucksRemaining: nextRemaining,
      });
    } else {
      const nextRemaining =
        color === 'black'
          ? Math.max(0, currentScore.blackPucksRemaining - 1)
          : currentScore.blackPucksRemaining;
      handleScoreChange({
        player2Points: currentScore.player2Points + 1,
        blackPucksRemaining: nextRemaining,
      });
    }
  };

  const handlePocketQueen = (player: 1 | 2) => {
    if (player === 1) {
      handleScoreChange({
        player1Points: currentScore.player1Points + 3,
        queenPocketed: true,
        queenCovered: true,
      });
    } else {
      handleScoreChange({
        player2Points: currentScore.player2Points + 3,
        queenPocketed: true,
        queenCovered: true,
      });
    }
  };

  const handleFoulPenalty = (player: 1 | 2) => {
    if (player === 1) {
      handleScoreChange({
        player1Points: Math.max(0, currentScore.player1Points - 1),
      });
    } else {
      handleScoreChange({
        player2Points: Math.max(0, currentScore.player2Points - 1),
      });
    }
  };

  const handleWinBoard = (player: 1 | 2) => {
    if (player === 1) {
      handleScoreChange({
        player1BoardsWon: currentScore.player1BoardsWon + 1,
        currentBoard: Math.min(currentScore.bestOfBoards, currentScore.currentBoard + 1),
        whitePucksRemaining: 9,
        blackPucksRemaining: 9,
        queenPocketed: false,
        queenCovered: false,
      });
    } else {
      handleScoreChange({
        player2BoardsWon: currentScore.player2BoardsWon + 1,
        currentBoard: Math.min(currentScore.bestOfBoards, currentScore.currentBoard + 1),
        whitePucksRemaining: 9,
        blackPucksRemaining: 9,
        queenPocketed: false,
        queenCovered: false,
      });
    }
  };

  const handleResetBoard = () => {
    handleScoreChange({
      player1Points: 0,
      player2Points: 0,
      whitePucksRemaining: 9,
      blackPucksRemaining: 9,
      queenPocketed: false,
      queenCovered: false,
    });
  };

  return (
    <div className="bg-slate-900 border border-white/10 rounded-2xl p-4 text-white shadow-xl space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-white flex items-center gap-1.5">
              <span>{lang === 'bn' ? 'লাইভ ক্যারম স্কোর কন্ট্রোলার' : 'Live Score Controller'}</span>
              {isAdminOrReferee && (
                <span className="text-[10px] bg-[#15965B] px-1.5 py-0.5 rounded text-white font-semibold">
                  {lang === 'bn' ? 'রেফারি মোড' : 'Referee Mode'}
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-400">
              {lang === 'bn'
                ? 'গুটি পকেট করার সাথে সাথে বোতাম চাপলে লাইভ ভিডিও ওভারলেতে সরাসরি পয়েন্ট চেঞ্জ হবে।'
                : 'Tap buttons when carrom men are pocketed to change score in real time on the live broadcast.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetBoard}
          className="text-xs text-slate-400 hover:text-white flex items-center gap-1 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 rounded-lg transition-colors shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{lang === 'bn' ? 'বোর্ড রিসেট' : 'Reset Board'}</span>
        </button>
      </div>

      {/* Two Player Control Columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Player 1 Box */}
        <div className="bg-slate-800/80 rounded-xl p-3 border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-emerald-400 truncate max-w-[140px]">
              1. {session.player1Username}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-xl font-black font-mono-nums text-white">
                {formatNum(currentScore.player1Points, lang)}
              </span>
              <span className="text-[10px] text-slate-400 font-medium">
                ({currentScore.player1BoardsWon} {lang === 'bn' ? 'বোর্ড জয়' : 'won'})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handlePocketPuck(1, 'white')}
              className="py-1.5 px-2 bg-white text-slate-900 hover:bg-slate-100 rounded-lg text-xs font-bold transition-transform active:scale-95 flex items-center justify-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? '+১ সাদা গুটি' : '+1 White'}</span>
            </button>

            <button
              type="button"
              onClick={() => handlePocketQueen(1)}
              className="py-1.5 px-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-lg text-xs font-bold transition-transform active:scale-95 flex items-center justify-center gap-1 shadow-sm"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? '+৩ রেড কুইন' : '+3 Queen'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleFoulPenalty(1)}
              className="py-1.5 px-2 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-lg text-xs font-semibold transition-transform active:scale-95 flex items-center justify-center gap-1"
            >
              <Minus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? '-১ ফাউল' : '-1 Foul'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleWinBoard(1)}
              className="py-1.5 px-2 bg-[#15965B] hover:bg-[#087443] text-white rounded-lg text-xs font-bold transition-transform active:scale-95 flex items-center justify-center gap-1 shadow-sm"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'বোর্ড জয়ী' : 'Win Board'}</span>
            </button>
          </div>
        </div>

        {/* Player 2 Box */}
        <div className="bg-slate-800/80 rounded-xl p-3 border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-amber-400 truncate max-w-[140px]">
              2. {session.player2Username}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-xl font-black font-mono-nums text-white">
                {formatNum(currentScore.player2Points, lang)}
              </span>
              <span className="text-[10px] text-slate-400 font-medium">
                ({currentScore.player2BoardsWon} {lang === 'bn' ? 'বোর্ড জয়' : 'won'})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handlePocketPuck(2, 'black')}
              className="py-1.5 px-2 bg-slate-950 text-white border border-slate-700 hover:bg-black rounded-lg text-xs font-bold transition-transform active:scale-95 flex items-center justify-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? '+১ কালো গুটি' : '+1 Black'}</span>
            </button>

            <button
              type="button"
              onClick={() => handlePocketQueen(2)}
              className="py-1.5 px-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-lg text-xs font-bold transition-transform active:scale-95 flex items-center justify-center gap-1 shadow-sm"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? '+৩ রেড কুইন' : '+3 Queen'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleFoulPenalty(2)}
              className="py-1.5 px-2 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-lg text-xs font-semibold transition-transform active:scale-95 flex items-center justify-center gap-1"
            >
              <Minus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? '-১ ফাউল' : '-1 Foul'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleWinBoard(2)}
              className="py-1.5 px-2 bg-[#15965B] hover:bg-[#087443] text-white rounded-lg text-xs font-bold transition-transform active:scale-95 flex items-center justify-center gap-1 shadow-sm"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'বোর্ড জয়ী' : 'Win Board'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
