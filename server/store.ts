import crypto from 'node:crypto';
import fs from 'node:fs';
import { DATA_DIR, DB_FILE } from './paths.ts';
import type {
  AdminSettings,
  AppNotification,
  LotteryDraw,
  LotteryPair,
  MatchRecord,
  MatchResultLog,
  Tournament,
  TournamentRegistration,
  PaymentRecord,
  UserProfile,
  WinnerRecord,
  WhatsAppGroupInfo,
  WhatsAppMessageLog,
  WhatsAppToggleKey,
  LiveStreamSession,
  MatchReplay,
  LiveChatMessage,
} from '../src/types/tournament.ts';

interface StoredUser extends UserProfile {
  passwordHash: string;
}

export interface ServerWhatsAppConfig {
  botConnected: boolean;
  connectionMode: 'external_api' | 'relay_sandbox';
  pairingStatus?: 'idle' | 'awaiting_code' | 'linked';
  pairingCode?: string;
  pairingPhoneNumber?: string;
  pairingExpiresAt?: string;
  linkedDeviceName?: string;
  linkedAt?: string;
  botName: string;
  botPhoneNumber: string;
  adminAlertPhone?: string;
  botApiUrl: string;
  /** Stored strictly on server; NEVER returned to frontend */
  botApiKey: string;
  selectedGroupId: string;
  selectedGroupName: string;
  groupAuthorized: boolean;
  canSendToGroup: boolean;
  notificationsEnabled: boolean;
  simulateSendFailure: boolean;
  events: Record<WhatsAppToggleKey, boolean>;
  templates: Record<WhatsAppToggleKey, string>;
  availableGroups: WhatsAppGroupInfo[];
  lastHeartbeatAt?: string;
  lastDisconnectReason?: string;
  lastError?: string;
}

export const DEFAULT_WHATSAPP_TEMPLATES: Record<WhatsAppToggleKey, string> = {
  tournamentCreated:
    '🏆 *নতুন টুর্নামেন্ট শুরু — T ARENA*\n\n📌 *{{tournamentName}}*\n💰 এন্ট্রি ফি: {{entryFee}} টাকা\n🎁 পুরস্কার / প্রাইজ পুল: {{prizePool}}\n👥 সর্বোচ্চ খেলোয়াড়: {{maxCapacity}} জন\n📅 শুরুর সময়: {{startTime}}\n\n👉 এখনই T ARENA-তে জয়েন করুন!\n{{liveLink}}',
  playerApproved:
    '✅ *খেলোয়াড় নিশ্চিত হয়েছে — T ARENA*\n\n👤 খেলোয়াড়: {{playerMention}} (*{{playerName}}*)\n🆔 ক্যারম পুল আইডি: `{{playerId}}`\n🏆 টুর্নামেন্ট: *{{tournamentName}}*\n📊 নিশ্চিত খেলোয়াড়: *{{registeredCount}}*',
  paymentPendingAdminDm:
    '💳 *নতুন পেমেন্ট ও রেজিস্ট্রেশন রিকোয়েস্ট — T ARENA*\n\n🏆 টুর্নামেন্ট: *{{tournamentName}}*\n👤 খেলোয়াড়: *{{playerName}}*\n🆔 ক্যারম পুল আইডি: `{{playerId}}`\n📞 যোগাযোগ নম্বর: {{contactNumber}}\n💰 মাধ্যম ও ফি: *{{method}}* · {{amount}} টাকা\n📱 প্রেরকের নম্বর: {{senderNumber}}\n🧾 ট্রানজেকশন আইডি: `{{transactionId}}`\n📝 নোট: {{proofNote}}\n\n👉 অনুগ্রহ করে অ্যাডমিন প্যানেলে গিয়ে যাচাই করে *Accept / Approve* করুন:\n{{adminLink}}',
  lotteryPublished:
    '🎲 *অফিশিয়াল লটারি ম্যাচ তালিকা — T ARENA*\n\n🏆 *{{tournamentName}}* ({{roundLabel}})\n\n{{matchList}}\n\n⏰ নির্ধারিত ম্যাচের ১০ মিনিট আগে প্রস্তুত থাকুন!',
  matchLiveUpdates:
    '🔴 *লাইভ ম্যাচ আপডেট — T ARENA*\n\n🏆 *{{tournamentName}}* ({{roundLabel}})\n⚔️ {{matchTitle}}\n📌 অবস্থা: *{{matchStatus}}*\n🔗 লাইভ ম্যাচ লিংক: {{liveLink}}',
  winnerLoserList:
    '📢 *ম্যাচের ফলাফল যাচাইকৃত — T ARENA*\n\n🏆 *{{tournamentName}}* ({{roundLabel}})\n📊 স্কোর: {{scoreLine}}\n\n*বিজয়ী তালিকা 🏆*\n{{winnerList}}\n\n*বাদ পড়া তালিকা ❌*\n{{eliminatedList}}',
  championAnnouncement:
    '👑 *টুর্নামেন্ট চ্যাম্পিয়ন ঘোষণা — T ARENA*\n\n🏆 টুর্নামেন্ট: *{{tournamentName}}*\n🥇 চ্যাম্পিয়ন: {{championMention}} (*{{championName}}* · `{{championId}}`)\n💰 চ্যাম্পিয়ন পুরস্কার: *{{championPrize}}*\n🥈 রানার-আপ: {{runnerUpMention}} (*{{runnerUpName}}* · {{runnerUpPrize}})\n\nT ARENA ইস্পোর্টসের পক্ষ থেকে প্রাণঢালা অভিনন্দন! 🎉',
};

