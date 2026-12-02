# Local Screen Recorder Lite

Ứng dụng ghi màn hình offline, chạy trực tiếp trong Chrome hoặc Edge desktop. Video được encode một lần bằng WebCodecs và ghi streaming xuống file trên máy.

## Sử dụng

Tải **[Recorder.html từ GitHub Releases](https://github.com/bingade/local-recorder-html/releases/latest/download/Recorder.html)** rồi mở bằng Chrome hoặc Edge. Máy sử dụng không cần Node/npm, extension hoặc Internet. Bản build cũng nằm ở [dist/Recorder.html](dist/Recorder.html).

1. Chọn nguồn màn hình/cửa sổ, audio và các thông số video.
2. Bấm **Choose output file** để chọn nơi lưu.
3. Bấm **Start recording**, chọn nguồn trong picker của trình duyệt. Bật Share system/tab audio trong picker nếu cần.
4. Bấm **Stop** hoặc Stop Sharing, chờ **Save complete** trước khi đóng tab.

Mặc định: H.264/MP4, độ phân giải gốc, 24 FPS mục tiêu, 2 Mbps, Prefer hardware; system audio và microphone tắt. H.265, VP8, VP9 và AV1 được bật khi runtime hỗ trợ cấu hình tương ứng. MP4 dùng AAC; WebM dùng Opus. Khi có audio, output mục tiêu là stereo, 48 kHz, 96 kbps.

Hai ô thời gian nằm trong form recording, đều mặc định **0**:

- **Start delay (s)**: chờ sau khi chọn nguồn rồi mới bắt đầu ghi. Ví dụ `5` để chờ 5 giây; Stop trong lúc đếm ngược sẽ hủy.
- **Trim end (s)**: bỏ số giây cuối khỏi cả video và audio khi lưu. Ví dụ `2` để bỏ 2 giây cuối. `0` giữ toàn bộ video. Có thể nhập số thập phân.

Khi bật Trim end, app lưu bản gốc rồi remux các packet đã encode sang bản cắt, không encode lần hai và không tải cả video vào RAM. Bước này đọc/ghi lại file và có thể cần thêm dung lượng staging. Chờ **Save complete** sau khi cắt xong. Nếu cắt lỗi, app báo rõ bản gốc đầy đủ đã được lưu; nếu số giây cắt dài bằng cả recording, app từ chối lưu video mới. Điểm cắt theo thời gian/frame/packet, không phải công cụ biên tập từng sample audio. Nguồn có frame đảo thứ tự được từ chối cắt để tránh hỏng video.

Không tài khoản, telemetry, cloud hoặc tài nguyên tải từ CDN. Browser/Windows vẫn hiển thị chỉ báo capture bắt buộc.

## Build từ source

Cần Node.js và npm trên máy phát triển; các phiên bản dependency được pin trong [package-lock.json](package-lock.json).

```sh
npm ci
npm run check
npm run build
```

Kết quả là `dist/Recorder.html`, chứa JS/CSS và thư viện inline. `npm run dev` mở server phát triển ở `http://127.0.0.1:4173`; restart sau khi sửa source.

`npm run package` tạo `release/Recorder.html` và ZIP source kèm license/source Mediabunny. Lệnh đóng gói cần `tar` có sẵn trên máy; thư mục release không được đưa vào Git.

```text
src/                      Capture, codec, audio, lifecycle và UI
scripts/                  Build, dev server và đóng gói
dist/Recorder.html        Bản HTML portable
licenses/                License dependency
vendor/                  Matching core source Mediabunny
```

## Giới hạn

- Prefer hardware là preference, không chứng minh encoder đang dùng GPU. Browser không cho ép vendor AMD/Intel/NVIDIA; app luôn ghi **Actual encoder: not verified**.
- System/window audio phụ thuộc browser/OS và lựa chọn Share audio. Nếu thiếu nguồn audio, app hỏi tiếp tục với nguồn còn lại hoặc hủy.
- Nguồn và quyền truy cập do picker của browser quyết định. Minimize cửa sổ bị capture hoặc khóa máy có thể làm hình đứng/đen.
- Cần WebCodecs, screen capture và File System Access. Nếu browser chặn API khi mở bằng `file://`, app báo lỗi; localhost là phương án phát triển dự phòng.
- MP4 dùng fragmented output. Một số player có thể có giới hạn tương thích. Chờ Save complete; crash/force close không bảo đảm khôi phục video.
- Không tích lũy toàn bộ media trong RAM, nhưng muxer vẫn giữ metadata để tạo index. Độ ổn định RAM/A/V khi quay 60 phút, GPU trên máy mục tiêu và luồng native capture/save qua `file://` chưa được xác minh đầy đủ. Bản hiện tại là release candidate.

## Nguồn và license

Fork từ [Captura Web Recorder](https://github.com/MathewSachin/MathewSachin.GitHub.io), commit `83e5012edb8e116dde5e496700aa72e5e11e0e11`. Tái sử dụng/port logic capture, audio mixing và Output/StreamTarget; UI và lifecycle được viết lại cho bản Lite. Website shell, webcam, editor và các tool khác đã được loại khỏi bản ứng dụng.

Runtime duy nhất: [Mediabunny](https://github.com/Vanilagy/mediabunny) **1.53.1**, source commit `9acc97da7ae4038e4c57e8d43dc38955f99a376a`. Matching core source nằm trong `vendor/`.

Source giữ **MPL-2.0**. Xem [LICENSE](LICENSE) và [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Khi phân phối HTML, cung cấp cách lấy matching covered source và license; repo này và ZIP source tạo bởi `npm run package` chứa các thành phần đó.
