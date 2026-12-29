# ADR 0049: Lavie AI — monolith orchestration, official providers, SSE streaming, inline artifacts and minor-safe defaults

- Status: Accepted
- Date: 2026-12-02
- Scope: `LAVIE-01..07` (trợ lý Lavie AI trong `/app/messages`), `LAVIE-EVAL-01`
- Extends: ADR-0003 (Go modular monolith), ADR-0005 (BFF session), ADR-0011 (Render + Pages proxy), ADR-0015 (feature/quota), ADR-0018 (outbox worker), ADR-0026/0027 (B2 upload intent/presigned), ADR-0029 (client drafts), ADR-0043 (opaque sandbox), ADR-0045 (Files/PDF), ADR-0046 (message embeds)
- Supersedes: phần "Lavie AI: Hugging Face Space Free hoặc API có hard free quota" trong ADR-0007; bảng nhà cung cấp và lộ trình trong bản nháp `LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md` ngày 2026-12-01
- Reference Research: [LAVIE_00_RESEARCH_AND_IMPLEMENTATION_PLAN.md](../LAVIE_00_RESEARCH_AND_IMPLEMENTATION_PLAN.md), `.tmp/lavie-00-eb55577/RESEARCH.md`

## Context

TutorHub cần một trợ lý AI trong Tab Tin nhắn với trải nghiệm ngang các trợ lý AI phổ biến: chat streaming, artifact chạy trực tiếp, đọc ảnh/tệp, xuất tệp, giọng nói và tạo ảnh. Trợ lý này phải phục vụ học sinh dưới 18 tuổi, chạy trên hạ tầng alpha hiện có và giữ cô lập theo tenant. Hạ tầng gồm Cloudflare Pages + Pages Function proxy, Go Core API trên Render Free (không có durable worker), Neon (runtime role không có `DELETE`) và B2.

Nghiên cứu LAVIE-00 rút ra năm dữ kiện ràng buộc quyết định:

1. Core API đặt `WriteTimeout` 30 s, và wrapper `statusRecorder` không triển khai `http.Flusher`. Probe tái hiện cho thấy stream bị cắt đúng ở timeout, còn `w.(http.Flusher)` không đẩy byte nào ra (502 qua Pages Function). `http.ResponseController` cộng với deadline cuộn thì stream đủ, không bị buffer qua handler proxy, và việc client hủy lan tới upstream.
2. Gateway bán lại token "lấy từ gói ChatGPT Pro" vi phạm điều khoản OpenAI (Sign in with ChatGPT Terms §3.1). Bên bán không có pháp nhân, DPA hay chính sách dữ liệu.
3. Điều khoản Gemini API cấm dùng trong dịch vụ "likely to be accessed by individuals under the age of 18". OpenAI và Anthropic cho phép phục vụ người dưới 18 nếu có safeguard; OpenAI yêu cầu ZDR trước khi xử lý dữ liệu trẻ dưới 13 tuổi.
4. Trả code bên trong JSON tool-call làm giảm chất lượng code (Aider 2024). Streamdown nặng 170–250 KB gzip và cần Tailwind. Mermaid nặng ~930 KB gzip.
5. Nghị định 13/2023 đã được thay bằng Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (hiệu lực 1/1/2026). Luật Trí tuệ nhân tạo 134/2025/QH15 (hiệu lực 1/3/2026) yêu cầu công bố tương tác với AI và gắn nhãn nội dung do AI tạo.

## Decision

### 1. Kiến trúc

