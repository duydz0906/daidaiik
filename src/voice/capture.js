import { EndBehaviorType } from '@discordjs/voice';
import { EventEmitter } from 'events';
import { logger } from '../utils/logger.js';

let opus;
try {
  await import('@discordjs/opus').catch(async () => {
    await import('opusscript');
  });
  ({ opus } = await import('prism-media'));
} catch {
  throw new Error(
    'No Opus implementation found. Install @discordjs/opus (recommended) or opusscript.'
  );
}

const FRAME_SIZE = 960; // 20ms at 48k
const SAMPLE_RATE = 48000;
const TARGET_RATE = 16000;
const SILENCE_MS = 800;
const MAX_UTTERANCE_MS = 10000;

function rms(buf) {
  let sum = 0;
  for (let i = 0; i < buf.length; i += 2) {
    const s = buf.readInt16LE(i) / 32768;
    sum += s * s;
  }
  return Math.sqrt(sum / (buf.length / 2));
}

function downsample(buffer) {
  const ratio = SAMPLE_RATE / TARGET_RATE; // 3
  const samples = buffer.length / 2;
  const out = Buffer.alloc(Math.floor(samples / ratio) * 2);
  for (let i = 0, j = 0; i < samples; i += ratio, j++) {
    out.writeInt16LE(buffer.readInt16LE(i * 2), j * 2);
  }
  return out;
}

export class VoiceCapture extends EventEmitter {
  constructor(connection) {
    super();
    this.connection = connection;
    this.receiver = connection.receiver;
    this.lastAudio = Date.now();
    this.prevShort = null;
    this.prevTimer = null;
    this.monitor = setInterval(() => {
      if (Date.now() - this.lastAudio > 5 * 60 * 1000) this.emit('timeout');
    }, 60 * 1000);
    this.receiver.speaking.on('start', uid => this.createStream(uid));
  }

  createStream(userId) {
    logger.debug('capture stream', userId);
    const opusStream = this.receiver.subscribe(userId, { end: { behavior: EndBehaviorType.Manual } });
    const decoder = new opus.Decoder({ frameSize: FRAME_SIZE, channels: 1, rate: SAMPLE_RATE });
    let buffer = Buffer.alloc(0);
    let silence = 0;
    opusStream.pipe(decoder);

    const flushPrev = () => {
      if (this.prevTimer) {
        clearTimeout(this.prevTimer);
        this.prevTimer = null;
      }
      if (this.prevShort) {
        this.emit('utterance', this.prevShort);
        this.prevShort = null;
      }
    };

    const onData = chunk => {
      this.lastAudio = Date.now();
      buffer = Buffer.concat([buffer, chunk]);
      const energy = rms(chunk);
      silence = energy < 0.01 ? silence + 20 : 0; // ms
      const duration = (buffer.length / 2 / SAMPLE_RATE) * 1000;
      if (silence > SILENCE_MS || duration > MAX_UTTERANCE_MS) {
        const pcm = downsample(buffer);
        if (pcm.length > TARGET_RATE * 2 * 0.4) {
          flushPrev();
          this.emit('utterance', { userId, pcm });
        } else if (this.prevShort && this.prevShort.userId === userId) {
          const merged = Buffer.concat([this.prevShort.pcm, pcm]);
          flushPrev();
          this.emit('utterance', { userId, pcm: merged });
        } else {
          flushPrev();
          this.prevShort = { userId, pcm };
          this.prevTimer = setTimeout(() => {
            flushPrev();
          }, SILENCE_MS);
        }
        buffer = Buffer.alloc(0);
        silence = 0;
      }
    };
    decoder.on('data', onData);

    const cleanup = () => {
      flushPrev();
      decoder.off('data', onData);
      opusStream.destroy();
      decoder.destroy();
    };
    opusStream.once('end', cleanup);
    opusStream.once('close', cleanup);
    opusStream.once('error', cleanup);
    decoder.once('end', cleanup);
    decoder.once('close', cleanup);
    decoder.once('error', cleanup);
  }

  stop() {
    clearInterval(this.monitor);
    if (this.prevTimer) {
      clearTimeout(this.prevTimer);
      this.prevTimer = null;
    }
    if (this.prevShort) {
      this.emit('utterance', this.prevShort);
      this.prevShort = null;
    }
  }
}

export function startCapture(connection, onUtterance) {
  const cap = new VoiceCapture(connection);
  if (onUtterance) cap.on('utterance', onUtterance);
  return cap;
}
