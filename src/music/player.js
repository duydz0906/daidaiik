import {
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  StreamType
} from '@discordjs/voice';
import ytdl from '@distube/ytdl-core';
import { google } from 'googleapis';
import { logger } from '../utils/logger.js';

const youtube = google.youtube({ version: 'v3', auth: process.env.YOUTUBE_API_KEY });

/** Manage playback & queue per guild */
export class GuildPlayer {
  constructor(guildId) {
    this.guildId = guildId;
    this.queue = [];
    this.connection = null;
    this.player = createAudioPlayer();
    this.volume = 1;
    this.player.on('stateChange', (oldState, newState) => {
      if (oldState.status !== AudioPlayerStatus.Idle && newState.status === AudioPlayerStatus.Idle) {
        this.playNext();
      }
    });
    this.player.on('error', e => logger.error('Player error', e));
  }

  setConnection(conn) {
    this.connection = conn;
    this.connection.subscribe(this.player);
  }

  /**
   * Search YouTube and enqueue song
   * @param {string} query
   * @param {string} requestedBy
   */
  async enqueue(query, requestedBy) {
    let info;
    if (ytdl.validateURL(query)) {
      const id = ytdl.getURLVideoID(query);
      const { data } = await youtube.videos.list({ part: 'snippet', id });
      info = data.items?.[0];
    } else {
      const { data } = await youtube.search.list({
        part: 'snippet',
        q: query,
        maxResults: 1,
        type: 'video'
      });
      info = data.items?.[0];
    }
    if (!info) throw new Error('Không tìm thấy bài hát');
    const videoId = info.id.videoId || info.id;
    const song = {
      title: info.snippet.title,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      requestedBy
    };
    this.queue.push(song);
    logger.info('Enqueued', song.title);
    if (this.player.state.status === AudioPlayerStatus.Idle) this.playNext();
    return song;
  }

  playNext() {
    const song = this.queue.shift();
    if (!song) return;
    logger.info('Playing', song.title);
    let stream;
    try {
      stream = ytdl(song.url, { filter: 'audioonly', highWaterMark: 1 << 25 });
    } catch (err) {
      logger.error('YouTube stream error', err);
      this.playNext();
      return;
    }
    stream.on('error', err => {
      logger.error('YouTube stream error', err);
      this.playNext();
    });
    const resource = createAudioResource(stream, {
      inputType: StreamType.Arbitrary,
      inlineVolume: true
    });
    resource.volume.setVolume(this.volume);
    this.player.play(resource);
  }

  skip() {
    this.player.stop(true);
  }

  pause() {
    this.player.pause();
  }

  resume() {
    this.player.unpause();
  }

  stop() {
    this.queue = [];
    this.player.stop();
  }

  setVolume(percent) {
    this.volume = Math.min(Math.max(percent / 100, 0), 1);
    const res = this.player.state.resource;
    if (res?.volume) res.volume.setVolume(this.volume);
  }

  getQueue() {
    return this.queue.map((s, i) => `${i + 1}. ${s.title} (by ${s.requestedBy})`).join('\n');
  }
}

export const players = new Map();

export function getPlayer(guildId) {
  if (!players.has(guildId)) players.set(guildId, new GuildPlayer(guildId));
  return players.get(guildId);
}