- Lavie là module `internal/modules/lavie` trong Go Core API. **Không** thêm service, Worker điều phối hay process mới cho `LAVIE-01..05`.
- Module sở hữu: phân quyền theo `(tenant_id, owner_user_id)`, feature/quota/chi phí, dựng ngữ cảnh, chính sách prompt có version, gọi provider, parse luồng, lưu trữ, moderation và cấp phiên voice.
- Provider đứng sau các port `ChatProvider`, `TranscribeProvider`, `SpeechProvider` (TTS phía server: ở `LAVIE-05` bật `fake` cho dev/test và `disabled` ở staging/prod để ưu tiên `speechSynthesis` trình duyệt trong khi chờ đánh giá giọng neural tiếng Việt, loại bỏ dòng `/v1/audio/speech` tắt `2027-01-06`), `ImageProvider`, `VoiceSessionManager` (mở và đóng phiên Live Voice), `ModerationProvider`. Adapter gồm `fake` (tất định, cấm ở production), `openai`, `anthropic`. Tên model thật chỉ nằm trong cấu hình alias (`fast`, `standard`, `deep`, `voice`, `transcribe`).
- Nội dung có thể thực thi do AI sinh ra chỉ chạy trong sandbox opaque của ADR-0043, trên **origin riêng không cùng site** với `tutorhub.vn`, với `connect-src 'none'` và thư viện phục vụ tĩnh từ origin đó.
- **Voice realtime (`gpt-live-1.1`, cập nhật Phase 0 `LAVIE-05A` ngày `2026-12-03`)**: luồng âm thanh đi **WebRTC trực tiếp trình duyệt ↔ nhà cung cấp** (Render không relay và không lưu audio), còn bước bắt tay đi theo mô hình **SDP offer/answer qua server** (`POST https://api.openai.com/v1/live/sessions`) thay cho `/v1/realtime/client_secrets` (vốn cho phép một khóa mở nhiều phiên và để client ghi đè cấu hình). Trình duyệt gửi `sdp_offer` tạm thời (`<= 64 KiB`, chỉ xử lý trong RAM, không log và không ghi DB) lên Core API; Core API giữ kín `LAVIE_OPENAI_API_KEY`, khóa cứng `model`, `store: false`, `idle_timeout_s`, `instructions`, `voice`, `tools: []` cùng danh sách trắng sự kiện trên data channel, chỉ lưu `upstream_session_id` và trả `sdp_answer` về trình duyệt (không phát bất kỳ khóa hay bearer secret nào xuống client). Core API chủ động đóng phiên upstream (qua sideband `wss://.../live/sessions/{id}/attach` gửi `session.close`) khi chạm trần giây giữ chỗ hoặc khi `/complete`, khôi phục/đóng phiên mồ côi sau restart, và hạch toán sàn phí khởi tạo `15` giây của GPT-Live vào `cost_micros_usd` để bảo vệ ngân sách toàn hệ thống. LiveKit Agents chỉ được xem xét lại khi có host worker bền và nhu cầu agent voice phía server.

### 2. Nhà cung cấp