export function createDefaultWhatsAppConfig(_nowIso = new Date().toISOString()): ServerWhatsAppConfig {
  return {
    botConnected: false,
    connectionMode: 'relay_sandbox',
    pairingStatus: 'idle',
    botName: 'T ARENA Official Bot',
    botPhoneNumber: '+8801700000000',
    adminAlertPhone: '',
    botApiUrl: '',
    botApiKey: '',
    selectedGroupId: '',
    selectedGroupName: '',
    groupAuthorized: false,
    canSendToGroup: false,
    notificationsEnabled: true,
    simulateSendFailure: false,
    events: {
      tournamentCreated: true,
      playerApproved: true,
      paymentPendingAdminDm: true,
      lotteryPublished: true,
      matchLiveUpdates: true,
      winnerLoserList: true,
      championAnnouncement: true,
    },
    templates: { ...DEFAULT_WHATSAPP_TEMPLATES },
    availableGroups: [],
  };
}

export interface DatabaseState {
  adminCredentialHash: string | null;
  users: StoredUser[];
  tournaments: Tournament[];
  registrations: TournamentRegistration[];
  payments: PaymentRecord[];
  lotteryDraws: LotteryDraw[];
  matches: MatchRecord[];
  matchResults: MatchResultLog[];
  winners: WinnerRecord[];
  notifications: AppNotification[];
  settings: AdminSettings;
  whatsappConfig: ServerWhatsAppConfig;
  whatsappMessages: WhatsAppMessageLog[];
  liveStreams: LiveStreamSession[];
  matchReplays: MatchReplay[];
  liveChatMessages: LiveChatMessage[];
}

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(secret, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function computeRoundLabel(participantCount: number, roundNumber: number): string {
  if (participantCount <= 2) return 'Grand Final';
  if (participantCount <= 4) return 'Semifinal';
  if (participantCount <= 8 && roundNumber > 1) return 'Quarterfinal';
  return `Round ${roundNumber}`;
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _ignored, ...profile } = user;
  return profile;
}

function createSeedState(): DatabaseState {
  return {
    adminCredentialHash: hashSecret('12345678'),
    users: [],
    tournaments: [],
    registrations: [],
    payments: [],
    lotteryDraws: [],
    matches: [],
    matchResults: [],
    winners: [],
    notifications: [],
    settings: {
      bkashNumber: '+8801995326550',
      nagadNumber: '+8801806375860',
      defaultPaymentInstructions: 'বিকাশ সেন্ড মানি অথবা নগদ করুন এবং ট্রানজেকশন আইডি দিন।',
      currencySymbol: 'BDT',
      tournamentRulesNote: 'সততা বজায় রাখুন | খেলা উপভোগ করুন',
      publicAppUrl: '',
      adminPanelUrl: '',
      adminWhatsappNumber: '',
    },
    whatsappConfig: createDefaultWhatsAppConfig(),
    whatsappMessages: [],
    liveStreams: [],
    matchReplays: [],
    liveChatMessages: [],
  };
}

class CarromStore {
  private state: DatabaseState;

  constructor() {
    this.state = this.load();
  }

