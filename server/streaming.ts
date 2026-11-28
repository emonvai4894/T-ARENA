import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { RECORDINGS_DIR } from './paths.ts';
import { store } from './store.ts';
import type {
  LiveCarromScore,
  LiveChatMessage,
  LiveStreamSession,
  MatchReplay,
} from '../src/types/tournament.ts';

interface ActiveStreamRoom {
  streamId: string;
  matchId: string;
  tournamentId: string;
  streamerWs: WebSocket | null;
  viewerSockets: Set<WebSocket>;
  recordingFilePath: string;
  recordingWriteStream: fs.WriteStream | null;
  initChunk: Buffer | null;
  recentChunks: Buffer[];
  startedAtMs: number;
  disconnectTimer?: NodeJS.Timeout;
}

const activeRooms = new Map<string, ActiveStreamRoom>();

function ensureRecordingsDir() {
  if (!fs.existsSync(RECORDINGS_DIR)) {
    fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
  }
}

export function createDefaultCarromScore(): LiveCarromScore {
  return {
    player1Points: 0,
    player2Points: 0,
    player1BoardsWon: 0,
    player2BoardsWon: 0,
    currentBoard: 1,
    bestOfBoards: 3,
    whitePucksRemaining: 9,
    blackPucksRemaining: 9,
    queenPocketed: false,
    queenCovered: false,
  };
}

export function startStreamSession(
  matchId: string,
  streamerPlayerId: string,
  streamerName: string,
  streamTitle?: string,
  videoMimeType?: string
): LiveStreamSession {
  ensureRecordingsDir();
  const state = store.getState();
  const match = state.matches.find((m) => m.id === matchId);
  const tournament = match ? state.tournaments.find((t) => t.id === match.tournamentId) : null;

  // Check if active session already exists for this match
  const existing = state.liveStreams.find((s) => s.matchId === matchId && s.status === 'live');
  if (existing) {
    if (videoMimeType) {
      existing.videoMimeType = videoMimeType;
      store.persist();
    }
    return existing;
  }

  const streamId = `stream-${matchId}-${Date.now().toString(36)}`;
  const streamKey = `live_${crypto.randomBytes(12).toString('hex')}`;
  const recordingFilePath = path.join(RECORDINGS_DIR, `${streamId}.webm`);

  const initialScore: LiveCarromScore = {
    ...createDefaultCarromScore(),
    player1Points: match?.player1Score || 0,
    player2Points: match?.player2Score || 0,
    player1BoardsWon: 0,
    player2BoardsWon: 0,
  };

  const session: LiveStreamSession = {
    id: streamId,
    matchId,
    tournamentId: match?.tournamentId || '',
    tournamentTitle: tournament?.title || match?.tournamentTitle || 'Carrom Pool Championship',
    streamerPlayerId,
    streamerName,
    streamKey,
    status: 'live',
    startedAt: new Date().toISOString(),
    viewerCount: 1,
    player1Username: match?.player1Username || 'Player 1',
    player1CarromId: match?.player1CarromId || 'P1',
    player2Username: match?.player2Username || 'Player 2',
    player2CarromId: match?.player2CarromId || 'P2',
    roundLabel: match?.roundLabel || 'Quarterfinal',
    matchNumber: match?.matchNumber || 1,
    score: initialScore,
    streamTitle: streamTitle || `${tournament?.title || 'T ARENA'} - ${match?.roundLabel || 'Live Match'}`,
    videoMimeType: videoMimeType || 'video/webm;codecs=vp8',
  };

  // Open recording file stream
  const recordingWriteStream = fs.createWriteStream(recordingFilePath, { flags: 'a' });

  const room: ActiveStreamRoom = {
    streamId,
    matchId,
    tournamentId: session.tournamentId,
    streamerWs: null,
    viewerSockets: new Set(),
    recordingFilePath,
    recordingWriteStream,
    initChunk: null,
    recentChunks: [],
    startedAtMs: Date.now(),
  };

  activeRooms.set(streamId, room);
  state.liveStreams.unshift(session);

  // Update match status to in progress
  if (match && match.status !== 'Completed') {
    match.status = 'In Progress';
    match.updatedAt = new Date().toISOString();
  }

  store.persist();
  return session;
}