- **OpenAI API chính thức** (`https://api.openai.com/v1/responses`) là nhà cung cấp chính; **Anthropic** là dự phòng. Fallback chỉ diễn ra trước token đầu tiên, tối đa một lần, và ghi nhận provider thật.
- Khi gọi OpenAI chính thức: các endpoint có trạng thái (`Responses API` `/v1/responses`, `Live API` `/v1/live/sessions`) bắt buộc đặt `store:false`; các endpoint media phi trạng thái không khai báo trường `store` trong schema (`Audio Transcriptions` `/v1/audio/transcriptions`, `Images API` `/v1/images/generations` — không giữ application state và đủ điều kiện ZDR trên project được duyệt) tuân theo chính sách lưu giữ riêng của từng endpoint (với `Images API`, gửi `safety_identifier` dạng HMAC trong JSON body, `moderation:"auto"`, `n:1`, `output_format:"png"`). Mọi request chính thức đều gắn `safety_identifier` = HMAC-SHA256 của `(tenant_id, user_id)` với khóa riêng (qua trường JSON hoặc header `OpenAI-Safety-Identifier` tùy schema từng API). Không bao giờ gửi tên, email, OIDC subject, IP hay ID nội bộ dạng thô tới bất kỳ endpoint nào.
- **Gemini API không được dùng** trong luồng có học sinh. Vertex AI chỉ được đưa vào sau khi pháp chế xác nhận điều khoản GA.
- **Chính sách `LAVIE_OPENAI_BASE_URL` (Quyết định chủ dự án `2026-12-02`)**:
  - Cho phép cấu hình `LAVIE_OPENAI_BASE_URL` tùy chỉnh (gọi `{TrimRight(baseURL, "/")}/responses`, bắt buộc HTTPS host công khai hợp lệ) kèm `LAVIE_OPENAI_CUSTOM_BASE_URL_OWNER_TEST_ONLY=true` **chỉ ở môi trường `APP_ENV != "production"` để chủ dự án tự kiểm thử cá nhân khi chưa có dữ liệu học sinh thật** (cho phép tắt gửi `store`/`safety_identifier` nếu endpoint tùy chỉnh từ chối trường mở rộng và dùng `LAVIE_MODERATION_PROVIDER=local_only`).
  - Khi `APP_ENV == "production"` hoặc khi mở cho bất kỳ học sinh thật nào: **bắt buộc** dùng OpenAI/Anthropic chính thức (`LAVIE_OPENAI_BASE_URL` khác `https://api.openai.com/v1` hoặc bật cờ custom ở `production` sẽ bị từ chối fail-closed `503`). CI và E2E luôn dùng adapter `fake`.
- Trước khi mở cho học sinh thật (độ tuổi tối thiểu **13+**): OpenAI/Anthropic DPA, yêu cầu ZDR, cập nhật thông báo quyền riêng tư, và hồ sơ TIA/DPIA theo Luật 91/2025.

### 3. Streaming

- `POST /api/v1/tenants/{tenant_id}/lavie/runs` trả `text/event-stream` theo giao thức sự kiện `lavie.v1`: `run.started`, `reasoning.status`, `text.delta`, `artifact.started|delta|completed`, `tool.call`, `image.started|completed`, `thread.updated`, `run.completed`, `run.error`.
- Lỗi trước khi mở stream dùng Problem Details. Lỗi sau khi đã mở stream dùng `run.error`.
- Writer SSE dùng `http.ResponseController` (Flush + `SetWriteDeadline` cuộn theo từng sự kiện), heartbeat comment 15 s, trần thời lượng mỗi run, `Cache-Control: no-store, no-transform`, không nén.
- Client đọc stream bằng `fetch` + `ReadableStream` (cần `POST` + CSRF). Nút Dừng thực hiện cả abort lẫn `POST …/cancel` idempotent.
- Generation gắn với request. Client rớt kết nối thì hủy lệnh gọi provider và lưu phần đã có với trạng thái `interrupted`; checkpoint nội dung định kỳ.
- Generation nền và resume sau khi đóng tab chỉ triển khai khi worker bền của ADR-0018 được provision.

### 4. Artifact

- Model chèn khối `<lavie-artifact key type title [language]>…</lavie-artifact>` chứa nội dung thô ngay trong luồng Markdown. Không bọc code trong JSON tool-call.
- Parser trạng thái ở Go tách khối thành sự kiện `artifact.*` và thay bằng token tham chiếu trong text.
- Loại cho phép: `html`, `react`, `svg`, `mermaid`, `markdown`, `code`, `quiz` (`quiz` render native từ JSON đã validate).
- Giới hạn: ≤ 256 KB mỗi phiên bản, ≤ 4 artifact mỗi câu trả lời. Thẻ hỏng thì hạ cấp thành code block.
- Phiên bản là append-only.

### 5. Client

