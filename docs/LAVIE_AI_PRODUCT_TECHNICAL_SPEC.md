# Đặc Tả Yêu Cầu Chức Năng & Thiết Kế Kỹ Thuật — Lavie AI Studio (`LAVIE-01..07`)

| Thuộc tính          | Giá trị                                                                                                                                                                                                                                                    |
| :------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mã tài liệu**     | `SPEC-LAVIE-AI-V2`                                                                                                                                                                                                                                         |
| **Ngày lập**        | `2026-12-01` (v1) · **cập nhật `2026-12-02` (v2, đồng bộ `LAVIE-00`)**                                                                                                                                                                                     |
| **Trạng thái**      | `Accepted — Đồng bộ ADR-0049 (Chủ dự án phê duyệt 2026-12-02)`                                                                                                                                                                                             |
| **Vị trí sản phẩm** | Tab **Tin nhắn** (`/app/messages`) & Liên thông Lớp học TutorHub V2                                                                                                                                                                                        |
| **Tham chiếu gốc**  | [`LAVIE_00_RESEARCH_AND_IMPLEMENTATION_PLAN.md`](LAVIE_00_RESEARCH_AND_IMPLEMENTATION_PLAN.md), [`ADR-0049`](adr/0049-lavie-ai-assistant-architecture.md), `MASTER_PLAN.md` §18, ADR-0015, ADR-0026/0027, ADR-0029, ADR-0042, ADR-0043, ADR-0045, ADR-0046 |

> **Thay đổi chính so với v1 (theo nghiên cứu `LAVIE-00` & phê duyệt của Chủ dự án `2026-12-02`)**
>
> | Chủ đề          | v1                                     | v2 (Đã chốt)                                                                                                                                                                                           |
> | :-------------- | :------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
> | Nhà cung cấp    | Gateway trung gian không chính thức | **OpenAI API chính thức** (chính) + **Anthropic** (dự phòng) khi mở cho học sinh; cho phép `LAVIE_OPENAI_BASE_URL` tùy chỉnh **chỉ khi chủ dự án test cá nhân** (`APP_ENV != production`); loại nhà cung cấp phụ |
> | Chế độ mặc định | `⚡ Giải chi tiết`                     | Học sinh (`13+`): mặc định **`🎓 Gia sư`** (vẫn chuyển sang `⚡ Giải chi tiết` được trừ khi lớp/tổ chức khóa); giáo viên: `⚡ Giải chi tiết`                                                           |
> | Giọng nói       | Web Speech + Whisper                   | STT phía server (`gpt-transcribe`); không dùng Web Speech recognition; voice realtime WebRTC trực tiếp                                                                                                 |
> | Artifact        | Chưa có định dạng                      | Thẻ `<lavie-artifact>` thô trong luồng Markdown, parser phía server; sandbox ở origin riêng (`tutorhub-sandbox.pages.dev`)                                                                             |
> | Xuất PDF        | Thư viện                               | Print stylesheet (0 byte bundle)                                                                                                                                                                       |
> | Tạo ảnh         | Workers AI FLUX, lát 4                 | `gpt-image-2` bật cho **cả Học sinh và Giáo viên** kèm kiểm duyệt tự động hai chiều, lát 06                                                                                                            |
> | Lộ trình        | 5 lát                                  | 7 lát + `LAVIE-EVAL-01`; thêm **Lavie trong lớp học** (lát 04)                                                                                                                                         |
> | Pháp lý         | Nghị định 13/2023                      | **Luật 91/2025/QH15** + NĐ 356/2025 (thay NĐ 13 từ 1/1/2026), **Luật AI 134/2025/QH15** (từ 1/3/2026)                                                                                                  |

---

## 1. Mục tiêu & Tầm nhìn Sản phẩm

**Lavie AI** là trợ lý học tập và giảng dạy đa phương thức trong **Tab Tin nhắn** của TutorHub V2. Mục tiêu là trải nghiệm ngang **ChatGPT** và **studio AI hiện đại**, trong môi trường giáo dục có kiểm soát quyền và an toàn cho học sinh:

