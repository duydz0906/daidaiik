import { SpeechClient } from '@google-cloud/speech';

const client = new SpeechClient();

/**
 * Call Google Cloud Speech-to-Text to transcribe audio buffer.
 * @param {Buffer} pcm PCM16 16k mono audio
 * @param {string} lang auto|vi|en
 */
export async function transcribe(pcm, lang = 'auto') {
  const audio = { content: pcm.toString('base64') };
  const config = {
    encoding: 'LINEAR16',
    sampleRateHertz: 16000,
    languageCode: 'vi-VN',
    enableAutomaticPunctuation: true
  };
  if (lang === 'en') config.languageCode = 'en-US';
  else if (lang === 'auto') {
    config.languageCode = 'vi-VN';
    config.alternativeLanguageCodes = ['en-US'];
  }
  const [res] = await client.recognize({ audio, config });
  const text = res.results.map(r => r.alternatives[0]?.transcript).join('\n');
  return { text, language: lang };
}

export default { transcribe };
