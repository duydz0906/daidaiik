import 'dotenv/config';
import { Client, GatewayIntentBits, Events } from 'discord.js';
import { joinVoiceChannel, getVoiceConnection, generateDependencyReport } from '@discordjs/voice';
import { getPlayer } from './music/player.js';
import { startCapture } from './voice/capture.js';
import { transcribe } from './voice/transcriber.js';
import { detect } from './nlp/keywords.js';
import logger from './utils/logger.js';

try {
  const sodium = (await import('libsodium-wrappers')).default;
  await sodium.ready;
} catch {
  logger.warn(
    'No voice encryption library found. Install libsodium-wrappers, sodium-native, or tweetnacl.'
  );
  logger.info(generateDependencyReport());
}

const prefix = 'd';

function parseLang(value) {
  if (!value) return 'vi';
  const base = value.toLowerCase().split('.')[0].split(/[_-]/)[0];
  return ['auto', 'en', 'vi'].includes(base) ? base : 'vi';
}

const LANG = parseLang(process.env.LANG);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent
  ]
});

const captures = new Map(); // guildId -> {cap, textChannel}

client.once(Events.ClientReady, () => logger.info(`Logged in as ${client.user.tag}`));

client.on('messageCreate', async msg => {
  if (!msg.content.startsWith(prefix) || msg.author.bot) return;
  const args = msg.content.slice(prefix.length).trim().split(/\s+/);
  const cmd = args.shift().toLowerCase();
  const guildId = msg.guild.id;
  const player = getPlayer(guildId);
  if (cmd === 'join') {
    const channel = msg.member?.voice?.channel;
    if (!channel) return msg.reply('Bạn phải vào voice channel trước.');
    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: channel.guild.id,
      adapterCreator: channel.guild.voiceAdapterCreator
    });
    player.setConnection(connection);
    const cap = startCapture(connection, u => handleUtterance(guildId, msg.channel, u));
    captures.set(guildId, { cap, textChannel: msg.channel });
    msg.reply('Đã join và lắng nghe.');
  } else if (cmd === 'leave') {
    getVoiceConnection(guildId)?.destroy();
    captures.get(guildId)?.cap.stop();
    captures.delete(guildId);
    msg.reply('Đã rời kênh.');
  } else if (cmd === 'play') {
    const query = args.join(' ');
    let connection = getVoiceConnection(guildId);
    if (!connection) {
      const channel = msg.member?.voice?.channel;
      if (!channel) return msg.reply('Bạn phải vào voice channel trước.');
      connection = joinVoiceChannel({
        channelId: channel.id,
        guildId: channel.guild.id,
        adapterCreator: channel.guild.voiceAdapterCreator
      });
      player.setConnection(connection);
      const cap = startCapture(connection, u => handleUtterance(guildId, msg.channel, u));
      captures.set(guildId, { cap, textChannel: msg.channel });
    }
    try {
      const song = await player.enqueue(query, msg.member.displayName);
      msg.reply(`Đã thêm "${song.title}".`);
    } catch (e) {
      msg.reply(`Lỗi: ${e.message}`);
    }
  } else if (cmd === 'skip') {
    player.skip();
    msg.reply('Đã bỏ qua.');
  } else if (cmd === 'stop') {
    player.stop();
    msg.reply('Đã dừng và xoá hàng chờ.');
  } else if (cmd === 'vol') {
    const num = Number(args[0]);
    if (isNaN(num)) return msg.reply('Cần số 0-100.');
    player.setVolume(num);
    msg.reply(`Âm lượng: ${num}%`);
  } else if (cmd === 'queue') {
    const q = player.getQueue();
    msg.reply(q || 'Hàng chờ trống.');
  }
});

async function handleUtterance(guildId, textChannel, { userId, pcm }) {
  const guild = await client.guilds.fetch(guildId);
  const member = await guild.members.fetch(userId).catch(() => null);
  const name = member?.displayName || 'User';
  try {
    const { text } = await transcribe(pcm, LANG);
    const messageText = text?.trim() || '';
    await textChannel.send(`**${name}**: ${messageText || '(không nghe rõ)'}`);
    if (!messageText) return;
    const intent = detect(messageText);
    if (!intent) return;
    const player = getPlayer(guildId);
    switch (intent.intent) {
      case 'play':
        try {
          const song = await player.enqueue(intent.query || text, name);
          textChannel.send(`Đã thêm "${song.title}" – yêu cầu bởi ${name}.`);
        } catch (e) {
          textChannel.send(`Không tìm thấy bài: ${e.message}`);
        }
        break;
      case 'skip':
        player.skip();
        textChannel.send(`Đã bỏ qua bài hiện tại – yêu cầu bởi ${name}.`);
        break;
      case 'stop':
        player.pause();
        textChannel.send(`Đã dừng phát – yêu cầu bởi ${name}.`);
        break;
      case 'resume':
        player.resume();
        textChannel.send(`Tiếp tục phát – yêu cầu bởi ${name}.`);
        break;
      case 'volume':
        if (intent.value !== undefined) {
          player.setVolume(intent.value);
          textChannel.send(`Đã đặt âm lượng: ${intent.value}% – yêu cầu bởi ${name}.`);
        }
        break;
      case 'queue':
        textChannel.send(player.getQueue() || 'Hàng chờ trống');
        break;
      case 'leave':
        getVoiceConnection(guildId)?.destroy();
        captures.get(guildId)?.cap.stop();
        captures.delete(guildId);
        textChannel.send(`Đã rời kênh – yêu cầu bởi ${name}.`);
        break;
      default:
        break;
    }
  } catch (e) {
    logger.error('Transcribe error', e);
    await textChannel.send(`**${name}**: (lỗi nhận dạng giọng nói)`);
  }
}

client.login(process.env.DISCORD_TOKEN);
