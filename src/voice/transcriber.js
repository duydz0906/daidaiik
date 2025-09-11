import WebSocket from 'ws';

/**
 * Convert PCM16 buffer to WAV (mono).
 * @param {Buffer} pcm
 * @param {number} sampleRate
 * @returns {Buffer}
 */
function pcm16ToWav(pcm, sampleRate = 16000) {
  const header = Buffer.alloc(44);
  const chunkSize = pcm.length + 36;
  header.write('RIFF', 0);
  header.writeUInt32LE(chunkSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM
  header.writeUInt16LE(1, 20); // linear quantization
  header.writeUInt16LE(1, 22); // channels
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function normalizeLang(value) {
  if (!value) return 'auto';
  const base = value.toLowerCase().split('.')[0].split(/[_-]/)[0];
  return ['auto', 'en', 'vi'].includes(base) ? base : 'auto';
}

async function restTranscribe(pcm, lang, apiKey) {
  const wav = pcm16ToWav(pcm, 16000);
  const uploadRes = await fetch('https://api.assemblyai.com/v2/upload', {
    method: 'POST',
    headers: { authorization: apiKey },
    body: wav
  });
  if (!uploadRes.ok) {
    const txt = await uploadRes.text();
    throw new Error(`AssemblyAI upload error ${uploadRes.status}: ${txt}`);
  }
  const { upload_url } = await uploadRes.json();

  const payload = { audio_url: upload_url };
  if (lang === 'auto') payload.language_detection = true; else payload.language_code = lang;
  const createRes = await fetch('https://api.assemblyai.com/v2/transcript', {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'content-type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  if (!createRes.ok) {
    const txt = await createRes.text();
    throw new Error(`AssemblyAI create error ${createRes.status}: ${txt}`);
  }
  const { id } = await createRes.json();

  const maxAttempts = 120; // ~1 minute
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pollRes = await fetch(`https://api.assemblyai.com/v2/transcript/${id}`, {
      headers: { authorization: apiKey }
    });
    const data = await pollRes.json();
    if (data.status === 'completed') {
      return { text: data.text, language: data.language_code || lang };
    }
    if (data.status === 'error') {
      throw new Error(`AssemblyAI transcription error: ${data.error}`);
    }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('AssemblyAI transcription timed out');
}

async function realtimeTranscribe(pcm, lang, apiKey, onProgress) {
  return await new Promise((resolve, reject) => {
    const url = `wss://api.assemblyai.com/v2/realtime/ws?sample_rate=16000&token=${apiKey}`;
    const ws = new WebSocket(url);
    let finalText = '';
    const timeout = setTimeout(() => {
      ws.terminate();
      reject(new Error('AssemblyAI realtime timeout'));
    }, 60000);

    ws.on('open', async () => {
      const chunkSize = 3200; // 100ms of audio
      for (let i = 0; i < pcm.length; i += chunkSize) {
        const chunk = pcm.slice(i, i + chunkSize);
        ws.send(JSON.stringify({ audio_data: chunk.toString('base64') }));
        await new Promise(r => setTimeout(r, 100));
      }
      ws.send(JSON.stringify({ terminate_session: true }));
    });

    ws.on('message', msg => {
      let data;
      try {
        data = JSON.parse(msg.toString());
      } catch {
        return;
      }
      if (data.message_type === 'partial_transcript') {
        onProgress?.(data.text, false);
      } else if (data.message_type === 'final_transcript') {
        finalText += data.text + ' ';
        onProgress?.(data.text, true);
      }
    });

    ws.on('close', () => {
      clearTimeout(timeout);
      resolve({ text: finalText.trim(), language: lang });
    });

    ws.on('error', err => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

/**
 * Call AssemblyAI API to transcribe audio buffer.
 * Attempts realtime streaming first and falls back to REST polling.
 * @param {Buffer} pcm - PCM16 16k mono
 * @param {string} lang - auto|vi|en
 * @param {(text: string, isFinal: boolean) => void} [onProgress]
 */
export async function transcribe(pcm, lang = 'auto', onProgress) {
  lang = normalizeLang(lang);
  const apiKey = process.env.ASSEMBLYAI_API_KEY;
  try {
    return await realtimeTranscribe(pcm, lang, apiKey, onProgress);
  } catch (err) {
    console.error('AssemblyAI realtime failed, falling back to polling', err);
    return await restTranscribe(pcm, lang, apiKey);
  }
}

export default { transcribe };