1. **Điểm vào tối giản như Microsoft Teams Copilot**: mục **`✨ Lavie AI`** ghim ở đỉnh cột danh sách Tin nhắn.
2. **Không gian làm việc sâu như studio AI hiện đại**: lịch sử nhiều chủ đề, màn hình khởi đầu, **Panel `Artifacts`** bên phải chạy HTML/React/SVG/Mermaid/tài liệu/Python/SQL trong sandbox.
3. **Đa phương thức**: đọc ảnh chụp đề bài và tệp (`PDF, DOCX, XLSX/CSV, mã nguồn`); xuất tệp (`.html, .md, .docx, .xlsx, .csv, .svg, .png, .pdf`, file code); nhập bằng giọng nói; nghe đọc câu trả lời; đàm thoại giọng nói; tạo ảnh (có kiểm soát).
4. **Bản sắc sư phạm của TutorHub**:
   - Chế độ **`🎓 Gia sư` (Socratic)**: mặc định cho học sinh.
   - Chế độ **`⚡ Giải chi tiết`**: mặc định cho giáo viên.
   - **Lavie trong lớp học**: hỏi tài liệu lớp có trích dẫn, chính sách của giáo viên, khóa thi, gửi thread cho giáo viên, đưa artifact vào lớp. Đây là lợi thế mà các trợ lý AI độc lập không có.

---

## 2. Đối tượng Người dùng & Giá trị Cốt lõi

| Vai trò                                     | Nhu cầu chính                                                                                                                                                                            |
| :------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Học sinh (`student`)**                    | Được dẫn dắt giải bài từng bước, chụp ảnh đề Toán/Lý/Hóa, gỡ lỗi code, xem mô phỏng trực quan, hỏi về tài liệu lớp, luyện nói ngoại ngữ. Luôn áp dụng **hồ sơ an toàn vị thành niên**    |
| **Giáo viên / Trợ giảng (`teacher`, `ta`)** | Soạn giáo án, sinh đề từ tài liệu, tạo mô phỏng/quiz cho buổi dạy và đưa vào lớp, xuất `.docx`/`.xlsx`/`.pdf`, đặt **chính sách Lavie cho lớp** (khóa lời giải, khóa thi, chỉ dẫn riêng) |
| **Quản trị tổ chức (`org_admin`)**          | Bật/tắt Lavie và từng năng lực, đặt hạn mức, xem **thống kê tổng hợp** (không đọc nội dung riêng tư)                                                                                     |

---

## 3. Bố cục Không gian Giao diện trong Tab Tin nhắn

```mermaid
flowchart LR
    Col1["Cột 1: Danh sách Tin nhắn<br/>- Mục ghim: ✨ Lavie AI<br/>- Hội thoại Lớp / Nhóm / 1-1"]
    Col2["Cột 2: Lịch sử chủ đề Lavie (thu gọn được)<br/>- + Cuộc trò chuyện mới · Tìm theo tiêu đề<br/>- Đã ghim / Hôm nay / 7 ngày / Cũ hơn"]
    Col3["Cột 3: Khung hội thoại<br/>- Màn hình chào (/new)<br/>- Streaming Markdown + KaTeX + Code<br/>- Composer: chế độ, +Tệp, Mic, Gửi/Dừng"]
    Col4["Cột 4: Panel Artifacts (chỉ khi có)<br/>- Xem trước | Mã nguồn · v1..vN<br/>- Chạy Python/SQL · Toàn màn hình · Xuất"]

    Col1 --> Col2 --> Col3 --> Col4
```

- Route: `/app/messages/lavie` và `/app/messages/lavie/:threadId`. Toàn bộ workspace là lazy chunk.
- `1024–1366 px`: khi mở Panel Artifacts, cột 2 tự thu gọn (`SidebarToggleIcon`).
- `≤ 768 px`: lịch sử và Artifacts mở dạng drawer toàn màn hình.

---

## 4. Danh Mục Chức Năng (`FR-LAVIE-01` → `FR-LAVIE-11`)