export async function stopStreamSession(streamId: string): Promise<MatchReplay | null> {
  const state = store.getState();
  const session = state.liveStreams.find((s) => s.id === streamId);
  const room = activeRooms.get(streamId);

  if (!session) return null;

  session.status = 'ended';
  session.endedAt = new Date().toISOString();

  let replay: MatchReplay | null = null;
  const startedTime = new Date(session.startedAt).getTime();
  const durationSeconds = Math.max(10, Math.round((Date.now() - startedTime) / 1000));

  if (room) {
    if (room.disconnectTimer) {
      clearTimeout(room.disconnectTimer);
    }

    if (room.recordingWriteStream) {
      room.recordingWriteStream.end();
    }

    // Check recording file size
    let fileSizeBytes = 0;
    try {
      if (fs.existsSync(room.recordingFilePath)) {
        fileSizeBytes = fs.statSync(room.recordingFilePath).size;
      }
    } catch {
      // Ignore stat error
    }

    // Generate Replay record
    const replayId = `replay-${session.matchId}-${Date.now().toString(36)}`;
    session.replayId = replayId;

    replay = {
      id: replayId,
      matchId: session.matchId,
      tournamentId: session.tournamentId,
      tournamentTitle: session.tournamentTitle,
      player1Username: session.player1Username,
      player1CarromId: session.player1CarromId,
      player2Username: session.player2Username,
      player2CarromId: session.player2CarromId,
      roundLabel: session.roundLabel,
      matchNumber: session.matchNumber,
      finalScore: {
        player1Points: session.score.player1Points,
        player2Points: session.score.player2Points,
        player1BoardsWon: session.score.player1BoardsWon,
        player2BoardsWon: session.score.player2BoardsWon,
      },
      winnerUsername:
        session.score.player1BoardsWon > session.score.player2BoardsWon
          ? session.player1Username
          : session.score.player2BoardsWon > session.score.player1BoardsWon
            ? session.player2Username
            : undefined,
      videoUrl: `/api/replays/${replayId}/video`,
      durationSeconds,
      fileSizeBytes,
      recordedAt: session.startedAt,
      createdAt: new Date().toISOString(),
    };

    state.matchReplays.unshift(replay);

    // Broadcast stream ended to viewers
    broadcastToRoom(room, {
      type: 'stream:ended',
      streamId,
      replayId,
      message: 'The live broadcast has ended. Replay is now available in the Replay Center.',
    });

    activeRooms.delete(streamId);
  }

  store.persist();
  return replay;
}

export function updateLiveStreamScore(
  streamId: string,
  updatedScore: Partial<LiveCarromScore>
): LiveCarromScore | null {
  const state = store.getState();
  const session = state.liveStreams.find((s) => s.id === streamId);
  if (!session) return null;

  session.score = {
    ...session.score,
    ...updatedScore,
  };

  // Sync with underlying match record if available
  const match = state.matches.find((m) => m.id === session.matchId);
  if (match) {
    match.player1Score = session.score.player1Points;
    match.player2Score = session.score.player2Points;
    match.updatedAt = new Date().toISOString();
  }

  const room = activeRooms.get(streamId);
  if (room) {
    broadcastToRoom(room, {
      type: 'score:updated',
      streamId,
      score: session.score,
    });
  }

  store.persist();
  return session.score;
}

function broadcastToRoom(room: ActiveStreamRoom, data: unknown, exclude?: WebSocket) {
  const payload = typeof data === 'string' ? data : JSON.stringify(data);
  for (const client of room.viewerSockets) {
    if (client !== exclude && client.readyState === WebSocket.OPEN) {
      try {
        client.send(payload);
      } catch {
        // Socket error, will be cleaned up on close
      }
    }
  }
}

