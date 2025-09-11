/**
 * Remove Vietnamese diacritics for easier keyword matching.
 * @param {string} str
 * @returns {string}
 */
export function removeDiacritics(str = '') {
  return str
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

const KEYS = {
  play: ['phát', 'phát nhạc', 'bật bài', 'mở bài', 'chơi bài', 'play', 'start', 'queue', 'add song'],
  skip: ['bỏ qua', 'next', 'skip', 'qua bài', 'chuyển bài'],
  stop: ['dừng', 'stop', 'pause', 'tắt nhạc'],
  resume: ['tiếp tục', 'resume', 'play tiếp', 'tiếp', 'unpause'],
  volume: ['âm lượng', 'volume', 'to lên', 'nhỏ xuống', 'giảm âm', 'tăng âm'],
  queue: ['hàng chờ', 'queue', 'danh sách', 'list', 'playlist'],
  leave: ['thoát', 'rời', 'leave', 'disconnect']
};

/**
 * Detect intent and arguments from text.
 * @param {string} text
 * @returns {{intent:string, query?:string, value?:number}|null}
 */
export function detect(text) {
  const norm = removeDiacritics(text).toLowerCase();
  for (const [intent, words] of Object.entries(KEYS)) {
    for (const word of words) {
      const w = removeDiacritics(word).toLowerCase();
      const idx = norm.indexOf(w);
      if (idx !== -1) {
        if (intent === 'play') {
          const q = text.slice(idx + word.length).trim();
          return { intent, query: q };
        }
        if (intent === 'volume') {
          const match = norm.match(/(\d{1,3})/);
          const num = match ? Number(match[1]) : undefined;
          return { intent, value: num };
        }
        return { intent };
      }
    }
  }
  return null;
}

export default { detect, removeDiacritics };
