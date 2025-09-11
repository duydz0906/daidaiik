# Discord Voice Music Bot

Bot nhạc điều khiển bằng giọng nói hỗ trợ tiếng Việt & tiếng Anh. Bot sử dụng prefix `d` (không slash command) và dùng AssemblyAI cho Speech-to-Text cùng YouTube Data API.


## Tính năng
- `djoin`/`dleave` để vào/rời voice channel hiện tại của bạn
- `dplay`, `dskip`, `dstop`, `dvol`, `dqueue` điều khiển bằng text prefix
- Khi đã join, bot lắng nghe giọng nói trong kênh và:
  - Ghi lại câu nói của từng người
  - Nhận diện từ khoá điều khiển nhạc (phát, bỏ qua, dừng, tiếp tục, âm lượng, hàng chờ, thoát)
  - Thực thi và phản hồi trong text channel
- Phát nhạc từ YouTube (tìm kiếm theo từ khoá hoặc URL)

## Cài đặt
```bash
npm install
# Phát âm thanh cần một thư viện mã hoá. Dự án sử dụng libsodium-wrappers (đã được cài sẵn).
# Có thể thay bằng sodium-native hoặc tweetnacl nếu muốn:
# npm install sodium-native
# npm install tweetnacl
# Nếu vẫn không phát được âm thanh, dùng generateDependencyReport() từ @discordjs/voice.
# Dự án bao gồm sẵn opusscript (thuần JS). Để hiệu suất tốt hơn, cài thêm @discordjs/opus:
# npm install @discordjs/opus
cp .env.example .env # điền token Discord, YouTube API và AssemblyAI

node src/bot.js
```

Yêu cầu bật **GUILD_VOICE_STATES** và **MESSAGE_CONTENT** intent khi tạo bot trên Discord.

## Sử dụng
1. Vào voice channel và gõ `djoin` để bot tham gia và bắt đầu lắng nghe.
2. Nói ví dụ: "phát bài hát âm thầm bên em lofi" → bot sẽ thêm và phát bài đó.
3. Nói "bỏ qua" để chuyển bài; hoặc câu bất kỳ như "alo alo" → bot vẫn hiện lời bạn nói.

## Môi trường
- Node.js >=18
- Các biến môi trường chính:
  - `DISCORD_TOKEN`
  - `YOUTUBE_API_KEY`
  - `ASSEMBLYAI_API_KEY`
  - `LANG` (`auto|vi|en`)

## License
MIT
