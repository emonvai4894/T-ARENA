import { ArrowRight } from 'lucide-react';
import { hasDeviceJoinedTournament } from '../../lib/api';
import { translations, type Lang } from '../../lib/i18n';
import type {
  Tournament,
  TournamentRegistration,
  UserProfile,
  WinnerRecord,
} from '../../types/tournament';
import { BrandLogo } from '../ui/BrandLogo';
import { TournamentCard } from './TournamentCard';

interface HomeViewProps {
  currentUser: UserProfile | null;
  tournaments: Tournament[];
  winners: WinnerRecord[];
  myRegistrations: TournamentRegistration[];
  currencySymbol: string;
  lang: Lang;
  onNavigateTab: (tab: 'tournaments' | 'matches' | 'leaderboard') => void;
  onOpenTournament: (id: string, focusJoin?: boolean) => void;
  onOpenAuth: () => void;
}

export function HomeView({
  currentUser,
  tournaments,
  myRegistrations,
  currencySymbol,
  lang,
  onNavigateTab,
  onOpenTournament,
  onOpenAuth,
}: HomeViewProps) {
  const t = translations[lang];

  // Show all active and open tournaments in the list without any top duplicate
  const showcaseTournaments = tournaments
    .filter((trn) => trn.status === 'Live' || trn.status === 'Open' || trn.status === 'Paused')
    .sort((a, b) => {
      if (a.status === 'Live' && b.status !== 'Live') return -1;
      if (a.status !== 'Live' && b.status === 'Live') return 1;
      return 0;
    });

  const getJoinedStatus = (tournamentId: string) => {
    const reg = myRegistrations.find(
      (r) => r.tournamentId === tournamentId && r.status !== 'Rejected'
    );
    if (reg) return reg.status;
    if (hasDeviceJoinedTournament(tournamentId, myRegistrations)) return 'Pending';
    return undefined;
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* 1. Hero & Welcome Banner */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-xs">
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-bold tracking-wide uppercase text-[#087443]">
              {t.heroKicker}
            </p>
            {currentUser ? (
              <span className="text-[11px] font-medium text-slate-500 truncate">
                {t.welcomeUser} {currentUser.username}
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="text-[11px] font-bold text-[#15965B] hover:text-[#087443] whitespace-nowrap shrink-0"
              >
                {t.signIn}
              </button>
            )}
          </div>

          <h1 className="font-display text-xl sm:text-2xl lg:text-[1.85rem] font-extrabold text-[#111827] leading-tight tracking-tight mt-2.5">
            {t.heroTitle}
          </h1>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-2 max-w-2xl">
            {t.heroSubtitle}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('tournaments')}
              className="min-h-[42px] px-5 py-2 text-xs sm:text-sm font-bold text-white bg-[#15965B] hover:bg-[#087443] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
            >
              {t.heroPrimaryCta}
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('matches')}
              className="min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-[#087443] bg-[#E6F5ED] hover:bg-[#D5EFE1] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {t.myMatches}
            </button>
          </div>
        </div>
      </section>

      {/* 2. Active & Open Tournaments Grid (Zero duplication: 1 tournament shows 1 card) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111827]">
              {t.activeOpenTournaments}
            </h2>
          </div>
          {showcaseTournaments.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('tournaments')}
              className="text-xs font-bold text-[#15965B] hover:text-[#087443] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              {t.browseAll}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {showcaseTournaments.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {showcaseTournaments.map((trn) => (
              <TournamentCard
                key={trn.id}
                tournament={trn}
                currencySymbol={currencySymbol}
                alreadyJoinedStatus={getJoinedStatus(trn.id)}
                lang={lang}
                onViewDetails={(id) => onOpenTournament(id, false)}
                onJoinClick={(id) => onOpenTournament(id, true)}
              />
            ))}
          </div>
        ) : (
          <div className="card-elevated p-8 text-center text-xs text-slate-500">
            {t.noOpenUpcoming}
          </div>
        )}
      </section>

      {/* 3. Quiet Website Footer */}
      <footer className="border-t border-slate-200/80 pt-5 pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          <BrandLogo lang={lang} />
          <span aria-hidden="true">·</span>
          <span>{t.footerTagline}</span>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-medium">
          <button
            type="button"
            onClick={() => onNavigateTab('tournaments')}
            className="hover:text-[#15965B] transition-colors whitespace-nowrap"
          >
            {t.navTournaments}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('matches')}
            className="hover:text-[#15965B] transition-colors whitespace-nowrap"
          >
            {t.navMatches}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('leaderboard')}
            className="hover:text-[#15965B] transition-colors whitespace-nowrap"
          >
            {t.navLeaderboard}
          </button>
        </div>
      </footer>
    </div>
  );
}