  private load(): DatabaseState {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<DatabaseState>;
        if (parsed && Array.isArray(parsed.tournaments) && Array.isArray(parsed.users)) {
          if (!parsed.whatsappConfig) {
            parsed.whatsappConfig = createDefaultWhatsAppConfig();
          } else {
            const tpl = parsed.whatsappConfig.templates;
            if (!tpl || tpl.tournamentCreated?.includes('NEW TOURNAMENT LIVE — CARROM X')) {
              parsed.whatsappConfig.templates = { ...DEFAULT_WHATSAPP_TEMPLATES };
            } else {
              if (tpl.tournamentCreated?.includes('🎁 প্রাইজ পুল: {{prizePool}} টাকা')) {
                tpl.tournamentCreated = DEFAULT_WHATSAPP_TEMPLATES.tournamentCreated;
              }
              if (tpl.championAnnouncement?.includes('💰 চ্যাম্পিয়ন পুরস্কার: *{{championPrize}} টাকা*')) {
                tpl.championAnnouncement = DEFAULT_WHATSAPP_TEMPLATES.championAnnouncement;
              }
              if (tpl.lotteryPublished?.includes('OFFICIAL LOTTERY MATCH LIST — CARROM X')) {
                parsed.whatsappConfig.templates = {
                  ...DEFAULT_WHATSAPP_TEMPLATES,
                  ...tpl,
                  playerApproved: tpl.playerApproved?.includes('PLAYER CONFIRMED — CARROM X')
                    ? DEFAULT_WHATSAPP_TEMPLATES.playerApproved
                    : tpl.playerApproved,
                  lotteryPublished: DEFAULT_WHATSAPP_TEMPLATES.lotteryPublished,
                  matchLiveUpdates: tpl.matchLiveUpdates?.includes('LIVE MATCH UPDATE — CARROM X')
                    ? DEFAULT_WHATSAPP_TEMPLATES.matchLiveUpdates
                    : tpl.matchLiveUpdates,
                  winnerLoserList: tpl.winnerLoserList?.includes('MATCH RESULT VERIFIED — CARROM X')
                    ? DEFAULT_WHATSAPP_TEMPLATES.winnerLoserList
                    : tpl.winnerLoserList,
                };
              }
            }
            if (!parsed.whatsappConfig.events) {
              parsed.whatsappConfig.events = createDefaultWhatsAppConfig().events;
            } else if (typeof parsed.whatsappConfig.events.paymentPendingAdminDm !== 'boolean') {
              parsed.whatsappConfig.events.paymentPendingAdminDm = true;
            }
            if (
              parsed.whatsappConfig.templates &&
              !parsed.whatsappConfig.templates.paymentPendingAdminDm
            ) {
              parsed.whatsappConfig.templates.paymentPendingAdminDm =
                DEFAULT_WHATSAPP_TEMPLATES.paymentPendingAdminDm;
            }
            if (typeof parsed.whatsappConfig.adminAlertPhone !== 'string') {
              parsed.whatsappConfig.adminAlertPhone = parsed.settings?.adminWhatsappNumber || '';
            }
          }
          if (!Array.isArray(parsed.whatsappMessages)) {
            parsed.whatsappMessages = [];
          }
          if (!Array.isArray(parsed.liveStreams)) {
            parsed.liveStreams = [];
          }
          if (!Array.isArray(parsed.matchReplays)) {
            parsed.matchReplays = [];
          }
          if (!Array.isArray(parsed.liveChatMessages)) {
            parsed.liveChatMessages = [];
          }
          return parsed as DatabaseState;
        }
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
    const seed = createSeedState();
    this.saveState(seed);
    return seed;
  }