Cột "Lát" chỉ lát cắt triển khai theo [§8](#8-lộ-trình-triển-khai-lavie-01--lavie-07).

### `FR-LAVIE-01` — Quản lý đa chủ đề (Lát 01)

1. Mục ghim `✨ Lavie AI` dưới thanh chip lọc của cột Tin nhắn; không tạo `unread_count`; ẩn khi tính năng tắt hoặc chưa tải xong capability (fail closed).
2. **+ Cuộc trò chuyện mới** mở màn hình chào. Chưa ghi DB cho tới tin nhắn đầu tiên (`client_thread_id` tạo ở client để gửi idempotent).
3. Tự đặt tiêu đề `≤ 60` ký tự sau lượt đầu (model `fast`) và cập nhật qua sự kiện `thread.updated`.
4. Tìm theo tiêu đề; ghim; đổi tên inline; **xóa** (xác nhận → ẩn ngay, purge sau 30 ngày; runtime DB không dùng `DELETE`); nháp đang gõ lưu theo thread qua cơ chế ADR-0029.

### `FR-LAVIE-02` — Chat streaming, chế độ sư phạm, hiển thị học thuật (Lát 01)

1. **Màn hình chào kiểu studio AI hiện đại**: lời chào theo buổi + tên hiển thị (chỉ ở client), ô nhập giữa màn hình, 4 chip gợi ý theo vai trò, nhãn **"Lavie là AI và có thể sai"**.
2. **Chế độ**:

   | Chế độ                 | Mặc định cho | Hành vi                                                                                                                                 |
   | :--------------------- | :----------- | :-------------------------------------------------------------------------------------------------------------------------------------- |
   | **`🎓 Gia sư`**        | Học sinh     | Hỏi dẫn dắt, gợi ý từng bước, kiểm tra hiểu bài. Chỉ đưa lời giải đầy đủ khi học sinh đã thử hoặc xin rõ ràng (nếu chính sách cho phép) |
   | **`⚡ Giải chi tiết`** | Giáo viên    | Lời giải đầy đủ, rõ từng bước. Với học sinh, ẩn khi tổ chức hoặc lớp tắt `lavie_student_full_solutions`                                 |
   | **`🧠 Suy luận sâu`**  | —            | Model `deep`, có quota riêng. Hiện khối "Đang suy luận… / Đã suy luận Xs ▸" (tóm tắt nếu provider trả)                                  |

3. **Streaming**:
   - `POST …/lavie/runs` trả **SSE** (giao thức `lavie.v1`); client đọc bằng `fetch` + `ReadableStream`, có CSRF.
   - Nút Gửi chuyển thành **`⏹ Dừng`** (thêm phím `Esc`): hủy lệnh gọi provider ngay và giữ phần đã hiện (trạng thái `interrupted`).
   - Bám đáy thông minh: không giật khi người dùng cuộn lên, có nút `↓`.
4. **Hiển thị**:
   - Câu hỏi nằm bên phải; câu trả lời không đóng khung.
   - Markdown GFM: tiêu đề, danh sách, bảng cuộn ngang, trích dẫn.
   - KaTeX: `$…$`, `$$…$$`, `\(…\)`, `\[…\]`, tải lazy.
   - Code block chuẩn Teams (`ChatCodeBlock`).
   - **Không tải ảnh Markdown từ URL ngoài** (chỉ hiện dạng link); HTML thô hiển thị như text.
5. **Hành động**:
   - Trên câu trả lời: `Sao chép`, `Thử lại`, `👍`/`👎` (lý do nhanh), trình chọn nhánh `‹ n/m ›`.
   - Trên câu hỏi: `Sao chép`, `✏️ Sửa` (gửi lại tạo nhánh mới, giữ nhánh cũ).
   - `🔊 Nghe` (lát 05).
   - Chip gợi ý câu tiếp theo: dời sang lát 07, sau khi đo chi phí và giá trị.

### `FR-LAVIE-03` — Sinh mã & chạy thử (Lát 03)

1. Sinh và giải thích mã cho 25+ ngôn ngữ.
2. **`▶ Chạy thử`** Python (Pyodide) và SQL (sql.js) trong sandbox opaque của ADR-0043: watchdog 5 s, output ≤ 64 KB, không mạng. Không bao giờ chạy trên origin `tutorhub.vn`.

### `FR-LAVIE-04` — Panel `Artifacts` (Lát 03)

1. **Định dạng**: model chèn khối `<lavie-artifact key="…" type="…" title="…">…nội dung thô…</lavie-artifact>` ngay trong câu trả lời. Server tách khối này thành sự kiện `artifact.*`, phần lời giảng trước và sau vẫn stream bình thường. Trong luồng chat hiện **thẻ Artifact** (biểu tượng loại + tiêu đề + `vN`) và tự mở panel.
2. **Loại hỗ trợ**:

   | `type`     | Hiển thị                                                                  |
   | :--------- | :------------------------------------------------------------------------ |
   | `html`     | Ứng dụng/mô phỏng HTML+CSS+JS                                             |
   | `react`    | Một component JSX (sucrase)                                               |
   | `svg`      | Đồ họa vector                                                             |
   | `mermaid`  | Sơ đồ (chỉ tải Mermaid **trong sandbox**)                                 |
   | `markdown` | Tài liệu A4 có KaTeX                                                      |
   | `code`     | Kèm `language`; Python/SQL chạy được                                      |
   | `quiz`     | JSON theo schema TutorHub, render **native**, có thể chuyển thành bài tập |

3. **Sandbox**:
   - iframe `sandbox="allow-scripts"` trên **origin riêng** (dự kiến `tutorhub-sandbox.pages.dev`; dùng `srcdoc` opaque khi chưa có).
   - CSP `connect-src 'none'`; thư viện (React, KaTeX, Mermaid, Chart.js, D3, three.js) phục vụ tĩnh từ sandbox origin, không dùng CDN ngoài.
   - Giao tiếp qua `MessageChannel`, không bao giờ gửi cookie, token hay ID.
4. **Công cụ panel**:
   - `Xem trước | Mã nguồn`; phiên bản `v1..vN` (append-only; sửa yêu cầu ⇒ `v2`).
   - Khung Desktop/Tablet/Mobile, `Tải lại`, `Toàn màn hình`, `Sao chép`, `Dừng preview`, `Tải xuống / Xuất`.
   - Giới hạn: ≤ 256 KB/phiên bản, ≤ 4 artifact/câu trả lời. Thẻ hỏng hạ cấp thành code block.

### `FR-LAVIE-05` — Tải tệp & ảnh lên đọc hiểu (Lát 02)

1. Cách đưa tệp vào: nút **`+`**, kéo-thả, `Ctrl + V` dán ảnh. Tệp đi qua upload intent B2 (ADR-0026/0027).
2. **Ảnh** (`PNG/JPEG/WEBP`, ≤ 10 MB):
   - Client resize cạnh dài ≤ 1600 px và **xóa EXIF/GPS**.
   - Gửi vào model chat (vision); moderation ảnh với tài khoản học sinh.
3. **PDF** (≤ 25 MB, ≤ 50 trang mỗi lượt):
   - Trích xuất text **ở client** bằng pdfjs.
   - Trang scan được render thành ảnh rồi gửi vision.
4. **DOCX / TXT / MD / XLSX / CSV / JSON / mã nguồn**: trích xuất ở client bằng thư viện lazy; text trích xuất lưu cùng attachment (≤ 200 KB).
5. Mọi nội dung tệp là **dữ liệu không tin cậy** (bọc tách khỏi chỉ thị, xem NFR-LAVIE-08).
6. **Chọn tài liệu lớp học**: chuyển sang `FR-LAVIE-11` (Lát 04).

### `FR-LAVIE-06` — Xuất tệp (Lát 03)

| Định dạng                                 | Cách xuất                                                                |
| :---------------------------------------- | :----------------------------------------------------------------------- |
| `.html`, `.md`, `.svg`, `.csv`, file code | Blob trực tiếp, đúng tên và phần mở rộng                                 |
| `.png`                                    | Render trong sandbox → blob                                              |
| `.pdf`                                    | Trang in sạch (Markdown + KaTeX, print CSS A4) → Lưu PDF của trình duyệt |
| `.docx`                                   | Thư viện `docx` tải lazy khi bấm                                         |
| `.xlsx`                                   | `write-excel-file` tải lazy                                              |

Tệp xuất có dòng chân trang "Tạo bởi Lavie AI".

### `FR-LAVIE-07` — Tạo ảnh bằng AI (Lát 06)

1. Kích hoạt: chọn chip **`🎨 Tạo ảnh`** (tỷ lệ `1:1`, `16:9`, `9:16`) hoặc `Tạo lại / Chỉnh sửa` (gửi trường xác nhận `image_generation` rõ ràng từ người dùng). Khi người dùng hỏi vẽ ảnh trong luồng chat thường chưa bật `image_generation`, model gợi ý câu lệnh ảnh và mời người dùng bấm xác nhận tạo ảnh thay vì tự động gọi tool trừ hạn mức (chống prompt injection từ tệp/trích dẫn không tin cậy).
2. Server tái kiểm quyền/hạn mức, gọi `gpt-image-2` (`moderation:"auto"`, `safety_identifier` HMAC trong JSON), rồi moderation ảnh kết quả (`<= 10 MiB`), lưu B2 qua `PutVersioned` theo `tenant_id` ở tiền tố `lavie-images/` (lifecycle `90` ngày; `inline_dev` khi dev/test).
3. UI: thẻ shimmer khi đang tạo, Lightbox, `Tải ảnh (.png)`, `Tạo lại / Chỉnh sửa`.
4. **Bật sẵn cho cả Học sinh và Giáo viên** khi workspace bật tính năng tạo ảnh (tổ chức có thể tắt riêng nếu muốn), bắt buộc qua kiểm duyệt nội dung tự động hai chiều và áp dụng hồ sơ an toàn vị thành niên cho học sinh. Ảnh gắn nhãn **"Ảnh do AI tạo"** và metadata nguồn gốc (Luật AI 134/2025).

### `FR-LAVIE-08` — Giọng nói (Lát 05)

1. **`🎤 Nhập bằng giọng nói`**:
   - Thu âm trên trình duyệt, có thanh sóng âm, bộ đếm, `✕` và `✓`.
   - Clip ≤ 120 s gửi qua Go tới **`gpt-transcribe`**; văn bản điền vào ô soạn để người dùng xem lại.
   - **Không dùng Web Speech recognition**: audio của học sinh sẽ đi tới bên thứ ba không có DPA.
   - **Không lưu audio.**
2. **`🔊 Nghe`**:
   - Bước 1 (`LAVIE-05`) dùng `speechSynthesis` của trình duyệt (miễn phí, on-device); endpoint `POST .../audio/speech` hỗ trợ `fake` cho dev/E2E và mặc định `disabled` (`503 tts_unavailable`) ở staging/production.
   - Bước 2 bổ sung adapter neural TTS phía server sau khi thử nghe tiếng Việt `gpt-realtime-2.1-mini` so với Azure Speech `vi-VN`. Không dùng `tts-1`/`gpt-4o-mini-tts` vì tắt ngày 2027-01-06.
   - Bộ chuẩn hóa lời đọc: bỏ ký hiệu Markdown, tóm lược code, đọc ký hiệu Toán. Tốc độ `0.8×–1.5×`.
3. **`🎧 Live Voice Mode`**:
   - Luồng âm thanh đi **WebRTC trực tiếp trình duyệt ↔ OpenAI** (`gpt-live-1.1`), bắt tay bằng **SDP offer/answer qua Core API** (`POST /v1/live/sessions`, không phát khóa hay ephemeral secret xuống trình duyệt). Model, `store:false`, chỉ dẫn, danh sách trắng sự kiện data channel, tool và thời lượng bị khóa hoàn toàn phía server; Core API chủ động đóng phiên upstream khi hết hạn mức giây.
   - Có trạng thái Đang nghe / Đang nghĩ / Đang nói, phụ đề trực tiếp và **barge-in**.
   - Transcript lưu thành message của thread; quota phút/ngày (theo dõi chính xác theo giây); không lưu audio và không lưu SDP.

### `FR-LAVIE-09` — "✨ Hỏi Lavie AI" từ tin nhắn (Lát 02)

- Menu `"…"` của tin nhắn văn bản hoặc khối mã đang `active` có mục **`✨ Hỏi Lavie AI`**. Bấm vào sẽ mở Lavie với thẻ trích dẫn trong composer.
- Không trích được tin nhắn đã thu hồi hoặc bị gỡ.
- Trích dẫn là dữ liệu không tin cậy.

### `FR-LAVIE-10` — Skills chỉ đọc, Bộ nhớ học tập, Sổ lỗi sai (Lát 07)

1. **Skills** là gói prompt và tool **first-party** có version, review trong repo; người dùng không tạo Skill thực thi tool. Ví dụ: lịch học sắp tới, lớp đang tham gia, thông báo/bình chọn đang ghim. Mọi truy vấn đều kiểm tra quyền phía server.
2. **Đề xuất hành động** (nháp thông báo, bình chọn, sự kiện lịch): hiển thị thẻ xác nhận; chỉ ghi khi người dùng bấm **`Xác nhận`**, và server tái kiểm quyền.
3. **Bộ nhớ học tập** (opt-in): mục ngắn theo `(tenant_id, user_id, subject)`; người dùng xem, tắt hoặc xóa từng mục.
4. **Sổ lỗi sai**: tự gom lỗi từ các phiên Gia sư để ôn tập.

### `FR-LAVIE-11` — Lavie trong lớp học (Lát 04, mới)

1. **Gắn thread với lớp**: chỉ khi `enrollment = active`. Hỏi về tài liệu lớp (PDF ADR-0045), câu trả lời có **trích dẫn trang**; bấm vào mở trình xem PDF đúng trang.
2. **Chính sách lớp** do giáo viên đặt:
   - Cho/không cho lời giải đầy đủ.
   - **Khóa thi** (`exam_lock_until`): tắt Lavie hoặc chỉ cho gợi ý trong khung giờ kiểm tra; thực thi ở server.
   - Chỉ dẫn riêng của lớp (≤ 2 KB, ưu tiên thấp hơn chính sách an toàn).
3. **"Gửi cho giáo viên"**: học sinh chủ động chia sẻ thread hoặc đoạn vướng vào DM/lớp (embed ADR-0046). Giáo viên không đọc chat riêng nếu không được chia sẻ.
4. **Artifact → lớp**: trình chiếu mô phỏng hoặc quiz trên sân khấu Classroom Tools (ADR-0043), ghim vào lớp, hoặc chuyển quiz thành nháp bài tập (Phase 6, giáo viên duyệt).

---

## 5. Trạng thái Giao diện, Đa ngôn ngữ & Trợ năng

Mọi bề mặt hỗ trợ `vi` / `en`, Light/Dark, `prefers-reduced-motion`, `forced-colors`, tương phản AA và thao tác đầy đủ bằng bàn phím. Khi stream, message đặt `aria-busy`; **một** live region polite chỉ báo "đang trả lời / đã trả lời xong", không đọc từng token.

| Trạng thái                     | Hành vi                                                                                                              |
| :----------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `Loading`                      | Skeleton mảnh, chờ `150ms` mới hiện, giữ khung ngoài                                                                 |
| `Empty`                        | Màn hình chào + chip theo vai trò                                                                                    |
| `Streaming`                    | Dấu nháy chờ token đầu; nút `⏹ Dừng`; khóa gửi trùng trên cùng thread                                                |
| `Interrupted`                  | Giữ phần đã có; nút `Tiếp tục` / `Thử lại`                                                                           |
| `File Processing`              | Tiến trình tải lên và trích xuất; cho gỡ tệp trước khi gửi                                                           |
| `Quota / Rate-limited` (`429`) | Thông báo kèm đếm ngược `Retry-After`; **giữ nguyên nội dung và tệp đã nhập**                                        |
| `Budget exhausted` (`503`)     | Thông báo hệ thống tạm hết ngân sách AI; không mất dữ liệu đã nhập                                                   |
| `Provider Error / Timeout`     | Tự thử nhà cung cấp dự phòng **trước token đầu** (một lần); nếu vẫn lỗi thì hiện lỗi + `Thử lại`. Không bịa nội dung |
| `Blocked` (moderation)         | Thông báo lịch sự; với tín hiệu tự hại, hiện tài nguyên hỗ trợ (Tổng đài 111)                                        |
| `Forbidden`                    | `ForbiddenState` khi tổ chức tắt `lavie_ai` hoặc lớp đang khóa thi                                                   |
| `Mic Permission Denied`        | Hướng dẫn cấp lại quyền, không làm hỏng phiên chat                                                                   |
| `Offline`                      | Giữ nháp; gửi lại khi có mạng do người dùng bấm                                                                      |

---

## 6. Yêu cầu Bảo mật, Quyền riêng tư, Pháp lý & Hiệu năng (`NFR-LAVIE-*`)

1. **`NFR-LAVIE-01` — Cô lập theo `(tenant_id, owner_user_id)`**: mọi truy vấn `lavie_*` lọc theo phiên server. Truy cập thread của người khác trả `404`. Admin tổ chức chỉ xem thống kê tổng hợp.
2. **`NFR-LAVIE-02` — Dữ liệu ra nhà cung cấp tối thiểu**:
   - `store:false`; `safety_identifier` = HMAC-SHA256 của `(tenant_id, user_id)`.
   - Không gửi email, số điện thoại, tên, OIDC subject, IP hay ID nội bộ dạng thô.
   - Không bao giờ đưa key hay bearer secret xuống trình duyệt (voice bắt tay SDP offer/answer qua Core API với cấu hình khóa phía server).
   - Khi mở cho học sinh thật / `APP_ENV == "production"`, bắt buộc dùng **nhà cung cấp chính thức có DPA**; `LAVIE_OPENAI_BASE_URL` tùy chỉnh chỉ được phép ở môi trường test cá nhân của chủ dự án (`APP_ENV != "production"`, `LAVIE_OPENAI_CUSTOM_BASE_URL_OWNER_TEST_ONLY=true`) chưa có dữ liệu học sinh thật.
3. **`NFR-LAVIE-03` — Sandbox**:
   - iframe `sandbox="allow-scripts"` (cấm `allow-same-origin`, `allow-top-navigation*`, `allow-popups*`, `allow-forms`, `allow-modals`, `allow-downloads`).
   - Đặt trên **origin riêng không cùng site** với `tutorhub.vn`; CSP `connect-src 'none'`; thư viện tĩnh từ sandbox origin.
4. **`NFR-LAVIE-04` — PostgreSQL runtime ACL**: `REVOKE ALL FROM PUBLIC`; chỉ `SELECT`, `INSERT`, `UPDATE` theo danh sách cột; **0 `DELETE`/`TRUNCATE`**. Purge qua hàm `SECURITY DEFINER` + login maintenance riêng + lịch GitHub Actions.
5. **`NFR-LAVIE-05` — Bundle**:
   - Entry `+0` byte (`entryRawBytes <= 786,432`).
   - Chunk workspace ≤ 90 KB gzip; KaTeX, `docx`, `write-excel-file` lazy riêng.
   - **Mermaid chỉ trong sandbox**. Gate `check-lavie-bundle`.
6. **`NFR-LAVIE-06` — Chi phí & ngữ cảnh**:
   - Feature/quota theo ADR-0015 (`lavie_ai` mặc định tắt; lượt/ngày; deep/ngày; token/tenant/tháng; voice phút/ngày; ảnh/ngày).
   - Giữ chỗ token trước khi gọi, quyết toán sau; guardrail ngân sách toàn hệ thống fail closed.
   - Ngữ cảnh tối đa 24K token (cắt lượt cũ; tóm lược ở lát sau); `max_output_tokens` theo chế độ.
7. **`NFR-LAVIE-07` — Streaming**:
   - SSE qua tiện ích dùng `http.ResponseController` (Flush + deadline cuộn), heartbeat 15 s, trần thời lượng run, không nén.
   - Client rớt kết nối ⇒ hủy provider và lưu `interrupted`; checkpoint nội dung mỗi 3 s.
8. **`NFR-LAVIE-08` — An toàn học sinh & prompt injection**:
   - Học sinh luôn áp dụng hồ sơ vị thành niên.
   - Moderation đầu vào chạy song song, giữ token tới khi có kết quả (≤ 2 s); moderation đầu ra; ghi sự kiện an toàn không kèm nội dung.
   - Nội dung tệp, tin nhắn và kết quả tool bọc `<untrusted_content>`.
   - Tool chỉ đọc; hành động ghi bắt buộc người dùng xác nhận.
   - Không log prompt, câu trả lời hay tên tệp.
9. **`NFR-LAVIE-09` — Pháp lý Việt Nam**:
   - Thông báo quyền riêng tư cập nhật mục đích AI và bên xử lý.
   - Hồ sơ đánh giá tác động chuyển dữ liệu xuyên biên giới (≤ 60 ngày kể từ khi chuyển) và DPIA theo **Luật 91/2025/QH15 + NĐ 356/2025**.
   - Công bố "Lavie là AI" và gắn nhãn nội dung AI theo **Luật AI 134/2025/QH15**.
   - Rà soát pháp lý trước khi mở cho học sinh thật.
10. **`NFR-LAVIE-10` — Chất lượng**:
    - `LAVIE-EVAL-01` đạt mục tiêu: Toán văn bản ≥ 90%, đề ảnh ≥ 80%, Lý/Hóa ≥ 85%, Code pass@1 ≥ 85%, lộ đáp án ở chế độ Gia sư ≤ 5%, 0 lỗi nghiêm trọng red-team. Đây là cổng trước khi mở cho học sinh.
    - Đổi model hoặc prompt phải chạy lại eval.

---

## 7. Kiến trúc Đa Nhà Cung Cấp

Năng lực AI nằm sau các port trong `internal/modules/lavie`. Tên model thật chỉ nằm trong cấu hình alias. Model là **tạm thời** cho tới khi `LAVIE-EVAL-01` chốt bằng số liệu.

| Năng lực         | Port                        | Chính                                                                                            | Dự phòng                                | Ghi chú                                           |
| :--------------- | :-------------------------- | :----------------------------------------------------------------------------------------------- | :-------------------------------------- | :------------------------------------------------ |
| Chat, code, tool | `ChatProvider`              | OpenAI Responses: `fast`=`gpt-6-luna`, `standard`=`gpt-6.1-terra`, `deep`=`gpt-6.2-sol`          | Mô hình dự phòng đa nhà cung cấp | Dev/CI/E2E: adapter `fake` tất định               |
| Vision           | `ChatProvider`              | Cùng model chat (`input_image`)                                                                  | Anthropic vision                        | Ảnh đã resize và xóa EXIF ở client                |
| Tạo ảnh          | `ImageProvider`             | `gpt-image-2` (moderation hai chiều)                                                             | Tắt                                     | Bật cho cả học sinh & giáo viên khi bật tính năng |
| STT              | `TranscribeProvider`        | `gpt-transcribe`                                                                                 | `gpt-4o-mini-transcribe`                | Không Web Speech recognition; không lưu audio     |
| TTS              | (client) / `SpeechProvider` | `speechSynthesis` trình duyệt (`LAVIE-05`: server `fake`/`disabled`) → neural TTS server sau     | Trình duyệt                             | `tts-1`/`gpt-4o-mini-tts` tắt 2027-01-06          |
| Voice realtime   | `VoiceSessionManager`       | `gpt-live-1.1` qua WebRTC trực tiếp (bắt tay SDP offer/answer qua Go)                            | `gpt-realtime-2.1-mini`                 | Audio không đi qua Render; server chủ động đóng   |
| Moderation       | `ModerationProvider`        | `omni-moderation-latest`                                                                         | Bộ lọc nội bộ + safety của model        | Miễn phí                                          |
| **Không dùng**   | —                           | Gemini API (điều khoản cấm dịch vụ có người dưới 18 truy cập); gateway bán lại token gói ChatGPT | —                                       | Xem LAVIE-00 §3                                   |

---

## 8. Lộ Trình Triển Khai (`LAVIE-01` → `LAVIE-07`)

Mỗi lát triển khai khép kín: Migration → OpenAPI → Go → Web → Unit/Integration/E2E. Tính năng mặc định tắt, bật dần theo tenant. Chi tiết, công sức và tiêu chí hoàn thành ở [`LAVIE-00` §12](LAVIE_00_RESEARCH_AND_IMPLEMENTATION_PLAN.md#12-lộ-trình-lát-cắt).

| Lát               | Nội dung                                                                                                                                 |
| :---------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| **LAVIE-01**      | Chat lõi: threads, chế độ, SSE streaming, Markdown + KaTeX + code, Dừng, Thử lại và Sửa (nhánh), 👍/👎, quota, kill switch. FR-01, FR-02 |
| **LAVIE-EVAL-01** | Bộ eval tiếng Việt v1 + harness + chọn model alias (song song lát 01; cổng trước khi mở cho học sinh)                                    |
| **LAVIE-02**      | Ảnh chụp đề bài và tệp (PDF/DOCX/XLSX/code); "✨ Hỏi Lavie AI" từ tin nhắn. FR-05, FR-09                                                 |
| **LAVIE-03**      | Panel Artifacts, chạy Python/SQL, xuất tệp. FR-03, FR-04, FR-06                                                                          |
| **LAVIE-04**      | Lavie trong lớp học: tài liệu lớp có trích dẫn, chính sách và khóa thi, gửi cho giáo viên, artifact → lớp. FR-11                         |
| **LAVIE-05**      | Giọng nói: nhập giọng nói, nghe đọc, Live Voice Mode. FR-08                                                                              |
| **LAVIE-06**      | Phân tích dữ liệu (Python chạy ở client như một tool) + tạo ảnh. FR-07                                                                   |
| **LAVIE-07**      | Skills chỉ đọc, bộ nhớ học tập, sổ lỗi sai, chip gợi ý câu tiếp theo. FR-10                                                              |

---

## 9. Tiêu chí Nghiệm thu Tổng thể (`Definition of Done`)

1. `pnpm verify` (`format:check`, `api:check`, `lint`, `typecheck`, unit Web/UI/API-client, Go unit + integration PostgreSQL 17 kiểm tra grants chính xác và IDOR) đạt `PASS`.
2. Các cổng bundle (`check-client-bundle-security`, `check-classroom-tools-bundle`, `check-whiteboard-performance-bundle`, **`check-lavie-bundle`**) đạt `PASS`: `0` lộ secret, entry `+0` byte.
3. Playwright E2E với FakeProvider phủ các luồng của lát, kiểm tra trợ năng axe (`0` lỗi serious) và luồng chỉ dùng bàn phím.
4. Smoke staging do Reviewer kỹ thuật chạy (stream dài không bị buffer, Dừng, kill switch, usage/cost) trước khi bật cho tenant.
5. Trước khi mở cho học sinh thật: `LAVIE-EVAL-01` đạt mục tiêu `NFR-LAVIE-10` và hoàn tất các việc pháp lý `NFR-LAVIE-09`.