export function setupLiveStreamingServer(httpServer: http.Server) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
    if (url.pathname === '/ws/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    let currentRole: 'streamer' | 'viewer' | 'admin' = 'viewer';
    let currentStreamId = '';
    let currentUserName = 'Viewer';

    const url = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
    const queryStreamId = url.searchParams.get('streamId') || '';
    const queryRole = url.searchParams.get('role') || 'viewer';
    const queryStreamKey = url.searchParams.get('streamKey') || '';
    const queryUserName = url.searchParams.get('username') || '';

    if (queryStreamId) {
      currentStreamId = queryStreamId;
    }
    if (queryUserName) {
      currentUserName = queryUserName;
    }

    // Auto-join room if streamId provided in URL query
    if (currentStreamId && activeRooms.has(currentStreamId)) {
      const room = activeRooms.get(currentStreamId)!;
      if (queryRole === 'streamer') {
        const state = store.getState();
        const session = state.liveStreams.find((s) => s.id === currentStreamId);
        if (session && (!queryStreamKey || session.streamKey === queryStreamKey)) {
          currentRole = 'streamer';
          room.streamerWs = ws;
          if (room.disconnectTimer) {
            clearTimeout(room.disconnectTimer);
            room.disconnectTimer = undefined;
          }
          ws.send(JSON.stringify({ type: 'streamer:connected', streamId: currentStreamId }));
        } else {
          currentRole = 'viewer';
          room.viewerSockets.add(ws);
        }
      } else {
        currentRole = 'viewer';
        room.viewerSockets.add(ws);
        sessionViewerJoined(room, ws);
      }
    }

    ws.on('message', async (data: Buffer | string, isBinary: boolean) => {
      // Handle Binary Video Chunks from Streamer
      if (isBinary) {
        if (!currentStreamId) return;
        const room = activeRooms.get(currentStreamId);
        if (!room) return;

        const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data as string);

        // Store header init chunk (very first WebM header contains track info)
        if (!room.initChunk || room.initChunk.length === 0) {
          room.initChunk = buffer;
        }

        // Write to recording file
        if (room.recordingWriteStream) {
          room.recordingWriteStream.write(buffer);
        }

        // Keep last 6 chunks in buffer for fast viewer startup
        room.recentChunks.push(buffer);
        if (room.recentChunks.length > 6) {
          room.recentChunks.shift();
        }

        // Relay video chunk directly to all viewers in room
        for (const viewer of room.viewerSockets) {
          if (viewer.readyState === WebSocket.OPEN) {
            try {
              viewer.send(buffer, { binary: true });
            } catch {
              // Ignore drop
            }
          }
        }
        return;
      }

      // Handle JSON text protocol messages
      try {
        const text = data.toString();
        const msg = JSON.parse(text);

        switch (msg.type) {
          case 'stream:join': {
            const { streamId, username, role } = msg;
            currentStreamId = streamId;
            currentUserName = username || 'Viewer';
            const room = activeRooms.get(streamId);
            if (!room) {
              ws.send(JSON.stringify({ type: 'error', message: 'Stream room not found or has ended' }));
              return;
            }

            if (role === 'streamer') {
              currentRole = 'streamer';
              room.streamerWs = ws;
              if (room.disconnectTimer) {
                clearTimeout(room.disconnectTimer);
                room.disconnectTimer = undefined;
              }
              ws.send(JSON.stringify({ type: 'streamer:connected', streamId }));
            } else {
              currentRole = 'viewer';
              room.viewerSockets.add(ws);
              sessionViewerJoined(room, ws);
            }
            break;
          }

          case 'stream:chunk_base64': {
            // Alternative base64 chunk delivery for browsers that send JSON payloads
            if (!currentStreamId) return;
            const room = activeRooms.get(currentStreamId);
            if (!room) return;

            const buffer = Buffer.from(msg.chunk, 'base64');
            if (!room.initChunk) {
              room.initChunk = buffer;
            }
            if (room.recordingWriteStream) {
              room.recordingWriteStream.write(buffer);
            }
            room.recentChunks.push(buffer);
            if (room.recentChunks.length > 6) {
              room.recentChunks.shift();
            }

            // Relay chunk to viewers
            for (const viewer of room.viewerSockets) {
              if (viewer.readyState === WebSocket.OPEN) {
                try {
                  viewer.send(buffer, { binary: true });
                } catch {
                  // Ignore
                }
              }
            }
            break;
          }

          case 'score:update': {
            // Live score update from Streamer, Referee, or Admin!
            if (!currentStreamId) return;
            const updated = updateLiveStreamScore(currentStreamId, msg.score);
            if (updated) {
              ws.send(JSON.stringify({ type: 'score:ack', score: updated }));
            }
            break;
          }

          case 'chat:send': {
            if (!currentStreamId) return;
            const room = activeRooms.get(currentStreamId);
            if (!room) return;

            const chatMsg: LiveChatMessage = {
              id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              streamId: currentStreamId,
              senderName: (msg.senderName || currentUserName || 'Viewer').trim().slice(0, 30),
              senderRole: msg.senderRole === 'admin' ? 'admin' : msg.senderRole === 'player' ? 'player' : 'viewer',
              message: (msg.message || '').trim().slice(0, 200),
              timestamp: new Date().toISOString(),
            };

            if (chatMsg.message) {
              const state = store.getState();
              state.liveChatMessages.push(chatMsg);
              if (state.liveChatMessages.length > 500) {
                state.liveChatMessages = state.liveChatMessages.slice(-300);
              }
              broadcastToRoom(room, {
                type: 'chat:message',
                message: chatMsg,
              });
            }
            break;
          }

          case 'stream:end': {
            if (!currentStreamId) return;
            await stopStreamSession(currentStreamId);
            break;
          }

          case 'ping': {
            ws.send(JSON.stringify({ type: 'pong', time: Date.now() }));
            break;
          }

          // WebRTC Signaling Relay for low-latency peer streaming if enabled
          case 'webrtc:offer':
          case 'webrtc:answer':
          case 'webrtc:candidate': {
            if (!currentStreamId) return;
            const room = activeRooms.get(currentStreamId);
            if (!room) return;
            broadcastToRoom(room, msg, ws);
            break;
          }
        }
      } catch (err) {
        console.warn('Live WebSocket message parse error:', err);
      }
    });

    ws.on('close', () => {
      if (currentStreamId && activeRooms.has(currentStreamId)) {
        const room = activeRooms.get(currentStreamId)!;

        if (currentRole === 'streamer') {
          room.streamerWs = null;
          // Grace period for streamer reconnection (e.g. mobile app switched briefly)
          room.disconnectTimer = setTimeout(async () => {
            if (!room.streamerWs) {
              console.log(`Streamer disconnected timeout for ${currentStreamId}, finalizing recording.`);
              await stopStreamSession(currentStreamId);
            }
          }, 45000); // 45 seconds grace period
        } else {
          room.viewerSockets.delete(ws);
          updateViewerCount(room);
        }
      }
    });
  });
}