  private saveState(nextState: DatabaseState) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(nextState, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  public getState(): DatabaseState {
    return this.state;
  }

  public persist() {
    this.saveState(this.state);
  }

  public replaceState(nextState: Partial<DatabaseState>) {
    const seed = createSeedState();
    const mergedWa = {
      ...createDefaultWhatsAppConfig(),
      ...(nextState.whatsappConfig || {}),
      events: {
        ...createDefaultWhatsAppConfig().events,
        ...(nextState.whatsappConfig?.events || {}),
      },
      templates: {
        ...DEFAULT_WHATSAPP_TEMPLATES,
        ...(nextState.whatsappConfig?.templates || {}),
      },
      availableGroups: Array.isArray(nextState.whatsappConfig?.availableGroups)
        ? nextState.whatsappConfig.availableGroups
        : [],
    };
    this.state = {
      adminCredentialHash:
        nextState.adminCredentialHash !== undefined
          ? nextState.adminCredentialHash
          : this.state.adminCredentialHash,
      users: Array.isArray(nextState.users) ? nextState.users : seed.users,
      tournaments: Array.isArray(nextState.tournaments) ? nextState.tournaments : seed.tournaments,
      registrations: Array.isArray(nextState.registrations)
        ? nextState.registrations
        : seed.registrations,
      payments: Array.isArray(nextState.payments) ? nextState.payments : seed.payments,
      lotteryDraws: Array.isArray(nextState.lotteryDraws)
        ? nextState.lotteryDraws
        : seed.lotteryDraws,
      matches: Array.isArray(nextState.matches) ? nextState.matches : seed.matches,
      matchResults: Array.isArray(nextState.matchResults)
        ? nextState.matchResults
        : seed.matchResults,
      winners: Array.isArray(nextState.winners) ? nextState.winners : seed.winners,
      notifications: Array.isArray(nextState.notifications)
        ? nextState.notifications
        : seed.notifications,
      settings: {
        ...seed.settings,
        ...(nextState.settings || {}),
      },
      whatsappConfig: mergedWa,
      whatsappMessages: Array.isArray(nextState.whatsappMessages)
        ? nextState.whatsappMessages
        : [],
      liveStreams: Array.isArray(nextState.liveStreams) ? nextState.liveStreams : [],
      matchReplays: Array.isArray(nextState.matchReplays) ? nextState.matchReplays : [],
      liveChatMessages: Array.isArray(nextState.liveChatMessages) ? nextState.liveChatMessages : [],
    };
    this.saveState(this.state);
  }

  /**
   * Cryptographically secure server-side Fisher-Yates shuffle using crypto.randomInt.
   * Ensures zero duplicate players and zero browser-side predictability.
   */
  public generateServerLottery(
    tournamentId: string,
    allowIncompleteOrByes: boolean
  ): { draw?: LotteryDraw; error?: string; code?: number } {
    const tournament = this.state.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) return { error: 'Tournament not found', code: 404 };

    // Prevent drawing if an unpublished or active incomplete round already exists
    const roundNumber = tournament.currentRound || 1;
    const existingRoundMatches = this.state.matches.filter(
      (m) => m.tournamentId === tournamentId && m.roundNumber === roundNumber
    );
    if (existingRoundMatches.length > 0) {
      const unfinished = existingRoundMatches.some((m) => m.status !== 'Completed');
      if (unfinished) {
        return {
          error: `Round ${roundNumber} still has unconfirmed matches. Verify all match results before starting the next lottery.`,
          code: 409,
        };
      }
      return {
        error: `Round ${roundNumber} matches already exist. Advance round or verify remaining matches.`,
        code: 409,
      };
    }

    // Eligible players: Confirmed status ONLY (never Pending, Rejected, or Eliminated)
    const eligible = this.state.registrations.filter(
      (r) => r.tournamentId === tournamentId && r.status === 'Confirmed'
    );

    if (eligible.length < 2) {
      return {
        error: `At least 2 confirmed players are required for a lottery draw (currently ${eligible.length}).`,
        code: 400,
      };
    }

    if (roundNumber === 1 && eligible.length < tournament.maxCapacity && !allowIncompleteOrByes) {
      return {
        error: `Tournament capacity is ${tournament.maxCapacity}, but only ${eligible.length} players are approved. Fill capacity or confirm a Bye/Partial draw.`,
        code: 409,
      };
    }

    // Deduplicate by registration ID & Carrom Player ID
    const seenIds = new Set<string>();
    const uniqueEligible = eligible.filter((r) => {
      if (seenIds.has(r.id) || seenIds.has(r.carromPlayerId)) return false;
      seenIds.add(r.id);
      seenIds.add(r.carromPlayerId);
      return true;
    });

    // Server-side CSPRNG Fisher-Yates shuffle
    const shuffled = [...uniqueEligible];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      const temp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = temp;
    }

    const pairs: LotteryPair[] = [];
    let matchCounter = 1;
    for (let i = 0; i < shuffled.length; i += 2) {
      const p1 = shuffled[i];
      const p2 = shuffled[i + 1] ?? null;
      pairs.push({
        matchNumber: matchCounter++,
        player1RegistrationId: p1.id,
        player1Username: p1.carromUsername,
        player1CarromId: p1.carromPlayerId,
        player2RegistrationId: p2 ? p2.id : null,
        player2Username: p2 ? p2.carromUsername : null,
        player2CarromId: p2 ? p2.carromPlayerId : null,
        isBye: !p2,
      });
    }

    const roundLabel = computeRoundLabel(shuffled.length, roundNumber);
    const seedMaterial = `${tournamentId}:${roundNumber}:${Date.now()}:${crypto.randomBytes(16).toString('hex')}`;
    const drawSeedHash = crypto.createHash('sha256').update(seedMaterial).digest('hex').slice(0, 16);

    // Replace any unpublished draft draw for the same round
    this.state.lotteryDraws = this.state.lotteryDraws.filter(
      (d) => !(d.tournamentId === tournamentId && d.roundNumber === roundNumber && !d.published)
    );

    const draw: LotteryDraw = {
      id: `draw-${crypto.randomUUID().slice(0, 8)}`,
      tournamentId,
      roundNumber,
      roundLabel,
      participantCount: shuffled.length,
      drawSeedHash,
      pairs,
      published: false,
      createdAt: new Date().toISOString(),
    };

    this.state.lotteryDraws.push(draw);
    this.persist();
    return { draw };
  }
}

export const store = new CarromStore();