- Toàn bộ Lavie là lazy chunk; entry bundle +0 byte; có gate bundle riêng.
- Renderer: `marked` lexer + `remend` + React renderer, không `innerHTML`. HTML thô hiển thị như text. Ảnh Markdown remote chỉ hiện dạng link. Link chỉ cho `http/https`. KaTeX lazy với `trust:false`. Code block tái dùng `ChatCodeBlock`.
- Mermaid và thư viện artifact chỉ tải trong sandbox origin.
- PDF xuất bằng print stylesheet. DOCX/XLSX dùng thư viện lazy (`docx`, `write-excel-file`). Không dùng npm `xlsx` 0.18.5, `jspdf` hay `exceljs`.
- STT dùng API phía server, không dùng Web Speech recognition: Chrome gửi audio tới Google mà không có DPA. Đọc to dùng `speechSynthesis` trước, neural TTS server sau.

### 6. Dữ liệu

- Hội thoại là cây: `lavie_messages.parent_message_id`, và `lavie_threads.current_leaf_message_id` trỏ nhánh đang xem. Sửa câu hỏi hoặc thử lại tạo nút anh em.
- Mọi bảng có `tenant_id` với khóa ngoại hợp phần. `REVOKE ALL FROM PUBLIC`. Runtime có `SELECT`/`INSERT` và `UPDATE` theo danh sách cột; không có `DELETE`/`TRUNCATE`.
- Purge dùng hàm `SECURITY DEFINER` + login maintenance riêng + lịch GitHub Actions, theo mẫu retention hiện có.
- Không lưu audio. Tệp tải lên lưu ở B2 qua upload intent (`lavie/`, 30 ngày); ảnh AI tạo lưu ở B2 qua `PutVersioned` của server (`lavie-images/`, lifecycle riêng 90 ngày; `inline_dev` khi dev/test), đều có `retention_until`.
- Chi phí và usage ghi theo message và tổng hợp vào `lavie_usage_daily`. Quota và feature đi qua catalog ADR-0015: `lavie_ai` mặc định **tắt**, guardrail ngân sách toàn cục fail closed.

### 7. An toàn và liêm chính học thuật

- Độ tuổi tối thiểu sử dụng Lavie là **13+**. Vai trò học sinh luôn áp dụng hồ sơ vị thành niên, không phụ thuộc ngày sinh. Chế độ mặc định của học sinh là **Gia sư (Socratic)**, nhưng học sinh vẫn chuyển sang **Giải chi tiết** được trừ khi tổ chức hoặc lớp khóa `lavie_student_full_solutions`.
- Tổ chức và lớp có thể khóa lời giải đầy đủ. Khóa thi theo lớp (`exam_lock_until`) được thực thi ở server.
- Tạo ảnh AI (từ Lát 06, khi workspace bật `lavie_image_generation`): bật sẵn cho **cả Học sinh và Giáo viên**, bắt buộc qua kiểm duyệt tự động hai chiều (moderation prompt đầu vào + moderation ảnh kết quả `<= 10 MiB` + hồ sơ an toàn vị thành niên với học sinh). Tuân thủ nguyên tắc xác nhận hành động ghi (§7 dưới đây): server **chỉ** giữ chỗ hạn mức `lavie_images_per_member_per_day`, gọi `ImageProvider` và ghi PNG lên B2 khi request gửi kèm trường xác nhận `image_generation` rõ ràng từ người dùng (không cho model tự gọi tool tạo ảnh trong lượt chat thường để chặn prompt injection từ tệp/trích dẫn không tin cậy; khi chưa bật `image_generation`, model chỉ gợi ý câu lệnh ảnh trong lời trả lời để người dùng xác nhận).
- Moderation đầu vào chạy song song và giữ token tới khi có kết quả. Vi phạm nặng ⇒ `blocked`, kèm tài nguyên hỗ trợ (Tổng đài 111), và sự kiện an toàn không chứa nội dung.
- Nội dung tệp, tin nhắn và kết quả tool là dữ liệu không tin cậy, được bọc tách khỏi chỉ thị.
- Tool chỉ đọc. Mọi hành động ghi cần người dùng xác nhận và server tái kiểm quyền.
- Skills là gói first-party có version, được review trong repo.
- Mọi bề mặt công bố "Lavie là AI và có thể sai". Ảnh và âm thanh do AI tạo được gắn nhãn.
- Không log prompt, câu trả lời hay tên tệp.