function sessionViewerJoined(room: ActiveStreamRoom, ws: WebSocket) {
  const state = store.getState();
  const session = state.liveStreams.find((s) => s.id === room.streamId);

  // Send initial session data & recent chat messages
  const recentChat = state.liveChatMessages
    .filter((m) => m.streamId === room.streamId)
    .slice(-30);

  ws.send(
    JSON.stringify({
      type: 'stream:init',
      stream: session,
      chat: recentChat,
      hasMedia: Boolean(room.initChunk),
    })
  );

  // If initial media segment exists, send it immediately to bootstrap MediaSource player
  if (room.initChunk && room.initChunk.length > 0) {
    try {
      ws.send(room.initChunk, { binary: true });
      // Also send recent chunks so viewer catches up to real-time live feed
      for (const chunk of room.recentChunks) {
        ws.send(chunk, { binary: true });
      }
    } catch {
      // Ignore
    }
  }

  updateViewerCount(room);
}

function updateViewerCount(room: ActiveStreamRoom) {
  const count = Math.max(1, room.viewerSockets.size + (room.streamerWs ? 1 : 0));
  const state = store.getState();
  const session = state.liveStreams.find((s) => s.id === room.streamId);
  if (session) {
    session.viewerCount = count;
  }
  broadcastToRoom(room, {
    type: 'viewer:count',
    streamId: room.streamId,
    viewerCount: count,
  });
}
