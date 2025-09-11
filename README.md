# Discord Voice Music Bot

Bot nhạc điều khiển bằng giọng nói hỗ trợ cả tiếng Việt lẫn tiếng Anh, mặc định ưu tiên tiếng Việt. Bot sử dụng prefix `d` (không slash command) và dùng AssemblyAI cho Speech-to-Text cùng YouTube Data API.


## Tính năng
- `djoin`/`dleave` để vào/rời voice channel hiện tại của bạn
- `dplay`, `dskip`, `dstop`, `dvol`, `dqueue` điều khiển bằng text prefix
- Khi đã join, bot lắng nghe giọng nói trong kênh và:
  - Ghi lại câu nói của từng người và gửi vào text channel
  - Nhận diện từ khoá điều khiển nhạc tiếng Việt và tiếng Anh (phát/play, bỏ qua/skip, dừng/stop, tiếp tục/resume, âm lượng/volume, hàng chờ/queue, thoát/leave). Bot mặc định nhận dạng tiếng Việt.
  - Thực thi và phản hồi trong text channel
  - Nếu không nhận diện được, bot sẽ gửi `(không nghe rõ)`
- Phát nhạc từ YouTube (tìm kiếm theo từ khoá hoặc URL)

## Cài đặt
```bash
npm install
# Dự án bao gồm sẵn opusscript (thuần JS). Để hiệu suất tốt hơn, cài thêm @discordjs/opus:
# npm install @discordjs/opus
# Thư viện libsodium-wrappers đã kèm sẵn cho mã hoá giọng nói; nếu gặp lỗi "No compatible encryption modes",
# hãy kiểm tra việc cài đặt hoặc build của libsodium.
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
  - `LANG` (`auto|vi|en`, mặc định `vi`; chấp nhận dạng locale như `en_US.UTF-8` → lấy `en`)

## License
MIT
