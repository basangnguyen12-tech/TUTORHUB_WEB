# TutorHub Enterprise — Nền tảng học trực tuyến thông minh đa tổ chức

**TutorHub Enterprise** là hệ sinh thái dạy và học trực tuyến đa tổ chức (*multi-tenant*) theo kiến trúc **Web-first**, hợp nhất toàn bộ hoạt động quản lý lớp học, lịch học, phòng học trực tuyến đa công cụ, nhắn tin cộng tác và trợ lý học thuật AI trên cùng một định danh, một mô hình phân quyền ba tầng và một nguồn dữ liệu nhất quán.

- **Hệ thống vận hành thực tế**: [https://tutorhub.vn](https://tutorhub.vn)
- **Kho mã nguồn**: [basangnguyen12-tech/TUTORHUB_WEB](https://github.com/basangnguyen12-tech/TUTORHUB_WEB)

---

## 1. Các phân hệ chức năng chính

1. **Tài khoản, Định danh & Quản trị tổ chức (`Workspace`)**
   - Đăng nhập đa phương thức theo mô hình BFF + phiên `HttpOnly`: mật khẩu (`Argon2id`), mã xác thực một lần qua email (`OTP`), liên kết `OAuth2 / OIDC + PKCE` (`Google`, `Microsoft`, `SSO` tên miền trường học), sinh trắc học `WebAuthn Passkey` và xác thực hai lớp `TOTP`.
   - Phân quyền ba tầng xuyên suốt (`Tổ chức` × `Lớp học` × `Phòng học`) với các vai trò Quản trị viên tổ chức, Giảng viên, Trợ giảng và Học viên; quản lý cờ tính năng, hạn mức tài nguyên và nhật ký kiểm toán chỉ ghi thêm (`append-only`).

2. **Quản lý lớp học, Kho học liệu & Lịch học**
   - Tạo lớp, cấp liên kết/mã mời có thời hạn và giới hạn lượt dùng, phân quyền thành viên theo lớp.
   - Tải lên/tải xuống học liệu trực tiếp tới kho lưu trữ đối tượng chuẩn S3 qua URL ký sẵn có thời hạn ngắn kèm kiểm tra mã băm `SHA-256`.
   - Lịch học theo ngày/tuần/tháng/danh sách hỗ trợ chuỗi lặp theo múi giờ IANA, phát hiện xung đột lịch và công cụ khảo sát thời gian rảnh (`Availability Poll`).

3. **Phòng học trực tuyến WebRTC & Bộ ba công cụ cộng tác thời gian thực**
   - Truyền âm thanh, hình ảnh và chia sẻ màn hình độ trễ thấp theo mô hình chuyển tiếp chọn lọc (`WebRTC SFU`), hỗ trợ phòng chờ duyệt, giơ tay theo thứ tự, biểu cảm và điều phối phòng học.
   - **Bảng trắng cộng tác**: vẽ hình, viết công thức thời gian thực đồng bộ đa người dùng qua cấu trúc dữ liệu không xung đột (`Yjs CRDT`).
   - **Trình chiếu tài liệu PDF đồng bộ**: đồng bộ trang theo người trình bày và vẽ chú thích trực tiếp trên trang tài liệu.
   - **Không gian mã nguồn cộng tác**: soạn thảo chung (`CodeMirror 6`) và thực thi mã `Python` / `SQL` cô lập ngay trong trình duyệt qua `WebAssembly` (`Pyodide`, `sql.js`).

4. **Nhắn tin & Cộng tác lớp học**
   - Hội thoại cá nhân, nhóm lớp và luồng thảo luận theo từng buổi học; đồng bộ tăng dần theo `activity_seq`.
   - Hỗ trợ định dạng văn bản, khối mã nguồn, đính kèm tệp/ảnh, trả lời, thả biểu cảm, ghim thông báo, tạo bình chọn, gửi danh thiếp, đặt biệt danh riêng và mở nhanh phòng học tức thì.

5. **Trợ lý học thuật Lavie AI**
   - Hỗ trợ ba chế độ học thuật (*Gia sư gợi mở*, *Giải chi tiết*, *Suy luận sâu*), hỏi đáp trích dẫn trang tài liệu PDF của lớp, kết xuất trực tiếp giao diện/mô phỏng trong khung cô lập `Artifacts`, tự tạo bài trắc nghiệm lưu vào *Sổ lỗi sai* và đàm thoại giọng nói `WebRTC`.
   - Cho phép giảng viên cấu hình chính sách sử dụng AI theo từng lớp học (hướng dẫn sư phạm riêng, chế độ chỉ gợi ý hoặc khóa tạm thời trong giờ kiểm tra).

---

## 2. Kiến trúc & Ngăn xếp công nghệ

| Tầng hệ thống | Công nghệ sử dụng |
| :--- | :--- |
| **Giao diện Web (`apps/web`, `packages/*`)** | `React 19`, `TypeScript 5.9` (`strict`), `Vite 8`, `TanStack Query`, `Excalidraw`, `CodeMirror 6`, `PDF.js`, `KaTeX`, `Pyodide`, `sql.js` |
| **Máy chủ lõi (`services/core-api`)** | `Go 1.26` (*Modular Monolith*: `core-api`, `worker`, `migrate`, `auth-maintenance`) |
| **Đồng bộ cộng tác (`services/whiteboard-runtime`)** | `Node.js 24`, `WebSocket`, `Yjs 13.6`, `Hocuspocus 4.6` |
| **Hợp đồng giao tiếp (`openapi/`, `packages/api-client`)** | `OpenAPI 3.1` (*Contract-First*) + bộ sinh kiểu TypeScript tự động |
| **Cơ sở dữ liệu & Lưu trữ** | `PostgreSQL 18` (cô lập đa tổ chức bằng khóa ngoại kép chứa `tenant_id`, phân quyền tối thiểu theo cột, không cấp `DELETE` cho vai trò runtime) & `Backblaze B2` |
| **Hạ tầng biên, Media & AI** | `Cloudflare` (DNS, WAF, CDN, Pages Functions ký `HMAC-SHA256`), `Caddy 2` (TLS tự động, HTTP/3), `LiveKit Cloud` (WebRTC SFU), `Resend` (Email OTP), `OpenAI API` |

---

## 3. Cấu trúc kho mã (Monorepo)

```text
.
├── apps/
│   └── web/                        # Ứng dụng Web SPA (React 19 + TypeScript + Vite)
├── packages/
│   ├── api-client/                 # Client HTTP/SSE và kiểu dữ liệu sinh từ OpenAPI 3.1
│   ├── design-tokens/              # Hệ thống biến thiết kế & kiểm tra tương phản WCAG AA
│   └── ui/                         # Thư viện thành phần giao diện dùng chung & Storybook
├── services/
│   ├── core-api/                   # Máy chủ Go Modular Monolith, Worker & 74 bản SQL migration
│   └── whiteboard-runtime/         # Máy chủ đồng bộ trạng thái cộng tác Yjs CRDT qua WebSocket
├── functions/                      # Cloudflare Pages Functions proxy ký xác thực biên mạng
├── openapi/
│   └── tutorhub.yaml               # Đặc tả hợp đồng giao tiếp chuẩn OpenAPI 3.1
├── e2e/                            # Bộ kịch bản kiểm thử đầu-cuối Playwright & quét Axe a11y
├── scripts/                        # Công cụ môi trường cục bộ, kiểm tra bảo mật & ngân sách gói tải
└── docs/                           # Hồ sơ thiết kế kỹ thuật, CSDL, bảo mật và 57 bản ghi ADR
```

---

## 4. Khởi chạy môi trường phát triển & Kiểm chứng chất lượng

### Yêu cầu công cụ
- `Node.js` `24.14.x`, `pnpm` `11.7.x`
- `Go` `1.26+`
- `Docker` / `PostgreSQL 18` (cho môi trường cơ sở dữ liệu cục bộ)

### Cài đặt & chạy cục bộ
```bash
pnpm install
cp .env.example .env.local

# Khởi tạo cơ sở dữ liệu cục bộ và chạy toàn bộ stack phát triển
pnpm local:setup
pnpm dev:local
```

### Cổng kiểm chứng tự động
```bash
# Kiểm tra đồng bộ hợp đồng OpenAPI 3.1 -> TypeScript client
pnpm api:check

# Kiểm tra định dạng, lint, kiểu dữ liệu, unit test, build Web, Storybook & ngân sách bundle
pnpm verify:web

# Chạy toàn bộ unit test và phân tích tĩnh Go Core API
pnpm verify:go

# Chạy cổng kiểm chứng tổng hợp toàn kho mã (bao gồm kiểm tra bảo mật CI & bundle)
pnpm verify
```

---

## 5. Tài liệu kỹ thuật tiêu biểu

- [Hướng dẫn môi trường phát triển (`docs/DEVELOPMENT.md`)](docs/DEVELOPMENT.md)
- [Kiến trúc dữ liệu & phân quyền PostgreSQL (`docs/DATABASE.md`)](docs/DATABASE.md)
- [Thiết kế xác thực đa phương thức (`docs/AUTHENTICATION.md`)](docs/AUTHENTICATION.md)
- [Hệ thống thiết kế giao diện (`docs/DESIGN_SYSTEM.md`)](docs/DESIGN_SYSTEM.md)
- [Chuẩn an toàn & kiểm chứng CI/CD (`docs/SECURITY_BASELINE.md`, `docs/CI_SECURITY.md`)](docs/SECURITY_BASELINE.md)
- [Hồ sơ quyết định kiến trúc (`docs/adr/`)](docs/adr/)
  - [ADR-0003: Kiến trúc Go Modular Monolith](docs/adr/0003-go-modular-monolith.md)
  - [ADR-0013: Chính sách phân quyền đa tầng Tổ chức / Lớp học](docs/adr/0013-shared-organization-class-authorization-policy.md)
  - [ADR-0030: Quản lý phòng học trực tuyến & cấp quyền WebRTC](docs/adr/0030-authoritative-classroom-media-spaces-lifecycle-and-livekit-grants.md)
  - [ADR-0034: Kiến trúc đồng bộ bảng trắng Excalidraw + Yjs CRDT](docs/adr/0034-whiteboard-engine-document-authority-and-collaboration-topology.md)
  - [ADR-0049: Kiến trúc trợ lý học thuật Lavie AI](docs/adr/0049-lavie-ai-assistant-architecture.md)
  - [ADR-0050: Triển khai máy chủ VPS chuyên dụng & PostgreSQL 18](docs/adr/0050-dedicated-vps-runtime-and-postgres-hosting.md)
- [Chính sách công bố lỗ hổng bảo mật (`SECURITY.md`)](SECURITY.md)
