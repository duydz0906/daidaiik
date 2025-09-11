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

/**
 * Call AssemblyAI API to transcribe audio buffer.
 * @param {Buffer} pcm - PCM16 16k mono
 * @param {string} lang - auto|vi|en
 */
export async function transcribe(pcm, lang = 'auto') {
  lang = normalizeLang(lang);
  const wav = pcm16ToWav(pcm, 16000);
  const apiKey = process.env.ASSEMBLYAI_API_KEY;
  // Upload audio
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

  // Request transcription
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

  // Poll for completion with timeout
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

export default { transcribe };
