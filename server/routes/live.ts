import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { RECORDINGS_DIR } from '../paths.ts';
import { store } from '../store.ts';
import {
  startStreamSession,
  stopStreamSession,
  updateLiveStreamScore,
} from '../streaming.ts';

export const liveRouter = express.Router();
export const replaysRouter = express.Router();

// --- Live Streams Endpoints ---

liveRouter.get('/streams', (_req, res) => {
  const state = store.getState();
  const live = state.liveStreams.filter((s) => s.status === 'live');
  res.json({ streams: live });
});

liveRouter.get('/streams/:id', (req, res) => {
  const state = store.getState();
  const stream = state.liveStreams.find((s) => s.id === req.params.id);
  if (!stream) {
    res.status(404).json({ error: 'Stream not found' });
    return;
  }
  const messages = state.liveChatMessages.filter((m) => m.streamId === stream.id).slice(-50);
  res.json({ stream, messages });
});

liveRouter.post('/streams/start', (req, res) => {
  const { matchId, streamerPlayerId, streamerName, streamTitle, videoMimeType } = req.body || {};
  if (!matchId) {
    res.status(400).json({ error: 'matchId is required' });
    return;
  }
  const session = startStreamSession(
    String(matchId),
    String(streamerPlayerId || 'player'),
    String(streamerName || 'Carrom Streamer'),
    typeof streamTitle === 'string' ? streamTitle : undefined,
    typeof videoMimeType === 'string' ? videoMimeType : undefined
  );
  res.status(201).json({ session });
});

liveRouter.post('/streams/:id/stop', async (req, res) => {
  const replay = await stopStreamSession(req.params.id);
  res.json({ ok: true, replay });
});

liveRouter.post('/streams/:id/score', (req, res) => {
  const updated = updateLiveStreamScore(req.params.id, req.body?.score || {});
  if (!updated) {
    res.status(404).json({ error: 'Active stream not found' });
    return;
  }
  res.json({ ok: true, score: updated });
});

// --- Replays Endpoints ---

replaysRouter.get('/', (_req, res) => {
  const state = store.getState();
  res.json({ replays: state.matchReplays });
});

replaysRouter.get('/:id', (req, res) => {
  const state = store.getState();
  const replay = state.matchReplays.find((r) => r.id === req.params.id);
  if (!replay) {
    res.status(404).json({ error: 'Replay not found' });
    return;
  }
  res.json({ replay });
});

// Express built-in sendFile natively supports HTTP Range requests for video playback and seeking
replaysRouter.get('/:id/video', (req, res) => {
  const state = store.getState();
  const replay = state.matchReplays.find((r) => r.id === req.params.id);
  if (!replay) {
    res.status(404).send('Replay not found');
    return;
  }

  const primaryFile = path.join(RECORDINGS_DIR, `${replay.id.replace('replay-', 'stream-')}.webm`);
  const matchFile = path.join(RECORDINGS_DIR, `${replay.matchId}.webm`);

  let finalPath = primaryFile;
  if (!fs.existsSync(finalPath) && fs.existsSync(matchFile)) {
    finalPath = matchFile;
  }

  if (!fs.existsSync(finalPath)) {
    res.status(404).send('Recording file does not exist');
    return;
  }

  res.sendFile(finalPath, {
    acceptRanges: true,
    headers: {
      'Content-Type': 'video/webm',
    },
  });
});
