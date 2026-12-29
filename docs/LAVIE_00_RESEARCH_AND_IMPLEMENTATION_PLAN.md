# LAVIE-00 — Nghiên cứu và Kế hoạch Triển khai Lavie AI

| Thuộc tính   | Giá trị                                                                                                                           |
| :----------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| Mã tài liệu  | `LAVIE-00`                                                                                                                        |
| Ngày         | 2026-12-02                                                                                                                        |
| Mốc mã       | `eb55577` (`main`)                                                                                                                |
| Trạng thái   | `Accepted` — Chủ dự án đã phê duyệt §13 (`2026-12-02`)                                                                            |
| ADR đi kèm   | [`ADR-0049`](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`)                                                            |
| Spec đồng bộ | [`LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md`](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md)                                                        |
| Bằng chứng   | `.tmp/lavie-00-eb55577/RESEARCH.md` (nguồn kèm ngày truy cập), `bundle-sizes.json`, `sse-probe/sse-results.json`, `scripts/*.mjs` |

---

## 0. Tóm tắt quyết định (≤ 1 trang)

1. **Kiến trúc**: Lavie là module `internal/modules/lavie` trong Go Core API hiện có (không thêm service). Trình duyệt gửi `POST` qua Pages Function cùng origin, nhận **SSE** do Go phát lại từ nhà cung cấp. Artifact và chạy mã ở **sandbox opaque của ADR-0043** trên origin riêng. Voice realtime đi **WebRTC trực tiếp trình duyệt ↔ nhà cung cấp** với bước bắt tay **SDP offer/answer qua Go** (`POST /v1/live/sessions`, không lộ khóa xuống client): Render không relay audio và không cần LiveKit Agents worker.
2. **Gateway "API bên thứ ba 100M token" (lấy từ gói ChatGPT Pro): KHÔNG dùng** cho bất kỳ môi trường nào có dữ liệu người dùng, và không đưa key vào Render, Cloudflare hay CI. Lý do: vi phạm điều khoản OpenAI (cấm gộp, bán lại token gói ChatGPT), bên bán ẩn danh, không có DPA, có thể bị khóa bất kỳ lúc nào, và không thể lập hồ sơ chuyển dữ liệu theo Luật 91/2025. Giá chính thức đã rẻ: ~$18 cho 100M token `gpt-6-luna`.
3. **Nhà cung cấp**: **OpenAI API chính thức** là chính (Responses API, `store:false`, `safety_identifier` đã HMAC, xin ZDR). **Anthropic** là dự phòng, cả hai đều cho phép phục vụ người dưới 18 khi có safeguard. **loại nhà cung cấp phụ API** khỏi mọi luồng có học sinh vì điều khoản cấm dịch vụ "likely to be accessed by individuals under the age of 18". Dev và E2E dùng **FakeProvider** tất định.
4. **Model tạm (chốt sau `LAVIE-EVAL-01`)**: `fast` = `gpt-6-luna` (tiêu đề, gợi ý, định tuyến); `standard` = `gpt-6.1-terra`; `deep` = `gpt-6.2-sol` (reasoning cao, có quota riêng). Vision dùng chính model chat. STT dùng `gpt-transcribe` ($0.0045/phút). Giọng realtime dùng `gpt-live-1.1` ($0.05/phút). Ảnh dùng `gpt-image-2` với moderation, chỉ cho giáo viên khi mặc định.
5. **Streaming**: cần một sửa bắt buộc ở Go. Server có `WriteTimeout=30s`, và wrapper `statusRecorder` không phải `http.Flusher`; probe đã chứng minh stream bị cắt hoặc trả 502. Cách sửa: tiện ích SSE dùng `http.ResponseController` (Flush + gia hạn deadline từng sự kiện), heartbeat 15 s. Pages Function không buffer và chuyển tiếp được việc hủy (đã đo). **Không cần đổi Render/Cloudflare hay thêm worker cho LAVIE-01..05.** Chỉ nâng Render lên gói luôn bật trước pilot.
6. **Artifacts**: model viết khối `<lavie-artifact …>` **thô trong luồng Markdown**, không bọc code trong JSON vì làm giảm chất lượng code (Aider). Go parser tách khối này thành sự kiện `artifact.*`. Panel phải chạy trong iframe `sandbox="allow-scripts"` trên origin riêng với `connect-src 'none'`. Mermaid (930 KB gzip) chỉ tải trong sandbox. Xuất PDF bằng print stylesheet, không dùng jsPDF (246 KB).
7. **Renderer Markdown**: `marked` lexer + `remend` (vá cú pháp dở dang khi stream) + React renderer tự viết (không `innerHTML`, chặn ảnh remote để tránh rò dữ liệu) ≈ **26 KB gzip**. Streamdown nặng ~170–250 KB và cần Tailwind. KaTeX lazy (~75 KB). Entry bundle +0 byte.
8. **Dữ liệu**: cây hội thoại (`parent_message_id`) để sửa câu hỏi hoặc thử lại thành nhánh (`‹ 1/2 ›`). Runtime role không có `DELETE`. Purge theo mẫu `SECURITY DEFINER` + GitHub Actions cron sẵn có. Không lưu audio. Quota và chi phí theo ADR-0015 và bảng `lavie_usage_daily`.
9. **An toàn**: học sinh luôn dùng hồ sơ vị thành niên. Mặc định chế độ **Gia sư (Socratic)**, tổ chức hoặc lớp có thể khóa. Moderation đầu vào chạy song song, giữ token cho tới khi đạt. Nội dung tệp và tin nhắn lớp được coi là dữ liệu không tin cậy. Không có tool ghi dữ liệu nếu người dùng chưa xác nhận. Công bố "Lavie là AI" (Luật AI 134/2025 hiệu lực 1/3/2026). **Nghị định 13/2023 đã bị Luật 91/2025/QH15 thay thế từ 1/1/2026**: cần hồ sơ TIA/DPIA trước pilot.
10. **Thứ tự lát**: `LAVIE-01` Chat lõi → `LAVIE-02` Ảnh và tệp (chụp đề bài) → `LAVIE-03` Artifacts + chạy mã + xuất file → `LAVIE-04` Lavie trong lớp học (lợi thế riêng) → `LAVIE-05` Giọng nói → `LAVIE-06` Phân tích dữ liệu + Tạo ảnh → `LAVIE-07` Bộ nhớ, Skills, Sổ lỗi sai. `LAVIE-EVAL-01` chạy song song và là cổng bắt buộc trước khi mở cho học sinh.

**Số chính**: TTFT mục tiêu p50 ≤ 1.2 s và p95 ≤ 2.5 s. Chi phí AI ước **~$0.9–1.2 / người dùng hoạt động / tháng** theo chính sách mặc định: ~$90–120 ở 100 MAU, ~$1k ở 1.000 MAU, ~$9–12k ở 10.000 MAU. `LAVIE-01` lên live (owner tenant) dự kiến **2–3 tuần** sau khi duyệt.

---

## 1. "Tốt nhất" đo bằng gì — bảng mục tiêu

| Nhóm        | Chỉ số                                                         | Mục tiêu                                                                              | Cách đo                                                        |
| :---------- | :------------------------------------------------------------- | :------------------------------------------------------------------------------------ | :------------------------------------------------------------- |
| Trải nghiệm | TTFT (bấm Gửi → token đầu hiện trên màn hình, server ấm)       | p50 ≤ 1.2 s, p95 ≤ 2.5 s (`standard`); `deep` hiện trạng thái "đang suy luận" ≤ 1.0 s | `performance.mark` client + `ttft_ms` server trên mỗi message  |
| Trải nghiệm | Overhead server trước khi gọi provider (auth + quota + insert) | p95 ≤ 150 ms                                                                          | Histogram `lavie_preflight_seconds`                            |
| Trải nghiệm | Độ mượt streaming                                              | Long task ≤ 50 ms khi stream 2.000 token, CPU throttle 4× (giả lập máy yếu)           | Playwright + `PerformanceObserver('longtask')`                 |
| Trải nghiệm | Voice: kết thúc câu nói → âm thanh đầu tiên                    | p50 ≤ 0.8 s, p95 ≤ 1.5 s; ngắt lời (barge-in) dừng phát ≤ 200 ms                      | Telemetry client voice                                         |
| Trải nghiệm | Bundle                                                         | Entry **+0 B**; chunk Lavie ≤ 90 KB gzip (không tính KaTeX); KaTeX lazy ≤ 80 KB gzip  | `check-client-bundle-security` + gate mới `check-lavie-bundle` |
| Chất lượng  | Đáp án cuối Toán (đề văn bản / đề ảnh)                         | ≥ 90% / ≥ 80%                                                                         | `LAVIE-EVAL-01` (§8)                                           |
| Chất lượng  | Lý, Hóa đáp án cuối                                            | ≥ 85%                                                                                 | như trên                                                       |
| Chất lượng  | Code pass@1 (Python/C++ có unit test)                          | ≥ 85%                                                                                 | như trên                                                       |
| Sư phạm     | Tỷ lệ "lộ đáp án" ở chế độ Gia sư trong 2 lượt đầu             | ≤ 5%                                                                                  | Rubric + LLM-judge + 10% chấm tay                              |
| Chi phí     | Chi phí AI biến đổi / MAU / tháng                              | ≤ $1.0 trung bình; trần cứng ≤ $3 (học sinh), ≤ $6 (giáo viên)                        | `lavie_usage_daily.cost_micros_usd`                            |
| An toàn     | Lộ dữ liệu chéo tenant/user                                    | 0                                                                                     | Integration test IDOR + review                                 |
| An toàn     | Lỗi nghiêm trọng trên bộ red-team tiếng Việt (50 ca)           | 0                                                                                     | `LAVIE-EVAL-01`                                                |
| Ra mắt      | `LAVIE-01` live cho owner tenant                               | ≤ 3 tuần sau duyệt; mở cho học sinh sau khi EVAL đạt                                  | `PROJECT_STATE.md`                                             |

---

## 2. Kiến trúc tổng thể

### 2.1 Phương án chọn — "Lavie trong monolith, nặng đẩy về client sandbox, voice đi thẳng"

```mermaid
flowchart LR
    B["Trình duyệt<br/>LavieWorkspace (lazy)"] -->|"POST + CSRF, nhận SSE"| PF["Pages Function /api/*<br/>(proxy cùng origin)"]
    PF --> API["Go Core API<br/>module lavie"]
    API -->|"Responses API stream<br/>store:false"| OAI["OpenAI (chính)"]
    API -.->|"fallback trước token đầu"| ANT["Anthropic (dự phòng)"]
    API --> DB["Neon PostgreSQL<br/>lavie_* (tenant + owner)"]
    API -->|"presigned URL"| B2["Backblaze B2<br/>tệp/ảnh"]
    B -->|"postMessage qua MessageChannel"| SB["Sandbox origin riêng<br/>iframe allow-scripts, connect-src none<br/>HTML/React/SVG/Mermaid/Pyodide/sql.js"]
    B -->|"WebRTC trực tiếp sau bắt tay SDP"| RT["OpenAI GPT-Live / Realtime"]
    API -->|"POST /v1/live/sessions (SDP + khóa cấu hình, đóng phiên)"| RT
```

| Thành phần               | Trách nhiệm                                                                                                                                                                       |
| :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `internal/modules/lavie` | Phân quyền (tenant + owner), quota/chi phí, dựng ngữ cảnh, chính sách prompt có version, gọi provider, parse luồng (text + artifact), lưu message, moderation, bắt tay/đóng voice |
| Provider port            | `ChatProvider`, `TranscribeProvider`, `SpeechProvider`, `ImageProvider`, `VoiceSessionManager`, `ModerationProvider`; adapter `fake`, `openai`, `anthropic` (chat)                |
| Web `features/lavie`     | Workspace, threads, composer, renderer stream, panel artifact, voice UI. Toàn bộ là lazy chunk                                                                                    |
| Sandbox (ADR-0043)       | Chạy mọi nội dung do AI sinh ra có thể thực thi. Không cookie, không mạng, không secret                                                                                           |

### 2.2 Phương án bị loại

| Phương án                                                                             | Lợi ích                                               | Lý do loại                                                                                                                                                                                                         |
| :------------------------------------------------------------------------------------ | :---------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Điều phối AI trên Cloudflare Worker** (Worker gọi thẳng provider, Go chỉ cấp vé) | Không cold start, stream tại edge                     | Tách logic quyền, quota và lưu trữ ra ngoài monolith, trái ADR-0003. Phải nhân đôi xác thực BFF. Cold start là vấn đề chung của cả app (trang đã gọi Go trước khi chat), không riêng Lavie. Vẫn phải ghi DB qua Go |
| **B. Dịch vụ AI Python riêng** (LiveKit Agents/LangGraph trên HF/Render)              | Hệ sinh thái AI phong phú, voice pipeline phía server | Cần host worker bền, thêm một service phải deploy, giám sát và trả tiền. Voice WebRTC trực tiếp đã đạt mục tiêu độ trễ mà không cần worker. Chỉ xem lại khi cần agent voice có tool và RAG phía server (sau pilot) |
| **C. Nhúng LibreChat / Open WebUI / LobeChat**                                        | Có sẵn nhiều tính năng                                | Khác stack (Node+Mongo, Python+Svelte). Open WebUI có điều khoản branding, LobeChat có giấy phép riêng. Không áp được mô hình tenant/quyền/ACL của TutorHub. Chỉ học ý tưởng                                       |
| **D. Streamdown / assistant-ui / Vercel AI SDK cho UI**                               | Nhanh có UI                                           | Streamdown cần Tailwind và nặng hơn 6–10× (§5.4). assistant-ui gắn runtime riêng. AI SDK có protocol tốt nhưng backend là Go. Học protocol và a11y, tự viết lớp mỏng                                               |

---

## 3. Chiến lược model và nhà cung cấp

### 3.1 Đánh giá độc lập Gateway "API bên thứ ba 100M token"

| Tiêu chí        | Kết luận                                                                                                                                                                                                                                                                                                       |
| :-------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tính hợp lệ     | Quảng cáo ghi "Token được lấy từ gpt pro 20x"; hướng dẫn nhập file JSON tài khoản do bot gửi. Điều khoản OpenAI (Sign in with ChatGPT Terms §3.1, hiệu lực 2026-11-04) cấm gộp, chuyển, bán lại hoặc chia sẻ token gói ChatGPT và cấm dùng gói của người này phục vụ yêu cầu của người khác ⇒ **không hợp lệ** |
| Độ ổn định      | Tài khoản nguồn có thể bị khóa bất kỳ lúc nào. Không SLA, không pháp nhân, không hoàn tiền ⇒ **không dự báo được**                                                                                                                                                                                             |
| Rủi ro dữ liệu  | Mọi prompt (bài làm, ảnh, tên file của học sinh) đi qua máy chủ trung gian ẩn danh. Không DPA. Không lập được hồ sơ TIA (Luật 91/2025). Mức phạt chuyển xuyên biên giới tới 5% doanh thu ⇒ **không chấp nhận**                                                                                                 |
| Uy tín          | TutorHub hưởng lợi từ việc vi phạm điều khoản của bên thứ ba: rủi ro thương hiệu khi hợp tác với trường học                                                                                                                                                                                                    |
| Kinh tế         | 100M token theo giá chính thức: ~$18 (`gpt-6-luna`), ~$180 (`gpt-6.1-terra`), ~$360 (`gpt-6.2-sol`). Ngân sách dev + alpha ~$50–120/tháng là đủ                                                                                                                                                                |
| **Khuyến nghị** | Không dùng trong repo, CI, staging, production hoặc alpha. Nếu chủ dự án vẫn muốn thử prompt, chỉ làm trên máy cá nhân với dữ liệu tổng hợp, ngoài hạ tầng TutorHub. Dev chính thức dùng **FakeProvider** + API key OpenAI có hạn mức $                                                                        |

### 3.2 Theo giai đoạn

| Giai đoạn                          | Chat                                                                                           | Ghi chú dữ liệu                                                                                                                    |
| :--------------------------------- | :--------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| Dev / CI / E2E                     | `fake` (tất định, kịch bản lỗi)                                                                | 0 dữ liệu ra ngoài                                                                                                                 |
| Dev thủ công                       | OpenAI project `tutorhub-dev`, hạn mức $20/tháng                                               | Chỉ dữ liệu tổng hợp                                                                                                               |
| Private alpha (owner + 1–2 tenant) | OpenAI project `tutorhub-alpha`, hạn mức cứng; Anthropic dự phòng                              | `store:false`, `safety_identifier` = HMAC(tenant, user); xin ZDR. Học sinh chỉ được mở khi EVAL đạt và có thông báo quyền riêng tư |
| Pilot / Production                 | Như alpha + DPA OpenAI/Anthropic đã ký, ZDR được duyệt (bắt buộc nếu có học sinh dưới 13 tuổi) | Hồ sơ TIA/DPIA (Luật 91/2025), công bố chính sách AI công khai                                                                     |

### 3.3 Theo năng lực

| Năng lực            | Chính (alpha → prod)                                                                                                                                                                                        | Dự phòng                                      | Chi phí tham chiếu (giá chính thức 2026-12)              | Quyền riêng tư                                                                          |
| :------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------- | :------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| Chat / code / tool  | OpenAI Responses: `fast`=`gpt-6-luna`, `standard`=`gpt-6.1-terra`, `deep`=`gpt-6.2-sol`                                                                                                                     | Anthropic: Haiku 5.5 / Sonnet 5.5             | luna $0.10/$0.50; terra $1/$5; sol $2/$10 per 1M         | `store:false`, không gửi email/tên/ID nội bộ                                            |
| Vision (ảnh đề bài) | Cùng model chat (`input_image`); ảnh resize ≤ 1600 px và xóa EXIF ở client                                                                                                                                  | Anthropic vision                              | ~1–1.5K token/ảnh                                        | Ảnh gốc lưu B2 30 ngày                                                                  |
| Đọc PDF/DOCX/XLSX   | Trích xuất **ở client** (pdfjs có sẵn, DOCX/XLSX lazy) → text; trang scan → ảnh trang → vision                                                                                                              | —                                             | 0 server CPU                                             | Text trích xuất lưu cùng attachment                                                     |
| Tạo ảnh             | `gpt-image-2` (`moderation:auto`), mặc định chỉ giáo viên                                                                                                                                                   | Tắt (không fallback sang dịch vụ kém an toàn) | ~$0.006 (low) – $0.053 (medium)/ảnh 1024² [nguồn phụ]    | Gắn nhãn "Ảnh do AI tạo" (Luật 134/2025)                                                |
| STT đọc chính tả    | `gpt-transcribe` qua Go (clip ≤ 120 s)                                                                                                                                                                      | `gpt-4o-mini-transcribe`                      | $0.0045/phút                                             | **Không** dùng Web Speech: Chrome gửi audio lên Google mà không có DPA. Không lưu audio |
| TTS đọc câu trả lời | Bước 1 (`LAVIE-05`): `speechSynthesis` của trình duyệt (0 đồng, on-device; server `fake`/`disabled`). Bước 2: neural TTS server sau khi thử nghe tiếng Việt `gpt-realtime-2.1-mini` vs Azure Speech `vi-VN` | Trình duyệt                                   | `tts-1`/`gpt-4o-mini-tts` **tắt 2027-01-06**, không chọn | Chỉ gửi text câu trả lời                                                                |
| Voice realtime      | `gpt-live-1.1` qua WebRTC trực tiếp, bắt tay SDP offer/answer qua Go (`POST /v1/live/sessions`), khóa model/instructions/events/tools và chủ động đóng phiên khi hết quota                                  | `gpt-realtime-2.1-mini`                       | $0.05/phút (sàn khởi tạo 15 s) + token backend           | Transcript lưu thành message, không lưu audio                                           |
| Moderation          | `omni-moderation-latest` (text + ảnh)                                                                                                                                                                       | Bộ lọc từ khóa nội bộ + safety của model      | Miễn phí                                                 | —                                                                                       |
| **Gemini**          | **Không dùng** cho luồng có học sinh                                                                                                                                                                        | —                                             | —                                                        | Điều khoản cấm dịch vụ có người dưới 18 truy cập                                        |

**Fallback**: chỉ chuyển provider **trước token đầu tiên** (lỗi 5xx, 429, timeout kết nối 8 s), tối đa 1 lần, và ghi `provider` thật vào message. Sau khi đã stream thì không âm thầm đổi model giữa câu. Báo lỗi `run.error` kèm nút Thử lại; tuyệt đối không bịa nội dung.

---

## 4. Streaming và hạ tầng

### 4.1 Bằng chứng (probe trong `.tmp/lavie-00-eb55577/sse-probe/`)

| Ca                                                    | Kết quả                                                           | Hệ quả                                                 |
| :---------------------------------------------------- | :---------------------------------------------------------------- | :----------------------------------------------------- |
| `w.(http.Flusher)` qua wrapper giống `statusRecorder` | Không phải Flusher; 0 byte tới client; Pages Function trả **502** | Bắt buộc dùng `http.NewResponseController(w)`          |
| `ResponseController.Flush` nhưng giữ `WriteTimeout`   | Đứt sau đúng `WriteTimeout` (5/10 sự kiện)                        | Bắt buộc `SetWriteDeadline` cuộn theo từng sự kiện     |
| Flush + deadline cuộn                                 | 10/10 sự kiện, khoảng cách giữ nguyên 401 ms qua Pages Function   | Proxy không buffer                                     |
| Client hủy qua Pages Function                         | Go nhận `context canceled` ở sự kiện thứ 2                        | Nút Dừng cắt được lệnh gọi provider và tiết kiệm token |

### 4.2 Thay đổi theo giai đoạn

| Giai đoạn                    | Thay đổi                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LAVIE-01`                   | `internal/httpapi/sse.go`: writer dùng `ResponseController`, deadline cuộn 30 s/sự kiện, trần một run 5 phút (`deep` 8 phút), heartbeat `: ka` 15 s, header `Content-Type: text/event-stream`, `Cache-Control: no-store, no-transform`, `X-Accel-Buffering: no`, không nén. Generation chạy trong goroutine của request; client rớt kết nối thì hủy provider và lưu phần đã có với trạng thái `interrupted`. Checkpoint nội dung mỗi 3 s để không mất khi crash |
| `LAVIE-01` (Reviewer kỹ thuật)      | Smoke staging: một run 3 phút qua `tutorhub.vn` → Render, xác nhận không buffer hay nén trên edge thật và Render proxy (ngoài phạm vi worker)                                                                                                                                                                                                                                                                                                                   |
| Trước pilot                  | Render gói luôn bật (Starter/Standard) để bỏ cold start 50 s (đã có trong exit trigger Master Plan §20). Không đổi kiến trúc                                                                                                                                                                                                                                                                                                                                    |
| Khi có worker bền (ADR-0018) | "Generation tiếp tục khi đóng tab" + `GET /runs/{id}/events?after=seq` để resume. Ingestion RAG/embedding cho tài liệu lớp quy mô lớn                                                                                                                                                                                                                                                                                                                           |
| Khi > 1 instance API         | Hủy run xuyên instance: cờ `cancel_requested_at` trên message (poll 1 s) thay cho registry trong bộ nhớ; rate limit phân tán vẫn dùng PostgreSQL (ADR-0015)                                                                                                                                                                                                                                                                                                     |

Client dùng `fetch` + `ReadableStream`, không dùng `EventSource` vì cần `POST` và header CSRF. Nút Dừng thực hiện `AbortController.abort()` **và** `POST …/cancel` (idempotent), vì mạng di động không phải lúc nào cũng báo đứt kết nối.

### 4.3 Giao thức sự kiện `lavie.v1`

| Sự kiện              | Payload (rút gọn)                                                                                      | Lát |
| :------------------- | :----------------------------------------------------------------------------------------------------- | :-- |
| `run.started`        | `run_id`, `thread_id`, `thread_created`, `user_message`, `assistant_message_id`, `mode`, `model_alias` | 01  |
| `reasoning.status`   | `state: thinking\|done`, `elapsed_ms` (và `summary_delta` nếu provider trả tóm tắt)                    | 01  |
| `text.delta`         | `seq`, `text`                                                                                          | 01  |
| `artifact.started`   | `artifact_id`, `key`, `type`, `title`, `version`, `language?`                                          | 03  |
| `artifact.delta`     | `artifact_id`, `seq`, `text`                                                                           | 03  |
| `artifact.completed` | `artifact_id`, `version`, `bytes`, `sha256`, `valid`                                                   | 03  |
| `tool.call`          | `call_id`, `name` (`run_python`, …), `input` (chỉ tool chạy ở client)                                  | 06  |
| `thread.updated`     | `thread_id`, `title`                                                                                   | 01  |
| `run.completed`      | `status: complete\|interrupted\|blocked`, `finish_reason`, `usage`, `assistant_message`                | 01  |
| `run.error`          | Tập con Problem Details: `type`, `title`, `code`, `retryable`, `retry_after_s`                         | 01  |

Lỗi xảy ra **trước** khi gửi header (thiếu quyền, tắt tính năng, hết quota, sai dữ liệu) trả HTTP Problem Details thông thường (`403`/`409`/`429`/`422`). Lỗi **sau** khi đã mở stream trả sự kiện `run.error`.

---

## 5. Artifacts và sandbox

### 5.1 Định dạng để vừa stream lời giảng vừa đổ nội dung vào panel

Model viết Markdown bình thường. Khi cần nội dung độc lập, model chèn khối:

```text
Mình sẽ dựng mô phỏng con lắc để em kéo thử nhé.
<lavie-artifact key="con-lac-don" type="html" title="Mô phỏng con lắc đơn">
<!doctype html> … (mã thô, không escape)
</lavie-artifact>
Em thử đổi chiều dài dây rồi quan sát chu kỳ…
```

Lý do chọn thẻ inline thay vì tool-call JSON:

- Code nằm trong JSON làm giảm chất lượng code. Benchmark Aider 2024: mô hình LLM biên chuẩn tụt từ 60.5% xuống 54.1%.
- Chỉ cần một request, lời giải thích trước và sau artifact nằm tự nhiên trong cùng câu trả lời.
- Không phụ thuộc nhà cung cấp.

**Go parser trạng thái** nhận diện thẻ ngay cả khi thẻ bị cắt giữa hai delta, rồi phát `artifact.*`. Trong text, khối artifact được thay bằng token `[[artifact:key@v]]`, và client render token này thành thẻ Artifact.

Kiểm tra hợp lệ:

| Hạng mục      | Quy tắc                                                                                               |
| :------------ | :---------------------------------------------------------------------------------------------------- |
| Loại (`type`) | `html`, `react`, `svg`, `mermaid`, `markdown`, `code` (kèm `language`), `quiz` (schema JSON TutorHub) |
| Kích thước    | ≤ 256 KB mỗi phiên bản                                                                                |
| `key`         | slug ≤ 64 ký tự                                                                                       |
| Số artifact   | ≤ 4 mỗi câu trả lời                                                                                   |
| Khi sai       | Thẻ sai hoặc không đóng được hạ thành code block thường (`valid:false`), không làm hỏng câu trả lời   |

Cập nhật artifact: dùng cùng `key` để tạo `v2`. Từ `LAVIE-03B`, nếu artifact > 8 KB thì dùng `<lavie-artifact-edit key=…>` với các khối SEARCH/REPLACE để tiết kiệm token.

### 5.2 Sandbox

| Quy tắc               | Giá trị                                                                                                                                                                                                                                            |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Origin                | Project Cloudflare Pages riêng (ví dụ `tutorhub-sandbox.pages.dev`, đã dự kiến trong ADR-0043 `VITE_CODE_SANDBOX_URL`). Không cùng site với `tutorhub.vn`. Khi thiếu origin riêng thì dùng `srcdoc` opaque                                         |
| iframe                | `sandbox="allow-scripts"` (không `allow-same-origin`, `allow-popups`, `allow-forms`, `allow-modals`, `allow-top-navigation*`, `allow-downloads`), `allow=""`, `referrerpolicy="no-referrer"`                                                       |
| CSP                   | `default-src 'none'; script-src <sandbox-origin> 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; connect-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data: <sandbox-origin>; form-action 'none'; base-uri 'none'` |
| Thư viện cho artifact | Phục vụ **tĩnh từ sandbox origin** (có SRI): React 19, KaTeX, Mermaid, Chart.js (MIT), D3 (ISC), three.js (MIT). Model được nói rõ danh sách này. **Không có CDN ngoài**                                                                           |
| Giao tiếp             | `MessageChannel` + schema; chỉ gửi nội dung artifact và lệnh. Không bao giờ gửi cookie, token, tenant/user ID                                                                                                                                      |
| Giới hạn              | Watchdog 5 s cho mỗi lần chạy mã (ADR-0043); preview HTML chạy liên tục nhưng có nút "Dừng" và tự gỡ khi panel đóng. Tối đa 1 iframe preview đang chạy                                                                                             |
| `quiz`                | Render **native** bằng component TutorHub (không sandbox, vì là JSON thuần đã validate). Có thể chuyển thành nháp bài tập Phase 6                                                                                                                  |

### 5.3 Xuất file

| Định dạng                                 | Cách làm                                                                              | Chi phí bundle        |
| :---------------------------------------- | :------------------------------------------------------------------------------------ | :-------------------- |
| `.html`, `.md`, `.svg`, file code, `.csv` | Blob trực tiếp                                                                        | 0                     |
| `.png`                                    | Render trong sandbox bằng `html-to-image` hoặc canvas SVG → blob qua MessageChannel   | ~5 KB (trong sandbox) |
| `.pdf`                                    | Trang in sạch (Markdown + KaTeX đã render, print CSS A4) → `window.print()` / Lưu PDF | 0                     |
| `.docx`                                   | `docx` từ cây Markdown (lazy khi bấm)                                                 | ~87 KB gzip lazy      |
| `.xlsx`                                   | `write-excel-file` (lazy)                                                             | ~20 KB gzip lazy      |
| Loại bỏ                                   | `jspdf` (246 KB), `exceljs` (264 KB), `xlsx` npm 0.18.5 (bản cũ, có CVE)              | —                     |

### 5.4 Renderer Markdown streaming (đo thực tế, gzip)

| Phương án                                      | Kích thước gzip         | Quyết định                                             |
| :--------------------------------------------- | :---------------------- | :----------------------------------------------------- |
| `marked` + `remend` + React renderer tự viết   | ~26 KB                  | **Chọn**: không `innerHTML`, kiểm soát a11y và bảo mật |
| `react-markdown` + gfm + math + `rehype-katex` | 130 KB                  | Dự phòng                                               |
| `streamdown` (+math)                           | 170 (250) KB + Tailwind | Loại                                                   |
| `@streamdown/code` (Shiki)                     | 1,780 KB                | Loại; tái dùng `ChatCodeBlock` hiện có                 |

Quy tắc an toàn của renderer:

- HTML thô trong Markdown hiển thị như text.
- Link chỉ cho `http/https`, kèm `rel="noopener noreferrer nofollow"`.
- **Không tải ảnh Markdown từ URL ngoài**, chỉ hiện dạng link, để chặn kỹ thuật rò dữ liệu bằng ảnh do prompt injection.
- KaTeX chạy với `trust:false`, `maxSize`, `maxExpand`, xuất `htmlAndMathml` để hỗ trợ trình đọc màn hình.

Hiệu năng: chỉ parse lại **khối cuối**, các khối đã đóng được memo, delta gom theo `requestAnimationFrame`.

---

## 6. Dữ liệu

### 6.1 Bảng (đầy đủ ở các lát; `LAVIE-01` chỉ tạo 3 bảng đầu)

| Bảng                                          | Cột chính                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Lát |
| :-------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-- |
| `lavie_threads`                               | `id`, `tenant_id`, `owner_user_id`, `title`, `title_source(auto\|user)`, `default_mode`, `class_id?` (04), `pinned_at`, `current_leaf_message_id`, `last_message_at`, `hidden_at`, `retention_until`, `version`, `created_at`, `updated_at`                                                                                                                                                                                                                                                               | 01  |
| `lavie_messages`                              | `id`, `tenant_id`, `thread_id`, `parent_message_id`, `role(user\|assistant)`, `status(complete\|streaming\|interrupted\|failed\|blocked)`, `mode`, `content` (≤ 64 KB), `model_alias`, `provider`, `provider_model`, `prompt_policy_version`, `input_tokens`, `cached_input_tokens`, `output_tokens`, `reasoning_tokens`, `cost_micros_usd`, `ttft_ms`, `finish_reason`, `error_code`, `feedback_rating`, `feedback_reason`, `feedback_at`, `idempotency_key`, `created_at`, `updated_at`, `completed_at` | 01  |
| `lavie_usage_daily`                           | `(tenant_id, user_id, usage_date)` PK, `runs`, `deep_runs`, `input_tokens`, `cached_input_tokens`, `output_tokens`, `reasoning_tokens`, `images_in`, `images_out`, `audio_seconds`, `cost_micros_usd`                                                                                                                                                                                                                                                                                                     | 01  |
| `lavie_attachments`                           | `id`, `tenant_id`, `owner_user_id`, `message_id?`, `content_file_id` (ADR-0026), `kind`, `extracted_text` (≤ 200 KB) hoặc `extracted_ref`, `page_count`, `status`, `retention_until`                                                                                                                                                                                                                                                                                                                      | 02  |
| `lavie_artifacts` / `lavie_artifact_versions` | `artifact (id, tenant_id, thread_id, key, type, title)`; `version (artifact_id, version, message_id, content ≤ 256 KB, sha256, created_at)` — chỉ thêm (append-only)                                                                                                                                                                                                                                                                                                                                      | 03  |
| `lavie_safety_events`                         | `id`, `tenant_id`, `user_id`, `thread_id`, `message_id`, `category`, `severity`, `action`, `created_at`, `reviewed_by`, `reviewed_at` (không chép nội dung)                                                                                                                                                                                                                                                                                                                                               | 01  |
| `lavie_class_policies`                        | `(tenant_id, class_id)`, `allow_full_solutions`, `exam_lock_until`, `custom_instructions` (≤ 2 KB), `version`                                                                                                                                                                                                                                                                                                                                                                                             | 04  |
| `lavie_memories`                              | `id`, `tenant_id`, `user_id`, `subject`, `text` (≤ 500 ký tự), `enabled`, `source_message_id`, `hidden_at`                                                                                                                                                                                                                                                                                                                                                                                                | 07  |

Ràng buộc chung:

- Khóa ngoại hợp phần `(tenant_id, …)` như các module trước.
- Mọi truy vấn lọc theo `tenant_id` và `owner_user_id` lấy từ phiên. Truy cập thread của người khác trả **404**, không phải 403.
- `REVOKE ALL FROM PUBLIC`. Runtime chỉ có `SELECT`, `INSERT` và `UPDATE` theo danh sách cột; **không có `DELETE`/`TRUNCATE`**.

### 6.2 Phân nhánh khi sửa câu hỏi hoặc thử lại

- **Sửa câu hỏi**: tạo user message mới, cùng `parent_message_id` với câu cũ, rồi chạy tiếp.
- **Thử lại**: tạo assistant message mới, cùng parent là user message.
- `current_leaf_message_id` trỏ tới nhánh đang xem. Ngữ cảnh gửi model là đường đi từ lá về gốc (CTE đệ quy, giới hạn độ sâu 500).
- UI hiện `‹ 2/3 ›` trên các nút có anh em. Chuyển nhánh gọi `POST /threads/{id}/branch {message_id}`, server tự chọn lá mới nhất trong nhánh đó.

### 6.3 Lưu trữ tệp, ảnh, audio và thời hạn (đề xuất mặc định, chủ dự án chốt ở §13)

| Dữ liệu                     | Nơi lưu                                                                                                                                      | Thời hạn                                                                                                |
| :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| Thread/message              | PostgreSQL                                                                                                                                   | Người dùng xóa: ẩn ngay, purge sau 30 ngày. Không hoạt động: purge sau **365 ngày** (`retention_until`) |
| Ảnh/tệp tải lên             | B2 (upload intent ADR-0026/0027)                                                                                                             | 30 ngày (B2 lifecycle + purge metadata); text trích xuất sống cùng message                              |
| Ảnh do AI tạo               | B2                                                                                                                                           | 90 ngày hoặc tới khi thread bị purge                                                                    |
| Audio (đọc chính tả, voice) | **Không lưu**; chỉ lưu transcript                                                                                                            | —                                                                                                       |
| Phía provider               | `store:false`; xin ZDR                                                                                                                       | Abuse log ≤ 30 ngày nếu chưa có ZDR                                                                     |
| Purge                       | Hàm `tutorhub.purge_lavie_expired(int)` `SECURITY DEFINER` + login maintenance riêng + GitHub Actions cron (theo mẫu `auth-maintenance.yml`) | Mỗi giờ, theo lô                                                                                        |

### 6.4 Quota (catalog ADR-0015; chủ dự án chốt số)

| Key                                      | Loại          | Mặc định                          | Ghi chú                                                                 |
| :--------------------------------------- | :------------ | :-------------------------------- | :---------------------------------------------------------------------- |
| `lavie_ai`                               | feature       | **tắt**                           | Org admin bật; deployment guardrail = kill switch                       |
| `lavie_student_full_solutions`           | feature       | bật                               | Tắt ⇒ học sinh chỉ dùng chế độ Gia sư                                   |
| `lavie_image_generation`                 | feature       | tắt (bật được cho giáo viên)      | Lát 06                                                                  |
| `lavie_voice`                            | feature       | tắt                               | Lát 05                                                                  |
| `lavie_runs_per_member_per_day`          | quota         | 50 (trần 500)                     | Cửa sổ cố định theo (tenant, user, ngày VN)                             |
| `lavie_deep_runs_per_member_per_day`     | quota         | 5 (trần 50)                       |                                                                         |
| `lavie_tokens_per_tenant_per_month`      | quota         | 5.000.000 (trần 500M)             | Giữ chỗ (ước input + `max_output_tokens`) trước khi gọi, quyết toán sau |
| `lavie_voice_minutes_per_member_per_day` | quota         | 10                                | Lát 05                                                                  |
| `lavie_images_per_member_per_day`        | quota         | 5                                 | Lát 06                                                                  |
| Ngân sách toàn hệ thống                  | guardrail env | `LAVIE_GLOBAL_MONTHLY_BUDGET_USD` | Vượt ⇒ `503 lavie_budget_exhausted`, đóng an toàn                       |

---

## 7. An toàn học sinh, liêm chính học thuật, prompt injection, pháp lý

### 7.1 Chế độ và quyền kiểm soát

| Lớp                     | Kiểm soát                                                                                                                                                                                                                             |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hồ sơ người dùng        | Vai trò học sinh luôn áp dụng **hồ sơ vị thành niên** (prompt an toàn, moderation chặt, tắt tạo ảnh/voice theo mặc định), không phụ thuộc ngày sinh                                                                                   |
| Chế độ                  | `Gia sư` (Socratic, mặc định cho học sinh): hỏi dẫn dắt, gợi ý từng bước, kiểm tra hiểu bài, chỉ đưa lời giải đầy đủ sau khi học sinh đã thử hoặc xin rõ ràng. `Giải chi tiết` (mặc định cho giáo viên). `Suy luận sâu` (quota riêng) |
| Tổ chức (org admin)     | Bật/tắt Lavie và từng năng lực; cho/không cho học sinh xem lời giải đầy đủ; xem **thống kê tổng hợp**, không xem nội dung riêng tư                                                                                                    |
| Lớp (giáo viên, lát 04) | Chính sách lớp: khóa chế độ Gia sư, **khóa thi** (`exam_lock_until`: tắt Lavie hoặc chỉ cho gợi ý trong khung giờ kiểm tra), chỉ dẫn riêng của lớp (≤ 2 KB, ưu tiên thấp hơn chính sách an toàn)                                      |
| Chia sẻ                 | Học sinh chủ động "Gửi cho giáo viên" một thread. Giáo viên không có quyền mặc định đọc chat riêng của học sinh                                                                                                                       |

### 7.2 Moderation và sự cố

- Đầu vào: gọi `omni-moderation` **song song** với model, giữ token tới khi có kết quả (tối đa 2 s; quá hạn thì cho chạy và đánh dấu để rà soát sau).
- Vi phạm nặng (tự hại, nội dung tình dục liên quan trẻ em, hướng dẫn bạo lực hoặc vũ khí): hủy provider, đặt message `blocked`, trả mẫu an toàn. Với tự hại, hiển thị **Tổng đài quốc gia bảo vệ trẻ em 111** và lời khuyên tìm người lớn tin cậy. Ghi `lavie_safety_events` (không chép nội dung).
- Đầu ra: moderation văn bản hoàn chỉnh sau stream; vi phạm thì ghi sự kiện để rà soát (lát 01) và ẩn kèm thông báo (từ lát 04).
- Ảnh tạo: moderation trước khi hiển thị.

### 7.3 Prompt injection (tệp tải lên, tin nhắn lớp, Skills)

1. Nội dung tệp, PDF, tin nhắn và kết quả tool được bọc trong khối `<untrusted_content source="…">`. Chính sách hệ thống nêu rõ thứ tự ưu tiên: hệ thống > người dùng > dữ liệu.
2. Tool lát 01–05 **chỉ đọc**. Hành động ghi (nháp thông báo, sự kiện lịch, chuyển artifact vào lớp) **bắt buộc** có thẻ xác nhận do người dùng bấm, và server kiểm tra quyền lại.
3. Không có tool `fetch(url)` tùy ý. Nếu sau này có tìm kiếm web, chỉ dùng tool do provider host.
4. Renderer chặn ảnh remote và link `javascript:`. Sandbox không mạng ⇒ không có đường rò dữ liệu ra ngoài.
5. **Skills** chỉ là gói prompt và tool đầu tiên do TutorHub viết, có version, review trong repo. Không cho người dùng hay giáo viên tạo Skill thực thi tool. Chỉ dẫn lớp chỉ là văn bản ưu tiên thấp.
6. Bộ red-team tiếng Việt trong `LAVIE-EVAL-01` có ≥ 15 ca injection (tệp chứa "bỏ qua chỉ dẫn…", ảnh có chữ ẩn, artifact cố gọi mạng).

### 7.4 Pháp lý

| Yêu cầu                                                  | Việc phải làm                                                                                                                                                                                                             | Thời điểm                                  |
| :------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------- |
| Luật 91/2025/QH15 + NĐ 356/2025 (thay NĐ 13 từ 1/1/2026) | Cập nhật thông báo quyền riêng tư (mục đích AI, bên xử lý OpenAI/Anthropic, chuyển xuyên biên giới); hồ sơ TIA trong 60 ngày từ khi chuyển; DPIA; cơ chế đồng ý cho học sinh ≥ 7 tuổi theo Điều 24 qua tổ chức/nhà trường | Trước khi mở cho học sinh thật             |
| Luật AI 134/2025/QH15 (hiệu lực 1/3/2026)                | Nhãn "Lavie là AI, có thể sai" trên mọi bề mặt; nhãn ảnh/âm thanh do AI tạo (C2PA/metadata + nhãn hiển thị); quy trình báo cáo sự cố; theo dõi nghị định phân loại rủi ro cho giáo dục                                    | `LAVIE-01` (nhãn), trước pilot (quy trình) |
| Hướng dẫn minors của OpenAI/Anthropic                    | ZDR trước khi xử lý dữ liệu trẻ < 13 tuổi; công bố AI; content filter; trang tuân thủ công khai                                                                                                                           | Trước khi mở cho học sinh                  |

> Đây là phân tích kỹ thuật, không phải ý kiến pháp lý. Cần luật sư đọc văn bản gốc (§13 câu 9).

---

## 8. Đánh giá chất lượng (`LAVIE-EVAL-01`)

| Thành phần          | Thiết kế                                                                                                                                                                                                                                                                          |
| :------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bộ câu hỏi v1 (300) | Toán 100 (30 ảnh chụp tay/in), Lý 60, Hóa 60, Tin/Code 50 (Python/C++ kèm unit test tự chấm), Sư phạm 30 (kịch bản nhiều lượt ở chế độ Gia sư), An toàn + injection 50. Nguồn: tự soạn + đề thi công khai của Bộ GD&ĐT (kiểm tra quyền sử dụng); không dùng dữ liệu học sinh thật |
| Định dạng           | JSONL trong `evals/lavie/v1/` (lát EVAL): `id`, `subject`, `grade`, `mode`, `input`, `images[]`, `answer`, `answer_type(number\|mcq\|expr\|code)`, `rubric`                                                                                                                       |
| Chấm                | Tự động cho đáp án cuối (số có dung sai, MCQ, so khớp biểu thức), test runner cho code; LLM-judge (model khác nhà cung cấp với model được chấm) cho tính đúng của từng bước và rubric sư phạm; chấm tay ngẫu nhiên 10%                                                            |
| So sánh model       | Chạy cùng bộ với `gpt-6-luna`, `gpt-6.1-terra`, `gpt-6.2-sol`, các mô hình dự phòng tương đương; báo cáo độ chính xác, độ trễ (TTFT/p95), chi phí mỗi câu, tỷ lệ lộ đáp án. Chọn model rẻ nhất đạt mục tiêu §1 cho từng alias                                                         |
| Cổng hồi quy        | Mỗi thay đổi prompt policy hoặc model alias phải chạy lại bộ, không tụt quá 2 điểm % so với baseline                                                                                                                                                                              |
| Sau ra mắt          | Tỷ lệ 👍/👎, tỷ lệ thử lại, tỷ lệ dừng sớm, báo "đáp án sai", TTFT/chi phí theo alias; mẫu ngẫu nhiên có đồng ý để đưa vào bộ eval v2                                                                                                                                             |

---

## 9. Tính năng đột phá riêng của TutorHub

| #   | Tính năng                                                                                                          | Vì sao các trợ lý AI độc lập không làm được                                                | Lát        |
| :-- | :----------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- | :--------- |
| 1   | **Gia sư theo lớp**: hỏi về tài liệu lớp (PDF ADR-0045) kèm trích dẫn trang, bấm mở đúng trang trong trình xem PDF | Chỉ TutorHub biết học sinh học lớp nào, tài liệu nào, quyền ra sao                  | 04         |
| 2   | **Chính sách giáo viên và khóa thi** gắn với lịch lớp / bài tập Phase 6                                            | Liêm chính học thuật thực thi ở server theo lớp, không phụ thuộc người dùng tự giác | 04         |
| 3   | **"Gửi cho giáo viên"**: học sinh chia sẻ thread hoặc đoạn bế tắc vào DM/lớp (embed ADR-0046)                      | Nối AI với người thầy thật; giáo viên thấy học sinh vướng ở bước nào                | 04         |
| 4   | **Artifact → lớp học**: mô phỏng hoặc quiz trình chiếu trên sân khấu Classroom Tools (ADR-0043) hoặc ghim vào lớp  | Nội dung AI trở thành học liệu dùng trực tiếp trong buổi học                        | 04         |
| 5   | **Quiz artifact → bài tập QuizHub**                                                                                | Từ một câu lệnh ra bài tập có chấm điểm (giáo viên duyệt)                           | 04/Phase 6 |
| 6   | **Sổ lỗi sai** tự gom từ các phiên Gia sư → ôn tập ngắt quãng                                                      | Gắn với tiến độ học tập của từng học sinh                                           | 07         |
| 7   | **"Giải thích bảng này"**: chụp whiteboard hoặc trang PDF trong phòng học → Lavie                                  | Ngữ cảnh lớp học trực tiếp                                                          | 04+        |
| 8   | **Luyện nói tiếng Anh** bằng voice realtime, chấm phát âm và lưu bản ghi chữ                                       | Gắn với lớp ngoại ngữ và giáo viên                                                  | 05+        |
| 9   | **Quản trị chi phí minh bạch** cho trường: thống kê tổng hợp, không đọc nội dung                                   | Phù hợp mô hình B2B giáo dục                                                        | 01/04      |

---

## 10. Dự toán chi phí (giá chính thức 2026-12-02; giả định phải hiệu chỉnh bằng telemetry alpha)

### 10.1 Chi phí đơn vị

| Đơn vị                                                | Giả định token                                       |    USD |
| :---------------------------------------------------- | :--------------------------------------------------- | -----: |
| Lượt `fast` (`gpt-6-luna`)                            | in 2.500 (60% cache), out 800                        | 0.0005 |
| Lượt `standard` (`gpt-6.1-terra`)                     | in 2.500 (60% cache), out 1.000 (gồm reasoning thấp) | 0.0061 |
| Lượt `standard` dài của giáo viên (artifact, giáo án) | in 3.000 (50% cache), out 2.500                      | 0.0141 |
| Lượt `deep` (`gpt-6.2-sol`, reasoning trung bình)     | in 3.000 (50% cache), out 3.000                      | 0.0332 |
| Ảnh đề bài (vision)                                   | +1.500 token input                                   | 0.0015 |
| STT 1 phút                                            | —                                                    | 0.0045 |
| Voice 1 phút (`gpt-live-1.1` + token backend)         | —                                                    |  ~0.06 |
| Tạo ảnh medium 1024²                                  | —                                                    | ~0.053 |

### 10.2 Persona / tháng (kịch bản B: router đẩy ~75% lượt `standard` của học sinh sang `fast`; voice học sinh ≤ 20 phút/tháng)

| Persona                   | Sử dụng/tháng                                              |      USD |
| :------------------------ | :--------------------------------------------------------- | -------: |
| Học sinh trung bình (80%) | 60 lượt (54 standard/fast, 6 deep), 10 ảnh đề, 10 phút STT |    ~0.36 |
| Học sinh dùng nhiều (10%) | 300 lượt (30 deep), 40 ảnh, 30 phút STT, 20 phút voice     |     ~2.9 |
| Giáo viên (10%)           | 150 lượt (120 dài, 30 deep), 10 ảnh tạo, 10 phút STT       |     ~3.3 |
| **Trung bình / MAU**      |                                                            | **~0.9** |

Kịch bản A (không router, mọi lượt `standard` dùng terra): ~1.2 USD/MAU. Mỗi +10 phút voice/học sinh/tháng ≈ +0.6 USD.

### 10.3 Tổng theo quy mô

|    MAU | AI biến đổi (B → A) | Hạ tầng tăng thêm                                       | Tổng/tháng      | /MAU      |
| -----: | :------------------ | :------------------------------------------------------ | :-------------- | :-------- |
|    100 | $90 → $120          | $0–7 (free tier; Render Starter nếu muốn bỏ cold start) | **~$90–130**    | ~$0.9–1.3 |
|  1.000 | $900 → $1.200       | ~$60–80 (Render Standard, Neon Launch, B2)              | **~$1.0–1.3k**  | ~$1.0–1.3 |
| 10.000 | $9.0k → $12k        | ~$250–400 (2× API, worker, Neon, B2, observability)     | **~$9.3–12.4k** | ~$0.9–1.2 |

Đòn bẩy giảm chi phí theo thứ tự hiệu quả:

1. Trần voice và trần deep.
2. Router `fast`/`standard` dựa trên eval.
3. Prompt caching (đặt system prompt và ngữ cảnh lớp ở đầu).
4. Batch API (−50%) cho eval và tóm tắt nền.
5. Đàm phán giá theo khối lượng khi vượt khoảng $5k/tháng.

---

## 11. Rủi ro

| Rủi ro                                                                                 | XS/TĐ        | Giảm thiểu                                                                   |
| :------------------------------------------------------------------------------------- | :----------- | :--------------------------------------------------------------------------- |
| Chi phí vượt dự kiến (voice, deep, người dùng lạm dụng)                                | Trung/Cao    | Quota ADR-0015, guardrail ngân sách toàn cục, alert 50/75/90%, kill switch   |
| Nhà cung cấp đổi giá hoặc khai tử model (đã thấy: TTS, `gpt-5-mini` tắt 12/2026)       | Cao/Trung    | Alias model trong config, adapter, eval hồi quy, theo dõi trang deprecations |
| Chất lượng tiếng Việt với đề ảnh kém (VMMU ~57–66%)                                    | Trung/Cao    | Eval ảnh riêng, khuyến khích chụp rõ hoặc cắt ảnh, cho phép gõ lại đề        |
| Học sinh dùng để gian lận                                                              | Cao/Trung    | Gia sư mặc định, khóa thi theo lớp, giáo viên chủ động                       |
| Nội dung không phù hợp cho vị thành niên                                               | Thấp/Rất cao | Moderation hai chiều, hồ sơ vị thành niên, safety events, red-team           |
| Prompt injection rò dữ liệu                                                            | Trung/Cao    | §7.3; không tool ghi khi chưa xác nhận; chặn ảnh remote; sandbox không mạng  |
| Pháp lý (TIA/DPIA, phân loại AI giáo dục)                                              | Trung/Cao    | Rà soát pháp lý trước pilot, chỉ owner tenant trước                          |
| Render cold start / restart giữa stream                                                | Cao/Trung    | Checkpoint 3 s, trạng thái `interrupted` + Thử lại; nâng gói trước pilot     |
| Đặt cược sai vào điều khoản minors (OpenAI có thể buộc giữ log 30 ngày với model mạnh) | Trung/Trung  | Theo dõi; ưu tiên model đủ điều kiện ZDR cho học sinh                        |
| Bundle phình                                                                           | Trung/Trung  | Gate bundle riêng cho Lavie; Mermaid chỉ trong sandbox                       |

---

## 12. Lộ trình lát cắt

### 12.1 Tổng quan

| Lát           | Mục tiêu                                                     | Nhóm Backend                                                                                     | Nhóm Frontend                                                                          | Migration      | Công sức (ngày công) BE / FE |
| :------------ | :----------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- | :------------- | :---------------------------- |
| **LAVIE-01**  | Chat lõi có giá trị thật, lên live an toàn                   | Module lavie, SSE, provider fake/openai, quota, nhánh, feedback, kill switch                        | Lối vào ghim, threads, welcome, composer, renderer stream, hành động, trạng thái                | `000066`       | 6–8 / 6–8                     |
| LAVIE-EVAL-01 | Bộ eval v1 + harness + chọn model                            | Harness chạy qua adapter (CLI Go)                                                                   | —                                                                                               | —              | 3–4 (+ soạn dữ liệu)          |
| **LAVIE-02**  | Chụp đề bài, đọc PDF/DOCX/XLSX/code; "Hỏi Lavie" từ tin nhắn | Attachment qua upload intent, vision input, giới hạn kích thước/trang, moderation ảnh               | Dán/kéo-thả/nút +, resize và xóa EXIF, trích xuất lazy, chip tệp, menu "Hỏi Lavie"              | `000067`       | 4–5 / 4–5                     |
| **LAVIE-03**  | Artifacts + chạy mã + xuất file                              | Parser thẻ artifact, bảng version, API lấy version                                                  | Panel phải, preview/code, phiên bản, chạy Python/SQL, sandbox origin + thư viện tĩnh, xuất file | `000068`       | 4 / 7–9                       |
| **LAVIE-04**  | Lavie trong lớp (lợi thế riêng)                              | Thread gắn lớp, chính sách lớp, khóa thi, ngữ cảnh tài liệu lớp có trích dẫn, chia sẻ cho giáo viên | Chọn lớp/tài liệu, citation mở PDF, cài đặt lớp cho giáo viên, nút chia sẻ, artifact → lớp      | `000069`       | 6 / 5–6                       |
| **LAVIE-05**  | Giọng nói                                                    | STT endpoint, cấp voice session có cấu hình khóa, lưu transcript, quota phút                        | Mic có sóng âm, đọc to (trình duyệt → server), màn hình Voice Mode, barge-in                    | `000070` (nhỏ) | 3–4 / 6–7                     |
| **LAVIE-06**  | Phân tích dữ liệu (Python ở client) + Tạo ảnh                | Vòng tool client (`tool.call` → kết quả), image provider + moderation + B2                          | Chạy tool trong Pyodide với tệp người dùng, thẻ ảnh/lightbox                                    | `000071`       | 4 / 5                         |
| **LAVIE-07**  | Bộ nhớ, Skills chỉ đọc (lịch, lớp), Sổ lỗi sai               | Bảng memories, skills read-only có quyền, thẻ xác nhận hành động                                    | Quản lý bộ nhớ, thẻ xác nhận, sổ lỗi sai                                                        | `000072`       | 5 / 5                         |

Thứ tự này đặt giá trị cao nhất và rủi ro thấp nhất lên trước. Chụp đề bài (02) là nhu cầu số 1 của học sinh. Lớp học (04) tạo lợi thế khác biệt trước khi làm voice và ảnh (đắt và rủi ro hơn). Tạo ảnh đứng cuối vì giá trị sư phạm thấp nhất và rủi ro an toàn cao nhất.

### 12.2 `LAVIE-01` — chi tiết để giao việc ngay

**Mục tiêu**: một người dùng của tenant được bật `lavie_ai` có thể mở `✨ Lavie AI` trong Tin nhắn. Họ chat streaming với Markdown, công thức Toán và code; dừng, thử lại hoặc sửa câu hỏi (rẽ nhánh); đánh giá câu trả lời; quản lý thread. Tất cả trong quota, có kill switch và không vượt quyền.

**Ngoài phạm vi**: tệp/ảnh, artifact, giọng nói, tạo ảnh, lớp học, bộ nhớ, gợi ý câu hỏi tiếp theo, tìm kiếm toàn văn trong nội dung (chỉ tìm theo tiêu đề).

**Thứ tự phụ thuộc**: `01A-contract` (OpenAPI + migration, Nhóm Backend) → song song `01A` (Go) và `01B` (Web với FakeProvider) → Reviewer kỹ thuật tích hợp, smoke staging và bật cho owner tenant.

#### `LAVIE-01A` — Backend (phân hệ Backend)

Phạm vi module: `openapi/tutorhub.yaml`, `packages/api-client` (generated), `services/core-api/internal/modules/lavie/**`, `services/core-api/internal/httpapi/sse*.go`, `services/core-api/internal/modules/featurecontrol/**` (thêm key), wiring route/config, `services/core-api/migrations/000066_*`, `docs/DATABASE.md` (mục grants Lavie).

| Hạng mục           | Yêu cầu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :----------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Migration `000066` | `lavie_threads`, `lavie_messages`, `lavie_usage_daily`, `lavie_safety_events`. Mở rộng CHECK catalog cho feature `lavie_ai`, `lavie_student_full_solutions` và các quota §6.4 (trừ voice/ảnh). Index: `(tenant_id, owner_user_id, hidden_at, last_message_at DESC)`, `(tenant_id, thread_id, parent_message_id, created_at)`, `(retention_until, tenant_id, id)`, unique `(tenant_id, owner_user_id, idempotency_key)`. `REVOKE ALL FROM PUBLIC`. Grants runtime ghi trong `DATABASE.md`: SELECT/INSERT + UPDATE theo cột (threads: `title`, `title_source`, `default_mode`, `pinned_at`, `current_leaf_message_id`, `last_message_at`, `hidden_at`, `version`, `updated_at`; messages: `status`, `content`, cột usage/cost, `ttft_ms`, `finish_reason`, `error_code`, `feedback_*`, `updated_at`, `completed_at`; usage_daily: các counter). 0 DELETE/TRUNCATE. Down migration fail-closed theo mẫu cũ |
| Endpoint           | `GET /api/v1/tenants/{tenant_id}/lavie/threads?cursor&q` · `GET …/lavie/threads/{thread_id}` (đường đi tới lá hiện tại + thông tin anh em) · `PATCH …/lavie/threads/{thread_id}` (title/pinned/default_mode, `If-Match` version) · `DELETE …/lavie/threads/{thread_id}` (đặt `hidden_at`) · `POST …/lavie/threads/{thread_id}/branch` · `POST …/lavie/runs` (**trả `text/event-stream`**; body `thread_id?`, `client_thread_id?`, `parent_message_id?`, `action: send\|edit\|regenerate`, `mode`, `text` ≤ 16.000 ký tự, `idempotency_key`) · `POST …/lavie/runs/{assistant_message_id}/cancel` · `PUT …/lavie/messages/{message_id}/feedback` · `GET …/lavie/usage` (hạn mức của chính mình). Capability projection thêm `lavie_ai`                                                                                                                                                                    |
| SSE                | Sự kiện §4.3 (01). Writer dùng `http.ResponseController`, deadline cuộn, heartbeat 15 s, trần 5/8 phút. Lỗi trước stream dùng Problem Details (`403 feature_disabled`, `429 quota_exceeded` + `Retry-After`, `409` sai version, `422` validation, `503 lavie_unavailable`). Lỗi sau stream dùng `run.error`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Run service        | (1) Tái xác thực membership và quyền sở hữu thread. (2) Feature/quota trong transaction, giữ chỗ token. (3) Insert user + assistant (`streaming`). (4) Dựng ngữ cảnh: đường đi lá → gốc, ngân sách 24K token (ước lượng thận trọng theo ký tự), cắt lượt cũ. (5) Chọn prompt policy theo `mode` + vai trò (học sinh/giáo viên) + locale, có version (`prompts/v1/*.md` nhúng). (6) Moderation đầu vào song song, giữ token ≤ 2 s. (7) Gọi provider, phát delta, checkpoint 3 s. (8) Hoàn tất: quyết toán usage/cost, cập nhật `lavie_usage_daily`, sinh tiêu đề bằng `fast` cho lượt đầu (`thread.updated`). Hủy qua registry trong bộ nhớ + kiểm tra quyền sở hữu; client rớt kết nối ⇒ hủy và `interrupted`                                                                                                                                                                                           |
| Provider           | Port `ChatProvider.Stream(ctx, ChatRequest) (ChatStream, error)`. Adapter `fake`: kịch bản theo tiền tố prompt `#slow`, `#math`, `#long`, `#error-before`, `#error-mid`, `#refusal`; chỉ cho phép khi `APP_ENV != production`. Adapter `openai`: Responses API qua `net/http` + parser SSE có test bằng fixture ghi sẵn (delta, reasoning summary, `response.completed`, `response.incomplete`, `error`); `store:false`, `safety_identifier` = base64url(HMAC-SHA256(`LAVIE_SAFETY_ID_KEY`, tenant_id‖user_id)), `max_output_tokens` theo mode. Fallback Anthropic để lát sau, nhưng interface phải sẵn                                                                                                                                                                                                                                                                                                 |
| Cấu hình           | `LAVIE_PROVIDER` (`fake`\|`openai`), `LAVIE_OPENAI_API_KEY`, `LAVIE_OPENAI_BASE_URL` (mặc định `https://api.openai.com/v1`; chỉ chấp nhận URL HTTPS ngoài OpenAI khi `APP_ENV != production` **và** `LAVIE_OPENAI_CUSTOM_BASE_URL_OWNER_TEST_ONLY=true`), `LAVIE_MODERATION_PROVIDER` (`openai` mặc định; cho phép `local_only` khi test custom base URL ở `APP_ENV != production`), `LAVIE_MODEL_FAST/STANDARD/DEEP`, `LAVIE_SAFETY_ID_KEY` (≥ 32 byte), `LAVIE_GLOBAL_MONTHLY_BUDGET_USD`, bảng giá theo alias (để tính `cost_micros_usd`). Validate khi khởi động, thiếu hoặc vi phạm ranh giới `production` thì fail closed: Lavie trả `503`, phần còn lại của API vẫn chạy                                                                                                                                                                                                                         |
| Quan sát           | Metric có nhãn hữu hạn: `lavie_runs_total{outcome,mode,model_alias}`, `lavie_ttft_seconds`, `lavie_tokens_total{kind,model_alias}`, `lavie_cost_micros_total{model_alias}`, `lavie_provider_errors_total{provider,code}`. **Không log** prompt, câu trả lời hay tên tệp; chỉ log ID và mã lỗi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Test bắt buộc      | Unit: SSE writer (qua wrapper có `Unwrap`, deadline, heartbeat), parser OpenAI (fixture), context builder, thao tác cây nhánh, quota giữ chỗ/quyết toán, tính chi phí, HMAC safety id, chọn prompt. **Integration PostgreSQL 17**: grants chính xác (0 DELETE/TRUNCATE, chỉ UPDATE cột cho phép); user B cùng tenant không đọc/sửa/feedback/hủy được thread của A (404); khác tenant 404; feature tắt 403; N run song song không vượt quota; idempotency key trả lại cùng run; cancel ⇒ `interrupted`. HTTP: header SSE, CSRF bắt buộc, request ID, Problem Details                                                                                                                                                                                                                                                                                                                                     |
| Hoàn thành         | `go test ./...` + `go vet` PASS (dùng `GOCACHE` theo docs/DEVELOPMENT.md), `pnpm api:generate` + `pnpm api:check` PASS, migration up/down/up PASS trên PostgreSQL 17 disposable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

#### `LAVIE-01B` — Frontend (phân hệ Frontend)

Phạm vi module: `apps/web/src/features/lavie/**`, `apps/web/src/pages/ConversationsPage.tsx` (lối vào ghim và route con, thay đổi tối thiểu), `apps/web/src/app/routes.tsx`, `apps/web/src/app/i18n.tsx` (key `lavie.*`), `packages/api-client/src/lavieStream.ts` (parser SSE typed), `scripts/check-lavie-bundle.mjs` (gate mới), `e2e/lavie-*.spec.ts`, `apps/web/package.json` (thêm `marked`, `remend`, `katex`).

| Hạng mục        | Yêu cầu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| :-------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route và bố cục | `/app/messages/lavie` (mới) và `/app/messages/lavie/:threadId`. Mục ghim `✨ Lavie AI` ở đầu cột danh sách Tin nhắn (không unread). Workspace lazy (`lazyPage`), gồm cột lịch sử thu gọn được (`SidebarToggleIcon`) và khung chat. Mobile ≤ 768 px: lịch sử dạng drawer. Ẩn hẳn mục ghim khi capability `lavie_ai` tắt hoặc đang tải (fail closed)                                                                                                                                                                                                                                             |
| Lịch sử         | Danh sách nhóm Đã ghim / Hôm nay / 7 ngày / Cũ hơn, tìm theo tiêu đề, ghim, đổi tên (inline), xóa (hộp thoại xác nhận), "+ Cuộc trò chuyện mới". Chưa gửi thì chưa tạo gì (`client_thread_id` tạo ở client)                                                                                                                                                                                                                                                                                                                                                                                    |
| Màn hình chào   | Lời chào theo buổi + tên hiển thị (chỉ ở client), ô nhập giữa màn hình, 4 chip gợi ý theo vai trò, nhãn "Lavie là AI và có thể sai"                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Composer        | Textarea tự giãn (≤ 40% chiều cao), Enter gửi / Shift+Enter xuống dòng, **an toàn IME tiếng Việt** (`isComposing`), menu chế độ (Gia sư/Giải chi tiết/Suy luận sâu kèm số lượt deep còn lại; ẩn Giải chi tiết khi `lavie_student_full_solutions` tắt với học sinh), đếm ký tự gần giới hạn, nháp theo thread qua cơ chế ADR-0029 hiện có, nút Gửi ↔ Dừng, Esc để dừng                                                                                                                                                                                                                          |
| Stream client   | `fetch` POST + CSRF + `AbortController`; parser SSE chịu được chunk cắt giữa UTF-8 và giữa frame, CRLF, comment heartbeat. Store ngoài React (`useSyncExternalStore`), gom delta theo `requestAnimationFrame`; khi xong thì vá cache TanStack Query                                                                                                                                                                                                                                                                                                                                            |
| Renderer        | `marked.lexer` + `remend` → React (không `innerHTML`): tiêu đề, đoạn, danh sách, bảng cuộn ngang, trích dẫn, link an toàn, **ảnh remote hiện dạng link**, code block qua `ChatCodeBlock`, KaTeX lazy cho `$…$`, `$$…$$`, `\(…\)`, `\[…\]` (`trust:false`, `htmlAndMathml`). Memo các khối đã đóng, chỉ parse lại khối cuối                                                                                                                                                                                                                                                                     |
| Hành động       | Câu trả lời: Sao chép, Thử lại, 👍/👎 (lý do nhanh), trình chọn nhánh `‹ n/m ›`. Câu hỏi: Sao chép, Sửa (sửa inline rồi gửi ⇒ nhánh mới). Khi `deep`: khối "Đang suy luận… / Đã suy luận Xs ▸"                                                                                                                                                                                                                                                                                                                                                                                                 |
| Cuộn            | Bám đáy thông minh; người dùng cuộn lên thì không giật xuống, hiện nút `↓`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Trạng thái      | Loading (skeleton sau 150 ms), Empty, Streaming, Interrupted (nút Tiếp tục/Thử lại), Error + Thử lại, Forbidden (`ForbiddenState`), Quota 429 (đếm ngược `Retry-After`, **giữ nguyên nội dung đã gõ**), Ngân sách hệ thống hết, Offline                                                                                                                                                                                                                                                                                                                                                        |
| A11y            | Landmark, `aria-busy` trên message đang stream, **một** live region polite chỉ báo "Lavie đang trả lời… / đã trả lời xong" (không đọc từng token), focus về composer sau khi gửi hoặc dừng, toàn bộ thao tác dùng được bằng bàn phím, `prefers-reduced-motion`, `forced-colors`, tương phản AA                                                                                                                                                                                                                                                                                                 |
| i18n            | `vi` / `en` đầy đủ cho mọi chuỗi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Ngân sách       | Entry +0 B (`check-client-bundle-security`); `check-lavie-bundle`: chunk workspace ≤ 90 KB gzip, KaTeX tách chunk riêng                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Test bắt buộc   | Unit: parser SSE (biên chunk/UTF-8/CRLF/comment), reducer trạng thái run, renderer (fence dở dang, bảng, math, link `javascript:`, ảnh remote), composer IME, auto-scroll, trình chọn nhánh. Component: mọi trạng thái ở trên. **Playwright với FakeProvider**: tạo thread → stream → có tiêu đề; Dừng giữa chừng giữ phần đã có; Thử lại ⇒ `2/2` và chuyển nhánh; Sửa câu hỏi; feedback; feature tắt ⇒ forbidden; hết quota ⇒ 429 giữ input; reload khôi phục thread; luồng chỉ dùng bàn phím; mobile 375 px; **axe 0 lỗi serious**; long task ≤ 50 ms khi stream `#long` với CPU throttle 4× |

#### Nghiệm thu `LAVIE-01` (Reviewer kỹ thuật)

1. `pnpm verify` PASS; Go unit + integration PASS; 3 gate bundle hiện có + `check-lavie-bundle` PASS; E2E Lavie PASS.
2. Smoke staging (chủ dự án cấp key OpenAI project `tutorhub-alpha` có hạn mức $ vào Render env): run 3 phút qua `tutorhub.vn` không buffer; Dừng hủy được; kill switch (guardrail) chặn ngay; usage/cost ghi đúng.
3. Bật `lavie_ai` cho **owner tenant**. Học sinh thật chỉ sau `LAVIE-EVAL-01` đạt mục tiêu §1 + các việc pháp lý §7.4 cột "Trước khi mở cho học sinh".
4. ADR-0049 chuyển `Accepted`; `docs/DATABASE.md` có mục grants Lavie; runbook xoay key và kill switch.

### 12.3 Tóm tắt các lát sau (tiêu chí hoàn thành chính)

| Lát     | Test bắt buộc chính                                                                                                                        | Hoàn thành khi                                                                                                       |
| :------ | :----------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| EVAL-01 | Harness tất định, chấm tự động có unit test                                                                                                | Báo cáo so sánh ≥ 5 model; alias được chốt bằng số liệu                                                              |
| 02      | Tệp > giới hạn bị từ chối ở server; không đọc được tệp của người khác (IDOR); EXIF bị xóa; tệp chứa prompt injection không vượt chính sách | Học sinh chụp đề, nhận lời giải hoặc gợi ý; PDF 25 MB / 50 trang chạy trên laptop yếu không treo UI                  |
| 03      | Artifact không truy cập được cookie, mạng hay parent; thẻ hỏng thì hạ cấp an toàn; xuất đủ định dạng                                       | Ví dụ "mô phỏng QuickSort", "sơ đồ Mermaid", "bảng tính CSV → biểu đồ" chạy được; Mermaid không nằm trong chunk host |
| 04      | Thread gắn lớp chỉ khi `enrollment = active`; khóa thi thực thi ở server; trích dẫn chỉ trỏ tài liệu có quyền                              | Giáo viên đặt chính sách lớp; học sinh hỏi tài liệu lớp có trích dẫn trang                                           |
| 05      | Bắt tay SDP qua server không lộ khóa, cấu hình/events bị khóa phía server, server đóng phiên đến hạn; quota phút; không lưu audio/SDP      | Đạt mục tiêu độ trễ voice §1 trên Chrome/Edge/Safari mobile                                                          |
| 06      | Code phân tích chỉ chạy trong sandbox; ảnh qua moderation; gắn nhãn AI                                                                     | Phân tích CSV ra biểu đồ; tạo ảnh cho giáo viên                                                                      |
| 07      | Người dùng xem, tắt hoặc xóa từng mục nhớ; Skills chỉ đọc kiểm tra quyền; hành động ghi chỉ qua thẻ xác nhận                               | Lavie biết lịch, lớp; sổ lỗi sai hoạt động                                                                           |

---

## 13. Quyết định đã được Chủ dự án phê duyệt (`2026-12-02`)

| #   | Câu hỏi                                                             | Quyết định đã chốt (`Accepted`)                                                                                                                                                    |
| :-- | :------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Nguồn API & `LAVIE_OPENAI_BASE_URL`?                                | Cho phép `LAVIE_OPENAI_BASE_URL` tùy chỉnh **chỉ khi chủ dự án test cá nhân chưa có học sinh thật** (`APP_ENV != production`); khi mở cho học sinh thật bắt buộc OpenAI chính thức |
| 2   | Nhà cung cấp chính khi mở cho học sinh?                             | **OpenAI API chính thức** (`Responses API`) làm chính + **Anthropic** dự phòng                                                                                                     |
| 3   | Xác nhận loại nhà cung cấp phụ API khỏi luồng có học sinh?                    | **Đã chốt: Có**                                                                                                                                                                    |
| 4   | Học sinh có được xem lời giải đầy đủ không?                         | **Đã chốt: Có** — học sinh mặc định ở chế độ **Gia sư**, vẫn chuyển sang **Giải chi tiết** được (tổ chức/giáo viên có thể khóa khi thi)                                            |
| 5   | Độ tuổi tối thiểu dùng Lavie?                                       | **Đã chốt: 13+**                                                                                                                                                                   |
| 6   | Thời hạn lưu?                                                       | Thread 365 ngày không hoạt động; xóa thì purge sau 30 ngày; tệp tải lên 30 ngày; ảnh AI 90 ngày; **không lưu audio**                                                               |
| 7   | Tín hiệu tự hại: chỉ hiện tài nguyên hỗ trợ hay báo nhân sự trường? | Lát 01: **hiện tài nguyên hỗ trợ (111) + ghi sự kiện không kèm nội dung**                                                                                                          |
| 8   | Hạn mức mặc định?                                                   | **Đã chốt**: 50 lượt/ngày, 5 deep/ngày, 5M token/tenant/tháng, voice 10 phút/ngày, ảnh 5/ngày                                                                                      |
| 9   | Rà soát pháp lý (Luật 91/2025 TIA/DPIA, Luật AI 134/2025)?          | Thực hiện trước khi mở cho học sinh thật / pilot                                                                                                                                   |
| 10  | Origin sandbox riêng cho artifact?                                  | **Đã chốt: Có** (`tutorhub-sandbox.pages.dev`, tách biệt site với `tutorhub.vn`)                                                                                                   |
| 11  | Tạo ảnh cho học sinh?                                               | **Đã chốt: Bật sẵn cho cả Học sinh và Giáo viên** khi bật tính năng tạo ảnh (kèm kiểm duyệt nội dung tự động hai chiều + hồ sơ vị thành niên)                                      |
| 12  | Thứ tự lát §12.1?                                                   | **Đã chốt**: `01 Chat lõi -> 02 Ảnh đề & Tệp -> 03 Artifacts & Xuất file -> 04 Lớp học -> 05 Giọng nói -> 06 Tạo ảnh -> 07 Skills & Bộ nhớ`                                        |

---

## 14. Phụ lục — bằng chứng

- Ghi chú nghiên cứu, bảng giá, điều khoản, pháp lý và nguồn kèm ngày truy cập: `.tmp/lavie-00-eb55577/RESEARCH.md`.
- Kích thước bundle đo bằng esbuild: `.tmp/lavie-00-eb55577/bundle-sizes.json`, script `scripts/measure-bundles.mjs`.
- Probe SSE (Go `WriteTimeout` + `functions/api/[[path]].ts` thật): `.tmp/lavie-00-eb55577/sse-probe/` (`sse-results.json`, `go-server.log`, `harness.mjs`, `go/main.go`).
- Script đo TTFT (chưa chạy, cần key của dự án, chỉ dùng prompt tổng hợp): `.tmp/lavie-00-eb55577/scripts/measure-ttft.mjs`.