### 8. Chất lượng

- `LAVIE-EVAL-01` (bộ câu hỏi tiếng Việt Toán/Lý/Hóa/Code/Sư phạm/An toàn, chấm tự động + LLM-judge khác nhà cung cấp + 10% chấm tay) là cổng bắt buộc trước khi mở cho học sinh.
- Đổi model alias hoặc prompt policy phải chạy lại bộ eval và không được tụt quá 2 điểm %.

## Consequences

- Không phát sinh service hay chi phí hạ tầng mới cho tới pilot. Chi phí biến đổi ước ~$0.9–1.2/MAU/tháng và bị chặn bởi quota cùng guardrail.
- Core API cần tiện ích SSE dùng chung. Bất kỳ endpoint streaming tương lai nào cũng phải dùng nó, không dùng type assertion `http.Flusher`.
- Phụ thuộc nhà cung cấp Mỹ ⇒ phải quản lý chuyển dữ liệu xuyên biên giới. Alias model giúp đổi model khi provider khai tử (TTS, `gpt-5-mini` đã có lịch tắt) mà không đổi contract.
- Render Free chấp nhận được cho private alpha. Cold start, deploy hay restart giữa stream cho ra `interrupted` + Thử lại. Phải nâng gói luôn bật trước pilot.
- Một instance API cho phép registry hủy trong bộ nhớ. Khi scale ngang phải chuyển sang cờ hủy trong DB.
- Sandbox origin riêng là hạ tầng tĩnh bổ sung (Cloudflare Pages Free).

## Alternatives rejected

| Phương án                                     | Lý do                                                                                                        |
| :-------------------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| Điều phối AI trên Cloudflare Worker           | Nhân đôi xác thực, quyền và quota ngoài monolith (trái ADR-0003). Lợi ích cold start không riêng của Lavie   |
| Dịch vụ AI Python riêng / LiveKit Agents ngay | Cần host worker bền và thêm service vận hành. Voice WebRTC trực tiếp đạt mục tiêu độ trễ mà không cần worker |
| Nhúng LibreChat / Open WebUI / LobeChat       | Khác stack, giấy phép có điều khoản branding hoặc riêng, không áp được mô hình tenant/ACL                    |
| Tool-call JSON cho artifact                   | Giảm chất lượng code, phụ thuộc cơ chế streaming tool của từng provider, cần vòng request thứ hai            |
| Streamdown + Shiki                            | 170–1.780 KB gzip, cần Tailwind                                                                              |
| Gemini Developer API (rẻ, Live API tốt)       | Điều khoản cấm dịch vụ có người dưới 18 truy cập                                                             |
| Gateway token gói ChatGPT bán lại             | Vi phạm điều khoản, không có pháp nhân/DPA, không ổn định                                                    |
| Web Speech recognition cho STT                | Audio của học sinh đi tới Google mà không có DPA; chất lượng không đồng đều giữa trình duyệt                 |
| jsPDF / exceljs / npm `xlsx`                  | Nặng, hoặc bản npm đã ngừng cập nhật và có CVE; print-to-PDF và `write-excel-file` đủ dùng                   |

## Review gates

- Chuyển `Accepted` khi chủ dự án chốt các câu hỏi §13 của tài liệu LAVIE-00, đặc biệt câu 1–5.
- Xem lại khi: cần generation nền (worker bền có sẵn), cần voice agent có tool phía server, nghị định hướng dẫn Luật AI 134/2025 xếp AI giáo dục vào mức rủi ro cao, OpenAI/Anthropic đổi chính sách retention hoặc minors, hoặc chi phí thực vượt 150% dự toán trong 2 tháng liên tiếp.
