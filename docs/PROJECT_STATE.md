# TutorHub V2 - Trạng thái dự án

> Điểm vào nhanh để tiếp tục phát triển. Cập nhật sau mỗi task hoặc thay đổi hạ tầng.

## Snapshot

| Thuộc tính           | Trạng thái                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ngày cập nhật        | 2026-12-31                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Repository           | `https://github.com/basangnguyen12-tech/TUTORHUB_WEB`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Nhánh làm việc       | `main`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Quy trình            | Nhóm phát triển kiểm thử cục bộ (`pnpm verify`), rà soát chéo và tích hợp trực tiếp trên nhánh `main`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Phase hoàn thành     | Phase 0, Phase 1, Phase 2, Phase 4, Phase 5 collaboration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Phase hiện tại       | **Hoàn Thiện 100% Tải Lên & Chiếu Ảnh Đại Diện Thật Trên Backblaze B2 (`MSG-USER-AVATAR-01`, `ADR-0058`), Căn Thẳng Dòng & Cột Bảng Dữ Liệu (`UI-TABLE-ALIGN-01`), Nút Danh Thiếp Xanh Lá (`ADR-0054` §3), Thang Tiêu Đề Mảnh Nhẹ (`TYPE-CALM-01`, `ADR-0051` §D4), `AppSidebar` `216px` (`ADR-0055`), Thẻ Danh Thiếp Chân Dung Khắc Hoa Văn (`ADR-0054` §3), Ô Nhập Viên Thuốc & 61 Hộp Thoại (`ADR-0056`), Trang Tổng Quan `/app/home` (`HOME-PLATFORM-01`), Workspace & Thiết Lập (`MGMT-UI-REDESIGN-01`), Biệt Danh (`000074`), Presence (`000073`) & Hạ Tầng VPS Riêng — 100% LIVE TRÊN `https://tutorhub.vn` (`ADR-0050`, VPS `20.205.110.97` PG18 `74 false`, Cloudflare Pages `7f700c22`)** |
| Task `DONE` gần nhất | Sửa lỗi tự thoát phòng học trực tuyến sau 5 phút do đánh giá lặp `credential.expires_at` sau khi đã vào phòng (`apps/web/src/pages/MediaSpaceRoomPage.tsx`, phát hành Cloudflare Pages `5029ceea`) và nâng hạn mức VPS (`DATABASE_MAX_CONNECTIONS=24`, `LIVEKIT_TOKEN_TTL=15m`, `COLLAB_MAX_CONNECTIONS=100`, `COLLAB_MAX_CONNECTIONS_PER_DOCUMENT=50`) phục vụ demo đa thiết bị đồng thời (`DONE`)                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Mốc repository mới   | `@tutorhub/web` `2443/2443` (`210` file), `@tutorhub/ui` `12/12`, `@tutorhub/design-tokens` `26/26` cặp tương phản, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `@tutorhub/api-client` `325/325` (`32` file), `security:test` `112/112`, Go `42/42` pkg (`-race` `0` lỗi, PG integration Lavie `254` + `httpapi` `34` PASS, `schema_version = 74`), Chromium E2E Lavie `37/37` & Lịch + Tổng quan `15/15` PASS                                                                                                                                                                                                                                                                                                                                                           |
| Task hiện tại        | Vận hành trực tiếp toàn bộ TutorHub V2 (Ảnh đại diện thật B2 `MSG-USER-AVATAR-01` + Căn thẳng bảng dữ liệu `UI-TABLE-ALIGN-01` + Nút Danh thiếp xanh lá `ADR-0054` §3 + Thang tiêu đề mảnh `TYPE-CALM-01` + `AppSidebar` `216px` + Thẻ danh thiếp chân dung `ADR-0054` §3 + Ô nhập viên thuốc & 61 Hộp thoại `ADR-0056` + Trang Tổng quan kiểu Google Classroom `HOME-PLATFORM-01` + Workspace & Thiết lập `MGMT-UI-REDESIGN-01` + Chi tiết lớp 3 cột + Biệt danh `000074` + Presence `000073` + `Chế độ tối` + `Ctrl K` + `/sign-in` + Lavie + Phòng học Studio + Lịch) trên `https://tutorhub.vn` (`Cloudflare Pages 7f700c22` + VPS `20.205.110.97` PG18 `74 false`)                                                                   |
| Task tiếp theo       | (Tùy chọn) Áp thang chữ mảnh cho `/sign-in` hoặc đổi các nút ngoài hộp thoại sang hình viên thuốc nếu chủ dự án chọn; dọn 7 bài E2E dùng fixture giả lập cũ trong `e2e/`; `CAL-ONEOFF-ROOM-01` (sửa `mediaSourceForCalendarItem` cho buổi học lẻ ở trang Lịch); tách lazy route trong `routes.tsx` để nới dư địa entry bundle (`758.9 / 786.4 KB`) và Lavie incremental bundle (`89.9 / 92.2 KB` gzip); `MSG-PRESENCE-SETTINGS-01`; `LAVIE-EVAL-01`                                                                                                                                                                                                                                                                                                                                                                                |

### Checkpoint `MSG-USER-AVATAR-01` Tải Lên, Lưu Trữ Trên Backblaze B2 & Chiếu Ảnh Đại Diện Người Dùng Lên Tin Nhắn, Danh Thiếp, Sidebar, Tổng Quan & Thiết Lập (`ADR-0058`) Lên VPS & `https://tutorhub.vn` (`DONE`) — 2026-12-28

Triển khai trọn vẹn full-stack `MSG-USER-AVATAR-01` theo [ADR-0058](adr/0058-user-avatar-upload-storage-and-messaging-projection.md) mà không cần migration SQL mới (tái sử dụng `tutorhub.users.avatar_object_key`), phát hành Core API + Worker mới lên VPS `20.205.110.97`, phát hành giao diện Web lên `https://tutorhub.vn` (`https://7f700c22.tutorhub-web.pages.dev`) và tải lên Backblaze B2 đủ 9 ảnh chân dung thật cho 9 giảng viên & sinh viên workspace `KMA`:

- **Lưu Trữ & Kiểm Soát Truy Cập Ảnh Đại Diện Trên Core API (`identity/avatar.go`, `httpapi/avatar.go`, `cmd/api/main.go`)**:
  - `PUT /api/v1/me/avatar` và `DELETE /api/v1/me/avatar` (yêu cầu phiên + `X-CSRF-Token`): kiểm tra chữ ký byte đầu và khung điểm ảnh (`PNG`, `JPEG`, `WebP` tối đa `2 MiB`, `<= 4096×4096`, chặn đứng `SVG`/HTML), lưu đối tượng trên Backblaze B2 dưới tiền tố chủ sở hữu `avatars/{user_id}/{uuid}.{ext}`, dọn đối tượng cũ và trả về `ProfileResponse` có `avatar_url` gắn phiên bản `?v={hash8}`.
  - `GET /api/v1/users/{user_id}/avatar`: cho phép chính chủ đọc trên mọi phiên và bắt buộc cùng `active_tenant_id` với cả người xem lẫn người đích đều có `memberships.status = 'active'` khi đọc thành viên khác (trả `404` đồng nhất nếu chéo tổ chức hoặc chưa đặt ảnh, kèm `X-Content-Type-Options: nosniff` và `Content-Security-Policy: default-src 'none'; img-src 'self'`).
- **Chiếu Hàng Loạt Trong Module `conversation` & Hiển Thị Đồng Bộ Trên Web (`conversation/postgres_avatar_repository.go`, `ConversationAvatar.tsx`, `ConversationMessages.tsx`, `ProfileSettingsPage.tsx`, `AppSidebar.tsx`, `HomeInbox.tsx`)**:
  - Gom lô một truy vấn theo `tenant_id` để gắn `peer_avatar_url` và `avatar_url` lên hội thoại trực tiếp, tin nhắn đến trong lớp/phòng/chat riêng, trích dẫn trả lời, thẻ Danh thiếp & hộp gửi Danh thiếp, menu `@mention`, Bảng tin (ghim/sao), danh sách người thả cảm xúc và người bình chọn.
  - Bổ sung nút **Tải ảnh lên** / **Gỡ ảnh** trực tiếp trên `/app/settings` đồng bộ tức thì với ảnh tài khoản ở chân `AppSidebar`.

### Checkpoint `UI-TABLE-ALIGN-01` Sửa Lỗi Lệch Bậc Đường Kẻ Dòng, Vỡ Huy Hiệu Trạng Thái & Cắt Cột Trên Các Bảng Dữ Liệu Lên `https://tutorhub.vn` (`DONE`) — 2026-12-28

Sửa dứt điểm lỗi hiển thị trên 3 bảng dữ liệu của ứng dụng (`packages/ui/src/status-badge.css`, `apps/web/src/styles.css`, `apps/web/src/pages/AvailabilityPollManagementPage.css`) và phát hành trực tiếp lên `https://tutorhub.vn` (`https://363151b2.tutorhub-web.pages.dev`):

- **Giữ Nguyên `display: table-cell` Trên `<td>` / `<th>` Để Đường Kẻ Dòng Liền Mạch**: Bỏ `display: grid` đặt trực tiếp lên `.class-roster__table td:nth-child(2)`, `.audit-log__table td:nth-child(2), td:nth-child(4)` và `.availability-poll-management__individual-responses tbody th` (nguyên nhân làm trình duyệt bọc ô trong anonymous table-cell khiến `border-bottom` của cột Thành viên bị hụt bậc lên trên so với các cột bên cạnh); chuyển sang `display: block` trên các phần tử chữ bên trong ô.
- **Huy Hiệu `.status-badge` Một Dòng & Thanh Thao Tác Hàng Loạt Cân Đối**: Thêm `white-space: nowrap` cho `.status-badge` và `flex: none` cho chấm tròn `::before` để `"Đang hoạt động"` không vỡ thành 2 dòng; giới hạn `.class-roster__bulk .th-select` (`width: auto; flex: 0 1 220px`) sau `FIELD-PILL-01` để không ép chữ `"Đã chọn 0/50"` xuống dòng; co `min-width` của `.class-roster__table` từ `820px` xuống `620px` và căn lề cột Vai trò / Thao tác để hiển thị trọn vẹn `"Không có thao tác"` trong bố cục Chi tiết lớp 3 cột.
- **Kiểm Chứng & Phát Hành Live**: `@tutorhub/ui` `12/12` PASS, `eslint` & `typecheck` PASS, Vitest `53/53` PASS, `security:bundle` PASS (`entryRawBytes = 758,892 B <= 786,432 B`, `workspaceIncrementalGzipBytes = 89,876 B <= 92,160 B`), Cloudflare Pages `https://363151b2.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** (`200 OK`).

### Checkpoint `TYPE-CALM-01` Thang Tiêu Đề Càng Lớn Càng Mảnh (`26px/400` & `16px/500`), Thu Gọn `AppSidebar` `216px`, Nút Xanh Lá Tạo Lớp / Vào Phòng & Danh Thiếp Chân Dung Khắc Hoa Văn Lên `https://tutorhub.vn` (`DONE`) — 2026-12-28

Nhóm Frontend triển khai đợt tinh chỉnh thị giác đồng bộ trên 26 file đã theo dõi (`packages/design-tokens/src/tokens.css`, `apps/web/src/styles.css`, 14 file CSS trang/tính năng, `AppSidebar.tsx`, `ContactCardFace.tsx`, `MessageEmbedCard.tsx`, `ComposerCardDialogs.tsx`, `ClassroomPages.tsx`, `ConversationMessages.test.tsx`, `i18n.tsx`, `docs/DESIGN_SYSTEM.md` và 3 ảnh chuẩn Playwright của Lịch); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff, duyệt 3 ảnh chuẩn mới của Lịch (`desktop-week`, `tablet-month`, `mobile-agenda`) cùng ảnh đối chiếu `Trước / Sau`, cập nhật đồng bộ [ADR-0051](adr/0051-self-hosted-inter-variable-ui-typography.md) (§D4), [ADR-0054](adr/0054-viewer-scoped-conversation-nicknames-and-info-panel-v2.md) (§3), [ADR-0055](adr/0055-ui-icon-size-token-scale-and-compact-sidebar-dimensions.md) (§3), [ADR-0056](adr/0056-pill-fields-search-unification-and-card-dialogs.md) (§2) và [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), chạy trọn bộ `pnpm format:check` + `pnpm verify:web` + `security:test` `112/112` + `security:actions` + **`15/15` kịch bản Playwright Lịch & Tổng quan** và phát hành trực tiếp lên `https://tutorhub.vn` (`https://688a140f.tutorhub-web.pages.dev`):

- **Thang Tiêu Đề Mảnh Nhẹ `TYPE-CALM-01` (`tokens.css`, `styles.css`, 14 stylesheet trang/tính năng, `ADR-0051` §D4)**:
  - Định nghĩa token `--heading-page-size: 1.625rem` (`26px`, hạ xuống `--heading-page-size-sm: 1.375rem` / `22px` ở `<= 680px`), `--heading-page-weight: var(--font-weight-regular)` (`400`), `--heading-page-tracking: -0.01em` và `--heading-section-size: 1rem` (`16px`), `--heading-section-weight: var(--font-weight-medium)` (`500`).
  - Đặt mặc định độ ưu tiên `0` qua `:where(h1)` (`400`) và `:where(h2, h3, h4, h5, h6)` (`500`) trong `styles.css` để tiêu đề không khai báo độ đậm không còn bị trình duyệt tự in đậm `700`; tên buổi học kế tiếp ở Tổng quan chuyển về `20px` nét `400`, tên lớp/thẻ nét `500` (giữ nguyên tiêu đề hộp thoại, chữ trên nút, nội dung Markdown trả lời của Lavie và khẩu hiệu `/sign-in`).
- **Thu Gọn `AppSidebar` `216px`, Nút Xanh Lá `#15803d` & Danh Thiếp Chân Dung Khắc Hoa Văn**:
  - Thu hẹp `--app-sidebar-width` từ `15rem` (`240px`) xuống **`13.5rem` (`216px`)** (nhường thêm `24px` chiều ngang cho vùng nội dung mà không cắt nhãn điều hướng cả tiếng Việt lẫn tiếng Anh; thêm `title={displayName}` trên tên tài khoản ở chân sidebar).
  - Đồng bộ màu xanh lá đặc `#15803d` (hover `#166534`, chữ trắng) cho hai hành động trọng tâm **Tạo lớp** và **Vào phòng học** trên Lớp học, Chi tiết lớp, Tổng quan và hộp thoại Tạo lớp ở cả giao diện Sáng và Tối.
  - Nâng cấp `ContactCardFace` sang thẻ chân dung dọc `240px` (`MSG-CONTACT-CARD-PORTRAIT-01`) có dải nền khắc hoa văn 48 vòng một nét (`88×238px`), ảnh đại diện đứng giữa mép dải, dòng phụ `"Danh thiếp"` / `"Danh thiếp · Bạn"` và nút viên thuốc `"Nhắn tin"` toàn chiều rộng.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**:
  - `pnpm format:check` & `0` số `font-weight` trần: **PASS**; `pnpm verify:web` **PASS** (`@tutorhub/web` **`2441/2441`** trên `210` file, `@tutorhub/ui` **`12/12`**, `@tutorhub/design-tokens` **`26/26`** cặp tương phản, `storybook:build`, `security:bundle` `344` file với `entryRawBytes = 758,855 B <= 786,432 B` & `workspaceIncrementalGzipBytes = 88,446 B <= 92,160 B`); `security:test` **`112/112`**; `security:actions` **PASS**.
  - Playwright Chromium `apps/web/playwright.calendar.config.ts` **`15/15` PASS** (`33.4s`: duyệt cả 3 ảnh chuẩn mới của Lịch, `home-p312` `1/1`, benchmark `500 / 1000 / 2000` mục đạt `renderReadyMs p95 = 178 / 296 / 558 ms`); bản live `https://688a140f.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `FIELD-PILL-01` Chuẩn Hóa Ô Nhập Viên Thuốc, `SearchField` Dùng Chung & 61 Hộp Thoại / Ngăn Kéo Thẻ Nổi Toàn Ứng Dụng (`ADR-0056`) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-28

Nhóm Frontend triển khai `FIELD-PILL-01` + `SEARCH-FIELD-01` trên 95 file (`@tutorhub/design-tokens`, `@tutorhub/ui`, 84 file trong `apps/web/src`, 3 ảnh chuẩn Playwright của Lịch, `docs/DESIGN_SYSTEM.md` §3.3 và `scripts/check-design-token-contrast.mjs`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff, 3 ảnh mẫu Lịch (`desktop-week`, `tablet-month`, `mobile-agenda`) và lưới ảnh đối chiếu 61 hộp thoại ở `1440px` lẫn `375px` Sáng/Tối/`forced-colors`, ban hành [ADR-0056](adr/0056-pill-fields-search-unification-and-card-dialogs.md) (`Accepted`) ghi nhận kiến trúc primitive dùng chung, xác nhận `0` số `font-weight` trần trên toàn bộ 18 file CSS, chạy trọn bộ `pnpm format:check` + `pnpm verify:web` + `security:test` `112/112` + `security:actions` + **`15/15` kịch bản Playwright Lịch & Tổng quan** và phát hành trực tiếp lên `https://tutorhub.vn` (`https://870a54b6.tutorhub-web.pages.dev`):

- **Token Trung Tính & Ô Nhập Viên Thuốc Tập Trung (`packages/design-tokens/src/tokens.css`, `packages/ui/src/styles.css`)**:
  - Bổ sung `--radius-xl: 20px` và bộ token `--neutral-*`, `--field-{fill,line,line-strong}`, `--dialog-line`, `--shadow-dialog` có đủ cặp Light & `[data-theme="dark"]` (nâng cổng `check-design-token-contrast.mjs` từ `20` lên **`26/26`** cặp tương phản WCAG AA `>= 4.5:1`).
  - Mọi ô nhập một dòng, ô chọn (`TextField`, `Select`, `SelectField`, `.th-field__control`), ngày giờ và chọn tệp thống nhất dáng viên thuốc `--radius-full` cao `40px` (`44px` trong hộp thoại), khi focus chuyển viền sang màu mực `--neutral-ink` (bổ sung `outline: 2px solid Highlight` ở `forced-colors`); ô nhiều dòng `<textarea>` bo `--radius-xl` (`20px`). Giữ nguyên bảng màu riêng của `/sign-in` và phòng học trực tuyến / phòng chờ studio.
- **`SearchField` Dùng Chung & 61 Hộp Thoại / Ngăn Kéo Thẻ Nổi (`SearchField.tsx`, `searchMode.ts`, `packages/ui/src/Dialog.tsx`)**:
  - Bổ sung `SearchField` và cặp hook `useSearchMode` / `useAppliedSearch` đồng bộ giao diện, viền focus, nút xóa `✕`, phím `Escape` và debounce `300ms` không đua ký tự đang gõ giữa Tin nhắn, Tổng quan, Lớp học và Lịch.
  - Mở rộng `DialogContent` / `DrawerContent` nhận `icon?: ReactNode` và `size?: "md" | "lg"` (`440px` / `600px`): vẽ huy hiệu tròn `40px` trang trí phía trên tiêu đề, áp nút viên thuốc với một CTA chính màu mực `--neutral-primary` qua `:where()` (giữ độ ưu tiên thấp để feature ghi đè dễ dàng) và biến các ngăn kéo cấu hình của Lịch thành thẻ nổi bo `20px` cách mép cửa sổ `12px`.
  - Xử lý luôn lỗi tương phản chữ nút đỏ `"Thu hồi"` ở mục Thành viên Workspace, lỗi tràn ngang hộp `"Tham gia lớp học"` / `"Mời thành viên vào lớp"` trên điện thoại `375px` và xếp `"Múi giờ"` cạnh `"Khi giờ bị lặp"` trong biểu mẫu buổi học cho vừa màn hình laptop.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**:
  - `pnpm format:check` **PASS**; `pnpm verify:web` **PASS** (`@tutorhub/web` **`2441/2441`** trên `210` file — thêm 14 unit test mới, `@tutorhub/ui` **`12/12`** — thêm 4 test mới, `storybook:build`, `security:bundle` `344` file với `entryRawBytes = 758,799 B <= 786,432 B` & `workspaceIncrementalGzipBytes = 88,450 B <= 92,160 B`); `security:test` **`112/112`** (`Calendar production gate` `626` file PASS); `security:actions` **PASS**.
  - Playwright Chromium `apps/web/playwright.calendar.config.ts` **`15/15` PASS** (duyệt cả 3 ảnh chuẩn mới của Lịch, `home-p312` `1/1`, và cả 3 bài benchmark `500 / 1000 / 2000` mục đạt `renderReadyMs p95 = 175 / 349 / 579 ms`); bản live `https://870a54b6.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `HOME-PLATFORM-01` Thiết Kế Lại Trang Tổng Quan (`/app/home`) Theo Kiểu Trang Chủ Google Classroom (Bề Mặt Trung Tính, Thẻ Phiên Kế Tiếp Vào Phòng Ngay, Hộp Chưa Đọc Bảo Vệ Riêng Tư & Lưới Lớp Học) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-28

Nhóm Frontend triển khai `HOME-PLATFORM-01` trên 16 file trong `apps/web` (tách mới 8 module `apps/web/src/features/home/{HomeSchedule,HomeInbox,HomeClasses,HomeFiles,HomeSearch,HomeParts,homeFormat,homeSessions}.ts*` rút gọn `AppPages.tsx` từ `1,391` xuống `248` dòng, viết lại `HomePage.css`, cập nhật `homeDashboard.ts`, `i18n.tsx`, `styles.css`, `AppPages.test.tsx`, `App.test.tsx`, `apps/web/e2e/home-p312.spec.ts` và quét `64` trạng thái Sáng/Tối từ `320px` đến `1920px` `0` lỗi Axe); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & ảnh chụp trực quan, đối chiếu trực tiếp hàm `sessionRoom()` (`homeSessions.ts`) với Go backend (`calendar/postgres_repository.go` & `media/lifecycle_service.go`) xác nhận tương thích 100% cho cả buổi học lẻ (`class_session`) lẫn buổi học lặp (`class_session_occurrence`), cập nhật mục `§3.2` của [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + `security:actions` + Playwright E2E `home-p312.spec.ts` `1/1` + `prettier --check` và phát hành trực tiếp lên `https://tutorhub.vn` (`https://02d47d1a.tutorhub-web.pages.dev`):

- **Bề Mặt Trung Tính Đồng Bộ Trang Lớp Học & Loại Bỏ Lối Tắt Lặp Thanh Bên (`AppPages.tsx`, `HomePage.css`, `features/home/*`)**:
  - Gỡ bỏ hoàn toàn banner chuyển sắc cầu vồng, 6 ô lối tắt lặp lại `AppSidebar` và 2 khối số `"0"` lớn; giữ khung trang trung tính để màu sắc đến tự nhiên từ ảnh bìa `ClassCoverArt`, trạng thái `Đang diễn ra` xanh lá, huy hiệu đếm chưa đọc màu đỏ và icon định dạng tệp màu.
  - Thu gọn các mục trống trên một dòng và đưa dòng sức khỏe hệ thống về chân trang (`"Hệ thống hoạt động bình thường"`, ẩn tên môi trường nội bộ) để workspace ít dữ liệu nằm gọn trong một màn hình.
- **Phiên Học Kế Tiếp Vào Phòng Ngay, Hộp Chưa Đọc An Toàn Khi Chia Sẻ Màn Hình & Lưới Lớp Học (`HomeSchedule.tsx`, `HomeInbox.tsx`, `HomeClasses.tsx`)**:
  - **Phiên học kế tiếp (`NextSession` + `Agenda`)**: Đưa buổi `live` hoặc gần nhất lên thẻ đầu kèm ảnh bìa lớp, thanh tiến độ thời gian thực khi `live` và nút mở/vào phòng học (`useLaunchMediaSpace`, đọc thụ động `classroom_media_rooms` từ `QueryCache`, mở trước giờ bắt đầu `60` phút) đứng cạnh danh sách các buổi kế tiếp gom theo ngày.
  - **Chưa đọc (`HomeInbox`)**: Liệt kê tối đa 3 hội thoại có tin chưa đọc (kèm ảnh bìa lớp/avatar và biệt danh riêng tư `conversationDisplayTitle`) cùng hàng Thông báo; chỉ hiển thị tên và số đếm để không bao giờ lộ nội dung tin nhắn khi giáo viên chia sẻ màn hình.
  - **Lớp học trên Tổng quan (`HomeClasses`)**: Tái sử dụng chung cache `useClassList` và thứ tự ghim của trang Lớp học để hiển thị tối đa `8` lớp đang hoạt động/nháp kèm giờ buổi học kế tiếp (và ô `"+ Tạo hoặc tham gia lớp"` khi có `<= 2` lớp).
- **Kiểm Chứng Reviewer kỹ thuật & Ghi Nhận Lỗi Trang Lịch Kế Tiếp**:
  - `pnpm verify:web` **PASS** (`@tutorhub/web` **`2427/2427`** trên `209` file — thêm 11 unit test mới, `storybook:build`, `security:bundle` `344` file với `entryRawBytes = 756,482 B <= 786,432 B` & `workspaceIncrementalGzipBytes = 88,398 B <= 92,160 B`), `security:test` **`112/112`** (`Calendar production gate` `622` file PASS), `security:actions` **PASS**, Playwright E2E `apps/web/e2e/home-p312.spec.ts` **`1/1` PASS**, bản live `https://02d47d1a.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).
  - Ghi nhận lỗi độc lập có sẵn ở trang Lịch (`apps/web/src/features/calendar/mediaSource.ts:17` kiểm tra `!item.occurrenceKey`, trong khi `calendar/postgres_repository.go:722` luôn gán `occurrence_key = source_id` cho buổi học lẻ khiến ngăn chi tiết Lịch ẩn mất nút vào phòng của buổi lẻ) để xử lý gọn ở task riêng `CAL-ONEOFF-ROOM-01` khi chủ dự án yêu cầu.

### Checkpoint `MGMT-UI-REDESIGN-01` Thiết Kế Lại Toàn Diện Hai Tab Quản Lý Workspace (`/app/workspace`) & Thiết Lập (`/app/settings`) Theo Ngôn Ngữ EdTech Bento Đa Sắc (Sáng + Tối + Mobile) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-28

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/mgmt-ui-redesign-01/RESEARCH.md` & `CONTRAST.md` kiểm chứng `296/296` cặp màu + `279/279` phép đo chữ trên gradient) và triển khai `MGMT-UI-REDESIGN-01` trên 16 file trong `apps/web/src` (tạo mới `WorkspacePage.css`, nâng cấp `WorkspaceManagementPage.{tsx,test.tsx}`, `ProfileSettingsPage.{tsx,css,test.tsx}`, `PhoneSettingsCard.tsx`, `TwoFactorSettingsCard.tsx`, `TenantPrivateAlphaEnrollmentPanel.tsx`, `TenantFeatureControlsPanel.tsx`, `TenantSchoolSSOPanel.{tsx,css}`, `MembershipInvitationPanel.tsx`, `SystemSettingsCard.tsx`, `i18n.tsx` và gỡ 598 dòng CSS cũ khỏi `styles.css`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & 70 ảnh chụp trực quan Sáng/Tối/`1440px`→`320px`, dọn sạch thêm 276 dòng CSS mồ côi (`.system-settings__*`, `.tenant-controls__*`, `.membership-invitations__*` — tổng cộng gỡ `874` dòng khỏi `styles.css`), tách riêng rule `:target-current` trong `@media (forced-colors: active)` để trình duyệt chưa hỗ trợ không bỏ qua viền chọn của các phần tử đi chung, chỉnh 2 chú thích tiếng Anh vượt sạch cổng `check-calendar-production-gate.mjs`, mở rộng mục `§3.2` của [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + `security:actions` + `prettier --check` và phát hành trực tiếp lên `https://tutorhub.vn` (`https://848dfdf3.tutorhub-web.pages.dev`):

- **Hệ 5 Sắc Độ Gắn Nghĩa Quản Trị Nhất Quán Trên Cả Hai Trang (`WorkspacePage.css`, `ProfileSettingsPage.css`)**:
  - Khai báo biến cục bộ `--ws-*` / `--ps-*` ánh xạ `data-tone` → `--tone-{tint,strong,line,ink,fill,on}` đạt chuẩn WCAG 2.2 AA cả Light & `[data-theme="dark"]` (tương phản chữ trên gradient thấp nhất `5.29:1`, `198` lượt quét Axe `0` vi phạm trên `99` trạng thái): **`amber`** (Tổ chức & phương thức đăng nhập), **`indigo`** (Danh tính, hồ sơ, SSO & Lavie AI), **`emerald`** (Thành viên & lớp bảo vệ đang bật), **`sky`** (Hệ thống, tính năng & thiết bị), **`rose`** (Chương trình thử nghiệm, thu hồi & vùng nguy hiểm).
  - Mọi phân khu có quyền xem đều luôn được mount và hiển thị sẵn trong DOM (`100/100` locator E2E khớp nguyên vẹn, `0` request mạng mới khi mount), điều hướng qua thanh mục lục neo `<a href="#...">` kết hợp `scroll-padding` trên `html` để không có ô focus bàn phím nào bị thanh dính che khuất (WCAG 2.4.11).
- **Lột Xác Tab `Workspace` (`/app/workspace`)**:
  - **Hero toàn chiều rộng & Cột phải `"Workspace của bạn"`**: Tách khỏi `.page-heading` (`max-width: 720px`) để nút `"Nhật ký kiểm toán"` và `"+ Tạo workspace mới"` căn sát mép phải lưới 2 cột; thêm monogram `56×56px`, hàng chip màu (`Đang hoạt động`, `@slug`, `Vai trò: …`, ngôn ngữ, múi giờ) và minh họa SVG học viện dựng từ chồng sách, bút chì, thước kẻ, ê-ke. Cột `"Workspace của bạn"` gắn monogram 5 sắc tất định theo slug và khóa `flex: none; white-space: nowrap` trên `.status-badge` (chấm dứt hoàn toàn lỗi chữ `"Đang hoạt động"` vỡ 3 dòng cạnh tên dài).
  - **Hợp nhất `Tính năng và hạn mức` theo 4 miền sản phẩm & lọc quyền `School SSO`**: Gộp 22 cờ tính năng và 32 ô hạn mức từng bị lặp hai lần về đúng **một** ô mỗi mục trong 4 nhóm màu (`Trợ lý Lavie AI`, `Lớp học & phòng học trực tuyến`, `Lịch, tệp & tin nhắn`, `Quản trị & bảo mật`), đổi đơn vị byte sang `MB/GB` dễ đọc, gắn ngưỡng cảnh báo `80% / 100%` trên `<meter>` và thanh `"Lưu tính năng và hạn mức"` dính đáy khi có thay đổi (chiều cao trang ở `1440px` giảm từ `8,625px` xuống `6,492px`). Thẻ `SSO trường học` nay chỉ render khi có `tenant.manage` để học viên/giáo viên không còn thấy thẻ cấm quyền thường trực.
- **Lột Xác Tab `Thiết lập` (`/app/settings`) & Sửa Triệt Để Dark Mode**:
  - **Hero bảo mật 4 cung & Mục lục dính bên trái**: Hiển thị vòng 4 cung quanh avatar đọc thụ động từ `useMySecurityQuery` sẵn có kèm bảng `"Lớp bảo vệ tài khoản"` (dẫn thẳng tới thẻ cần bật; tự thu gọn an toàn khi đang tải, lỗi hoặc ở chế độ `tenantless`); cột trái là mục lục dính 4 phân khu màu (chuyển thành dải pill ngang dưới `980px`).
  - **Ô chọn Ngôn ngữ / Giao diện trực quan & Chuẩn hóa Dark Mode**: `SystemSettingsCard` hiển thị thẻ minh họa `Xin chào / Hello` và `Sáng / Tối` phủ dưới `<select>` combobox thật; thay thế toàn bộ 7 mã màu nền sáng cứng (`#fff6f4`, `#efb8b0`, `#9f2d21`, `#16734a`, `#fff8eb`, `#f0c987`, `#7a4a00`) trong banner phản hồi và hướng dẫn liên kết danh tính bằng token sáng/tối tương phản `>= 5.27:1`.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2416/2416`** trên `209` file — thêm 7 unit test mới, `storybook:build`, `security:bundle` `344` file với `entryRawBytes = 756,297 B <= 786,432 B` & `workspaceIncrementalGzipBytes = 88,317 B <= 92,160 B`), `security:test` **`112/112`** (`Calendar production gate` `614` file PASS), `security:actions` **PASS**, bản live `https://848dfdf3.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `HOME-BENTO-COLOR-01` Thiết Kế Lại Trang Tổng Quan (`/app/home`) Theo Phong Cách EdTech Bento Đa Sắc Gắn Nghĩa Dữ Liệu (Sáng + Tối + Mobile) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-28

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/home-bento-color-01/RESEARCH.md` & `CONTRAST.md` kiểm chứng `127/127` cặp màu) và triển khai `HOME-BENTO-COLOR-01` trên 5 file trong `apps/web/src` (tạo mới `HomePage.css`, cập nhật `AppPages.tsx`, `AppPages.test.tsx`, `i18n.tsx` và gỡ 408 dòng `.home-*` cũ khỏi `styles.css`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & bộ 24 ảnh trực quan Sáng/Tối/`1440px`/`1024px`/`768px`/`375px`/`320px`/Tìm kiếm/Trống/Lỗi/`forced-colors`, dọn sạch nốt khối `.workspace-facts` thừa trong `apps/web/src/styles.css`, ghi nhận hướng thị giác Bento của `/app/home` vào mục `§3.2` của [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + Playwright E2E `home-p312.spec.ts` + `prettier --check` và phát hành trực tiếp lên `https://tutorhub.vn` (`https://7ee4d75e.tutorhub-web.pages.dev`):

- **Hệ 5 Sắc Độ Gắn Nghĩa Dữ Liệu & Hero Chuyển Sắc Tích Hợp Thước Đo Độ Giờ Thực (`HomePage.css`, `AppPages.tsx`)**:
  - Mỗi loại dữ liệu giữ cố định một sắc độ trên toàn trang qua `data-tone` → `--tone-{tint,strong,line,ink,fill,on}` (đạt `127/127` cặp tương phản WCAG 2.2 AA cả Light & `[data-theme="dark"]`, thấp nhất trên nền chuyển sắc `5.35:1`): **`sky`** (Lịch & phiên học), **`emerald`** (Lớp học), **`indigo`** (Tin nhắn & không gian chính), **`amber`** (Thông báo), **`rose`** (Tệp học liệu).
  - Khối **Hero Banner** nền mesh đa sắc kèm ô vở kẻ vuông mờ dần và hình SVG **thước đo độ 5 cung màu** chỉ đúng vị trí mặt trời/mặt trăng theo giờ hiện tại ở múi giờ hồ sơ người dùng; hiển thị lời chào theo buổi + tên hiển thị, `H1` `"Tổng quan hôm nay"`, hàng chip màu (`Workspace`, `Vai trò`, `Hôm nay`, chip `StatusBadge` sức khỏe hệ thống đã tách khỏi selector `.page-heading > span`) và **thanh tìm kiếm Pill Omnibox** có debounce `200ms`, gợi ý `Ctrl K`, nút xóa `×` và bảng kết quả nổi đóng bằng `Esc`/bấm ra ngoài (tách bạch rõ trạng thái `"Đang tìm..."` không còn báo nhầm `"Không có kết quả"` khi request chưa về).
- **Hàng Thẻ Lối Tắt Bento Ưu Tiên Học Tập & 3 Thẻ Hoạt Động Khác Biệt (`AppPages.tsx`, `i18n.tsx`)**:
  - **Khám phá nhanh (`HomeLaunch`)**: Các khu vực học tập (`Lớp học`, `Tin nhắn`, `Lavie AI` đọc thụ động từ `QueryCache` qua `useSyncExternalStore` không phát sinh request `capabilities` mới và không import `features/lavie/*`, `Lịch`) hiển thị thẻ lớn; hai mục quản lý (`Workspace`, `Thiết lập`) xếp chồng gọn bên phải (tự chuyển thành lưới 3 cột icon trên nhãn ở điện thoại `375px`/`320px`).
  - **3 Thẻ Bento Hoạt Động**: `Phiên học sắp tới` (khung `sky` bọc tờ trắng có ô lịch bàn Thứ–Ngày theo múi giờ hồ sơ + chấm `Đang diễn ra`), `Chưa đọc` (2 khối KPI `indigo`/`amber` là link toàn vùng kèm trạng thái `"Chờ bạn xem"` / `"Đã xem hết"` và nút `"Thử lại"` độc lập khi lỗi), `Tệp gần đây` (khung `rose` gắn đúng bộ SVG màu `/images/file-types/{pdf,doc,xls,png,html}.svg` hoặc `FileTypeIcon` đồng bộ); trạng thái trống của Lịch và Tệp có hình minh họa SVG đa sắc kèm nút dẫn tiếp.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2409/2409`** trên `209` file — thêm 12 unit test mới, `storybook:build`, `security:bundle` `entryRawBytes = 733,438 B <= 786,432 B`), `security:test` **`112/112`**, Playwright E2E `e2e/home-p312.spec.ts` **`1/1` PASS** (+ `46` trạng thái quét Axe `0` vi phạm, `0px` tràn ngang từ `1440px` xuống `320px`), bản live `https://7ee4d75e.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `CLASS-DETAIL-CLEANUP-01` Thiết Kế Lại Trang Chi Tiết Lớp 3 Cột Tinh Gọn, Danh Sách Buổi Học Theo Ngày & Thẻ `"Buổi Học Tiếp Theo"` Dùng Chung Cache Lên `https://tutorhub.vn` (`DONE`) — 2026-12-08

Nhóm Frontend triển khai làm gọn bố cục 3 cột của trang Chi tiết lớp (`/app/classrooms/:classId`) trên 10 file trong `apps/web/src` (tạo mới `classSessionAgenda.ts` + `classSessionAgenda.test.ts`, cập nhật `ClassroomPages.{tsx,css,test.tsx}`, `ClassSessionPanel.{tsx,test.tsx}`, `classSessions.ts`, `i18n.tsx`, `App.test.tsx`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & giới hạn truy vấn `maximumSessionQueryRange = 93 * 24h` của Go `core-api`, dọn sạch 2 khối CSS `.classroom-detail__identity` không còn dùng trong `apps/web/src/styles.css`, đồng bộ selector trạng thái lưu trữ trong `e2e/p2-08-core-workflows.spec.ts`, chuẩn hóa cỡ icon dòng meta theo token `--icon-size-xs` (`ADR-0055`), khóa nút sửa/hủy buổi học chỉ hiện trên trạng thái `scheduled`, hạ `flex-basis` thân thẻ buổi học về `150px` để giữ ô ngày nằm ngang cạnh nội dung cả ở điện thoại `320px` (WCAG 1.4.10) và mở rộng khung lỗi bằng cột giữa, xóa sạch thư mục trang thử `apps/web/tmp/class-detail/`, kiểm chứng trực quan + quét WCAG 2.2 AA trên Chromium ở 8 kịch bản (`1460px` Sáng/Tối/Trống/Lỗi/Học viên, `900px`, `375px`, `320px`), chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + `prettier --check` và phát hành trực tiếp lên `https://tutorhub.vn` (`https://9aa144d0.tutorhub-web.pages.dev`):

- **Tinh Gọn Bố Cục 3 Cột & Phân Cấp Rõ Một CTA Chính (`ClassroomPages.tsx`, `ClassroomPages.css`, `styles.css`)**:
  - Đưa liên kết `"← Danh sách lớp"` lên đầu cột điều hướng trái, gỡ khối tên lớp lặp ở cột trái, khối `"Thông tin lớp"` ở cột phải và 2 thẻ lối tắt màu dưới thanh bộ lọc; gom trạng thái lớp, mã lớp (kèm nút sao chép `IconButton`) và múi giờ IANA lên một dòng meta gọn ngay dưới tiêu đề `H1`.
  - Giữ duy nhất một nút đặc chính `"Vào phòng học ngay"` ở đầu trang; đổi `"Lên lịch buổi học"` sang nút viên viền phụ (ẩn khỏi thanh công cụ khi danh sách trống để chỉ xuất hiện một lần trong khung trống trải kín chiều rộng cột giữa); bỏ gạch chân trên các nút liên kết Lavie ở cột phải.
- **Lịch Buổi Học Gom Theo Ngày & Thẻ `"Buổi Học Tiếp Theo"` Dùng Chung Truy Vấn (`classSessionAgenda.ts`, `ClassSessionPanel.tsx`, `classSessions.ts`)**:
  - Gom các buổi học theo ngày dân sự tại múi giờ của người xem (`ADR-0017` §10) thành các nhóm `Đã qua / Hôm nay / Ngày mai / Tuần này / Tuần sau / Tháng` kèm số đếm; mỗi thẻ có ô lịch thứ–ngày bên trái (`52px`), làm nổi màu xanh lá cho buổi `live`, rút gọn nút sửa/hủy buổi `scheduled` thành `IconButton` và giữ ô ngày không bị vỡ xuống hàng trên di động `375px` / `320px`.
  - Bổ sung `ClassNextSessionRail` ở cột phải (đủ trạng thái skeleton, trống, lỗi kèm `"Thử lại"`, lối tắt sang `/app/calendar`), dùng chung cửa sổ truy vấn `classSessionListWindow(nowMS)` (`00:00 UTC` hôm qua + `93` ngày, khớp `maximumSessionQueryRange` của backend) với tab `Buổi học` nên chỉ phát đúng `1` request `/sessions`.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2397/2397`** trên `209` file — thêm 4 test mới, `storybook:build`, `security:bundle` PASS), `security:test` **`112/112`**, Playwright Chromium trực quan 8 kịch bản (`0` lỗi Axe WCAG 2.2 AA, xác nhận `1` request `/sessions` dùng chung, `0px` tràn ngang ở `375px` & `320px`), bản live `https://9aa144d0.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `MSG-CONTACT-CARD-ID-01` Thiết Kế Lại Thẻ Danh Thiếp Tỉ Lệ `10:7` (`248×174px`) Theo `IdCardIcon` Dùng Chung Giữa Luồng Chat & Hộp `"Gửi Danh Thiếp"` Lên `https://tutorhub.vn` (`DONE`) — 2026-12-08

Nhóm Frontend triển khai thiết kế thẻ danh thiếp mới theo hình thẻ căn cước `IdCardIcon` trên 6 file trong `apps/web/src` (tạo mới `ContactCardFace.tsx`, cập nhật `MessageEmbedCard.tsx`, `ComposerCardDialogs.tsx`, `ConversationToolIcons.tsx`, `ConversationsPage.css`, `ConversationMessages.test.tsx`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & giấy phép icon Lucide MIT/ISC, bổ sung viền `CanvasText` cho đầu/vai/nút hành động của thẻ trong khối `@media (forced-colors: active)`, cập nhật mục `§3` của [ADR-0054](adr/0054-viewer-scoped-conversation-nicknames-and-info-panel-v2.md) (chốt giữ nhánh CSS `:has(> .user-avatar[data-avatar="photo"])` sẵn sàng cho tương lai mà không sửa OpenAPI/`core-api` ở lát cắt này), kiểm chứng trực quan + quét WCAG 2.2 AA trên trình duyệt Chromium thực tế ở 6 trạng thái (`1440px` Sáng/Tối, hộp thoại `"Gửi danh thiếp"` Sáng/Tối, điện thoại `375px` và `320px`), chạy E2E công cụ gửi danh thiếp + trọn bộ `pnpm verify:web` + `security:test` `112/112` + `prettier --check` và phát hành trực tiếp lên `https://tutorhub.vn` (`https://cd0e6cc9.tutorhub-web.pages.dev`):

- **Thiết Kế Mặt Thẻ `ContactCardFace` Tỉ Lệ `10:7` & Đồng Bộ `"Xem Trước"` (`ContactCardFace.tsx`, `MessageEmbedCard.tsx`, `ComposerCardDialogs.tsx`, `ConversationsPage.css`)**:
  - Khung thẻ `248×174px` (`aspect-ratio: 10 / 7`, `border-radius: 24px`, viền `1.5px solid var(--contact-card-outline)`, nền `--msg-bubble`) gắn dấu `IdCardIcon` `20px` (`--icon-size-lg`) ở góc trên bên trái không làm xô lệch lưới cột.
  - Cột trái `90px` vẽ hình bán thân màu bề mặt luồng chat (`--msg-surface`) viền `1.5px` gồm đầu tròn `68px` và vai bo tròn `90×45px` đứng sát mép dưới khung thẻ; nếu sau này API cấp ảnh đại diện thật (`user-avatar[data-avatar="photo"]`), rule `:has()` tự chuyển sang ảnh tròn `88px` căn giữa và ẩn phần vai vẽ.
  - Cột phải hiển thị nhãn `"Danh thiếp"`, tên hiển thị và nút viên trắng gọn `"Nhắn tin"` (`height: 32px`, gắn `MessageCircleTextIcon` mới theo chuẩn Lucide MIT/ISC), hoặc chip `"Bạn"` trên thẻ của chính người xem, hoặc cảnh báo lỗi kèm `"Thử lại"` cho lỗi tạm thời; thẻ người dùng không còn khả dụng chuyển toàn bộ khung + đầu rỗng + vai sang viền nét đứt màu xám (`border-style: dashed`).
  - Hộp thoại `"Gửi danh thiếp"` tái sử dụng trực tiếp `ContactCardFace` trong mục `"Xem trước"` (bỏ khung hộp lồng thứ hai và không gắn nút hành động của người nhận) để người gửi thấy chính xác mặt thẻ sẽ xuất hiện trong luồng chat.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2393/2393`** trên `208` file, `storybook:build`, `security:bundle` PASS), `security:test` **`112/112`**, Playwright Chromium trực quan 6 trạng thái + E2E danh thiếp (`3/3` PASS, `0` lỗi Axe WCAG 2.2 AA, vừa khít không tràn ngang cả ở `375px` và `320px`), bản live `https://cd0e6cc9.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `ICON-SIZE-SCALE-01` Thang Token Cỡ Icon `14 / 16 / 18 / 20px` (`ADR-0055`), `IconButton` Chuẩn Hóa, Đồng Bộ Tin Nhắn + Panel Thông Tin & Thu Gọn `AppSidebar` `240px` / Rail `34px` Lên `https://tutorhub.vn` (`DONE`) — 2026-12-08

Nhóm Frontend triển khai thang token cỡ icon, `IconButton`, `ConversationsPage.css`, `AppSidebar` `240px` / rail `34px` kèm bản kiểm kê `.tmp/icon-size-scale/AUDIT.md` và tinh chỉnh vòng tròn thao tác nhanh `36px` trên `ConversationInfoPanel.{css,tsx}`; Trưởng nhóm kỹ thuật tích hợp hai nhánh làm việc, chuyển toàn bộ 15 rule icon của `ConversationInfoPanel.css` sang `var(--icon-size-*)`, ban hành [ADR-0055](adr/0055-ui-icon-size-token-scale-and-compact-sidebar-dimensions.md) (`Accepted`) + cập nhật ghi chú kích thước trong [ADR-0052](adr/0052-app-shell-theme-command-search-and-saas-sidebar.md), cập nhật 3 ảnh chuẩn Playwright của Lịch và xác nhận hiệu năng thực tế `8/8` bài Lịch, chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + `format:check` và phát hành trực tiếp lên `https://tutorhub.vn` (`https://9e6da967.tutorhub-web.pages.dev`):

- **Thang 4 Bậc Token Icon & `IconButton` (`packages/design-tokens/src/tokens.css`, `packages/ui/src/styles.css`)**:
  - Định nghĩa tại `:root` 4 bậc icon nét mảnh độc lập theme: `--icon-size-xs: 14px` (meta, huy hiệu, chip, nút xóa nhỏ), `--icon-size-sm: 16px` (hàng danh sách, menu, nút nhỏ `32px`), `--icon-size-md: 18px` (điều hướng, thanh công cụ, thao tác nhanh, nút vừa `40px`), `--icon-size-lg: 20px` (nút hành động chính như Gửi tin, thanh xem ảnh toàn màn hình, nút lớn `48px`); giữ nguyên glyph vi mô `8–12px` trong huy hiệu nhỏ và hình minh họa `>= 22px` ngoài thang.
  - Đổi `.th-icon-button` từ `1.1em` theo chữ nhãn ẩn (`13.2 / 15.4 / 17.6px` lẻ pixel) sang token theo cỡ nút (`sm → 16px`, `md → 18px`, `lg → 20px`, cho phép ghi đè cục bộ qua `--th-icon-button-icon-size` và giữ nguyên độ ưu tiên `(0,1,1)` cùng cỡ spinner khi `loading`).
- **Đồng Bộ Trang Tin Nhắn, `ConversationInfoPanel` & Kích Thước `AppSidebar` (`ConversationsPage.css`, `ConversationInfoPanel.css`, `styles.css`)**:
  - Chuẩn hóa 38 rule trong `ConversationsPage.css` và 15 rule trong `ConversationInfoPanel.css` về `var(--icon-size-*)`: thanh đầu danh sách, header khung chat, công cụ soạn tin và vòng tròn thao tác nhanh `36px` đồng nhất ở `18px` (`--icon-size-md`) khớp icon sidebar; nút gửi nâng lên `20px` (`--icon-size-lg`); thao tác tin nhắn và hàng chi tiết ở `16px` (`--icon-size-sm`); hạ margin dưới của `.conversation-composer` xuống `8px` (desktop) / `6px` (di động).
  - Đưa chiều rộng `AppSidebar` mở rộng về `240px` (`15rem`, trả thêm `32px` bề ngang cho vùng làm việc trên mọi màn hình desktop mà không cắt chữ) và thu gọn rail `76px` ở `>= 681px` xuống cao `34px` / bước `36px` / khe nhóm `10px` / chấm đỏ `top: 5px` (khối menu giảm từ `332px` xuống `288px`).
- **Kiểm Chứng Reviewer kỹ thuật & Ghi Nhận Tác Vụ Kế Tiếp**:
  - Cập nhật 3 ảnh chuẩn Lịch (`desktop-week-win32.png`, `tablet-month-win32.png`, `mobile-agenda-win32.png`) và chạy 2 lượt liên tiếp `e2e/calendar-route.spec.ts` **`8/8` PASS** — xác nhận trên bản build production máy nhàn rỗi cả 3 bài benchmark `500 / 1000 / 2000` mục đạt `renderReadyMs p95 = 169 / 301 / 531 ms` (nhanh gấp hơn `3` lần ngưỡng `500 / 900 / 1800 ms`).
  - `pnpm verify:web` **PASS** (`@tutorhub/web` **`2393/2393`** trên `208` file, `@tutorhub/ui` `8/8`, `storybook:build`, `security:bundle` `entryRawBytes = 718,492 B <= 786,432 B` & `workspaceIncrementalGzipBytes = 88,696 B <= 92,160 B`), `security:test` **`112/112`**, bản live `https://9e6da967.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.
  - Ghi nhận đề xuất tách task riêng `MSG-PRESENCE-SETTINGS-01` cho hạng mục C (thêm `GET /api/v1/conversations/presence` chỉ đọc không ghi hoạt động, đưa công tắc `"Hiển thị trạng thái hoạt động"` sang `ProfileSettingsPage` rồi gỡ nút `"..."` ở đầu danh sách Tin nhắn).

### Checkpoint `MSG-INFO-SECTIONS-01` Chia Khối `ConversationInfoPanel` Kiểu Zalo (Mảng Trắng Rãnh Xám `8px`, Khối Nội Dung Giãn Sát Đáy & Viền Chọn Ảnh `2px`) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-08

Nhóm Frontend triển khai giao diện chia khối kiểu Zalo cho `ConversationInfoPanel` trên `ConversationInfoPanel.{css,tsx}` và dọn sạch toàn bộ tệp demo tạm; Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff, chốt mã chính thức `MSG-INFO-SECTIONS-01` và cập nhật mục `§2` của [ADR-0054](adr/0054-viewer-scoped-conversation-nicknames-and-info-panel-v2.md) (thay cho mô tả một mặt phẳng xám chia hairline trước đó), xử lý triệt để dải xám mảnh dọc mép phải thanh cuộn bằng cách đặt nền `.conversation-info` về `--info-section` và vẽ rãnh ngăn `8px` qua `border-top: 8px solid var(--info-plane)`, kiểm chứng trực quan + quét WCAG 2.2 AA trên trình duyệt thực tế ở đủ 3 ngưỡng (`1440px` ghim cạnh, `1024px` trượt đè, `375px` điện thoại, kèm chế độ chọn ảnh & nền tối), chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + `format:check` và phát hành trực tiếp lên `https://tutorhub.vn` (`https://1e30c69a.tutorhub-web.pages.dev`):

- **Bố Cục Chia Khối Kiểu Zalo & Triệt Tiêu Dải Xám Đáy / Mép Cuộn (`ConversationInfoPanel.css`)**:
  - Mỗi cụm (`Header`, `Hồ sơ + Thao tác nhanh`, `Chi tiết` có tiêu đề bên trái và mũi tên thu gọn bên phải, `Ảnh / Tệp / Liên kết`, `Xóa cuộc trò chuyện`) là một mảng nền `--info-section` (`#ffffff` sáng / `#181e26` tối) phân tách bởi rãnh ngang `8px` màu `--info-plane` (`#ebeef2` sáng / `#0b0f14` tối; tự chuyển thành `1px solid CanvasText` ở `forced-colors`).
  - Khối `Ảnh / Tệp / Liên kết` đặt `flex-grow: 1` tự giãn lấp khoảng trống dọc khi hội thoại ít dữ liệu để khối `"Xóa cuộc trò chuyện"` luôn ghim sát đáy (`panelBottom === dangerBottom`), đồng thời nền vùng cuộn đồng màu `--info-section` nên rãnh thanh cuộn bên phải không còn tạo vệt xám dọc cạnh các khối trắng.
- **Viền Chọn Ảnh Kiểu Photos (`2px`) & Tách Vòng Focus Bàn Phím**:
  - Ô ảnh đang chọn hiển thị vòng `box-shadow: inset 0 0 0 2px var(--info-check)` trên nền `--info-section`, ảnh bên trong thu nhẹ `scale(0.9)` bo góc `3px` kèm huy hiệu dấu tick gọn `20×20px`; vòng `:focus-visible` đẩy ra ngoài `outline-offset: 1px` trong khe lưới `4px` nên không chồng lên viền chọn, đồng thời tắt `transition` khi bật `prefers-reduced-motion`.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2393/2393`** trên `208` file, `storybook:build`, `security:bundle` `entryRawBytes = 718,492 B <= 786,432 B` & `workspaceIncrementalGzipBytes = 88,687 B <= 92,160 B`), `security:test` **`112/112`**, Playwright trực quan 6 trạng thái (`1440px` / `1024px` / `375px`, `0` lỗi Axe WCAG 2.2 AA, `scrollWidth <= 375`), bản live `https://1e30c69a.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `MSG-NICKNAME-01` Biệt Danh Riêng Tư Full-Stack (`000074`), `ConversationInfoPanel` v2 Nền Phẳng Tự Tải Trang Cũ & Thẻ Danh Thiếp Mới Lên VPS + `https://tutorhub.vn` (`DONE`) — 2026-12-08

Nhóm Frontend triển khai Full-Stack `MSG-NICKNAME-01` (migration `000074`, Go `core-api`, `openapi/tutorhub.yaml`, `@tutorhub/api-client`, `apps/web`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & giấy phép tài sản bên thứ ba, tạo [ADR-0054](adr/0054-viewer-scoped-conversation-nicknames-and-info-panel-v2.md) (`Accepted`), ghi nhận bộ icon tệp SVG Repo (`Files 8` — `CC0 / SVG Repo License`) vào `THIRD_PARTY_NOTICES.md` và `/THIRD_PARTY_NOTICES.txt`, bổ sung kiểm thử tích hợp `TestPostgresConversationNicknamesAndRuntimeBoundary` trong `postgres_nickname_integration_test.go`, sửa lỗi TypeScript `TS2704` trên thuộc tính `readonly` trong `packages/api-client/src/conversationNickname.test.ts`, chạy trọn bộ Go `42/42` + PostgreSQL 17 `-tags=integration` + `pnpm verify:web` + 7 ảnh trực quan WCAG 2.2 AA + `31/31` kịch bản Playwright Chromium, nâng cấp tiến PostgreSQL 18 (`73 false` → **`74 false`**) + Exact Runtime ACL + `tutorhub-core-api` trên VPS `20.205.110.97` và phát hành giao diện lên `https://tutorhub.vn` (`https://04c09c00.tutorhub-web.pages.dev`):

- **Biệt Danh Riêng Tư Theo Người Xem (`tutorhub.conversation_nicknames`, Migration `000074`, `PUT /api/v1/conversations/{id}/nickname`)**:
  - Khóa chính & khóa ngoại `(tenant_id, conversation_id, user_id) REFERENCES tutorhub.conversation_members (...) ON DELETE CASCADE`, ràng buộc `1..40` ký tự Unicode đã cắt khoảng trắng, không chứa ký tự điều khiển (`!~ '[[:cntrl:]]'`) và chặn mã điều hướng hai chiều (`U+202A..U+202E`, `U+2066..U+2069`) ở tầng Go chống giả mạo tên hiển thị.
  - `REVOKE ALL FROM PUBLIC`, cấp cho `tutorhub_runtime` đúng `SELECT, INSERT, UPDATE (nickname, updated_at)` (`0` quyền `DELETE`/`TRUNCATE`/table `UPDATE`; xóa biệt danh = đặt `nickname = NULL`; hạ cấp `000074.down` chặn bằng `23001` khi còn biệt danh).
  - Endpoint `PUT /api/v1/conversations/{id}/nickname` kiểm tra CSRF, quyền thành viên đọc theo `tenant_id`, giới hạn `30 req/phút/actor` (`429` + `Retry-After`), trả `409 conversation_nickname_direct_only` cho lớp/phòng, chỉ dự phóng `viewer_nickname` cho chính người đặt trên chat `direct` và tuyệt đối không ghi audit/outbox/log hay tăng `activity_seq`.
  - Giao diện: nút tròn `"Biệt danh"` mở `ConversationNicknameDialog`; biệt danh thay tiêu đề tại danh sách, header chat, panel (kèm dòng `"Tên gốc: …"`), hộp chuyển tiếp và hộp chia sẻ Lavie; ô tìm kiếm khớp cả biệt danh lẫn tên gốc (tên tác giả trên bong bóng tin nhắn trong luồng giữ nguyên tên gốc).
- **`ConversationInfoPanel` v2 Nền Xám Phẳng, Tự Tải Trang Cũ & Thẻ Danh Thiếp Mới (`apps/web/src`)**:
  - Chuyển sang một mặt phẳng xám phân tách bằng vạch mảnh: hàng nút tròn (`BellRing`/`BellOff`, `Ghim`, `Biệt danh`, `ClassroomIcon`), khối `"Chi tiết"` thu gọn được đặt trên thanh tab gạch chân `Ảnh / Tệp / Liên kết`, ô tệp nền trắng gắn 5 icon định dạng màu (`pdf/doc/xls/png/html` từ `/images/file-types/*.svg`), trạng thái trống gọn một dòng và dòng chữ đỏ `"Xóa cuộc trò chuyện"` ở cuối.
  - Khi `shared_media_counts` báo còn ảnh/tệp ở lịch sử cũ chưa nạp, tab `Ảnh` và `Tệp` tự động phân trang `fetchNextPage` cho tới khi nạp được mục tương ứng hoặc hết lịch sử (tab `Liên kết` giữ nút `"Tải thêm"`).
  - Thẻ danh thiếp (`MessageEmbedCard`): nút `"Nhắn tin"` trải kín chân thẻ, thẻ của chính người xem gắn chip `"Bạn"` không hiện nút, lỗi tạm thời đổi thành `"Thử lại"` còn lỗi cố định (`403`/`404`/`503`/tính năng tắt) ẩn nút kèm cảnh báo, và thẻ người dùng không còn khả dụng hiện avatar tròn `UserX`.
- **Kiểm Chứng Reviewer kỹ thuật & Rollout Live**:
  - Go `42/42` package + PostgreSQL 17 `-tags=integration` (`TestPostgresConversationAndMessageRuntimeExactACL`, `TestPostgresConversationNicknamesAndRuntimeBoundary`, ràng buộc `23514`, chốt `23001`) **PASS `0` lỗi**; `pnpm api:check` **PASS** (`@tutorhub/api-client` **`325/325`** trên `32` file); `pnpm verify:web` **PASS** (`@tutorhub/web` **`2393/2393`** trên `208` file — thêm 16 test mới, `security:bundle` `entryRawBytes = 718,492 B <= 786,432 B`, `workspaceIncrementalGzipBytes = 88,691 B <= 92,160 B`); `security:test` **`112/112`**; Playwright trực quan 7 trạng thái (`0` lỗi Axe WCAG 2.2 AA) + `msg-composer-tools-01` **`31/31` PASS**.
  - Đã sao lưu `pre-000074.dump` (`1.4 MB`), nâng cấp PostgreSQL 18 trên VPS `20.205.110.97` lên **`74 | false`** (`OWNER=neondb_owner`, `RUNTIME_TABLE=true|true|false|false|false`, `RUNTIME_COLS=tenant_id:false,conversation_id:false,user_id:false,nickname:true,updated_at:true`, `OTHER_GRANTS=false|false|false`, `RUNTIME_READ_PROBE=0|2|21`), tái tạo `tutorhub-core-api` (`healthy`) + `tutorhub-worker` và phát hành `https://04c09c00.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** (`/`, `/api/ready` `200 OK`; `PUT /api/v1/conversations/{id}/nickname` chưa đăng nhập trả `401`).

### Checkpoint `MSG-UX-POLISH-03` Viền Dưới Toàn Chiều Rộng Header Hội Thoại & Huy Hiệu `"Hoạt Động Gần Đây"` Kiểu Messenger Trên Avatar Chat 1-1 Lên `https://tutorhub.vn` (`DONE`) — 2026-12-07

Nhóm Frontend triển khai 2 hạng mục đánh bóng thị giác cho `/app/messages` trên 9 file trong `apps/web/src` (không phát sinh thay đổi backend/OpenAPI/SQL); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff, bổ sung căn thẳng chiều cao/viền header `ConversationInfoPanel` khi ghim cạnh luồng chat ở `64px` (`.conversation-info__header:not([data-closable])`), đồng bộ màu viền cắt (`border-color`) của `.conversation-presence-dot` / `.conversation-presence-badge` theo nền dòng hover và đang chọn (`--msg-hover` / `--msg-active`), nới khoảng cách ngang của huy hiệu (`right: -4px`) để giữ `7–8px` thoáng với chữ bên phải, cập nhật mục `§6` của [ADR-0053](adr/0053-messaging-presence-room-metadata-media-counts-and-ux-polish.md), kiểm chứng trực quan + quét WCAG 2.2 AA trên trình duyệt thực tế ở 7 trạng thái (`1440px` Sáng/Tối/Lớp học, `1024px` trượt đè, `375px` di động), chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + `format:check` và phát hành trực tiếp lên `https://tutorhub.vn` (`https://71aaacfd.tutorhub-web.pages.dev`):

- **Viền Dưới Toàn Chiều Rộng Header Hội Thoại & Thanh Tab Lớp/Phòng (`ConversationsPage.css`, `ConversationInfoPanel.css`)**:
  - Bổ sung `border-bottom: 1px solid var(--neutral-line)` (`rgb(0 0 0 / 0.14)` sáng, `rgb(255 255 255 / 0.16)` tối) và cân lại padding trên/dưới (`10px 20px` desktop, `8px 12px` mobile) cho `.conversation-detail-panel__header`; đồng thời nâng `.conversation-info__header:not([data-closable])` lên `height: 64px` để hai đường viền ngang nối thẳng hàng liền mạch khi panel ghim ở `>= 1280px`.
  - Khi theo sau là `.conversation-subbar` (chat lớp/phòng), `:has(+ .conversation-subbar)` ẩn viền header và chuyển đường viền `--neutral-line` chạy hết chiều rộng xuống đáy `.conversation-subbar` (`padding: 0 20px` / `0 12px`), giữ đúng một vạch phân cách duy nhất cho toàn khối đầu.
- **Huy Hiệu `"Hoạt Động Gần Đây"` Kiểu Messenger Trên Avatar Chat `direct` (`presence.ts`, `i18n.tsx`, `ConversationsPage.tsx`, `ConversationInfoPanel.tsx`)**:
  - Bổ sung `peerPresenceBadge()` chỉ áp dụng cho chat `direct` có `peer_presence.status === "recent"`, tái sử dụng chính xác bậc thời gian đã làm tròn thô của `peerPresenceLine()` (`"{count} phút"` / `"{count} giờ"` ở `vi`; `"{count}m"` / `"{count}h"` ở `en`, tối đa `23` giờ; trả `null` cho `online`, `offline`, `hidden`, lớp/phòng) — giữ nguyên 100% bất biến riêng tư của `ADR-0053` §1.
  - Hiển thị viên thời gian xanh ở góc dưới phải avatar tại 3 vị trí (dòng danh sách, header hội thoại, panel thông tin; người đang `online` vẫn chỉ hiện chấm tròn xanh), đạt tương phản WCAG AA (`>= 5.8:1` sáng, `>= 8.3:1` tối), hỗ trợ `forced-colors`, gắn `aria-hidden="true"` trên viên thị giác và nối thêm chuỗi trạng thái ẩn (`.visually-hidden`) vào tên truy cập của dòng danh sách.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2377/2377`** trên `207` file — thêm 2 unit test mới, `storybook:build`, `security:bundle` với `entryRawBytes = 718,227 B <= 786,432 B` và `workspaceIncrementalGzipBytes = 88,462 B <= 92,160 B`), `security:test` **`112/112`**, Playwright trực quan 7 trạng thái (`0` lỗi Axe WCAG 2.2 AA, `scrollWidth <= 375`), bản live `https://71aaacfd.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `MSG-UX-POLISH-02` Gom Buổi Học Đã Kết Thúc Dưới Lớp Mẹ, `ChatBoardPanel` Không Phủ Tối, Tinh Gọn Header Panel Thông Tin & Đồng Bộ Icon Danh Thiếp / Lớp Tạm Thời Lên `https://tutorhub.vn` (`DONE`) — 2026-12-07

Nhóm Frontend triển khai 7 hạng mục tinh chỉnh tiếp nối cho `/app/messages` trên 14 file trong `apps/web/src` (không phát sinh thay đổi backend/OpenAPI/SQL); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff, bổ sung chú thích bản quyền ISC/MIT cho `ConversationToolIcons.tsx` và `.conversation-sessions__chevron` vào khối `prefers-reduced-motion`, cập nhật mục `§6` của [ADR-0053](adr/0053-messaging-presence-room-metadata-media-counts-and-ux-polish.md), kiểm chứng trực quan + quét Axe thực tế trên trình duyệt ở `1440px` (Sáng/Tối), `1024px` (trượt đè) và `375px` (di động), chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + **`31/31` kịch bản Playwright Chromium `msg-composer-tools-01`** và phát hành trực tiếp lên `https://tutorhub.vn` (`https://14cc87fc.tutorhub-web.pages.dev`):

- **Gom Buổi Học Đã Kết Thúc Dưới Hàng Lớp Học Mẹ & Placeholder `"Tìm kiếm"` (`ConversationsPage.tsx`, `ConversationsPage.css`, `i18n.tsx`)**:
  - Ở bộ lọc `Tất cả` khi không nhập từ khóa tìm kiếm, các hội thoại `room` đã kết thúc/hủy có hội thoại `class` mẹ trong danh sách được lồng trực tiếp dưới hàng lớp đó thành dòng thu gọn mặc định `"N buổi đã kết thúc"` (kèm huy hiệu tổng tin chưa đọc, tự mở khi buổi đang chọn nằm bên trong, hiển thị ô lịch `dd/MM` + `"Buổi dd/MM · HH:mm"`, tối đa 5 buổi mới nhất + nút `"Xem thêm N buổi"`). Các phòng độc lập không thuộc lớp nào trong danh sách vẫn giữ ở nhóm `"Phòng học đã kết thúc"`.
  - Rút gọn placeholder ô tìm hội thoại cột trái thành `"Tìm kiếm"` (`"Search"` ở tiếng Anh).
- **Tinh Gọn Header `ConversationInfoPanel` & Nút `"Chọn ảnh"` Nội Tuyến (`ConversationInfoPanel.tsx`, `ConversationInfoPanel.css`, `ConversationsPage.tsx`)**:
  - Bỏ hẳn menu tràn `⋮` trên header panel (các thao tác đều đã có vị trí trực tiếp: tìm tin trên thanh công cụ luồng chat, mở lớp/phòng và xóa ở thân panel, công tắc `"Hiển thị trạng thái hoạt động"` ở menu tùy chọn cột danh sách) và đưa `"Chọn ảnh"` thành nút nội tuyến gọn ngay đầu tab `Ảnh` khi có ảnh.
  - Ẩn nút đóng `✕` **chỉ khi panel ghim cố định cạnh luồng chat** (`>= 1280px`, `closable={!infoPanel.docked}`) nơi nút bật/tắt `PanelRight` trên header chat luôn lộ rõ; giữ nguyên nút `✕` ở `< 1280px` (`860–1279px` trượt đè và `<= 859px` phủ kín màn hình di động) vì tại các ngưỡng này panel che mất nút bật/tắt trên header chat.
- **`ChatBoardPanel` Không Phủ Tối & Đồng Bộ Icon Công Cụ / Thẻ Nhúng (`ChatBoardPanel.tsx`, `ConversationToolIcons.tsx`, `ConversationMessages.tsx`, `MessageEmbedCard.tsx`)**:
  - Chuyển `ChatBoardPanel` sang `Drawer modal={false}` để bỏ lớp màn đen che mờ luồng chat bên cạnh; đóng bảng qua nút `‹`, phím `Escape`, bấm ra vùng chat ngoài hoặc bấm lại nút `Bảng tin` khi không bị che (vẫn giữ bảng mở khi bật hộp thoại con như tạo bình chọn mới hoặc danh sách người bình chọn).
  - Bổ sung `IdCardIcon` (Lucide `id-card`, giấy phép ISC) cho nút/thẻ **Danh thiếp** và tái sử dụng `ClassroomIcon` (`SidebarNavIcons.tsx`) cho nút/thẻ **Lớp học tạm thời**.
- **Kiểm Chứng Reviewer kỹ thuật & Phát Hành Live**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2375/2375`** trên `207` file, `storybook:build`, `security:bundle` `348` file với `entryRawBytes = 718,227 B <= 786,432 B` và `workspaceIncrementalGzipBytes = 88,458 B <= 92,160 B`), `security:test` **`112/112`**, Playwright trực quan 5 trạng thái (`1440px`/`1024px`/`375px`, Axe `0` vi phạm, `scrollWidth <= 375`) + `msg-composer-tools-01` **`31/31` PASS**, bản live `https://14cc87fc.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK` (`/api/ready` `ready`).

### Checkpoint `MSG-UX-POLISH-01` Chuẩn Hóa Toàn Diện Màn Hình Tin Nhắn, Presence Bảo Vệ Riêng Tư (`000073`), Nhóm Phòng Học Đã Kết Thúc, Tổng Số Media & Jumbo Emoji Lên VPS + `https://tutorhub.vn` (`DONE`) — 2026-12-07

Nhóm Frontend hoàn thành nghiên cứu đối chiếu Zalo / Telegram / Messenger / Microsoft Teams (`.tmp/msg-ux-polish-01-ea54b76/RESEARCH.md`) và triển khai Full-Stack `MSG-UX-POLISH-01` theo [ADR-0053](adr/0053-messaging-presence-room-metadata-media-counts-and-ux-polish.md) (`Accepted`) trên 46 file (migration `000073`, Go `core-api`, `openapi/tutorhub.yaml`, `@tutorhub/api-client`, `apps/web`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & 64 ảnh smoke sáng/tối/mobile, gom hàm đếm cụm emoji về `jumboEmojiClusterCount` trong `classroomChatMedia.ts` (vượt cổng `security:test` và xử lý chính xác cụm ZWJ), bổ sung `content: attr(data-tooltip) / ""` + nâng thanh thao tác ở `<= 680px` lên `bottom: calc(100% + 2px)` trong `ConversationsPage.css` để không nối trùng accessible name và không che vùng chạm `target-size` của nút `Sao chép` trên thẻ code, chạy trọn bộ kiểm thử tích hợp PostgreSQL 17 thực tế + `pnpm verify:web` + `31/31` kịch bản Playwright Chromium, nâng cấp tiến PostgreSQL 18 (`72 false` → **`73 false`**) + Runtime ACL + `tutorhub-core-api` trên VPS `20.205.110.97` và phát hành giao diện lên `https://tutorhub.vn` (`https://f4dd8e1d.tutorhub-web.pages.dev`):

- **Backend, Migration `000073` & Mở Rộng Contract OpenAPI (`services/core-api`, `openapi/tutorhub.yaml`, `@tutorhub/api-client`)**:
  - **Presence bảo vệ quyền riêng tư (`tutorhub.member_presence`)**: Khóa chính `(tenant_id, user_id)`, `REVOKE ALL FROM PUBLIC`, cấp cho `tutorhub_runtime` đúng `SELECT, INSERT, UPDATE (last_active_at, share_presence, updated_at)` (`0` quyền `DELETE`/`TRUNCATE`/table `UPDATE`, `0` side-effect audit/outbox/log theo `P4-08`, hạ cấp `000073.down` chặn bằng `23001` khi có người đã tắt chia sẻ). Endpoint `POST / PUT /api/v1/conversations/presence` giới hạn `30 req/60s/actor` (`429` + `Retry-After`) và tiết lưu ghi ngay trong SQL (`<= 1` lần ghi/phút/thành viên khi `share_presence = true`), kết hợp piggyback sau khi commit gửi/đọc tin trong giao dịch ngắn độc lập.
  - **Làm tròn thô & Tương hỗ hai chiều (`peer_presence`)**: Chỉ dự phóng trên chat `direct` khi cả hai thành viên cùng `active` (`ADR-0040`); `online` `<= 180s`, `recent` làm tròn `inactive_minutes` (`5/10/15/30` phút, rồi giờ chẵn tối đa `23h`), trên `24h` trả `offline` không kèm mốc giờ, và trả `hidden` ngay khi một trong hai phía tắt chia sẻ — không bao giờ trả `last_active_at` thô ra client.
  - **Siêu dữ liệu Phòng học & Tổng số Media theo viewer**: Mở rộng truy vấn đọc hội thoại (`LEFT JOIN tutorhub.class_sessions`) trả `media_space_source_kind`, `room_session_at` và `room_ended_at`; mở rộng `GET /api/v1/conversations/{id}?after_sequence=` (chỉ trên detail, không làm nặng danh sách `List`) trả `shared_media_counts: { images, files }` lọc đúng tin `active`, trên mốc xóa lịch sử cục bộ và chưa bị viewer ẩn.
- **Chuẩn Hóa UX Màn Hình Tin Nhắn (`apps/web/src`)**:
  - **Presence thật & Nhóm `Phòng học đã kết thúc`**: Gắn `useConversationPresenceHeartbeat` tại `ConversationsPage` dùng chung `conversationCSRFMutationScope` (không phình entry bundle, không đụng xoay CSRF với gửi tin/cảm xúc) kèm công tắc `menuitemcheckbox` `"Hiển thị trạng thái hoạt động"` tại menu tùy chọn danh sách & menu `⋮` của Panel; hiện chip loại `Lớp` / `Phòng học`, nhãn `"Buổi dd/MM · <Tên>"` (`Session MMM d` tiếng Anh) + trạng thái `Đang diễn ra / Đã kết thúc`, gom phòng đã kết thúc vào mục thu gọn mặc định (sửa luôn lỗi CSS `.conversation-list` đè thuộc tính `[hidden]`).
  - **Luồng chat, Panel Thông tin & Jumbo Emoji**: Neo thanh hover sát mép bong bóng (`<= 680px` nổi trên mép đỉnh `bottom: calc(100% + 2px)` không che nội dung/nút `Sao chép`); chuyển `<time>` xuống dưới tin cuối mỗi nhóm; bỏ 2 nút `Làm mới` thủ công và nút `Ghim` trên header, ẩn `subbar` ở chat riêng; sắp lại Panel theo thứ tự `Hồ sơ → Thao tác nhanh → Ảnh/Tệp/Liên kết (số chính xác không còn "N+") → Chi tiết (icon trung tính, bỏ hàng thừa) → Xóa ở cuối`; đính chip cảm xúc/sao sát mép dưới thẻ embed và hiển thị `1–3` emoji đứng một mình ở dạng Jumbo không nền (`44px` / `34px`), giữ nguyên thanh công cụ soạn tin một chạm.
- **Kiểm Chứng Reviewer kỹ thuật & Rollout Live**:
  - Go `42/42` package + PostgreSQL 17 `-tags=integration` (`TestPostgresConversationAndMessageRuntimeExactACL`, lifecycle, room chat, slice 5, chốt `23001`) **PASS `0` lỗi**; `@tutorhub/api-client` **`321/321`**; `pnpm verify:web` **PASS** (`@tutorhub/web` **`2372/2372`** trên `207` file — thêm 21 test mới, `security:bundle` `entryRawBytes = 718,241 B <= 786,432 B`, `workspaceIncrementalGzipBytes = 88,465 B <= 92,160 B`); `security:test` **`112/112`**; Playwright Chromium `msg-composer-tools-01` **`31/31` PASS** + 40 lượt quét Axe `0` vi phạm.
  - Đã sao lưu `pre-000073.dump`, nâng cấp PostgreSQL 18 trên VPS `20.205.110.97` lên **`73 | false`** (`OWNER=neondb_owner`, `RUNTIME_TABLE=true|true|false|false|false`, `OTHER_GRANTS=false|false|false`), bổ sung luôn `GRANT SELECT (opened_at, ended_at, cancelled_at) ON TABLE tutorhub.media_spaces TO tutorhub_runtime` cho các môi trường dùng quyền cột `P4-04` (phục vụ cả `room_session_at`/`room_ended_at` lẫn job gia hạn tài liệu phòng học), tái tạo `tutorhub-core-api` (`healthy`) + `tutorhub-worker` và phát hành `https://f4dd8e1d.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** (`/`, `/api/ready` `200 OK`; `POST /api/v1/conversations/presence` chưa đăng nhập trả `401`).

### Checkpoint `MSG-INFO-PANEL-01` Bổ Sung Panel Thông Tin Hội Thoại Kiểu Telegram (`Ảnh / Tệp / Liên Kết`, Chọn Nhiều Ảnh & Lightbox Toàn Màn Hình) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai `MSG-INFO-PANEL-01` trên 11 file trong `apps/web/src` (`ConversationInfoPanel.{tsx,css,test.tsx}`, `conversationInfo.{ts,test.ts}`, `ConversationsPage.{tsx,css,test.tsx}`, `ConversationMessages.tsx`, `conversations.ts`, `i18n.tsx`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff, bảo mật URL/blob theo `tenant_id` & bộ ảnh thực tế sáng/tối/mobile/select/viewer, chuẩn hóa toàn bộ 18 khai báo `font-weight` số trần + `--font-family-mono` trong `ConversationInfoPanel.css` theo `ADR-0051`, bổ sung `visibility: hidden` cho `.conversation-detail-panel` khi panel phủ kín ở `<= 859px` để khóa hoàn toàn lọt phím `Tab` ra nền mà vẫn giữ nguyên `scrollTop`, chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + **`31/31` kịch bản Playwright Chromium `msg-composer-tools-01`** và phát hành trực tiếp lên `https://tutorhub.vn` (`https://37ac1e89.tutorhub-web.pages.dev`):

- **Bố Cục Đáp Ứng 3 Ngưỡng & Header / Thao Tác Nhanh (`ConversationsPage.tsx`, `ConversationInfoPanel.tsx`)**:
  - Nút `PanelRight` góc phải header cuộc trò chuyện bật/tắt panel: neo cố định rộng `348px` cạnh luồng chat ở `>= 1280px` (ghi nhớ khóa thuần giao diện `tutorhub:messages:info-panel` khi chuyển hội thoại), trượt đè ở `860–1279px` và phủ kín khung chi tiết ở `<= 859px` (ẩn `visibility` luồng nền chống lọt focus bàn phím).
  - Phần đỉnh gồm header (`✕`, tiêu đề, menu `⋮`), ảnh đại diện + tên + trạng thái, 4 ô thao tác nhanh (`Tắt tiếng` có menu chọn thời lượng / `Bật tiếng`, `Ghim` / `Bỏ ghim`, `Tìm` trong luồng, `Lớp học` hoặc `Vào phòng` khi phòng đang mở), thẻ chi tiết chỉ hiển thị dữ liệu thật (thành viên đối diện cho chat riêng; trạng thái lớp + link sang các tab `sessions` / `materials` / `members` cho lớp; trạng thái phòng; ngày tạo; quyền gửi tin) và nút `Xóa cuộc trò chuyện` nối lại hộp xác nhận sẵn có.
- **Nội Dung Đã Chia Sẻ Từ Cache Tin Nhắn, Chọn Nhiều Ảnh & Lightbox Toàn Màn Hình (`conversationInfo.ts`, `ConversationInfoPanel.tsx`)**:
  - 3 tab dính khi cuộn `Ảnh / Tệp / Liên kết` kèm tiêu đề tháng dính đọc trực tiếp từ cache `useConversationMessages(..., { refetchOnMount: false })` (nút `Tải thêm` kéo thêm trang cũ kèm dấu `+` trên số đếm; tự động loại bỏ tin nhắn đã thu hồi, tin ẩn phía người xem và tin `<= hiddenThroughSequence`; không phát sinh request khởi tạo phụ hay endpoint OpenAPI mới).
  - Tab **Ảnh**: lưới 3 cột chỉ tải blob qua `IntersectionObserver` khi cuộn tới gần (thu hồi `URL.createObjectURL` khi hủy mount, cô lập khóa cache theo `tenantID`), hỗ trợ chế độ **Chọn ảnh** từ menu `⋮` (`Đã chọn N`, thanh đáy `Tải xuống / Xem trong đoạn chat / Hủy`, `Esc` để thoát) và hộp xem ảnh nền tối toàn màn hình (`Dialog` chuẩn, người gửi + giờ, bộ đếm, phím `←/→`, `Tải xuống`, `Xem trong đoạn chat` nhảy mượt tới tin gốc và dải ảnh thu nhỏ).
  - Tab **Tệp** (tải xuống + nhảy về tin gốc) & **Liên kết** (chỉ trích xuất `http:`/`https:`, bỏ qua phần trích dẫn trả lời và URL chứa thông tin xác thực `username`/`password`, giải mã hiển thị an toàn kèm `rel="noopener noreferrer nofollow" target="_blank"`).
- **Quyết Định Kiến Trúc & Kiểm Chứng Reviewer kỹ thuật**:
  - Giữ cơ chế tổng hợp `Ảnh / Tệp / Liên kết` từ cache tin nhắn kèm `Tải thêm` (`+`) cho giai đoạn hiện tại thay vì mở thêm endpoint OpenAPI mới ngay lúc này — đảm bảo nhất quán tuyệt đối 100% với tombstone thu hồi, tin xóa phía người xem và mốc xóa lịch sử mà không tốn truy vấn phụ; chỉ mục đính kèm phía server và thumbnail Backblaze B2 được ghi nhận là bước tối ưu mở rộng tùy chọn về sau.
  - `pnpm verify:web` **PASS** (`@tutorhub/web` **`2351/2351`** trên `206` file — thêm 19 unit test mới, `storybook:build`, `security:bundle` `348` file với `entryRawBytes = 717,915 B <= 786,432 B` và `workspaceIncrementalGzipBytes = 88,495 B <= 92,160 B`), `security:test` **`112/112`**, Playwright Chromium `msg-composer-tools-01` **`31/31` PASS** (`0` lỗi Axe) và bản live `https://37ac1e89.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.

### Checkpoint `NAV-SIDEBAR-SAAS-04` Hoàn Thiện 100% Thanh Bên SaaS (`Ctrl K` Tìm Kiếm, Mục Con `Lớp Học`, Huy Hiệu Đếm, Nhãn `Mới`, `Trợ Giúp`, `Chế Độ Tối` & Menu Tài Khoản) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai `NAV-SIDEBAR-SAAS-04` theo [ADR-0052](adr/0052-app-shell-theme-command-search-and-saas-sidebar.md) khớp mẫu `TutorHub – Sidebar SaaS mới.html`; Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & 19 ảnh bằng chứng sáng/tối (Axe `0` vi phạm trên 9 trạng thái), rút gọn `useSidebarCounts` sang cơ chế thuần quan sát cache theo `tenant_id` (khôi phục nguyên trạng `session.tsx`, loại bỏ hoàn toàn request nền gây lỗi `404` / header trên E2E), bổ sung chốt `scrollHeight` trước khi chụp `fullPage` trong `calendar-route.spec.ts` + ngưỡng chờ `5000ms` cho chunk lazy `LavieShareViewerDialog` trong `ConversationMessages.test.tsx`, chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + **61/61 kịch bản Playwright Chromium** và phát hành trực tiếp lên `https://tutorhub.vn` (`https://2e5d9be4.tutorhub-web.pages.dev`):

- **5 Cụm Tính Năng Mới Trên `AppShell` & `AppSidebar`**:
  1. **Tìm kiếm & Chuyển nhanh (`WorkspaceCommandDialog` nạp lazy, `Ctrl/⌘ + K`) & Phím tắt `Ctrl/⌘ + B`**: Ô `"Tìm kiếm… Ctrl K"` trên thanh mở rộng (`44×38px` trên rail thu gọn) mở combobox tìm trang/bộ lọc lớp/thao tác nhanh không phân biệt dấu tiếng Việt kết hợp `useHomeSearch` theo `tenant_id` (đầy đủ `loading` / `empty` / `error + retry`, tự trả focus về nút mở; nhường phím `Ctrl+K` khi đang ở trong Lavie AI); `Ctrl/⌘ + B` đóng/mở thanh bên trên desktop và tự bỏ qua khi đang mở dialog hoặc gõ trong ô nhập/soạn tin.
  2. **Mục con `Lớp học` (`Tất cả` / `Đang học` / `Đã lưu trữ`) & Huy hiệu động theo Cache**: Nút mũi tên đóng/mở danh sách con lưu cờ `tutorhub.sidebar-classes-open`, đồng bộ hai chiều với URL `?filter=` của `ClassroomListPage`; gắn nhãn `"Mới"` cho Lavie AI, huy hiệu đỏ tin chưa đọc (`99+`, thành chấm đỏ `8px` ở rail thu gọn) và pill đếm cho `Lớp học` / `Lịch` qua `aria-describedby` mà không đổi accessible name của link.
  3. **Hộp thoại `Trợ giúp & phím tắt` (`SidebarHelpDialog` nạp lazy)**: Tổng hợp phím tắt thực tế (`Ctrl+K`, `Ctrl+B`, `Ctrl+B/I/U`, `Ctrl+Shift+B`, `Shift+Enter`, `Esc`), thẻ hướng dẫn nhanh điều hướng tới từng khu vực và trạng thái kết nối/workspace hiện tại.
  4. **Công tắc `Chế độ tối` (`role="switch"`, `ThemeProvider` / `tutorhub.theme`)**: Gắn `data-theme="dark"` lên `<html>` khi `AppShell` đang mount (bao phủ cả portal Radix, tự gỡ khi sang `/sign-in` hoặc phòng học studio riêng), đồng bộ hai chiều với mục chọn `Giao diện` trong `Thiết lập > Hệ thống` và chuẩn hóa các thẻ trắng cứng trong `styles.css`.
  5. **Menu Tài khoản nổi ở chân (`.app-sidebar__footer` + `ChevronsUpDown`)**: Hiển thị tóm tắt tài khoản/email/trạng thái mạng, `Thiết lập tài khoản`, `Thông báo` (khi bật), đổi nhanh ngôn ngữ `Tiếng Việt / English` (cập nhật luôn helper `useEnglish` trong `e2e/p2-08-core-workflows.spec.ts`), `Trợ giúp & phím tắt` và `Đăng xuất`.
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2332/2332`** trên `204` file — thêm 43 unit test mới, `storybook:build`, `security:bundle` `348` file với `entryRawBytes = 717,828 B <= 786,432 B` — **giảm 19.4 KB** so với `737,285 B` trước đó nhờ tách chunk lazy — và `workspaceIncrementalGzipBytes = 88,692 B <= 92,160 B`), `security:test` **`112/112`**, Playwright Chromium **`61/61` PASS** (`calendar` & `home` `15/15` với `3/3` lượt lặp visual không lệch pixel, `lavie-01` `8/8`, `lavie-03` `7/7`, `msg-composer-tools-01` `31/31`), bản live `https://2e5d9be4.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.
- **Ghi chú theo dõi tiếp**: Khi bật `Chế độ tối`, `AppShell` / `Home` / `Classrooms` / `Settings > Hệ thống` đã chuyển nền tối đầy đủ; một số khu vực nội dung có CSS riêng ngoài scope (`ConversationsPage.css`, `calendar.css`, `lavie*.css`, `ProfileSettingsPage.css`) còn giữ các khối nền sáng cứng — có thể gom vào một task đánh bóng Dark Mode toàn trang (`UI-DARK-PAGES-01`) khi bạn muốn đồng bộ tiếp.

### Checkpoint `NAV-SIDEBAR-SAAS-03` Thiết Kế Lại Thanh Bên Chính (`AppSidebar` `272px / 76px`, Thẻ Mục Chọn Trắng, Icon Mới & Chấm Trạng Thái Trực Tuyến) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai `NAV-SIDEBAR-SAAS-03` trên 7 file (`AppSidebar.tsx`, `AppShell.tsx`, `SidebarNavIcons.tsx`, `styles.css`, `i18n.tsx`, `AppSidebar.test.tsx`, `App.test.tsx`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff (tương phản sáng/tối WCAG AA, `forced-colors`, `prefers-reduced-motion`, không dùng `font-weight` số trần), bổ sung ghi công giấy phép **CC BY 4.0** cho icon `home-smile` (bộ Solar của `480 Design`) vào `THIRD_PARTY_NOTICES.md` và `/THIRD_PARTY_NOTICES.txt`, chụp cập nhật lại ảnh mẫu Playwright của Lịch (`desktop-week-win32.png`, `tablet-month-win32.png`), chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + **`23/23` kịch bản Playwright Chromium** (`calendar` & `home` `15/15`, `lavie-01` `8/8`) và phát hành trực tiếp lên `https://tutorhub.vn` (`https://3305bc73.tutorhub-web.pages.dev`):

- **Cấu Trúc & Thị Giác Mới Của `AppSidebar`**:
  - **Đầu thanh bên & Rail `76px`**: Đưa nút thu gọn lên cạnh phải thẻ trắng chọn workspace (`TutorHub` / tên tổ chức); khi thu gọn còn `76px` (`272px` khi mở), vị trí đỉnh chỉ giữ logo và tự hiện biểu tượng mở rộng khi rê chuột hoặc focus bàn phím (giữ ghi nhớ trạng thái qua `localStorage`, ngăn kéo mobile vẫn hoạt động y nguyên với nút `×`, `Esc`, bấm nền).
  - **Bộ icon & Mục đang chọn**: Bổ sung `SidebarNavIcons.tsx` (`HomeSmileIcon`, `ClassroomIcon`, `MessagesIcon`; giữ nguyên `LavieMark`, `CalendarDays`, `Building2`, `Settings`); nền thanh bên xám nhạt `#f7f7f8` (tối `#111113`), mục đang mở là thẻ trắng có viền mảnh với icon tím `#4f46e5` (tối `#9590ef`), giữa các nhóm ở chế độ thu gọn có vạch ngắn `24px`.
  - **Chân tài khoản có chấm trạng thái mạng**: Avatar `36px` (chức vụ xếp trên tên) gắn chấm tròn xanh `#22c55e` khi trực tuyến / xám `#a1a1aa` khi ngoại tuyến theo `useOnlineStatus` kèm khóa `vi`/`en` `"Đang hoạt động"` / `"Ngoại tuyến"` (`Active` / `Offline`) cho trình đọc màn hình và tooltip khi thu gọn.
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify:web` **PASS** (`@tutorhub/web` **`2289/2289`** — thêm 4 unit test mới, `storybook:build`, `security:bundle` `341` file với `entryRawBytes = 737,285 B <= 786,432 B` và `workspaceIncrementalGzipBytes = 88,537 B <= 92,160 B`), `security:test` **`112/112`**, Playwright `calendar` + `home` **`15/15` PASS** & `lavie-01` **`8/8` PASS**, bản live `https://3305bc73.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.

### Checkpoint `SIGNIN-UI-PILL-01` Giao Diện `/sign-in` Form-First Trên Mobile, Thứ Tự Bàn Phím Chuẩn, Tương Phản Placeholder AA & Ô Nhập Dạng Pill Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai các hạng mục chủ dự án duyệt cho trang `/sign-in` trên `SignInPage.{tsx,css,test.tsx}` (giữ nguyên các mục 4–6 chủ dự án không chọn); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & ảnh chụp thực tế, bổ sung ngưỡng chờ `5000ms` cho chunk lazy `LavieWorkspace` trong `ConversationsPage.test.tsx`, chạy kịch bản Chromium Playwright xác nhận toàn bộ bất biến `UI-AUTH-08` trên 6 kích thước màn hình + passkey conditional mediation + OTP/Phone/MFA + thứ tự `Tab` mobile + Axe toàn trang, chạy `pnpm verify:web` + `security:test` `112/112` và phát hành trực tiếp lên `https://tutorhub.vn/sign-in` (`https://93f98f22.tutorhub-web.pages.dev`):

- **4 Hạng Mục Đã Triển Khai**:
  1. **Form lên đầu màn hình dưới `960px`**: Ẩn slider (`display: none`, rút khỏi thứ tự `Tab`) và chuyển khối `.sign-in__hero` sang visually-hidden (giữ nguyên `<h1>` cho trình đọc màn hình) trên lưới một hàng; ở `375×667` toàn bộ các cách đăng nhập và dòng điều khoản đều nằm trọn trong khung nhìn đầu tiên (`<= 640px`).
  2. **Thứ tự bàn phím & Autofocus có điều kiện**: Đưa `section.sign-in__panel` lên trước `section.sign-in__hero` trong JSX (từ `960px` trở lên CSS Grid vẫn giữ hero bên trái, panel bên phải đúng tọa độ cũ); khởi tạo `prefersFieldAutofocus()` chỉ khi khớp `(min-width: 960px) and (hover: hover) and (pointer: fine)` để máy tính tự đặt con trỏ vào ô đầu tiên mà không bật bàn phím ảo trên màn hình cảm ứng.
  3. **Tương phản placeholder đạt WCAG AA**: Đổi `.sign-in-input::placeholder` sang `var(--sign-in-text-muted)` (`#6b7280`, tương phản `4.83:1` trên nền trắng thay cho `2.54:1` cũ) và gỡ bỏ token thừa `--sign-in-text-subtle`.
  4. **Ô nhập dạng pill đồng tâm**: Đổi `.sign-in-input` sang `border-radius: 9999px; padding: 0 20px` (biểu tượng `left: 20px`, nút con mắt tròn `50%` tâm cách mép phải `24px`, nút `Gửi lại` `9999px` đồng tâm, các nhãn/gợi ý/lỗi căn lề `20px` thẳng hàng chữ trong ô).
- **Kiểm chứng Reviewer kỹ thuật**: Chromium Playwright kiểm chứng `UI-AUTH-08` (6 viewport gồm `375×812` với `brand.top >= 36` và `terms.height === 36`), passkey `mediation: "conditional"` không bị hủy bởi autofocus, thứ tự `Tab` trên mobile (`Tab 1 → Đăng ký`, `Tab 2 → Email`) và quét Axe trên Login / OTP / Phone / MFA **PASS `0` lỗi**; `pnpm verify:web` **PASS** (`@tutorhub/web` **`2285/2285`** — thêm 3 unit test mới), `security:test` **`112/112`**, bản live `https://93f98f22.tutorhub-web.pages.dev` → **`https://tutorhub.vn/sign-in`** trả `200 OK`.
- **Ghi chú theo dõi tiếp**: Dưới `960px` trình duyệt vẫn có thể tải ngầm ảnh slide (`~4.5 MB`) như bản trước — có thể tách một task nhỏ chỉ render `<LoginImageSlider />` hoặc gắn `media="(min-width: 960px)"` khi muốn tiết kiệm băng thông di động; hậu kiểm `pnpm e2e:auth` đầy đủ sẽ chạy trên GitHub Actions CI khi push.

### Checkpoint `MSG-LAVIE-UI-SYNC-01` Đồng Bộ Khối Code Trắng Kiểu Lavie Cho Tin Nhắn, Sửa Cụt Đáy Emoji Danh Sách & Làm Mịn Ô Sửa Câu Hỏi Lavie Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai trọn bộ 3 hạng mục trên 5 file (`chatFormat.css`, `lavie.css`, `ConversationsPage.css`, `e2e/msg-composer-tools-01.spec.ts`, `e2e/lavie-01.spec.ts`); Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & 16 ảnh bằng chứng sáng/tối, chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + **`46/46` kịch bản Playwright Chromium** (`lavie-01` `8/8`, `lavie-03` Artifacts `7/7`, `msg-composer-tools-01` `31/31` — thêm 4 kịch bản mới) và phát hành trực tiếp lên `https://tutorhub.vn` (`https://254cc862.tutorhub-web.pages.dev`):

- **3 Hạng Mục Đồng Bộ Thị Giác**:
  1. **Thẻ code trắng dùng chung (`chatFormat.css`, `lavie.css`, `ConversationsPage.css`)**: Đưa bảng màu thẻ trắng `#ffffff` (viền `#e3e6eb`, nhãn màu mực `#1f1f1f`, cú pháp VS-Light đạt WCAG AA, bỏ vạch ngăn dưới header; bản tối `#1e232d` / `#303746`) lên làm chuẩn duy nhất trong `chatFormat.css` và gỡ bỏ khối ghi đè trùng lặp ở `lavie.css`. Khi tin nhắn chỉ chứa duy nhất 1 khối `.chat-code` độc lập, gỡ nền và padding của `.conversation-message__bubble` (`padding: 0; background: transparent;`, hỗ trợ `forced-colors`) để thẻ code nổi trực tiếp như Lavie trong khi vẫn giữ huy hiệu cảm xúc và bong bóng bọc chung cho tin nhắn kèm chữ/trích dẫn.
  2. **Emoji cột danh sách Tin nhắn (`ConversationsPage.css`)**: Bổ sung `.conversation-list__title`, `.conversation-list__preview` và `.conversation-list__reaction-emoji` vào chuỗi `"TutorHub Noto Emoji", var(--font-family-sans)` và nới hộp dòng `.conversation-list__preview` lên `line-height: 1.5; padding-bottom: 1px;` (`21px`) + `.conversation-list__reaction-emoji` `line-height: 1.25`, giữ trọn 100% nét dưới của emoji màu (`😘 🥰 ❤️`) và dấu nặng dưới tiếng Việt (`ậ ệ ộ ự`) mà không đổi chiều cao hàng `62px`.
  3. **Ô chỉnh sửa câu hỏi Lavie (`lavie.css`)**: Đổi `resize: none` kèm `field-sizing: content`, chặn vòng focus xanh chữ nhật trên `.lavie-edit__input:focus-visible` với độ ưu tiên `0-4-0` và chuyển vòng focus mềm ra vỏ bo tròn `.lavie-edit:has(.lavie-edit__input:focus-visible)` đồng bộ `.lavie-composer__box` (hỗ trợ `Highlight` trong `forced-colors` và `prefers-reduced-motion`).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify:web` **PASS** (`@tutorhub/web` `2282/2282`, `storybook:build`, `security:bundle` `340` file với `entryRawBytes = 735,533 B` và `workspaceIncrementalGzipBytes = 88,274 B`), `security:test` **`112/112`**, Playwright Chromium **`46/46` PASS** và bản live `https://254cc862.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.

### Checkpoint `UI-FONT-INTER-01` Chuẩn Hóa Font Giao Diện Tự Host `Inter Variable` & Thang Độ Đậm `400 / 500 / 600 / 700` Toàn Ứng Dụng Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai trọn bộ 4 bước của [ADR-0051](adr/0051-self-hosted-inter-variable-ui-typography.md) trên 43 file thuộc `@tutorhub/design-tokens`, `@tutorhub/ui`, `apps/web`, `.storybook`, `THIRD_PARTY_NOTICES*` và E2E; Trưởng nhóm kỹ thuật kiểm toán toàn bộ diff & bộ ảnh đối chiếu Trước/Sau ở 5 bề mặt, đính chính năm bản quyền `2016` trong `ADR-0051`, sửa luôn lỗi chữ trắng trên nền trắng của `.th-tooltip-content` ở chế độ tối (`color: var(--color-canvas)` đạt `15.8:1` WCAG AAA) cùng selector `exact: true` trong `calendar-p302c.spec.ts`, chạy trọn bộ cổng kiểm chứng (`pnpm verify:web`, `security:test` `112/112` và **`94/94` kịch bản Playwright Chromium E2E**) và phát hành trực tiếp lên `https://tutorhub.vn` (`https://47bd7bdf.tutorhub-web.pages.dev`):

- **Tự Host `Inter Variable` & Hợp Nhất Font Phòng Học (`D1–D3`)**:
  - Ghim cứng `@fontsource-variable/inter@5.3.0` trong `packages/design-tokens/package.json`, xuất `@tutorhub/design-tokens/fonts.css` nạp cả `wght.css` lẫn `wght-italic.css` (do app đặt `font-synthesis: none`) cùng 3 dải `@font-face` `"Inter Variable Fallback"` (`100–549`, `550–649`, `650–900` hiệu chỉnh `size-adjust` `106.92% / 105.86% / 102.81%` trên `Segoe UI` / `Arial`). Trang tiếng Việt chỉ tải 3 mảnh WOFF2 cùng origin (`143,576 B`), giữ nguyên CSP `font-src 'self'`, không phát sinh request Google Fonts; ghi nhận giấy phép `SIL OFL 1.1` tại `THIRD_PARTY_NOTICES.md` và `/THIRD_PARTY_NOTICES.txt`.
  - Xóa ghi đè `--font-family-sans` kiểu Apple trong `ClassroomRoomStage.css`, dọn 9 vị trí mono về `var(--font-family-mono)` và giữ đồng bộ 1:1 giữa `.conversation-composer textarea` với `.conversation-composer__mirror` (`"TutorHub Noto Emoji", var(--font-family-sans)`).
- **Chuẩn Hóa Toàn Bộ `font-weight` CSS Về 4 Token `400 / 500 / 600 / 700` (`D4`)**:
  - Gộp bỏ `--font-weight-dialog-action` vào `--font-weight-medium: 500`, loại bỏ hoàn toàn mọi giá trị `>= 800` và quy đổi toàn bộ 491 khai báo số trần trong 32 file CSS giao diện sang token (`regular`: `10`, `medium`: `47 + 2`, `semibold`: `408` gồm `139` vị trí hạ từ `>= 680`, `bold`: `26` vị trí chỉ dành cho tiêu đề trang/hero `>= 20px`, số liệu lớn, nhấn mạnh inline và nhãn vi mô `<= 10px`).
- **Kiểm Chứng Reviewer kỹ thuật & Ghi Nhận Tồn Đọng Ngoài Phạm Vi**:
  - `pnpm verify:web` **PASS** (`@tutorhub/web` `2282/2282`, `storybook:build`, `security:bundle` `340` file với `entryRawBytes = 735,533 B` và `workspaceIncrementalGzipBytes = 88,273 B`), `security:test` **`112/112`**, Playwright Chromium E2E **`94/94` PASS** (`calendar` `15/15` với 3 ảnh mẫu mới và benchmark `500/1000/2000` mục đạt `173/295/520 ms`, `lavie-01..07` `37/37`, `msg-composer-tools-01` `27/27`, `p4-05` `ROOM-STUDIO-02` / `ROOM-MEET-DOCK-04` / `ROOM-PEOPLE-03` `15/15`), bản live `https://47bd7bdf.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.
  - Ghi nhận tồn đọng cũ ngoài phạm vi để xử lý riêng khi cần: 5 kịch bản `ROOM-CHAT` trong `e2e/p4-05-classroom-shell.spec.ts` thiếu bọc `QueryClientProvider` ở fixture cô lập khi chạy Vite lẻ không Docker, và phép làm tròn `offsetWidth + 1` trong `RoomTooltipLayer` (`ClassroomMediaShell.tsx`).

### Checkpoint `LAVIE-UI-POLISH-01` Tinh Chỉnh 6 Hạng Mục Giao Diện Lavie (Code Trắng Copilot, Lông Vũ Sửa Câu Hỏi, Menu Dấu `✓`, Pill Đổi Tên, Đỉnh Sidebar & Cặp Tim `+/−`) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai trọn bộ 6 gói tinh chỉnh giao diện trên 4 file trong `apps/web/src/features/lavie` (`lavie.css`, `LavieMessageItem.tsx`, `LavieComposer.tsx`, `LavieClassPicker.tsx`); Trưởng nhóm kỹ thuật kiểm toán độ tương phản cú pháp VS-Light `>= 5.2:1`, tính cô lập CSS không ảnh hưởng `Tin nhắn` / `Lớp học`, hỗ trợ `forced-colors`, chạy trọn bộ `pnpm verify:web` + `security:test` `112/112` + **`37/37` kịch bản Playwright Chromium `lavie-01..07`** và phát hành trực tiếp lên `https://tutorhub.vn` (`https://6b02bc7e.tutorhub-web.pages.dev`):

- **6 Cải Tiến Thị Giác & Tương Tác**: (A) Khối mã `ChatCodeBlock` trong phạm vi Lavie dùng nền trắng thống nhất `#ffffff` không vạch ngăn header với bảng màu cú pháp VS-Light đạt WCAG AA (chế độ tối giữ `#1e232d` selector `0-3-0`); (B) Đổi nút sửa câu hỏi sang `LavieFeatherIcon` (`createLucideIcon` theo `feather.svg`); (C) Ẩn chấm radio đè chữ trong `.lavie-menu`, thay bằng nền `--neutral-selected` kèm dấu `✓` bên phải; (D) Ô đổi tên hội thoại dạng viên thuốc cao `38px` đồng bộ `.conversation-search` (ẩn nút `…` bằng `:has()`, hỗ trợ `Highlight` khi bật tương phản cao); (E) Nâng ô logo đỉnh sidebar lên `28px` (mark `22px`, chữ `18.5px`) giữ đúng trục icon `x = 28px` trên ngăn kéo mobile; (F) Đổi cặp nút đánh giá sang `LavieHeartPlusIcon` (`#dc2626` / `#f87171` khi chọn) và `HeartMinus` (`#7c3aed` / `#a78bfa` khi chọn, tương phản `>= 4.1:1`).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify:web` **PASS** (`@tutorhub/web` `2282/2282`, `storybook:build`, `security:bundle` với `entryRawBytes = 735,533 B <= 786,432 B` và `workspaceIncrementalGzipBytes = 88,288 B <= 92,160 B`), `security:test` **`112/112`**, Playwright Chromium `lavie-01..07` **`37/37` PASS** (`0` lỗi Axe) và bản live `https://6b02bc7e.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.

### Checkpoint `LAVIE-SEARCH-01` Bảng Tìm Kiếm Lavie `Ctrl/⌘ K` Theo Chuẩn AI Studio & Icon `NotebookPen` Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai `LAVIE-SEARCH-01` trên 12 file trong `apps/web/src` (4 file mới `LavieSearchDialog.tsx`, `lavieSearchModel.ts` và test tương ứng); Trưởng nhóm kỹ thuật kiểm toán an toàn hiển thị từ khóa (bôi đậm bằng `<mark>` trên text node React, không `dangerouslySetInnerHTML`), cô lập `placeholderData` của `useLavieThreads({ keepPrevious })` theo `tenantID`, bổ sung **tách `LavieSearchDialog` thành chunk lazy chỉ tải khi mở lần đầu và gắn `key={tenantID}` + trạng thái mở gắn với tenant** (đổi workspace không mang từ khóa/kết quả cũ sang tenant khác, tuân thủ quy tắc React Compiler `set-state-in-effect`), chạy lại toàn bộ cổng kiểm chứng và phát hành trực tiếp lên `https://tutorhub.vn` (`https://0f7429d5.tutorhub-web.pages.dev`):

- **Bảng tìm kiếm & Sidebar**: Bỏ ô tìm kiếm khỏi sidebar, thay bằng hàng `Tìm kiếm` (gợi ý phím tắt `Ctrl K` / `⌘ K`) ngay dưới `Cuộc trò chuyện mới`; icon kính lúp trên rail mở thẳng bảng tìm kiếm. Bảng gồm ô tìm dạng viên thuốc, tab `Tất cả · Cuộc trò chuyện · Lớp học`, nhóm `Gần đây` (tối đa 6 + `Xem tất cả`), `Lớp học`, `Thao tác` (Cuộc trò chuyện mới, Sổ lỗi sai kèm số mục cần ôn, Bộ nhớ học tập Bật/Tắt), ngày kiểu ChatGPT, nhãn `Đang mở`, đủ trạng thái tải/lỗi/không quyền/rỗng, `↑/↓/Enter/Esc` theo mẫu combobox ARIA; lớp học và thao tác lọc không dấu phía client, cuộc trò chuyện tìm theo tiêu đề qua `GET .../lavie/threads?q=`.
- **Icon Sổ lỗi sai**: Đổi sang `NotebookPen` (lucide-react) đồng bộ tại sidebar, rail, dialog Sổ lỗi sai và nút/thẻ `Ghi vào Sổ lỗi sai` trong khung chat.
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm format:check`, `lint`, `typecheck` **PASS**; `@tutorhub/web` Vitest **`2282/2282`** (`203` file — thêm `18` test mới); `security:test` **`112/112`**; `security:bundle` **PASS** (`entryRawBytes = 735,533 B <= 786,432 B`, `workspaceIncrementalGzipBytes = 87,942 B <= 92,160 B` — nhỏ hơn `1,860 B` so với bản chưa tách lazy `89,802 B`); Playwright Chromium `lavie-01..07` **`37/37` PASS**; bản live trả `200 OK`.
- **Rủi ro còn mở**: Tìm tiêu đề cuộc trò chuyện không dấu phụ thuộc server (`q` hiện so khớp có dấu); đề xuất lát `LAVIE-SEARCH-02` dùng cột tiêu đề chuẩn hóa hoặc `unaccent` có ADR + migration riêng.

### Checkpoint `LAVIE-SIDEBAR-02` Chuẩn Hóa Sidebar Lavie & Thanh Thu Gọn Icon Rail `56px` Theo Chuẩn AI Studio Lên `https://tutorhub.vn` (`DONE`) — 2026-12-06

Nhóm Frontend triển khai `LAVIE-SIDEBAR-02` trên 8 file trong `apps/web/src`; Trưởng nhóm kỹ thuật kiểm toán trục tọa độ icon, ranh giới lưu trạng thái gập mục thuần UI (`tutorhub.lavie.sections` không chứa dữ liệu người dùng), tương thích responsive `769–1366px` / `375px`, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `lint`, `typecheck`, `build`, `security:bundle`, `security:test` `112/112` và trọn bộ **`37/37` kịch bản Playwright Chromium `lavie-01..07`**) và phát hành trực tiếp lên `https://tutorhub.vn` (`https://2ea17253.tutorhub-web.pages.dev`):

- **Thanh Icon Rail `56px` Đồng Trục & Ô Tìm Kiếm Thống Nhất (`LavieThreadSidebar.tsx`, `LavieWorkspace.tsx`, `lavie.css`)**:
  - Đưa nút đóng/mở sidebar sang góc trái đỉnh cột (trước logo) và khi thu gọn trên desktop/tablet chuyển thành thanh `LavieSidebarRail` rộng `56px` có tooltip từng nút, giữ nguyên tuyệt đối kích thước `18px`, nét `1.75` và tọa độ trục dọc của các icon (`Mở/Thu gọn`, `Cuộc trò chuyện mới` `ClipboardPen`, `Tìm kiếm` mở thẳng con trỏ vào ô tìm, `Sổ lỗi sai`, `Bộ nhớ học tập`, `Về Tin nhắn`).
  - Dùng chung cấu trúc & class `.conversation-search` (`40px` bo tròn, viền focus đậm, nút `×` và `Esc` xóa nhanh) với tab `Tin nhắn`; chuyển `Cuộc trò chuyện mới` thành hàng phẳng không viền hộp.
- **Mục Gập/Mở Có Ghi Nhớ & Gom Nhóm `Đã ghim` / `Gần đây` (`lavieModel.ts`, `i18n.tsx`, `LavieWorkspace.test.tsx`)**:
  - Sắp xếp theo thứ tự `Đã ghim` → `Không gian lớp học` → `Gần đây` (gộp bỏ 3 nhóm ngày cũ, khi tìm kiếm hiển thị gọn 1 mục `Kết quả`) với tiêu đề bấm gập/mở có mũi tên `⌄`.
  - **Kiểm chứng Reviewer kỹ thuật**: `@tutorhub/web` Vitest **`2263/2263`** (`201` file — thêm `4` test mới), `security:bundle` **PASS** (`entryRawBytes = 735,497 B <= 786,432 B`, `workspaceIncrementalGzipBytes = 86,455 B <= 92,160 B`), Playwright Chromium `lavie-01..07` **`37/37` PASS** (`0` lỗi Axe) và bản live `https://2ea17253.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.

### Checkpoint `LAVIE-BRAND-MARK-01` Đồng Bộ Bộ Nhận Diện Logo Mặt Trời Lavie AI Trên Toàn Bộ 9 Điểm Chạm & Phát Hành Lên `https://tutorhub.vn` (`DONE`) — 2026-12-05

Nhóm Frontend triển khai bộ nhận diện thương hiệu mặt trời hai quỹ đạo đan (`apps/web/public/images/brand/lavie-mark.svg`, `lavie-icon.svg` và `apps/web/src/components/LavieMark.tsx`) trên 16 file; Trưởng nhóm kỹ thuật kiểm toán ranh giới CSP (`img-src 'self'`), cơ chế bọc `<svg><image href="/images/brand/lavie-mark.svg" /></svg>` chống trùng lặp ID gradient/mask khi nhiều logo cùng xuất hiện và giữ sạch ranh giới không kéo `features/lavie` vào `entry` chunk, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `lint`, `typecheck`, `build`, `security:bundle`, `security:test` `112/112` và `17/17` kịch bản Playwright Chromium `lavie-01/04/06`) và phát hành trực tiếp lên `https://tutorhub.vn` (`https://bb925a7d.tutorhub-web.pages.dev`):

- **Đồng bộ 9 vị trí thương hiệu Lavie AI**: Mục **Lavie AI** trên `AppSidebar` chính, dòng chào `LavieWelcome`, đỉnh `LavieThreadSidebar`, mục ghim `LaviePinnedEntry` đầu danh sách `Tin nhắn`, thẻ chia sẻ `LavieMessageShareCard`, mục menu `Hỏi Lavie AI` (`ChatMessageMoreMenu`), nút `Hỏi Lavie về lớp này` (`ClassroomPages`), nút `Lập chỉ mục AI` (`LavieClassPolicyDialog`) và huy hiệu `Ảnh do AI tạo` (`LavieGeneratedImageCard`); giữ nguyên các icon `Sparkles` hiệu ứng camera/âm thanh phòng học không thuộc Lavie.
- **Kiểm chứng Reviewer kỹ thuật**: `security:bundle` **PASS** (`entryRawBytes = 735,497 B <= 786,432 B` — giảm thêm `150 B` so với trước, `workspaceIncrementalGzipBytes = 85,353 B <= 92,160 B`), Playwright E2E **PASS**, và cả hai tài nguyên `/images/brand/lavie-mark.svg` (`2,973 B`, `image/svg+xml`) & `/images/brand/lavie-icon.svg` (`4,432 B`) trả `200 OK` trên `https://tutorhub.vn`.

### Checkpoint `LAVIE-UI-REDESIGN-01` Tái Thiết Kế Toàn Diện Giao Diện Lavie AI Studio Theo Chuẩn Calm AI Studio & Phát Hành Lên `https://tutorhub.vn` (`DONE`) — 2026-12-05

Nhóm Frontend hoàn thành nghiên cứu đối chiếu 5 bề mặt giao diện tham chiếu thực tế và triển khai `LAVIE-UI-REDESIGN-01` trên 32 file theo [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) & `scripts/check-lavie-bundle.mjs`; Trưởng nhóm kỹ thuật trực tiếp duyệt 6 ảnh chụp Chromium (`1440px` sáng/tối, laptop `1366x768`, luồng toán/bảng/code, chia đôi Artifacts, mobile `375px`), bổ sung ranh giới từ ẩn cho trình đọc màn hình trên nút công cụ sidebar, tối ưu bỏ đo `scrollHeight` cưỡng bức khi ô nhập rỗng và căn đúng mốc `PerformanceObserver` sau khi chunk lazy tải xong, chạy trọn bộ `pnpm verify` + `37/37` kịch bản Playwright Chromium và phát hành trực tiếp lên `https://tutorhub.vn` (`https://d19c5202.tutorhub-web.pages.dev`):

- **Mô hình Dual Entry & Tách Khỏi Cột Chat Người Thật (`AppSidebar.tsx`, `AppShell.tsx`, `routes.tsx`, `ConversationsPage.tsx`)**:
  - Bổ sung mục cấp 1 **Lavie AI** (`Sparkles`) ngay sau **Tin nhắn** trong nhóm _Học tập_ trên `AppSidebar` (fail-closed chỉ hiện khi workspace đang hoạt động bật `lavie_ai`, tách bạch hoàn toàn trạng thái `aria-current` với _Tin nhắn_ và không kéo mã `features/lavie` vào `entry` chunk), đồng thời giữ dòng lối tắt ghim tinh gọn ở đầu danh sách `Tin nhắn`.
  - Khi đang mở `/app/messages/lavie*`, ẩn hoàn toàn cột danh sách chat người thật (`conversation-list-panel`) trên mọi kích thước màn hình để nhường trọn không gian cho `[AppSidebar] → [Lavie Studio Sidebar 264px] → [Khung hội thoại trung tâm] → [Artifacts khi mở]`, kèm liên kết `← Về Tin nhắn` ở chân sidebar.
- **Studio Sidebar Đơn Sắc, Màn Hình Chào Thoáng Sạch & Khung Composer Thống Nhất (`LavieThreadSidebar.tsx`, `LavieWelcome.tsx`, `LavieComposer.tsx`, `lavie.css`)**:
  - Đưa nút thu gọn vào ngay đỉnh sidebar cạnh logo `Lavie` (chuyển focus hai chiều với nút mở lại), bố trí `+ Cuộc trò chuyện mới`, ô tìm kiếm phẳng, cụm công cụ dùng icon `lucide-react` 16px (`Sổ lỗi sai` có badge đếm, `Bộ nhớ học tập` hiện `Bật`/`Tắt`), khối **Không gian lớp học** (tương tự không gian dự án theo lớp) và các nhóm lịch sử nền trung tính êm (`#eceff3` / `#252b36`).
  - Xóa chồng tầng rối mắt trên màn hình chào: giữ một dòng chào `28px/600` tinh tế, đưa bộ chọn lớp + nút `Tài liệu lớp` vào khay ngữ cảnh gắn sát đáy khung Composer bo `22px` (chế độ `Gia sư`/`Giải chi tiết`/`Sâu` dạng ghost gọn bên phải cùng mic, sóng âm live voice và nút tròn `34px` tương phản cao cho Gửi/Dừng), dời dòng công bố AI `11.5px` xuống mép dưới cùng tuân thủ `ADR-0049 §7`.
- **Luồng Hội Thoại Biên Tập Phẳng, Chàm Chuẩn WCAG AA & Kiểm Chứng Reviewer kỹ thuật (`LavieMessageItem.tsx`, `LavieLearningInline.tsx`, `LavieActionProposalCard.tsx`)**:
  - Thay toàn bộ emoji hệ thống bằng bộ icon `lucide-react` đồng bộ giữ nguyên nhãn đọc màn hình, chuyển màu nhấn sang tông chàm hiện đại (`#3f46a8` sáng / `#a5b4fc` tối, tương phản `7.9:1`–`8.4:1`), khắc phục tràn cuộn dọc công thức KaTeX hiển thị (`scrollable-region-focusable`).
  - `pnpm verify` **PASS** (`@tutorhub/web` **`2259/2259`** trên `201` file — thêm `4` test mới cho `AppSidebar`, `security:test` **`112/112`**, `security:bundle` **PASS** với `entryRawBytes = 735,647 B <= 786,432 B` và `workspaceIncrementalGzipBytes = 85,323 B <= 92,160 B`), Playwright Chromium `lavie-01..07` **`37/37` PASS** (`0` lỗi Axe serious/critical, `0` long-task `> 50ms` khi stream) và bản live `https://d19c5202.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** trả `200 OK`.

### Checkpoint `VPS-MIGRATION-01` Di Chuyển Không Gián Đoạn Backend, Outbox Worker 24/7, Whiteboard Runtime & PostgreSQL 18 Lên Linux VPS Riêng (`ADR-0050`) (`DONE`) — 2026-12-05

Trưởng nhóm kỹ thuật phê duyệt [ADR-0050](adr/0050-dedicated-vps-runtime-and-postgres-hosting.md), cập nhật [DEPLOYMENT_BASELINE.md](DEPLOYMENT_BASELINE.md) và thực thi chuyển đổi toàn bộ tầng tính toán stateful/always-on từ Render Free + Neon Singapore sang máy chủ ảo **Ubuntu 24.04 LTS x64 (`Standard_B2ls_v2`, `2 vCPUs / 4 GiB RAM / 30 GiB Standard SSD`, Azure for Students `East Asia` — `20.205.110.97`)** theo Phương án A:

- **Gia cố máy chủ & Mạng nội bộ**: Thiết lập `/swapfile` `2 GiB` (`vm.swappiness=10`), cài đặt Docker Engine `29.10.1` + Compose `v5.8.1`, bật tường lửa `ufw` (`deny incoming`, chỉ mở `22/tcp`, `80/tcp`, `443/tcp`), mạng cầu cô lập `tutorhub_internal` (`0` cổng DB/app phơi ra host) và chứng chỉ Root CA + Server TLS 10 năm cho PostgreSQL nội bộ (`SAN: DNS:postgres,DNS:localhost,IP:127.0.0.1`).
- **Sao chép PostgreSQL 18 Khớp 100% Dữ Liệu & Phân Quyền (`postgres:18-alpine`)**: Dump & restore có kiểm chứng từ Neon `18.7` sang VPS PostgreSQL 18 (`ssl=on`, `hostssl ... scram-sha-256`, tối ưu `shared_buffers=512MB`, `effective_cache_size=1536MB`), bảo toàn đầy đủ 7 role đặc quyền tối thiểu (`neondb_owner`, `tutorhub_runtime`, `tutorhub_worker` chỉ đọc + cập nhật 9 cột lease trên `outbox_events`, `tutorhub_collab_worker`, `tutorhub_auth_maintenance`, `tutorhub_poll_maintenance`, `tutorhub_lavie_maintenance`) và xác nhận khớp tuyệt đối mọi chỉ số (`schema_version = 72`, `dirty = false`, `13` tenants, `15` users, `21` memberships, `14` classes, `19` conversations, `75` messages, `4` `lavie_threads`, `25` `lavie_messages`, `233` quyền runtime, `0` quyền `DELETE`/`TRUNCATE` trên bảng `lavie_*`).
- **Cụm Docker Compose 5 Dịch Vụ, Caddy HTTPS & Sao Lưu Tự Động Backblaze B2 (`/opt/tutorhub`)**: Vận hành đồng thời `tutorhub-postgres`, `tutorhub-core-api` (`https://api-origin.tutorhub.vn`), `tutorhub-worker` chạy bền vững 24/7 (xác nhận `VerifyDatabaseCapabilities` và phát `outbox worker heartbeat` định kỳ 30 giây), `tutorhub-whiteboard-runtime` (`wss://collab.tutorhub.vn`, định tuyến nội bộ qua alias Caddy tránh lỗi Azure hairpin NAT) và `tutorhub-caddy` (`Let's Encrypt` tự động, `flush_interval -1` cho SSE Lavie); cài đặt `/etc/cron.d/tutorhub-maintenance` chạy dọn rác hàng giờ (`tutorhub-auth-maintenance` & `tutorhub-auth-maintenance lavie`) và sao lưu `pg_dump -Fc` hàng ngày lên Backblaze B2 (`B2_UPLOAD_OK key=db-backups/tutorhub-20261205-095109Z.dump`).
- **Cutover Không Gián Đoạn Trên Cloudflare Pages (`tutorhub-web`)**: Cập nhật `CORE_API_ORIGIN=https://api-origin.tutorhub.vn` và phát hành bản `https://4c74fc1e.tutorhub-web.pages.dev` → **`https://tutorhub.vn`**; kiểm tra trực tiếp `/api/ready` (`200 OK`), `/api/v1/auth/providers` (`200 OK`, tổng độ trễ edge `98 ms`, thời gian xử lý tại Core API + PostgreSQL nội bộ `0 ms` — xóa bỏ hoàn toàn cold-start 35–50 giây của Render Free và trần 100 giờ/tháng của Neon Free). Mức tiêu thụ thực tế trên VPS chỉ **`875 MiB / 3.8 GiB` RAM** và **`7.1 / 29 GiB` SSD (`26%`)**; giữ nguyên Render + Neon ở trạng thái dự phòng lạnh để có thể rollback tức thì nếu cần.

### Checkpoint `LAVIE-STAGING-ROLLOUT-01` Phát Hành Gộp Toàn Bộ 7 Lát Cắt Lavie AI Studio (`LAVIE-01..07`, `000066..000072`) Lên `https://tutorhub.vn` (`DONE`) — 2026-12-04

Trưởng nhóm kỹ thuật thực thi quy trình triển khai tiến một chiều (`docs/DEPLOYMENT_BASELINE.md` & `docs/DATABASE.md`) đưa toàn bộ 16 commit đã kiểm chứng của chương trình **Lavie AI Studio (`LAVIE-01..07`, `867d0f3..9915abb`)** lên môi trường Staging trực tiếp phục vụ báo cáo sản phẩm:

- **Neon PostgreSQL 17 (`staging` / `neondb`)**: Nâng cấp tiến từ `65 false` → **`72 false`** (`000066_lavie_core` .. `000072_lavie_memory_skills_mistakes`, chạy lặp 2 lượt xác nhận idempotent), khởi tạo role bảo trì riêng `tutorhub_lavie_maintenance` và áp dụng nguyên văn khối **Exact Runtime ACL 19 bảng** (`18` bảng `lavie_*` + `message_embeds`: `0` quyền `DELETE`/`TRUNCATE`/table-level `UPDATE` cho `tutorhub_runtime`, `lavie_safety_events` chỉ chèn, `0` `PUBLIC` grants, cô lập hoàn toàn `tutorhub_collab_worker`, smoke `auth-maintenance lavie` exit `0`).
- **Backblaze B2 (`tutorhub-v2-staging`)**: Cập nhật lifecycle rules có khóa phiên bản (`revision 8 -> 9`), bổ sung `lavie/` (`30` ngày) và `lavie-images/` (`90` ngày cho mọi phiên bản) giữ nguyên các rule `smoke/` và `tenants/`.
- **Render Core API (`srv-d9c1tmmrnols73dkl5g0`) & Cloudflare Pages (`tutorhub-web`)**: Push `b95f234..9915abb` lên `origin/main`, cấu hình `FEATURE_CONTROL_ENABLE_LAVIE_AI=true`, `LAVIE_SAFETY_ID_KEY`, `LAVIE_GLOBAL_MONTHLY_BUDGET_USD=50` và chế độ demo an toàn khởi đầu (`LAVIE_PROVIDER=fake`, `LAVIE_TTS_PROVIDER=fake` — sẵn sàng chuyển sang `LAVIE_PROVIDER=openai` ngay khi gắn `LAVIE_OPENAI_API_KEY`); deploy `dep-dc92qg67bikc739h1otg` đạt **`live`** (`/api/ready` `200`, `database: ready, object_storage: ready`) và phát hành `https://a696105f.tutorhub-web.pages.dev` → **`https://tutorhub.vn`** (`16/16` boot assets + `13/13` lazy Lavie chunks trả `200 OK`, entry `index-FfVgFGTNr2.js` `735,001 B`).
- **Kích hoạt Workspace Demo**: Bật đủ 4 cờ (`lavie_ai`, `lavie_student_full_solutions`, `lavie_voice`, `lavie_image_generation`) kèm hạn mức demo rộng rãi (`200` lượt/ngày, `25` lượt Deep/ngày, `60` phút thoại/ngày, `25` ảnh/ngày, `50M` token/tháng) trên cả hai workspace **KMA** (`2ac3d430-5e8e-4362-83fc-0d126e7e8bc9`) và **Công nghệ thông tin** (`3a10db4a-4a02-44a3-ade2-d13d5b9111b0`).

### Checkpoint `LAVIE-07B` (Lát 7B — Web UI Cuối Cùng, Bộ Nhớ Học Tập, Thẻ Xác Nhận Hành Động, Sổ Lỗi Sai, Chip Gợi Ý & E2E, Đóng Trọn `LAVIE-07` & Toàn Bộ `LAVIE-01..07`) (`DONE`) — 2026-12-04

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-07b-1bb3270/RESEARCH.md`) và triển khai trọn bộ `LAVIE-07B` trên 30 file (`0` phụ thuộc npm mới) theo [ADR-0029](adr/0029-client-drafts-and-unsaved-input-recovery.md), [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md), [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-10`); Trưởng nhóm kỹ thuật kiểm toán bộ tách token `\n[[action:<id>]]\n` theo `message_offset` UTF-8 chống giả mạo, bộ chuyển đổi giờ buổi học theo múi giờ IANA bằng `Intl` không gửi `null`, duyệt ngân sách bundle của toàn bộ 7 lát cắt (`workspaceIncrementalGzipBytes = 84,267 B <= 92,160 B`), kiểm tra trực quan bộ ảnh giao diện desktop/mobile, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `security:test` `112/112`, `lint`, `typecheck`, Vitest, `build`, `security:bundle` `336` tệp và Playwright Chromium `lavie-01..07` `37/37` PASS) và commit nguyên tử trên `main` cục bộ — **khép lại hoàn chỉnh mã nguồn trọn bộ 7 lát cắt sản phẩm `LAVIE-01..07`**:

- **Huy Hiệu Skills Chỉ Đọc, Thẻ Xác Nhận Hành Động `LavieActionProposalCard` & Chip Gợi Ý (`LavieActionProposalCard.tsx`, `LavieLearningInline.tsx`, `lavieLearningModel.ts`)**:
  - Hiển thị huy hiệu minh bạch `📅 Lịch sắp tới`, `🏫 Lớp của bạn`, `📌 Ghim & bình chọn của lớp` kèm số mục hoặc trạng thái `không có quyền` / `không đọc được`; hiển thị tối đa `3` chip gợi ý câu tiếp theo dưới câu trả lời hoàn tất cuối cùng của nhánh đang xem.
  - Chỉ tách `\n[[action:<id>]]\n` tại đúng `message_offset` UTF-8 của server (token giả giữ nguyên là chữ thường; đọc to thành `"Đề xuất hành động cần xác nhận"`, và thay bằng ghi chú gọn trong `LavieShareViewerDialog`). Hỗ trợ xem và sửa tại chỗ cho cả `class_announcement`, `class_poll` và `class_session` (biên dịch ngược wall-clock về `RFC3339` đúng offset IANA kể cả DST, không bao giờ gửi `null`), khóa cả `Xác nhận` lẫn `Bỏ qua` trong giờ kiểm tra, giữ nguyên bản sửa khi gặp `403`/`409`/`422` và cập nhật ngay cache sang `✓ Đã xác nhận` (kèm liên kết mở lớp / mở lịch) hoặc `Đã bỏ qua`.
- **Hộp Thoại Bộ Nhớ Học Tập Opt-in & Sổ Lỗi Sai Ôn Tập Ngắt Quãng Tải Lười (`LavieMemoryDialog.tsx`, `LavieMistakeNotebookDialog.tsx`, `LavieMistakeCaptureDialog.tsx`, `check-lavie-bundle.mjs`)**:
  - Tách cả 3 hộp thoại mới thành các chunk `React.lazy` riêng đăng ký trong `LAVIE_LAZY_DIALOGS` (`entryRawBytes = 735,001 B <= 786,432 B`, phần tải thêm khi mở Lavie sau cả 7 lát cắt chỉ **`84,267 B` gzip** `<= 92,160 B`).
  - `LavieMemoryDialog` giữ công tắc tổng mặc định tắt, hỗ trợ lọc theo 10 môn, thêm/sửa tại chỗ (`If-Match` xử lý `412`), bật/tắt/xóa từng ghi chú (`/280` ký tự, trần `50` mục) và `Xóa tất cả bộ nhớ` có bước xác nhận.
  - Dưới câu trả lời `tutor` có dải `📓 Đã lưu vào Sổ lỗi sai: <chủ đề>` mở thẳng đúng mục trong sổ cùng nút `📓 Ghi vào Sổ lỗi sai` thủ công; `LavieMistakeNotebookDialog` hỗ trợ 3 tab (`Cần ôn hôm nay (n)` ẩn gợi ý sau nút lật tự kiểm tra, `Tất cả`, `Đã lưu trữ`), lọc môn, phân trang `next_cursor`, chấm 3 mức (`Ôn lại ngày mai` / `Đã nhớ` / `Thành thạo`) cập nhật ngay badge `due_count`, và nút **`🎓 Luyện lại cùng Gia sư`** mở lượt luyện bài tương tự ở chế độ `tutor`.
- **Kiểm chứng Reviewer kỹ thuật**: `@tutorhub/web` **`2255/2255`** (`201` file — tăng `26` test mới), `security:test` **`112/112`** (`check-lavie-bundle.test.mjs` `18/18`), `security:bundle` **PASS** (`336` tệp) và Chromium Playwright `lavie-01..07` **`37/37` PASS** (`0` lỗi Axe serious/critical).

### Checkpoint `LAVIE-07A` (Lát 7A — Backend, Migration `000072` & Contract) Skills Chỉ Đọc Có Kiểm Quyền, Thẻ Xác Nhận Hành Động Ghi, Bộ Nhớ Học Tập Opt-in, Sổ Lỗi Sai & Chip Gợi Ý (`DONE`) — 2026-12-04

Nhóm Backend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-07a-62e2860/RESEARCH.md`) và triển khai trọn bộ `LAVIE-07A` trên 41 file theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md), [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-10`); Trưởng nhóm kỹ thuật chốt phạm vi exact runtime ACL của khối Lavie ở **19 bảng** (`18` bảng `lavie_*` + `message_embeds`, giữ nguyên khối ACL riêng của `featurecontrol` cho 2 bảng override), kiểm toán cơ chế bí danh lớp theo lượt (`class1`, `class2`, `current`), giao dịch nguyên tử gắn savepoint khi xác nhận hành động ghi, bộ tách thẻ `<lavie-action>` / `<lavie-mistake>` / `<lavie-suggestions>`, chạy lại toàn bộ cổng kiểm chứng (`go vet`, Go unit 7 package, `api:check`, `format:check`, `@tutorhub/api-client` `315/315`, `security:test` `111/111`, `lint`, `typecheck`, `@tutorhub/web` Vitest cùng bằng chứng PostgreSQL `17.5` `892/892` test/subtest `0` skip & Chromium `lavie-01..06` `33/33`) và commit nguyên tử trên `main` cục bộ chờ `LAVIE-07B`:

- **Migration `000072_lavie_memory_skills_mistakes` & Exact Runtime ACL Trên 19 Bảng (`000072_*.sql`, `docs/DATABASE.md`)**:
  - Tạo 4 bảng mới `lavie_memory_preferences` (mặc định `enabled = false` strict opt-in), `lavie_memories` (trần `50` mục đang hoạt động mỗi người dùng, `1..280` ký tự, 10 môn chuẩn, ẩn rút hạn còn `<= 30` ngày), `lavie_action_proposals` (`class_announcement | class_poll | class_session`, tối đa `3` đề xuất mỗi tin trả lời, `UNIQUE (tenant_id, message_id, message_offset)`) và `lavie_mistakes` (trần `200` mục chưa ẩn, `auto_captured`, `mastery_level 0..3`, `next_review_at`), đồng thời mở rộng `lavie_messages.{skill_executions, follow_up_suggestions}`.
  - Nâng hàm `tutorhub.purge_lavie_expired(integer)` (`SKIP LOCKED`) dọn cả `lavie_memories` và `lavie_mistakes` hết hạn, mở rộng khối cấp quyền theo cột trong `docs/DATABASE.md` lên **19 bảng** (`0` quyền `DELETE`/`TRUNCATE` cho runtime) và chặn rollback bằng `SQLSTATE 23001` trên đủ `6` điều kiện có dữ liệu.
- **3 Skills Chỉ Đọc (`skills.v1`), Giao Dịch Nguyên Tử Cho Hành Động Ghi & Prompt Policy `v6` (`skills.go`, `read_tools.go`, `actions.go`, `lavie_domains.go`, `structured_output.go`)**:
  - Cung cấp `list_upcoming_schedule`, `list_my_classes` và `list_class_pins_and_polls` (không bao giờ gọi `CreateClass` trên đường đọc, kiểm tra `activeParticipant` từng lớp, chặn khi `exam_locked`, ẩn UUID lớp bằng bí danh theo lượt và bọc kết quả đã lọc PII trong `<untrusted_content source="skill_result">`; trần tổng `4` vòng tool mỗi run trong đó `run_python` `<= 3`).
  - Tách sạch `<lavie-action>`, `<lavie-mistake>` (chỉ ở chế độ `tutor` hoàn tất, tối đa `2` mục tự gom) và `<lavie-suggestions>` (`<= 3` câu `<= 120` ký tự) xuyên biên chunk kèm kiểm duyệt độc lập từng mục; ghi `\n[[action:<proposal_id>]]\n` đúng `message_offset` UTF-8. Khi gọi `POST .../actions/{proposal_id}/confirm`, server khóa `FOR UPDATE`, lấy `ownertime.AcquireLocks` đúng thứ tự cho `class_session`, tái kiểm quyền thực tế và chạy repository miền trên cùng `pgx.Tx` ngoài (ghim thất bại hoàn tác cả tin nhắn vừa tạo; gửi lại trả kết quả idempotent).
- **11 Endpoint HTTP & 13 Hàm SDK Mới (`lavie_learning.go`, `openapi/tutorhub.yaml`, `packages/api-client`)**:
  - Xuất đầy đủ `listLavieMemories`, `updateLavieMemoryPreferences`, `createLavieMemory`, `updateLavieMemory`, `hideLavieMemory`, `clearLavieMemories`, `listLavieMistakes` (tính `due_count` đến hết ngày Việt Nam), `createLavieMistake`, `reviewLavieMistake` (`again: +1d`, `good: +1d/+3d/+7d`, `mastered: +21d`), `updateLavieMistake`, `hideLavieMistake`, `confirmLavieAction`, `dismissLavieAction` cùng kiểm tra chặt 4 trường chiếu mới trên `LavieMessage`.
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/api-client` **`315/315`** trên `30` file — tăng `15` test mới, `@tutorhub/web` **`2229/2229`**, Chromium `lavie-01..06` **`33/33` PASS**), Go unit/vet **PASS** và PostgreSQL `17.5` `-tags=integration` **`892/892` test/subtest PASS** (`424` test cấp cao nhất, `0` skip, vòng `72 -> 71 -> 72`, exact ACL 19 bảng, 6 nhánh rollback `23001`).

### Checkpoint `LAVIE-06B` (Lát 6B — Web UI, Sandbox Python Mount `/data/`, Thẻ `🎨 Tạo Ảnh` & E2E, Hoàn Tất Trọn Bộ `LAVIE-06`) Phân Tích Dữ Liệu Bằng Python Phía Client & Tạo Ảnh Minh Họa Học Thuật (`DONE`) — 2026-12-04

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-06b-2e918f7/RESEARCH.md`) và triển khai trọn bộ `LAVIE-06B` trên 36 file (`0` phụ thuộc npm mới) theo [ADR-0029](adr/0029-client-drafts-and-unsaved-input-recovery.md), [ADR-0043](adr/0043-classroom-tools-registry-code-workspace-and-client-sandbox.md), [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-07`); Trưởng nhóm kỹ thuật kiểm toán ranh giới mount tệp chỉ đọc `/data/data-N.<ext>` (`0o444`/`0o555`) kèm cơ chế tự hủy worker nếu dọn `/data` lỗi, đối chiếu `message_offset` UTF-8 chống giả mạo thẻ ảnh, kiểm tra trực quan bộ ảnh giao diện desktop/mobile, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `security:test`, `lint`, `typecheck`, Vitest, `build`, `security:bundle` `331` tệp và Playwright Chromium `lavie-01..06` `33/33` PASS) và commit nguyên tử trên `main` cục bộ:

- **Vòng Thực Thi `run_python` Tải Lười Trong Sandbox Cô Lập (`laviePythonTool.ts`, `lavieDataFiles.ts`, `runnerDocument.ts`, `LavieToolExecutions.tsx`)**:
  - Tự đăng ký `client_tools: ["run_python"]` ở lượt chat thường (không gửi khi có `image_generation`), tải lười `laviePythonTool` qua `import()` khi nhận `tool.call` để Pyodide runner (`runtimeAssets-*`) nằm ngoài hoàn toàn static closure của `entry`, `ConversationsPage` và `LavieWorkspace`.
  - Ánh xạ tệp dữ liệu khớp 100% quy tắc `pythonDataFiles` của server (`data-1.csv`, `data-2.xlsx`, `data-N.json`/`txt`, lấy từ bộ đệm RAM theo phiên hoặc tải lại qua `issueLavieAttachmentDownload`), mount chỉ đọc vào Emscripten FS `/data` trong `<iframe sandbox="allow-scripts">` (`connect-src 'none'`, không truyền cookie/CSRF/token/tên tệp gốc, dọn sạch `/data` trước và sau mỗi lượt chạy), áp watchdog `5s` + trần `64 KiB` `stdout` / `16 KiB` `stderr` UTF-8 và gửi `submitLavieToolResult` qua `withLavieWrite` (bấm `Dừng` hoặc đổi workspace hủy ngay không gửi kết quả).
  - Thẻ `<details>` thu gọn `LavieToolExecutions` hiển thị thống nhất tiến trình trực tiếp (`"🐍 Đang phân tích dữ liệu bằng Python…"` kèm mục đích & `Lượt n/3`) và lịch sử `tool_executions` tĩnh (tuyệt đối không chạy lại mã khi reload/replay).
- **Công Cụ `🎨 Tạo Ảnh`, Đối Chiếu `message_offset` UTF-8 & Huy Hiệu Xuất Xứ (`LavieComposer.tsx`, `LavieGeneratedImageCard.tsx`, `LavieImageLightbox.tsx`, `lavieImageModel.ts`)**:
  - Gating theo `lavie_ai && lavie_image_generation`: nút `🎨 Tạo ảnh` (`aria-pressed`), nhóm radio tỷ lệ `1:1 | 16:9 | 9:16` (roving tabindex), chip trạng thái `🎨 Tạo ảnh · 16:9 ✕`, số lượt còn lại trong ngày, nút xác nhận nhanh dưới gợi ý `#image`, và xử lý riêng `429` tạo ảnh chỉ khóa nút `🎨` kèm giờ `reset_at` mà không khóa luồng hỏi-đáp văn bản.
  - Khung chờ shimmer đúng tỷ lệ (tắt chuyển động khi `prefers-reduced-motion`, tự xóa sạch nếu `blocked`/`failed`), chỉ tách token `\n[[image:<id>]]\n` tại đúng `message_offset` UTF-8 của server (token giả giữ nguyên là chữ; đọc to thành `"Hình minh họa do AI tạo"`, và thay bằng ghi chú gọn trong `LavieShareViewerDialog`), hiển thị huy hiệu bắt buộc **`✨ Ảnh do AI tạo`**, Lightbox chunk lazy riêng (`Escape` trả focus), **Tải PNG**, **Tạo lại** và **Chỉnh sửa**.
- **Kiểm chứng Reviewer kỹ thuật**: `@tutorhub/web` **`2229/2229`** (`199` file — tăng `29` test mới), `sandbox.test.ts` **`15/15`**, `check-lavie-bundle.test.mjs` **`17/17`**, `security:bundle` **PASS** (`331` tệp; `entryRawBytes = 734,995 B <= 786,432 B`, phần tải thêm khi mở Lavie `76,649 B` gzip `<= 92,160 B`) và Chromium Playwright `lavie-01..06` **`33/33` PASS** (`0` lỗi Axe serious/critical).

### Checkpoint `LAVIE-06A` (Lát 6A — Backend, Migration `000071` & Contract) Vòng `run_python` Phía Client & Tạo Ảnh `gpt-image-2` Có Xác Nhận, Kiểm Duyệt Hai Chiều & Lưu B2 `90` Ngày (`DONE`) — 2026-12-04

Nhóm Backend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-06a-54628d0/RESEARCH.md`, phát hiện 2 điểm cần chốt để Reviewer kỹ thuật cập nhật `ADR-0049` tại `804c3b2`: bắt buộc xác nhận `RunInput.image_generation` trước khi giữ chỗ/trừ hạn mức tạo ảnh và contract `Images API` gửi `safety_identifier` HMAC trong JSON) và triển khai trọn bộ `LAVIE-06A` trên 63 file theo [ADR-0043](adr/0043-classroom-tools-registry-code-workspace-and-client-sandbox.md), [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-07`, `FR-LAVIE-10`); Trưởng nhóm kỹ thuật kiểm toán vòng đợi `tool.call` 3 lượt không giữ giao dịch DB, bộ gắn nhãn PNG từ chối APNG & kiểm duyệt chính byte PNG `<= 10 MiB`, cơ chế phục hồi version B2 khi PUT mất phản hồi cùng phép quyết toán hàng giữ chỗ bỏ rơi, chạy lại toàn bộ cổng kiểm chứng (`go vet`, Go unit 7 package, `api:check`, `format:check`, `@tutorhub/api-client` `300/300`, `security:test` `109/109`, `lint`, `typecheck`, `@tutorhub/web` Vitest cùng bằng chứng PostgreSQL `17.10` `871/871` test/subtest `0` skip & Chromium `lavie-01..05` `29/29`) và commit nguyên tử trên `main` cục bộ chờ `LAVIE-06B`:

- **Migration `000071_lavie_tools_and_images`, Quản Trị Quota & Exact Runtime ACL Trên 15 Bảng (`000071_*.sql`, `docs/DATABASE.md`, `featurecontrol`)**:
  - Bổ sung feature `lavie_image_generation` (mặc định `false`, mở cho cả học sinh và giáo viên khi bật) và quota `lavie_images_per_member_per_day` (`5` ảnh/người/ngày theo múi giờ Việt Nam, miền `1..50`, đồng bộ lên `TenantCapabilities` và form quản trị Web; client cũ gửi `PUT /feature-controls` thiếu khóa nhận `400`), mở rộng `lavie_usage_daily.{images_out, reserved_images_out}` cùng `lavie_messages.{images_out, reserved_images_out, tool_calls_count}`.
  - Tạo 2 bảng mới `lavie_generated_images` (`retention_until = 90 days`, `size_bytes <= 10 MiB`, prefix riêng `lavie-images/<tenant_id>/<image_id>.png` hoặc `inline_dev`, tối đa `1` ảnh mỗi tin trả lời) và `lavie_tool_executions` chỉ thêm (`round 1..3`, `tool_name = 'run_python'`, runtime chỉ có `SELECT, INSERT`); nâng khối ACL theo cột trong `docs/DATABASE.md` lên `15` bảng (`0` quyền `DELETE`/`TRUNCATE` cho runtime), cập nhật `interrupt_stale_lavie_message` + `purge_lavie_expired` quyết toán chính xác dựa trên bằng chứng hàng ảnh `pending`/`ready` và chặn rollback bằng `SQLSTATE 23001` trên đủ `9` điều kiện có dữ liệu.
- **Vòng Lặp `run_python` Phía Client Tối Đa 3 Lượt & Bí Danh `/data/data-N.<ext>` (`tools.go`, `response_tools.go`, `run_sources.go`, `prompts/v5`)**:
  - Client đăng ký `client_tools: ["run_python"]` (`0` thực thi Python trên server Go); server lọc PII + kiểm duyệt `code` trước khi phát `tool.call`, đợi kết quả qua `POST .../runs/{assistant_message_id}/tool-results` có CSRF + kiểm chủ sở hữu tối đa `20` giây ngoài giao dịch DB, sau đó lọc PII + kiểm duyệt `stdout`/`stderr` và bọc trong `<untrusted_content source="tool_result">` nối tiếp trong RAM (`store: false`, giữ trọn ngân sách ngữ cảnh `24,000` token và chiếu `tool_executions` khi mở lại thread mà không chạy lại mã ở replay).
  - Ánh xạ tệp dữ liệu đính kèm của lượt hiện tại thành danh sách bí danh tất định `data-1.csv`, `data-2.xlsx`, `data-N.json`/`txt` để model không bao giờ thấy tên tệp gốc hay PII và UI `06B` mount khớp thứ tự vào `/data/`.
- **Tạo Ảnh `gpt-image-2` Có Xác Nhận, Kiểm Duyệt Hai Chiều, Gắn Nhãn PNG & Cấp Quyền Tải (`generated_images.go`, `generated_png.go`, `image_provider.go`, `image_download.go`)**:
  - Chat văn bản thông thường chỉ gợi ý người dùng chọn `🎨 Tạo ảnh`; chỉ khi client gửi `image_generation: { aspect_ratio: "1:1" | "16:9" | "9:16" }` server mới kiểm quyền/khóa thi/hạn mức ngày/ngân sách (`53,000` micro-USD/ảnh), lọc PII + kiểm duyệt prompt, gọi `POST /v1/images/generations` (`moderation: "auto"`, `safety_identifier` HMAC trong JSON trên origin chính thức), loại bỏ APNG/`eXIf`/text chunk cũ, gắn chunk `tEXt` `"Software\x00Lavie AI (AI-generated)"` kèm CRC32, kiểm duyệt đầu ra trực tiếp trên chính byte PNG `<= 10 MiB` trước khi `PutVersioned` lên B2 (có cơ chế khôi phục `VersionID` bằng `Head` + `SHA-256` khi mất phản hồi PUT) và ghi token `\n[[image:<image_id>]]\n` kèm `message_offset` UTF-8.
  - Xuất 3 hàm SDK mới (`submitLavieToolResult`, `issueLavieImageDownload`, `getLavieImageContent` kiểm tra chữ ký PNG 8 byte + trần `10 MiB`) và parser/projection validator trong `lavieStream.ts` (mở rộng trần frame `run.completed` lên `3 MiB` cho tối đa 3 bản ghi tool JSON-escaped).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/api-client` **`300/300`** trên `29` file — tăng `34` test mới, `@tutorhub/web` **`2200/2200`**, `security:test` **`109/109`**, Chromium `lavie-01..05` **`29/29` PASS**), Go unit/vet **PASS** và PostgreSQL `17.10` `-tags=integration` **`871/871` test/subtest PASS** (`415` test cấp cao nhất, `0` skip, vòng `71 -> 70 -> 71`, exact ACL 15 bảng, 9 nhánh rollback `23001`).

### Checkpoint `LAVIE-05B` (Lát 5B — Web UI, Sóng Âm Dictation, Đọc Chuẩn Hóa Toán/Mã Nguồn, Live Voice WebRTC Barge-in & E2E, Hoàn Tất Trọn Bộ `LAVIE-05`) Giao Diện Lavie Voice (`DONE`) — 2026-12-03

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-05b-092c77f/RESEARCH.md`) và triển khai trọn bộ `LAVIE-05B` trên 26 file (`0` phụ thuộc npm mới) theo [ADR-0029](adr/0029-client-drafts-and-unsaved-input-recovery.md), [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-08`); Trưởng nhóm kỹ thuật kiểm toán bộ chuẩn hóa lời đọc không lộ UUID/URL, luồng bắt tay SDP offer/answer & ngắt lời đồng bộ, quy tắc bản nháp composer tuân thủ `ADR-0029` (`0` byte audio/SDP/cuộc gọi lưu trữ), kiểm tra trực quan 10 ảnh giao diện desktop/mobile, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `security:test` `109/109`, `lint`, `typecheck`, `build`, `security:bundle` `325` tệp và `29/29` kịch bản Playwright Chromium `lavie-01..05`) và commit nguyên tử trên `main` cục bộ:

- **Gating Theo Cờ Đôi, `🎤 Nhập Bằng Giọng Nói` Có Sóng Âm & Không Đụng `SpeechRecognition` (`useLavieDictation.ts`, `lavieAudioRecorder.ts`, `LavieVoiceRecorderBar.tsx`)**:
  - Ẩn hoàn toàn `🎤`, `🎧`, `🔊` khi `lavie_voice` tắt; khi bật, hiển thị rõ trạng thái `aria-disabled` kèm lý do nếu đang khóa giờ kiểm tra, offline, đang trả lời hoặc hết hạn mức giây trong ngày (đếm ngược tới `reset_at`, giữ nguyên bản nháp).
  - Thu âm bằng `MediaRecorder` (`webm/ogg/mp4` kèm fallback WAV PCM 16 kHz mono trong RAM), hiển thị sóng âm 28 vạch từ `AnalyserNode` (`prefers-reduced-motion` hạ về thanh mức tĩnh) + bộ đếm `0:00 / 2:00`, hủy bằng `✕`/`Escape` tắt track micro ngay lập tức, xác nhận `✓` gửi qua `withLavieWrite` chèn văn bản vào đúng vị trí con trỏ; chặn `422 content_blocked` hiện nguyên thông điệp an toàn/Tổng đài `111` mà không chèn chữ, và hướng dẫn cấp lại quyền khi micro bị từ chối.
- **`🔊 Nghe Câu Trả Lời` Chuẩn Hóa Toán/Mã Nguồn & Fallback Server (`lavieSpeechNormalizer.ts`, `lavieSpeechPlayer.ts`, `LavieSpeakButton.tsx`)**:
  - Chuyển biểu thức LaTeX/KaTeX (`\frac`, `^2`, `^3`, `\sqrt`, `\pm`, ký hiệu Hy Lạp…), bảng Markdown và khối mã (`"Đoạn mã Python."`) thành câu đọc tự nhiên `vi`/`en`, loại bỏ sạch token `[[artifact:...]]`, `[[cite:...]]`, UUID và URL thô; cắt theo biên câu `<= 600 B` (thiết bị) / `<= 4,000 B` (server).
  - Ưu tiên `window.speechSynthesis` trên thiết bị với 4 mức tốc độ `0.8× / 1× / 1.25× / 1.5×` (đảm bảo toàn cục chỉ đọc 1 câu trả lời tại một thời điểm) và tự lùi về `synthesizeLavieSpeech` (`POST .../audio/speech`, thu hồi `objectURL` ngay sau khi phát, báo lịch sự khi `503 tts_unavailable`).
- **`🎧 Thoại Trực Tiếp` Tải Lười, Phụ Đề Hai Chiều, Barge-in `<= 200ms` & Bundle Guard (`LavieVoiceModeDialog.tsx`, `lavieVoiceSession.ts`, `check-lavie-bundle.mjs`)**:
  - Tách `LavieVoiceModeDialog` thành chunk `React.lazy` riêng (kiểm tra cứng trong `check-lavie-bundle.mjs`: `entryRawBytes = 734,594 B <= 786,432 B`, phần tải thêm khi mở Lavie `69,558 B` gzip `<= 92,160 B`): màn thiết lập chế độ `Gia sư`/`Giải chi tiết` (tôn trọng khóa chính sách lớp) + chọn giọng + công bố `"Lavie là AI · Không lưu âm thanh, chỉ lưu bản ghi chữ"`.
  - Bắt tay WebRTC (`addTrack` → `createDataChannel("oai-events")` → `createOffer` → gom ICE `<= 1.5s` → `createLavieVoiceSession`), hiển thị phụ đề hai chiều từ `session.{input,output}_transcript.delta`, tự động **barge-in** tắt tiếng Lavie đồng bộ khi micro thu tiếng nói `>= 90 ms` hoặc bấm `✋`/`Space` (đo thực tế trên Chromium: phản ứng `52,9 ms`, tổng `164,9 ms <= 200 ms`, bỏ phần dư của lượt bị ngắt), và lưu bản ghi chữ qua `/complete` kèm điều hướng sang thread mới.
- **Kiểm chứng Reviewer kỹ thuật**: `@tutorhub/web` **`2197/2197`** (`197` file — tăng `59` test mới), `security:test` **`109/109`** (`check-lavie-bundle.test.mjs` `15/15`), `security:bundle` **PASS** (`325` tệp) và Chromium Playwright `lavie-01..05` **`29/29` PASS** (`0` lỗi Axe serious/critical, `0` byte audio/SDP/cuộc gọi lưu trong trình duyệt).

### Checkpoint `LAVIE-05A` (Lát 5A — Backend, Migration `000070` & Contract) Lavie Voice: STT `gpt-transcribe`, TTS `fake`/`disabled`, Live Voice `gpt-live-1.1` Bắt Tay SDP Qua Server, Đóng Phiên Chủ Động & Quota Giây/Phút (`DONE`) — 2026-12-03

Nhóm Backend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-05a-b411489/RESEARCH.md`, phát hiện sự khác biệt giữa `POST /v1/live/sessions` bắt tay SDP qua server và `/v1/realtime/client_secrets` để Reviewer kỹ thuật cập nhật `ADR-0049` tại `c203f54`) và triển khai trọn bộ `LAVIE-05A` trên 49 file theo [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-08`); Trưởng nhóm kỹ thuật kiểm toán ranh giới không lưu audio/SDP, cơ chế khóa cấu hình data channel không lộ `instructions`/`safety_identifier`, quy trình quyết toán hai pha trước kiểm duyệt (`finalizing`), chạy lại các cổng kiểm chứng (`api:check`, `format:check`, `@tutorhub/api-client` `266/266`, `security:test` `108/108`, `lint`, `typecheck`, Vitest, Go unit/vet cùng bằng chứng PostgreSQL `17.12` `837/837` PASS) và commit cục bộ trên `main` chờ `LAVIE-05B`:

- **Migration `000070_lavie_voice`, Quản Trị Quota & Exact Runtime ACL Trên 13 Bảng (`000070_*.sql`, `docs/DATABASE.md`, `featurecontrol`)**:
  - Bổ sung feature `lavie_voice` (mặc định `false`) và quota `lavie_voice_minutes_per_member_per_day` (`10` phút/ngày, miền `1..120`, đồng bộ lên `TenantCapabilities` và form quản trị Web; client cũ gửi `PUT /feature-controls` thiếu khóa nhận `400`), mở rộng `lavie_usage_daily.{audio_seconds, reserved_audio_seconds}`, `lavie_messages.audio_seconds` và tạo bảng `lavie_voice_sessions` (ràng buộc tối đa `1` phiên `active` mỗi người dùng, không lưu bất kỳ khóa hay dữ liệu âm thanh/SDP nào).
  - Bổ sung hàm `SECURITY INVOKER` `tutorhub.expire_lavie_voice_session(uuid,uuid,uuid)` dùng chung cho thu hồi lười và `tutorhub.purge_lavie_expired(integer)` (`SKIP LOCKED`), nâng khối ACL theo cột trong `docs/DATABASE.md` lên `13` bảng (`0` quyền `DELETE`/`TRUNCATE` cho runtime) và chặn rollback bằng `SQLSTATE 23001` trên đủ `6` điều kiện có dữ liệu.
- **STT Đọc Trực Tiếp Trong RAM, TTS `fake`/`disabled` & Live Voice SDP Offer/Answer Chủ Động Đóng Phiên (`lavie_voice.go`, `audio_format*.go`, `provider_voice_openai.go`, `voice*.go`)**:
  - `POST .../audio/transcriptions`: đọc `multipart/form-data` trực tiếp vào RAM qua `http.MaxBytesReader` (`<= 10 MiB`) + `r.MultipartReader()` (không bao giờ ghi file tạm ra đĩa), kiểm tra header/track âm thanh hợp lệ (`WebM`, `Ogg`, `WAV`, `MP4/M4A`, `MPEG`, trần `120` giây), gọi `gpt-transcribe` với tên part cố định, lọc PII + kiểm duyệt đầu ra (chặn vẫn quyết toán và trả `422 content_blocked` kèm thông điệp an toàn/Tổng đài `111`). `POST .../audio/speech`: bật `fake` (WAV PCM mono trong RAM) ở dev/test và `disabled` (`503 tts_unavailable`) ở staging/production.
  - `POST .../voice/sessions` & `POST .../voice/sessions/{session_id}/complete`: bắt tay `POST /v1/live/sessions` với `store: false`, `idle_timeout_s: 15`, `delegation: client` không có trigger/executor, `allowed_client_events: []` và chỉ cho phép 2 sự kiện `session.{input,output}_transcript.delta` xuống trình duyệt (chặn lộ `instructions`/`safety_identifier`); hạch toán riêng sàn khởi tạo `15` giây của OpenAI vào `cost_micros_usd`, chốt số giây/tiền ở pha 1 (`finalizing`) trước khi đóng upstream qua sideband WebSocket (`session.close`) và kiểm duyệt lưu transcript ở pha 2 (hỗ trợ khôi phục timer sau restart, phiên bỏ rơi vắt qua nửa đêm VN và gọi lại `/complete` idempotent).
  - Giữ `GET .../lavie/usage` theo cờ `lavie_ai` duy nhất để chat văn bản luôn đọc được hạn mức Deep và đồng hồ khóa thi, đồng thời yêu cầu cả `lavie_ai` lẫn `lavie_voice` trên cả 4 endpoint `POST` mới; xuất 4 hàm SDK (`transcribeLavieAudio`, `synthesizeLavieSpeech`, `createLavieVoiceSession`, `completeLavieVoiceSession`).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/api-client` **`266/266`**, `@tutorhub/web` **`2138/2138`**, `security:test` **`108/108`**, Chromium `lavie-01..04` **`25/25` PASS**), Go unit/vet **PASS** và PostgreSQL `17.12` `-tags=integration` **`837/837` test/subtest PASS** (`0` skip, vòng `70 -> 69 -> 70`, exact ACL 13 bảng, 6 nhánh rollback `23001`, `0` byte audio/SDP được ghi xuống đĩa/DB/B2/log).

### Checkpoint `LAVIE-04B` (Lát 4B — Web UI, Trích Dẫn PDF Lớp, Chính Sách Lớp & Khóa Thi, Thẻ Chia Sẻ `lavie_share` & E2E, Hoàn Tất Trọn Bộ `LAVIE-04`) Lavie AI Trong Lớp Học (`DONE`) — 2026-12-03

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-04b-a64cae8/RESEARCH.md`) và triển khai trọn bộ `LAVIE-04B` trên 46 file (`0` phụ thuộc npm mới) theo [ADR-0045](adr/0045-classroom-files-pdf-tool-and-collaborative-annotations.md), [ADR-0046](adr/0046-structured-message-embeds.md), [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md), [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-11`); Trưởng nhóm kỹ thuật kiểm toán bộ trung hòa marker chống giả mạo trích dẫn, rà quy tắc hiển thị quyền `staff` trên `ClassroomDetailPage` (bổ sung `teaching_assistant` khớp 100% với `classroom.go`), áp bản vá bộ chọn nút gửi `exact: true` trên `e2e/lavie-01.spec.ts`, kiểm tra trực quan ảnh chụp giao diện desktop/mobile, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `security:test` `108/108`, `lint`, `typecheck`, `build`, `security:bundle` `318` tệp và `25/25` kịch bản Playwright Chromium `lavie-01..04`) và commit nguyên tử trên `main` cục bộ:

- **Chọn Lớp Học, Deep Link `?class=<id>&policy=1` & Đính Kèm `📚 Tài Liệu Lớp` (`LavieClassPicker.tsx`, `LavieClassDocuments.tsx`, `ClassroomPages.tsx`)**:
  - Hỗ trợ chọn `"Trò chuyện tự do"` hoặc lớp `active` trên màn chào (`class_id` bất biến sau lượt đầu, hiển thị huy hiệu `🏫 <Tên lớp>` trên header và mã lớp ở lịch sử), deep link từ thẻ `"Lavie AI cho lớp"` ở cột phải `ClassroomDetailPage` (không import tĩnh `features/lavie/**`, hiển thị thêm nút `"Chính sách Lavie của lớp"` cho `owner`/`org_admin`/`co_teacher`/`teaching_assistant`).
  - Nút `📚 Tài liệu lớp` trong composer cho phép chọn tối đa `3` PDF: tệp đã lập chỉ mục chỉ gửi `{file_id}`, tệp chưa lập chỉ mục được trích xuất chữ bằng `pdfjs` tải lười trên trình duyệt (`<= 300` trang, xếp hạng trang theo từ khóa câu hỏi và cắt gọn `<= 200 KiB` UTF-8, có tiến độ/Hủy/Thử lại).
- **Trích Dẫn Đã Kiểm Chứng Mở Đúng Trang PDF & Chính Sách Lớp / Khóa Giờ Kiểm Tra (`lavieCitationModel.ts`, `LavieClassPdfDialog.tsx`, `LavieClassPolicyDialog.tsx`)**:
  - Trung hòa mọi ký tự marker private-use (`U+E000`/`U+E001`) trong output của model sang `U+FFFD` (cùng 3 byte UTF-8 nên không lệch offset) và chỉ biến `[[cite:<file_id>#p<page>]]` thành nút `📄 <tên> · tr. N` khi nằm đúng `message.citations[].message_offset` của server; bấm vào mở `LavieClassPdfDialog` (lazy) nạp `DocumentViewer` đúng trang được trích dẫn (toàn màn hình ở `<= 768px`, trả focus về nút khi đóng).
  - Hộp thoại `LavieClassPolicyDialog` (lazy, `staff`) hỗ trợ công tắc lời giải đầy đủ, khóa giờ kiểm tra (`Tắt / Chỉ gợi ý / Khóa Lavie` kèm preset `30..120` phút, `datetime-local`, `"Mở khóa ngay"`), chỉ dẫn riêng đếm byte UTF-8 (`<= 2,048 B`), lưu bằng `If-Match` xử lý `412` và công cụ lập chỉ mục PDF theo lô `<= 150` trang / `<= 600 KiB`; phía học sinh hiển thị banner đếm ngược `🔒 Lớp <tên> đang trong giờ kiểm tra…` chặn gửi trên mọi cuộc trò chuyện mà vẫn giữ nguyên nháp/tệp/trích dẫn.
- **Chia Sẻ `"Gửi Cho Giáo Viên / Chia Sẻ"` & Trình Xem Thẻ `lavie_share` Trong `/app/messages` (`LavieShareDialog.tsx`, `LavieMessageShareCard.tsx`, `LavieShareViewerDialog.tsx`, `check-lavie-bundle.mjs`)**:
  - Cho phép chia sẻ một lượt hỏi-đáp hoặc một phiên bản artifact hợp lệ vào DM/lớp có quyền đăng (`client_message_id` tất định chống gửi trùng, hỗ trợ ghim khi có quyền); trong `/app/messages`, `LavieMessageShareCard` hiển thị bản chụp chỉ đọc mở `LavieShareViewerDialog` (lazy, kiểm tra `SHA-256` trước khi chạy artifact trong cùng sandbox cô lập, xử lý `404` khi tin nhắn đã thu hồi).
  - Mở rộng `check-lavie-bundle.mjs` ép cả 4 hộp thoại mới và `DocumentViewer` nằm ở các chunk lazy riêng ngoài closure tĩnh của entry, Messages và `LavieWorkspace` (`entryRawBytes = 734,088 B <= 786,432 B`, phần tải thêm khi mở Lavie `55,529 B` gzip `<= 92,160 B`).
- **Kiểm chứng Reviewer kỹ thuật**: `@tutorhub/web` **`2136/2136`** (`191` file — tăng `33` test mới), `security:test` **`108/108`** (`check-lavie-bundle.test.mjs` `14/14`), `security:bundle` **PASS** (`318` tệp) và Chromium Playwright `lavie-01 + lavie-02 + lavie-03 + lavie-04` **`25/25` PASS** (`0` lỗi Axe serious/critical).

### Checkpoint `LAVIE-04A` (Lát 4A — Backend, Migration `000069` & Contract) Lavie Gắn Lớp Học, Chính Sách Lớp & Khóa Thi, Tài Liệu PDF Lớp Kèm Trích Dẫn Trang Đã Xác Thực & Chia Sẻ `lavie_share` (`DONE`) — 2026-12-03

Nhóm Backend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-04a-1e9384b/RESEARCH.md`) và triển khai trọn bộ `LAVIE-04A` trên 42 file theo [ADR-0045](adr/0045-classroom-files-pdf-tool-and-collaborative-annotations.md), [ADR-0046](adr/0046-structured-message-embeds.md), [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md), [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-11`); Trưởng nhóm kỹ thuật kiểm toán ranh giới khóa thi chặn vượt qua thread tự do, cơ chế bí danh tài liệu theo lượt không rò UUID nội bộ ra provider, tính độc lập MVCC của snapshot chia sẻ, chạy lại toàn bộ cổng kiểm chứng (`api:check`, `format:check`, `@tutorhub/api-client` `262/262`, `lint`, `typecheck`, Go unit và cụm PostgreSQL `17.5` kiểm chứng vòng `69 -> 68 -> 69` cùng `4/4` package `-tags=integration`) và commit cục bộ trên `main` chờ `LAVIE-04B`:

- **Migration `000069_lavie_classroom` & Exact Runtime ACL Trên 12 Bảng (`000069_*.sql`, `docs/DATABASE.md`)**:
  - Mở rộng `tutorhub.lavie_threads.class_id` (bất biến sau khi tạo: runtime không có quyền `UPDATE (class_id)`), tạo 4 bảng mới `tutorhub.lavie_class_policies`, `tutorhub.lavie_class_document_pages` (chốt theo `content_files.storage_version_id`, chỉ `Class Staff` được ghi), `tutorhub.lavie_message_citations` (chỉ thêm) và `tutorhub.lavie_message_shares` (chỉ thêm, đi kèm `message_embeds.kind = 'lavie_share'`).
  - Chuẩn hóa khối ACL theo cột trong `docs/DATABASE.md` (`0` quyền `DELETE`/`TRUNCATE` trên cả 11 bảng Lavie và `message_embeds`); `.down.sql` khóa toàn bộ bảng liên quan và chặn hạ cấp với `SQLSTATE 23001` trên đủ 6 điều kiện có dữ liệu.
- **Chính Sách Lớp, Khóa Thi Chống Lách Phía Server & Prompt Policy `v4` (`classroom.go`, `runs_store.go`, `prompts/v4`)**:
  - Phân giải vai trò theo từng lớp `active` (`staff` gồm `org_admin`/chủ lớp/`co_teacher`/`teaching_assistant` active; `student` gồm học sinh `enrollment = 'active'`; ngoài lớp trả `404`); ẩn `custom_instructions` với học sinh và kiểm duyệt `custom_instructions` trước khi lưu (`PUT` có `ETag`/`If-Match`, bọc trong `<class_guidance>` ưu tiên thấp hơn quy tắc an toàn).
  - Xét khóa thi bằng `clock_timestamp()` ngay trong giao dịch `beginRun` trên toàn bộ lớp `active` mà người dùng đang học: `locked` chặn **mọi** lượt chạy (kể cả thread không gắn `class_id`!) bằng `403 exam_locked` kèm `Retry-After` và chiếu `active_exam_lock` lên `GET .../usage`; `hints_only` hoặc `allow_full_solutions = false` chặn `solve` bằng `403 solve_disabled_by_class_policy`.
- **Ngữ Cảnh PDF Lớp Có Bí Danh Theo Lượt, Trích Dẫn Trang & Chia Sẻ Sang Hội Thoại (`class_documents.go`, `class_citations.go`, `lavie_share.go`)**:
  - Cấp URL xem PDF lớp ngắn hạn (`5` phút, gắn đúng `storage_version_id` đã xác minh kể cả khi tắt tải bản gốc), cho phép `Class Staff` lập chỉ mục trang và học sinh gửi văn bản trích xuất chỉ sống trong lượt hỏi hiện tại; gán UUID bí danh tạm theo lượt trước khi gửi provider, ánh xạ ngược `[[cite:<id>#p<page>]]` về file thật, đối chiếu trang thực tế trong ngữ cảnh và ghi `message_offset` UTF-8 vào `LavieMessage.citations`.
  - Hỗ trợ `POST /api/v1/tenants/{tenant_id}/lavie/shares` (chia sẻ cặp hỏi-đáp `"Gửi cho giáo viên"` hoặc `artifact` `valid = true` vào hội thoại `direct`/`class` kèm `pin_on_create`, chiếu `ActiveMessage.lavie_share` độc lập với union `embed`) và `GET .../shares/{message_id}` (chỉ mở khi tin nhắn `active` và người xem có quyền đọc hội thoại, tự trả `404` ngay khi thu hồi mà không bao giờ mở quyền đọc `lavie_threads` gốc).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/api-client` **`262/262`** trên `29` file — tăng `15` test mới, `@tutorhub/web` **`2103/2103`**, Chromium `lavie-01..03` **`20/20` PASS**), PostgreSQL `17.5` `-tags=integration` **`147/147` PASS** (`0` skip, gồm vòng `69 -> 68 -> 69`, exact ACL 12 bảng, 6 điều kiện chặn rollback `23001`, khóa thi, trích dẫn trang và thu hồi thẻ chia sẻ).

### Checkpoint `LAVIE-03B` (Lát 3B — Web UI, Sandbox Cô Lập, Quiz Native, Xuất Tệp Đa Định Dạng & E2E, Hoàn Tất Trọn Bộ `LAVIE-03`) Panel `Artifacts` Bên Phải, Chạy Mã `Python/SQL` & Xuất Tệp (`DONE`) — 2026-12-03

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-03b-4626916/RESEARCH.md`) và triển khai trọn bộ `LAVIE-03B` trên 41 file theo [ADR-0043](adr/0043-classroom-tools-registry-code-workspace-and-client-sandbox.md), [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-04`, `FR-LAVIE-06`); Trưởng nhóm kỹ thuật kiểm toán ranh giới bảo mật sandbox (`sandbox="allow-scripts"`, CSP đầu `<head>`, `MessageChannel` kèm ping/pong phát hiện tự điều hướng, đối chiếu `message_offset` UTF-8 chống giả mạo thẻ), rà diff `pnpm-lock.yaml` (chỉ thêm `docx@9.16.2` MIT, `write-excel-file@4.1.1` MIT và khai báo trực tiếp `mermaid@11.16.1` MIT), tinh chỉnh CSS viền thẻ `<fieldset>/<legend>` của Quiz, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `security:test` `107/107`, `lint`, `typecheck`, `build`, `security:bundle` `304` tệp và `20/20` kịch bản Playwright Chromium `lavie-01/02/03`) và commit nguyên tử trên `main` cục bộ:

- **Đối Chiếu `message_offset` UTF-8, Store `rAF` & Panel `Artifacts` Tải Lười (`lavieArtifactModel.ts`, `LavieArtifactCard.tsx`, `LavieArtifactPanel.tsx`)**:
  - Chuyển đổi chính xác `message_offset` (byte UTF-8) sang chỉ số UTF-16 để chỉ những tham chiếu `[[artifact:<key>@<version>]]` do server ký nhận mới trở thành thẻ `LavieArtifactCard` (token minh họa trong lời giảng giữ nguyên là chữ); xóa sạch artifact tạm khi `run.completed` báo `blocked` và khóa cứng preview ở chế độ `Mã nguồn` khi `valid === false` hoặc đang stream.
  - Tách `LavieArtifactPanel` thành chunk `React.lazy` riêng: tự mở khi đang viết trên desktop/tablet (không tự mở che chat trên điện thoại), hỗ trợ tab `Xem trước | Mã nguồn`, chọn phiên bản `v1..vN` (kèm cảnh báo bản cũ), chọn artifact trong thread, khung nhìn `Desktop / 768px / 375px`, `Tải lại`, `Dừng preview`, `Toàn màn hình`, `Sao chép`, tự thu gọn tạm cột lịch sử ở `769–1366px` mà không ghi đè `localStorage`, và chuyển thành `Drawer` toàn màn hình ở `<= 768px` (luôn duy trì tối đa `1` iframe preview).
- **Sandbox Cô Lập 7 Loại Artifact & Quiz Native (`lavieSandboxDocument.ts`, `lavieArtifactSandbox.ts`, `LavieArtifactCodeRunner.tsx`, `LavieArtifactQuiz.tsx`)**:
  - Xuất sẵn `dist/lavie-sandbox.html` cho `VITE_LAVIE_SANDBOX_URL` (fallback sang `srcdoc` opaque origin), khóa `sandbox="allow-scripts" allow="" referrerpolicy="no-referrer"` với CSP nghiêm ngặt đặt đầu `<head>`, giao tiếp một cổng `MessageChannel` có kiểm tra schema hai chiều (không bao giờ gửi cookie/CSRF/ID) và cơ chế ping/pong tự gỡ frame nếu artifact cố tự điều hướng.
  - Phục vụ tĩnh `/lavie-sandbox-runtime/{react,mermaid}.js` cùng origin không CDN (biên dịch JSX/TSX bằng `sucrase` tải lười kèm React ErrorBoundary; Mermaid `securityLevel: "strict"`, `htmlLabels: false`; tài liệu `markdown` A4 qua `LavieMarkdown` + `KaTeX`; `Python`/`SQL` tái dùng runner `ADR-0043` với watchdog `5,000ms` & bảng SQL; `quiz` chấm điểm native bằng React không dùng iframe).
- **Xuất Tệp Đa Định Dạng Có Ghi Nhận `"Tạo bởi Lavie AI"` & Bundle Guard (`lavieArtifactExport.ts`, `lavieExportDocx.ts`, `lavieExportXlsx.ts`, `LaviePrintFrame.tsx`, `check-lavie-bundle.mjs`)**:
  - Hỗ trợ xuất mã nguồn/Blob trực tiếp (`.html`, `.md`, `.svg`, `.csv`, `.py`, `.sql`, …), `.png` chụp `<canvas>` kèm dải chân trang ngay trong sandbox, `.pdf` qua `LaviePrintFrame` không script (`@page A4`, `0` byte `jspdf`), `.docx` qua `docx` tải lười và `.xlsx` qua `write-excel-file` tải lười; đồng thời khử lặp đếm ngược `429` và căn chuẩn màn chào mobile `align-items: safe center`.
  - Mở rộng `check-lavie-bundle.mjs` chặn tuyệt đối `Mermaid`, `docx` và `write-excel-file` khỏi closure tĩnh của entry, Messages, `LavieWorkspace` và `LavieArtifactPanel`: `entryRawBytes = 732,419 B <= 786,432 B`, phần tải thêm khi mở Lavie chỉ **`47,378 B` gzip** (`<= 92,160 B`).
- **Kiểm chứng Reviewer kỹ thuật**: `@tutorhub/web` **`2103/2103`** (`186` file — tăng `44` test mới), `security:test` **`107/107`**, `security:bundle` **PASS** (`304` tệp) và Chromium Playwright `lavie-01 + lavie-02 + lavie-03` **`20/20` PASS** (`0` lỗi Axe serious/critical, probe bảo mật chặn sạch cookie/parent/storage/network).

### Checkpoint `LAVIE-03A` (Lát 3A — Backend, Migration `000068` & Contract) Parser Trạng Thái `<lavie-artifact>` Trong Luồng SSE, Lưu Trữ Phiên Bản Bất Biến Kèm `message_offset` & Bồi Đắp Ngữ Cảnh Theo Nhánh (`DONE`) — 2026-12-03

Nhóm Backend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-03a-4db9a64/RESEARCH.md`) và triển khai trọn bộ `LAVIE-03A` trên 36 file theo [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-04`); Trưởng nhóm kỹ thuật rà soát toàn bộ mã nguồn/bảo mật, tinh chỉnh `artifacts_store.go` để thay việc giữ `pgx.Tx` nhàn rỗi suốt luồng sinh LLM bằng khóa nội bộ có hỗ trợ hủy theo `context` kết hợp hai transaction ngắn (~1–2 ms) an toàn cho connection pool của Neon, chạy lại đầy đủ các cổng kiểm chứng (`api:check`, `format:check`, `lint`, `typecheck`, `@tutorhub/api-client` `247/247`, Go unit + vòng migration `68 -> 67 -> 68` và toàn bộ integration test trên PostgreSQL `17.5`) và commit cục bộ trên `main` chờ `LAVIE-03B`:

- **Migration `000068_lavie_artifacts`, `message_offset` & Exact Runtime ACL (`000068_*.sql`, `docs/DATABASE.md`)**:
  - Tạo 2 bảng `tutorhub.lavie_artifacts` (định danh ổn định theo `(tenant_id, thread_id, artifact_key)`, `latest_version`, 7 loại `html | react | svg | mermaid | markdown | code | quiz`) và `tutorhub.lavie_artifact_versions` chỉ thêm (`content <= 256 KiB`, `sha256`, `valid`, `message_offset` lưu vị trí byte UTF-8 của ký tự `\n` ngay trước token `[[artifact:<key>@<version>]]` do server ghi để phân biệt tuyệt đối với token ví dụ trong lời giảng).
  - Mở rộng khối cấp quyền runtime theo cột trong `docs/DATABASE.md` (`lavie_artifact_versions` chỉ có `SELECT, INSERT`; cả 7 bảng Lavie có `0` quyền `DELETE`/`TRUNCATE`), cascade tự động khi `purge_lavie_expired` xóa thread và `.down.sql` fail-closed trả `SQLSTATE 23001`.
- **Parser `<lavie-artifact>` Theo Từng Byte, Kiểm Duyệt Hai Lớp & Không Giữ Kết Nối DB Khi Stream (`artifact_parser.go`, `artifact_stream.go`, `artifact_quiz.go`, `artifacts_store.go`)**:
  - Tách lời giảng, header và thân artifact xuyên qua biên chunk/UTF-8 mà vẫn nhả tức thì dấu `<` thông thường, HTML/JSX trong lời giảng; hạ cấp an toàn thẻ sai định dạng hoặc từ artifact thứ 5 trở đi thành code block Markdown có hàng rào đủ dài cắt đúng biên UTF-8; xác thực chặt schema JSON `quiz` (`1–30` câu, `single_choice | multiple_choice | short_answer`, không nhận trường lạ) trước khi đánh dấu `valid=true`.
  - Kiểm duyệt riêng `title` sau giải mã HTML entity và từng cửa sổ nguồn `1,024 B` trước khi phát `artifact.started` / `artifact.delta` / `artifact.completed`; tuần tự hóa các nhánh sửa cùng `artifact_key` bằng khóa bộ nhớ theo `(tenant_id, thread_id, key)` để giữ `0` kết nối PostgreSQL nhàn rỗi trong lúc chờ provider stream và chốt nguyên tử `(lavie_messages, lavie_artifacts, lavie_artifact_versions)` ở cuối khối.
- **OpenAPI, SDK, Replay & Dựng Ngữ Cảnh Theo Nhánh (`openapi/tutorhub.yaml`, `packages/api-client`, `artifacts_context.go`, `prompts/v3`)**:
  - Bổ sung 3 sự kiện SSE kiểu hóa, `LavieMessage.artifacts`, 2 API đọc `GET .../threads/{thread_id}/artifacts` (`listLavieThreadArtifacts`) và `GET .../artifacts/{artifact_id}/versions/{version}` (`getLavieArtifactVersion`, trả `404` khi khác owner/tenant hoặc thuộc lượt `blocked`), cùng `reduceLavieRun` tương thích sẵn cho `LAVIE-03B`.
  - Khi dựng ngữ cảnh gửi model (Policy `v3`), tự nạp bản nguồn `valid=true` mới nhất trên nhánh đang chọn bọc trong `<untrusted_content source="artifact">` (tự lùi về token tóm tắt nếu vượt ngân sách `24,000` token) và hỗ trợ đầy đủ 6 tiền tố `FakeProvider` (`#artifact-html`, `#artifact-react`, `#artifact-svg`, `#artifact-mermaid`, `#artifact-code`, `#artifact-quiz`, `#artifact-update`, `#artifact-broken`).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/api-client` **`247/247`** trên `28` file — tăng `24` test mới, `@tutorhub/web` **`2059/2059`**, Chromium `lavie-01 + lavie-02` **`13/13` PASS**), Go unit + PostgreSQL `17.5` `-tags=integration` **`4/4` package (`119/119` test/subtest) PASS** (`0` skip, gồm vòng `68 -> 67 -> 68`, exact ACL 7 bảng, rollback và phân nhánh đồng thời `[3, 4]`).

### Checkpoint `LAVIE-02B` (Lát 2B — Web UI, Xử Lý Ảnh/PDF/OOXML Phía Client & E2E, Hoàn Tất Trọn Bộ `LAVIE-02`) Đính Kèm Ảnh Đề Bài, Đọc Tệp & `"✨ Hỏi Lavie AI"` (`DONE`) — 2026-12-02

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-02b-47fa2a8/RESEARCH.md`) và triển khai trọn bộ `LAVIE-02B` trên 33 file (`0` phụ thuộc npm mới) theo [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-05`, `FR-LAVIE-09`); Trưởng nhóm kỹ thuật kiểm toán bộ giải nén OOXML chống zip-bomb/XXE, bộ chuẩn hóa ảnh xóa EXIF, bàn giao trích dẫn chỉ qua bộ nhớ, kiểm tra trực quan 12 ảnh giao diện, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `lint`, `typecheck`, Vitest, `build`, `security:bundle`, `security:test` `104/104` và Chromium Playwright `lavie-01 + lavie-02` `13/13` PASS) và commit nguyên tử trên `main` cục bộ:

- **Đính Kèm 3 Đường, Chuẩn Hóa Ảnh Xóa EXIF & Đọc Tệp Tải Lười (`LavieComposer.tsx`, `lavieImage.ts`, `laviePdfExtract.ts`, `lavieOoxml.ts`)**:
  - Hỗ trợ nút `+` chọn nhiều tệp, kéo-thả lên toàn khung chat (kèm lớp phủ nét đứt) và `Ctrl+V` dán ảnh chụp đề bài; tuần tự hóa toàn bộ lệnh ghi qua `withLavieWrite` để tương thích cơ chế một CSRF token xoay vòng của phiên.
  - Xoay thẳng ảnh theo `imageOrientation: "from-image"`, thu cạnh dài `<= 1600 px` trên `<canvas>` (nền giấy trắng `#ffffff` cho JPEG/WebP, giữ PNG lossless cho ảnh nhỏ `<= 1.5 MiB`), tự giải phóng bộ nhớ canvas và chạy lại `findImageMetadata()` chặn chắc chắn EXIF/GPS/XMP trước khi tính `SHA-256` & upload.
  - Tách chunk tải lười hoàn toàn cho `pdfjs` (`laviePdfExtract` gọi `pdfRuntime` cùng origin `/pdf-runtime/`, nhường luồng chính mỗi 2 trang và tự render tối đa `8` trang scan `< 30` ký tự thành `pdf_page_image`) và `lavieOoxml` (`2.36 KB` gzip thuần `DecompressionStream("deflate-raw")` + `DOMParser`, chặn ZIP64/mã hóa/`<!DOCTYPE`, trần `256` mục / `16 MiB` giải nén cho `.docx` & `.xlsx`).
- **Luồng Tin Nhắn, Nhánh Sửa Câu Hỏi & `"✨ Hỏi Lavie AI"` (`LavieMessageAttachments.tsx`, `ChatMessageMoreMenu.tsx`, `lavieQuoteHandoff.ts`)**:
  - Hiển thị lưới ảnh qua download-capability (chỉ tạo `blob:` cho PNG/JPEG/WEBP, Lightbox `Dialog` đóng bằng `Escape` hoàn trả focus), thẻ tệp tải xuống an toàn (`application/octet-stream`) và khay sửa câu hỏi có tệp (khóa nút gỡ tệp cuối cùng kèm giải thích rõ vì `attachment_ids` rỗng mang nghĩa kế thừa); giữ nguyên chữ, tệp `ready` và trích dẫn khi gặp `429`/`503`/`409`/`404`/lỗi mạng.
  - Đưa mục `"✨ Hỏi Lavie AI"` lên đầu menu `"…"` của các tin nhắn văn bản/khối mã đang `active` khi `lavie_ai` bật; bàn giao đoạn trích qua `Map` trong bộ nhớ kèm nonce xóa ngay khỏi `history.state` (`0` byte trong `localStorage` hay `sessionStorage`), xử lý êm `409 message_unavailable` với nút `"Bỏ trích dẫn"`.
- **Kiểm chứng Reviewer kỹ thuật**: `@tutorhub/web` **`2058/2058`** (`180` file — tăng `66` test mới), `security:bundle` **PASS** (`entryRawBytes = 732,296 <= 786,432`, mở Lavie thêm **`40,747 B` gzip** `<= 92,160 B`, `0 B` `pdfjs`/OOXML/`katex` tĩnh trong `LavieWorkspace`), `security:test` **`104/104`** và Chromium Playwright `lavie-01 + lavie-02` **`13/13` PASS** (`0` lỗi Axe serious/critical).

### Checkpoint `LAVIE-02A` (Lát 2A — Backend, Migration `000067` & Contract) Tệp Đính Kèm / Ảnh Đề Bài Vision (`lavie_attachments`), Kiểm Tra EXIF/PDF, `<untrusted_content>` Policy v2 & Trích Dẫn `"✨ Hỏi Lavie AI"` (`DONE`) — 2026-12-02

Nhóm Backend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-02a-83404d8/RESEARCH.md`, xác minh tương thích ngược `100%` với `apps/web` và `e2e/lavie-01.spec.ts` mà không cần sửa `apps/web/**`) và triển khai trọn bộ `LAVIE-02A` trên 35 file theo [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`FR-LAVIE-05`, `FR-LAVIE-09`); Trưởng nhóm kỹ thuật kiểm toán bộ xác minh nhị phân EXIF/PDF/RIFF, khung cách ly `<untrusted_content>`, xác thực quyền trích dẫn tin nhắn và 5 hàm SDK mới, chạy lại các cổng kiểm chứng (`format:check`, `api:check`, `lint`, `typecheck`, `@tutorhub/api-client` `223/223`, `go vet`/`go test -count=1`) và commit cục bộ trên `main` chờ `LAVIE-02B`:

- **Migration `000067_lavie_attachments_and_quotes` & Exact Runtime ACL (`000067_*.sql`, `docs/DATABASE.md`)**:
  - Tạo bảng `tutorhub.lavie_attachments` (khóa ngoại theo `(tenant_id, owner_user_id)`, hỗ trợ cây con `pdf_page_image` trỏ `parent_attachment_id`, `PDF <= 25 MiB` / `<= 50` trang, các loại khác `<= 10 MiB`, `extracted_text <= 200 KiB`, `storage_backend IN ('b2', 'inline_dev')`, giữ `storage_version_id` bất biến và hạn lưu `30` ngày), mở rộng `lavie_messages` (`quoted_conversation_id`, `quoted_message_id`, `quoted_kind`, `quoted_excerpt <= 16 KiB`, `images_in`) cùng `lavie_usage_daily.images_in`.
  - Cập nhật `tutorhub.purge_lavie_expired(integer)` dọn cả hàng `lavie_attachments` hết hạn/bỏ dở và mở rộng khối ACL theo cột trong `docs/DATABASE.md` (`0` quyền `DELETE`/`TRUNCATE` trên cả 5 bảng Lavie); `.down.sql` fail-closed trả `SQLSTATE 23001`.
- **Upload Intent B2 + `inline_dev` Non-Prod, Xác Minh EXIF/PDF & 5 Hàm SDK (`attachment_verify.go`, `lavie_attachments.go`, `packages/api-client`)**:
  - Cung cấp `createLavieAttachmentIntent`, `uploadLavieAttachmentBytes` (tự bỏ `Cookie`/`X-CSRF-Token`/`Authorization` khi PUT thẳng lên B2 và tự đính kèm CSRF khi chạy `inline_dev` ở dev/test), `finalizeLavieAttachment`, `issueLavieAttachmentDownload` (TTL `2` phút, chốt đúng `storage_version_id`) và `getLavieAttachmentContent`.
  - Tại `finalize`, server kiểm tra kích thước, `SHA-256`, cấu trúc chunk PNG (`eXIf`/XMP + CRC32), các segment JPEG xuyên qua dữ liệu entropy scan (`0xFF00`/restart markers chặn EXIF/XMP ẩn), RIFF WebP (`EXIF`/`XMP `/`VP8X`) và PDF (từ chối mã hóa hoặc `/JavaScript`/`/JS`/`/Launch`/`/RichMedia`/`/XFA` kể cả trong `ObjStm` nén Flate có ngân sách giải nén `16 MiB`).
- **Vision `Responses API`, Moderation Đa Phương Thức, `<untrusted_content>` Policy v2 & `"✨ Hỏi Lavie AI"` (`run_sources.go`, `policy.go`, `provider_openai.go`)**:
  - Xác thực `quote` trực tiếp qua `conversationService.GetMessageContext` (`404` nếu không có quyền đọc hoặc đã ẩn `message_user_marks`, `409 message_unavailable` nếu đã thu hồi/bị gỡ), lọc sạch PII + tên tác giả và lưu snapshot bất biến; khi `edit` câu hỏi tự clone metadata tệp (remap cả `parent_attachment_id` cho trang PDF scan) để nhánh cũ vẫn giữ nguyên tệp gốc.
  - Đưa toàn bộ tên tệp gốc vào `scrubber`, xóa chữ ký URL lưu trữ B2/S3, trung hòa thẻ đóng/mở `</?untrusted_content` giả mạo trước khi đóng khung `<untrusted_content>` (Policy `v2`), dự trù `1,500` token/ảnh (tối đa `8` ảnh/lượt trong trần `24,000` token) và stream base64 từ bytes đã xác minh sang cả OpenAI `Responses API` lẫn `omni-moderation-latest`.
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/api-client` **`223/223`** trên `28` file, `@tutorhub/web` **`1992/1992`** nguyên vẹn), PostgreSQL `17.10` `-tags=integration` **`59/59` PASS** (`0` skip, gồm vòng `67 -> 66 -> 67`, exact ACL 5 bảng, IDOR, EXIF/PDF/UTF-8, quote và Vision).

### Checkpoint `LAVIE-01B` (Lát 1B — Web UI, Streaming Renderer, Bundle Guard & E2E, Hoàn Tất Mã Nguồn `LAVIE-01`) Không Gian `✨ Lavie AI` Trong `/app/messages` (`DONE`) — 2026-12-02

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-01b-867d0f3/RESEARCH.md`) và triển khai trọn bộ `LAVIE-01B` trên 38 file theo [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`) & [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`v2`); Trưởng nhóm kỹ thuật duyệt 2 điểm căn chỉnh kỹ thuật chính xác (`edit` gửi ID tin người dùng gốc & `regenerate` gửi ID câu trả lời gốc khớp `runs_store.go`; viết `closeOpenMarkdown()` clean-room zero-dependency thay `remend` Apache-2.0 để giữ chỉ `marked@16.4.2` + `katex@0.16.47` MIT sẵn có trong lockfile), kiểm tra trực quan toàn bộ 8 ảnh bằng chứng UI desktop/mobile, chạy lại toàn bộ cổng kiểm chứng (`format:check`, `lint`, `typecheck`, Vitest, `build`, `security:bundle`, `security:test` `101/101`, `storybook:build`, `security:actions` và Chromium Playwright `e2e/lavie-01.spec.ts` `8/8` PASS) và commit nguyên tử trên `main` cục bộ chờ nâng cấp Neon `000066` trước khi push:

- **Lối vào ghim `✨ Lavie AI`, Cổng Fail-Closed & Tách Chunk Tải Lười (`LavieEntry.tsx`, `LavieWorkspace.tsx`, `ConversationsPage.tsx`, `routes.tsx`)**:
  - Ghim dòng `✨ Lavie AI` trên đỉnh cột danh sách `/app/messages` chỉ khi `capabilities.data?.features.lavie_ai?.enabled === true` (không chấm unread); truy cập thẳng `/app/messages/lavie[/:threadId]` hiện skeleton sau `150ms` khi đang tải, `ErrorState` + `Thử lại` khi lỗi và `ForbiddenState` khi tắt, chỉ gọi tải chunk `LavieWorkspace` qua `lazyPage` sau khi cổng mở.
  - Bố cục đồng nhất một phần tử `ConversationsPage` giúp chuyển `/app/messages/lavie` ↔ `/app/messages/lavie/:threadId` ở lượt gửi đầu không unmount khung chat; cột lịch sử hội thoại thu gọn bằng `SidebarToggleIcon` (nhóm `Đã ghim` / `Hôm nay` / `7 ngày trước` / `Cũ hơn`, tìm theo tiêu đề, ghim `If-Match`, đổi tên inline, hộp thoại xác nhận xóa `hideLavieThread`) và chuyển thành `Drawer` khóa focus trên mobile `<= 768px` (hoàn trả focus về nút mở khi nhấn `Escape`).
- **Màn Hình Chào, `LavieComposer` An Toàn IME Tiếng Việt & Store Streaming `rAF` (`LavieWelcome.tsx`, `LavieComposer.tsx`, `lavieRunStore.ts`, `lavieRunController.ts`)**:
  - Lời chào theo buổi + tên hiển thị chỉ render ở client, 4 chip gợi ý theo vai trò (`student` vs `teacher`/`org_admin`), bộ chọn chế độ `🎓 Gia sư` / `⚡ Giải chi tiết` / `🧠 Suy luận sâu` (tự mặc định `tutor` cho học sinh, khóa `solve` khi `lavie_student_full_solutions` tắt, hiện số lượt `deep` còn lại từ `getLavieUsage`), an toàn bộ gõ Telex/VNI (`isComposing || keyCode === 229`) và lưu nháp `sessionStorage` theo `(actor, tenant, threadKey)` (`0` PII trong `localStorage`).
  - Store ngoài React (`useSyncExternalStore`) gom sự kiện theo `requestAnimationFrame`, giữ trạng thái `reconciled` chống nháy màn hình chào khi stream hoàn tất trước lúc đổi URL, giữ nguyên `idempotency_key` khi thử lại, nút `Dừng` / `Escape` gọi đồng thời `abort()` + `cancelLavieRun`, gặp `429` đếm ngược `Retry-After` mà vẫn giữ nguyên chữ đã gõ, và tự hủy/xóa phiên nếu đổi workspace hoặc người dùng.
- **Renderer `LavieMarkdown` + `LavieMath` Zero-XSS & Ngân Sách Bundle (`LavieMarkdown.tsx`, `lavieMarkdownSyntax.ts`, `LavieMath.tsx`, `check-lavie-bundle.mjs`)**:
  - Chuyển `marked` tokens + `closeOpenMarkdown()` thẳng sang cây React (`0` `dangerouslySetInnerHTML`), tách prefix khối ổn định bằng `React.memo` và chỉ lex lại 2 khối cuối khi stream; chặn `javascript:`/`data:`/`file:`, biến mọi ảnh Markdown ngoài thành liên kết văn bản an toàn, tái dùng `ChatCodeBlock` và tải lười `katex` + font cùng origin (`trust: false`, `maxExpand: 500`, `maxSize: 40`, không bắt nhầm giá tiền `$5` hoặc vượt qua backtick).
  - Bổ sung `check-lavie-bundle.mjs` vào `pnpm security:bundle` và cấm các biến bí mật `LAVIE_*` trong client dist: `entryRawBytes = 732,206 <= 786,432` (`0` mã Lavie/`marked`/`katex`), phần tải thêm khi mở Lavie chỉ **`29,853 B` gzip** (`<= 92,160 B`), riêng `LavieWorkspace` `17.78 KB` gzip và `KaTeX` tách chunk lười `76,819 B` gzip.
- **Kiểm chứng Reviewer kỹ thuật**: `@tutorhub/web` **`1992/1992`** (`172` file — tăng `80` test mới), `@tutorhub/api-client` **`208/208`**, `security:test` **`101/101`**, `security:bundle`, `storybook:build`, `security:actions` và Chromium Playwright `e2e/lavie-01.spec.ts` **`8/8` PASS** (`0` lỗi Axe serious/critical, `0` long task `> 50ms`, `0` nội dung chat trong `localStorage`).

### Checkpoint `LAVIE-01A` (Lát 1A — Backend & Contract) Migration `000066_lavie_core`, 9 Endpoint `lavie.v1`, SSE `http.ResponseController`, Provider `fake`/`openai` & Cây Hội Thoại Phân Nhánh (`DONE`) — 2026-12-02

Nhóm Backend hoàn thành nghiên cứu Phase 0 (`.tmp/lavie-01a-b95f234/RESEARCH.md`, phát hiện sớm 8 điểm gãy biên dịch `TenantCapabilities` ở Web và rủi ro snapshot quản trị cũ ghi đè cấu hình Lavie) và triển khai trọn bộ `LAVIE-01A` trên 52 file theo [ADR-0049](adr/0049-lavie-ai-assistant-architecture.md) (`Accepted`); Trưởng nhóm kỹ thuật rà soát toàn bộ mã nguồn/bảo mật (SSRF dialer, PII scrubber, HMAC `safety_identifier`, exact column-level ACL, `X-Active-Tenant-ID` + CSRF + `If-Match`), chạy lại các cổng kiểm chứng (`format:check`, `api:check`, `security:bundle`, `@tutorhub/api-client` `208/208`, `@tutorhub/web` `typecheck`/`lint`/`10` ca quản trị & nháp, `go vet`/`go test -count=1`) và commit cục bộ trên `main` chờ `LAVIE-01B` để nâng cấp Neon `000066` + push/phát hành đồng thời:

- **Migration `000066_lavie_core`, Exact Column-Level Runtime ACL & CLI Bảo Trì (`000066_lavie_core.up.sql`, `docs/DATABASE.md`, `cmd/auth-maintenance`)**:
  - Tạo 4 bảng `tutorhub.lavie_threads`, `tutorhub.lavie_messages`, `tutorhub.lavie_usage_daily`, `tutorhub.lavie_safety_events` kèm khóa ngoại theo `(tenant_id, owner_user_id)`, chỉ mục danh sách/cây nhánh/retention/idempotency và mở rộng CHECK catalog cho 2 feature (`lavie_ai` mặc định tắt, `lavie_student_full_solutions` mặc định bật) cùng 3 quota (`lavie_runs_per_member_per_day = 50`, `lavie_deep_runs_per_member_per_day = 5`, `lavie_tokens_per_tenant_per_month = 5,000,000`); bản `.down.sql` fail-closed trả `SQLSTATE 23001` (`restrict_violation`) khi có dữ liệu.
  - Chuẩn hóa runbook ACL theo cột trong `docs/DATABASE.md` (`0` quyền `DELETE`/`TRUNCATE`, `lavie_safety_events` chỉ cho runtime `INSERT`) và hàm `tutorhub.purge_lavie_expired(integer)` `SECURITY DEFINER` chạy qua login bảo trì riêng (`auth-maintenance lavie`).
- **SSE Runtime Không Bị Cắt Ở 30s & 9 Endpoint `lavie.v1` (`httpapi/sse.go`, `httpapi/lavie.go`, `openapi/tutorhub.yaml`, `packages/api-client`)**:
  - `newSSEWriter` đi xuyên qua `statusRecorder.Unwrap()` bằng `http.NewResponseController(w)`, gia hạn `SetWriteDeadline` cuộn `30s` trên mỗi frame/heartbeat `: ka\n\n` (`15s`), trần tổng `5` phút (`8` phút cho `deep`), trả Problem Details trước khi mở stream và phát `run.error` nếu lỗi giữa luồng; middleware tự che đường dẫn tài nguyên Lavie trong telemetry.
  - Cung cấp đủ 9 endpoint dưới `/api/v1/tenants/{tenant_id}/lavie/*` (`threads` list/detail/patch `If-Match`/hide, `branch`, `runs` SSE, `cancel`, `feedback`, `usage`) bắt buộc phiên BFF, `X-Active-Tenant-ID` khớp tuyệt đối (`404` khi lệch chống dò cross-tenant), CSRF và kiểm owner ở server; `@tutorhub/api-client` xuất `readLavieStream` chịu được chunk cắt giữa ký tự UTF-8/CRLF/heartbeat cùng trọn bộ hàm gọi kiểu hóa.
  - Cập nhật đồng bộ 6 file tương thích `apps/web` (`featureControlCatalog.ts`, `TenantFeatureControlsPanel.tsx`, `i18n.tsx`, `tenantCapabilities.ts`, `clientDrafts.test.ts`), đồng thời chặn `PUT` cấu hình quản trị từ client cũ thiếu khóa Lavie (`400` trước khi ghi DB).
- **Run Service, Provider `fake`/`openai` Chống SSRF, Kiểm Duyệt & Quyết Toán Chi Phí (`internal/modules/lavie/*`)**:
  - Thực thi giữ chỗ quota + ngân sách toàn hệ thống (`LAVIE_GLOBAL_MONTHLY_BUDGET_USD`) trong transaction trước khi gọi provider và quyết toán đúng một lần theo usage thực tế (gồm cả lượt sinh tiêu đề `fast`); giữ phần văn bản đã phát ở trạng thái `interrupted` khi hủy hoặc rớt kết nối (`checkpoint` `3s`).
  - Adapter `openai` gọi `Responses API` qua `publicClient()` chống SSRF/DNS-rebinding (chặn mọi dải IP nội bộ/loopback/CGNAT/link-local ngay trong `DialContext` mà vẫn giữ TLS SNI, tắt redirect), `store: false` trên host chính thức, `safety_identifier` băm HMAC-SHA256, lược sạch PII/hồ sơ khỏi ngữ cảnh gửi đi và kiểm duyệt hai chiều (cả đầu vào lẫn từng nhóm delta văn bản/reasoning summary); chỉ cho phép `LAVIE_OPENAI_BASE_URL` tùy chỉnh khi `APP_ENV != "production"` kèm `LAVIE_OPENAI_CUSTOM_BASE_URL_OWNER_TEST_ONLY=true`.
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/api-client` **`208/208`** trên `28` file, `@tutorhub/web` **`1912/1912`** trên `166` file, `security:bundle` PASS), PostgreSQL `17.12` `-tags=integration` **`81/81` PASS** (`0` skip, gồm vòng `66 -> 65 -> 66`, exact runtime ACL, `TestLavieHTTPPostgres` và bài kiểm đồng thời `6` run với trần `2`).

### Checkpoint `LAVIE-00` Nghiên Cứu Thực Chứng, Probe Kỹ Thuật SSE/Bundle & Lập Kế Hoạch Triển Khai Toàn Diện `Lavie AI Studio` (`ADR-0049 Proposed`) (`DONE`) — 2026-12-02

Nhóm Frontend hoàn thành nghiên cứu mở toàn diện, chạy thực nghiệm đo kích thước gzip của `16` thư viện ứng viên và dựng harness kiểm thử luồng SSE qua `functions/api/[[path]].ts` + Go server; Trưởng nhóm kỹ thuật rà soát đối chiếu đầy đủ 3 tài liệu [LAVIE_00_RESEARCH_AND_IMPLEMENTATION_PLAN.md](LAVIE_00_RESEARCH_AND_IMPLEMENTATION_PLAN.md), [0049-lavie-ai-assistant-architecture.md](adr/0049-lavie-ai-assistant-architecture.md) (`Proposed`) và [LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md](LAVIE_AI_PRODUCT_TECHNICAL_SPEC.md) (`v2`), kiểm tra định dạng Prettier và lưu vết lên `origin/main`:

- **Phát hiện kỹ thuật quan trọng từ thực nghiệm (`sse-probe` & `bundle-sizes.json`)**:
  - Phát hiện sớm `WriteTimeout = 30s` của Go `http.Server` và `statusRecorder` (không cài `http.Flusher`) làm đứt mọi stream > 30s hoặc trả `502` qua Pages Function; chứng minh thực nghiệm sửa dứt điểm bằng `http.NewResponseController(w)` kết hợp gia hạn `SetWriteDeadline` theo từng sự kiện và heartbeat `15s` (proxy không gom bộ đệm, hủy từ client truyền thẳng về Go).
  - Đo thực tế bundle: chọn `marked` + `remend` + React renderer tự viết (`~26 KB` gzip, không `innerHTML`, chặn ảnh Markdown remote chống rò dữ liệu, `entry +0 B`) thay cho `streamdown` (`170–250 KB` + Tailwind); giữ `mermaid` (`~930 KB` gzip) chỉ tải bên trong sandbox origin riêng (`ADR-0043`); dùng thẻ thô `<lavie-artifact>` inline thay vì bọc code trong JSON tool-call để bảo toàn chất lượng sinh code.
- **Đánh giá Nhà cung cấp, An toàn Vị thành niên & Pháp lý (`2026-12-02`)**:
  - Đề xuất **OpenAI API chính thức** (`Responses API`, `store:false`, `safety_identifier` HMAC, xin ZDR) làm chính và **Anthropic** làm dự phòng; loại `Gemini Developer API` khỏi luồng có học sinh (do điều khoản cấm dịch vụ có người dưới 18 tuổi truy cập) và khuyến nghị không dùng gateway bán lại token gói ChatGPT Pro; cập nhật khung tuân thủ theo **Luật Bảo vệ dữ liệu cá nhân `91/2025/QH15`** và **Luật AI `134/2025/QH15`**.
- **Lộ trình 7 Lát cắt + `LAVIE-EVAL-01`**: Chia rõ `LAVIE-01` (Chat lõi streaming, phân nhánh `‹ n/m ›`, Gia sư Socratic mặc định cho học sinh, migration `000066` — đã chi tiết tới mức giao việc ngay) → `LAVIE-02` (Ảnh đề bài & Tệp) → `LAVIE-03` (Artifacts, chạy mã & Xuất file) → `LAVIE-04` (Lavie gắn Lớp học, trích dẫn trang PDF & khóa thi) → `LAVIE-05` (Giọng nói WebRTC trực tiếp) → `LAVIE-06` (Phân tích dữ liệu & Tạo ảnh) → `LAVIE-07` (Bộ nhớ, Skills & Sổ lỗi sai), chờ chủ dự án chốt §13 để mở `LAVIE-01A`.

### Checkpoint `NAV-SIDEBAR-SAAS-02` Thiết Kế Lại `WorkspaceSwitcher` Phong Cách SaaS Trắng Hiện Đại (`TutorHub` Chính — Tên Workspace Phụ) & Đồng Bộ Toàn Bộ Icon Thu Gọn Thanh Bên (`DONE`) — 2026-12-01

Nhóm Frontend hoàn thành nghiên cứu Phase 0 đối chiếu trực tiếp 4 ảnh tham chiếu (`.tmp/nav-sidebar-saas-02-5648e75/RESEARCH.md`) và triển khai trọn bộ `NAV-SIDEBAR-SAAS-02`; Trưởng nhóm kỹ thuật tiếp nhận bàn giao, rà soát toàn bộ diff, kiểm chứng không còn sót bất kỳ `PanelLeft*`/`PanelRight*` cũ nào trong repo, chạy toàn bộ cổng kiểm chứng (`format:check`, `typecheck`, `lint`, `1911/1911` unit test, `build`, 3 cổng bundle, Playwright E2E + visual baselines), commit nguyên tử, push lên `origin/main` và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **Phân Cấp Tiêu Đề Mới & Popover Chọn Workspace Phong Cách SaaS Trắng Hiện Đại (`AppSidebar.tsx`, `styles.css`, `i18n.tsx`)**:
  - Đảo phân cấp trên `.workspace-select.app-switcher`: `TutorHub` (`t("brand.product")`) là tiêu đề chính in đậm ở dòng trên, tên workspace đang hoạt động (`activeTenant.name`) là tiêu đề phụ chữ xám gọn `ellipsis` ở dòng dưới trên cả 3 trạng thái (`>= 2` workspace, `1` workspace tĩnh và `0` workspace chọn mới); giữ nguyên `.workspace-select` chứa tên workspace trong DOM và `0` PII trong `localStorage`.
  - Xóa bỏ hoàn toàn `<select>` mặc định của hệ điều hành, thay bằng `Menu` / `MenuRadioGroup` (`@tutorhub/ui`) render qua Portal ra ngoài `.app-sidebar` (mở xuống dưới ở thanh bên đầy đủ và tự mở sang phải kèm `Tooltip` không xung đột Radix `Slot` qua `SidebarCollapsedContext` khi thanh bên thu gọn thành icon rail): thẻ trắng nổi bo góc `12px`, bóng đổ phân lớp mềm, mỗi dòng gồm badge monogram chữ cái đầu an toàn Unicode (`26x26px`, bo `7px`), tên workspace và dấu tích `<Check />` bên phải cho workspace đang chọn; theo dõi `data-input="pointer" | "keyboard"` để rê chuột chỉ hiện nền xám dịu `#f3f5f8` trong khi điều hướng bàn phím có thêm viền `2px solid var(--color-accent)` đạt chuẩn AA.
- **Icon Thu Gọn Thanh Bên Đồng Bộ Trên Toàn Bộ Ứng Dụng (`SidebarToggleIcon.tsx`, `AppSidebar.tsx`, `DocumentViewer.tsx`, `ClassroomMediaShell.tsx`)**:
  - Tạo `SidebarToggleIcon` đo chuẩn tỷ lệ hình học (`rect 18x13 rx=3` nằm ngang trên lưới `24x24` + thanh dọc ngắn tách rời `M7.5 9v6` cho `side="left"` và `M16.5 9v6` cho `side="right"`, không vạch chia chạm mép, không mũi tên) và tự động đảo hướng trái/phải đúng chiều đóng/mở tại nút thu gọn thanh bên chính `.app-sidebar__collapse` (`collapsed ? "right" : "left"`), mục ẩn/hiện cột trang thu nhỏ PDF trong `DocumentViewer` (`showThumbs ? "left" : "right"`) và nút ẩn/hiện thanh bên phải sân khấu phòng học trong `ClassroomMediaShell` (`stageFocusActive ? "left" : "right"`).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm format:check`, `typecheck`, `lint`, `@tutorhub/web` **`1911/1911`** (`166` file — tăng `7` test mới), cả 3 cổng bundle **PASS** (`entryRawBytes = 729,730 <= 786,432`, `yjsCopies = 1`, `issues: []`) và Playwright `calendar-route.spec.ts` (kèm cập nhật 2 ảnh baseline `desktop-week` / `tablet-month` ở vùng thanh bên) **PASS**.

### Checkpoint `LOADING-UX-01` Kiến Trúc Hiệu Ứng Tải Trang 3 Lớp (`Boot Splash` Từ Byte HTML Đầu Tiên, `PageSkeleton` Giữ Nguyên Sidebar Trong `AppShell` & `RouteProgressBar` Theo Dõi `lazyPage`) (`DONE`) — 2026-11-30

Nhóm Frontend thiết kế và triển khai kiến trúc tải trang 3 lớp trong `apps/web` khắc phục triệt để lỗi biến mất sidebar khi tải lại `/app/calendar` và hiện tượng đứng hình khi điều hướng sang route chưa tải chunk JS; Trưởng nhóm kỹ thuật kiểm tra tương thích CSP (`0` inline script, `style-src 'self' 'unsafe-inline'` hợp lệ trên `/availability/*`), ngữ nghĩa landmark HTML5 (xóa hẳn lỗi `<main>` lồng trong `<main>`), trợ năng `prefers-reduced-motion`, chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, Playwright E2E), commit nguyên tử, push lên `origin/main` và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **Lớp 1 — Splash tĩnh ngay từ byte HTML đầu tiên (`index.html`, `bootSplash.ts`, `RouteStates.tsx`, `tutorhub-logo-128.png`)**:
  - Vẽ ngay `.th-boot` trong `index.html` (logo `tutorhub-logo-128.png` nét 2x + thanh chạy mảnh, có `<noscript>` ẩn an toàn) khớp kích thước/nhịp độ tuyệt đối với `LoadingScreen` để bàn giao sang React không bị giật hay khởi động lại animation, sau đó mờ dần `240ms` khi app đã dựng giao diện thật; nếu kết nối quá `8s` tự gỡ splash và hiển thị thông báo kết nối chậm kèm nút `Thử lại`.
- **Lớp 2 — Giữ vững `AppShell` & Sidebar kèm `PageSkeleton` (`AppShell.tsx`, `PageSkeleton.tsx`, `routes.tsx`)**:
  - Bọc `<Outlet />` bên trong `AppShell` bằng `<Suspense fallback={<PageSkeleton />}>` (chờ `150ms` mới hiện để không nháy ở kết nối nhanh) và chuyển cả `NotificationFeatureRoute` lẫn `AvailabilityPollFeatureRoute` sang `PageSkeleton` — khi tải lại `/app/calendar` hay `/app/messages`, thanh bên sidebar luôn đứng vững và không còn `<main>` lồng trong `<main>`.
- **Lớp 3 — Thanh tiến trình chuyển trang `RouteProgressBar` & `lazyPage` (`lazyPage.ts`, `RouteProgressBar.tsx`)**:
  - `lazyPage()` đếm số chunk `React.lazy` đang tải trong `startTransition` (nơi `useNavigation()` vẫn `idle`), kết hợp cùng `RouteProgressBar` (`role="progressbar"`, trễ `150ms`, chạy nhanh rồi chậm dần tới `92%`, hoàn tất `100%` và mờ đi trong `450ms`, tôn trọng `prefers-reduced-motion`).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/web` **`1904/1904`** trên `166` file — tăng `10` test mới, `@tutorhub/ui` **`8/8`**, Go `41` package PASS), cả 2 cổng bundle **PASS** (`yjsCopies = 1`, `issues: []`) và Playwright E2E **PASS**.
- **Khắc phục shard KV treo trên Cloudflare Pages (`apps/web/vite.config.ts`, deploy `5605d1d0`)**: Ngay sau bản phát hành `8ebe5641`, duy nhất khóa `/assets/index-C4DpF7zO.js` trên KV của Cloudflare Pages bị treo `0` byte khiến `#th-boot` quay chờ React; bổ sung hook `tutorhub-cf-asset-revision` (`generateBundle` sau minify + `entryFileNames`) buộc Wrangler tính lại BLAKE3 và đẩy khóa entry mới (`assets/index-D1NY2MYor2.js`), xác minh đủ `16/16` tài nguyên khởi động trả `200 OK` trên `https://tutorhub.vn`.

### Checkpoint `MSG-TEAMS-CODE-ZALO-MENU-01` (`ADR-0042` Amendment) Code Block Chuẩn Microsoft Teams Trong Trình Soạn & Bong Bóng Tin Nhắn + Menu Nút `"…"` Chuẩn Zalo Trên Danh Sách Hội Thoại (`DONE`) — 2026-11-30

Nhóm Frontend hoàn thành nghiên cứu Phase 0 đối chiếu trực tiếp 4 ảnh chụp Microsoft Teams & Zalo và triển khai `MSG-TEAMS-CODE-ZALO-MENU-01` theo [ADR-0042](adr/0042-classroom-chat-rich-ux-attachments-and-moderation.md) (`0` thay đổi DB/OpenAPI); Trưởng nhóm kỹ thuật kiểm tra bảo mật XSS (`0` `dangerouslySetInnerHTML`), ranh giới lưu trữ cục bộ zero-PII và ngân sách bundle (`entryRawBytes = 724,723 <= 786,432`), chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, `27/27` Playwright E2E), commit nguyên tử, push lên `origin/main` và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **Code Block Chuẩn Microsoft Teams (`ChatRichComposer.tsx`, `chatCodeEditor.ts`, `chatCodeLanguages.ts`, `ChatCodeBlock.tsx`, `chatMarkup.ts`)**:
  - Nút `Khối mã` (`SquareCode`, phím tắt `Ctrl/⌘+Shift+B`) trên thanh định dạng tạo thẻ Code Block nhúng (`contenteditable="false"` bọc `<textarea>` monospace giữ chuẩn 100% khoảng trắng/tab/dòng trống và `Enter` luôn xuống dòng kể cả ở phòng học trực tuyến): thanh tiêu đề chọn `Plain Text` + 25 ngôn ngữ phổ biến kèm menu `…` (`Chuyển thành văn bản thường`, `Xóa khung mã`), cột số dòng `1..N` tự cập nhật, thoát mượt bằng `Escape` / `Enter` ở dòng trống cuối / phím mũi tên, và tự tăng độ dài hàng rào ` ``` ` khi trong mã có backtick.
  - Bong bóng tin nhắn `/app/messages` hiển thị thẻ `ChatCodeBlock` (nhãn ngôn ngữ, nút `Sao chép` → `Đã sao chép`, cột số dòng, vùng cuộn ngang hỗ trợ bàn phím `tabIndex={0}` và tô màu cú pháp tải lười qua `import()` từ `chatCodeHighlight.ts`, `0` byte parser trong entry bundle).
- **Menu Nút `"…"` Chuẩn Zalo Trên Danh Sách Hội Thoại (`Menu.tsx`, `conversationPreferences.ts`, `ConversationsPage.tsx`, `ConversationMessages.tsx`)**:
  - Bọc `DropdownMenu.Portal` cho `MenuSubContent` trong `@tutorhub/ui`; thay nút ghim cũ trên dòng hội thoại bằng nút `"…"` (`MoreHorizontal`) mở menu chuẩn Zalo: `Ghim hội thoại` / `Bỏ ghim hội thoại`, `Đánh dấu đã đọc` (`POST .../read` + `POST .../reactions/read` ngay từ danh sách, xóa lạc quan `0ms`) / `Đánh dấu chưa đọc` (tính vào tab `"Chưa đọc"`, tự xóa khi mở hội thoại), submenu `Tắt thông báo ▸` (`Trong 1 giờ`, `Trong 4 giờ`, `Cho đến 8:00 AM` giờ địa phương, `Cho đến khi được mở lại` — tự hết hạn đúng giờ, hiện `<BellOff />` và đổi badge chưa đọc sang màu xám) / `Mở lại thông báo`, và `Xóa cuộc trò chuyện` (hộp thoại xác nhận chữ đỏ, lưu mốc `{ deletedAt, lastSequence }` ẩn dòng cho tới khi có tin mới hoặc chủ động mở lại từ Tìm kiếm / Tạo mới, đồng thời ẩn các tin `sequence <= lastSequence` khi mở lại; tối đa `200` mục mỗi map, `0` nội dung tin nhắn/PII, tự xóa sạch khi đăng xuất).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/ui` **`8/8`**, `@tutorhub/web` **`1894/1894`** trên `162` file — tăng `35` test mới, Go `41` package PASS), cả 2 cổng bundle **PASS** (`entryRawBytes = 724,723`, `yjsCopies = 1`, `issues: []`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`27/27` PASS** (`0` lỗi Axe).

### Checkpoint `MSG-SYNC-05C` (Tinh Chỉnh Chuẩn UX Zalo Trên `ADR-0048` v2 §6) Click Tin Trả Lời Cuộn Mượt & Nháy Chuẩn Zalo + Dòng Phụ Báo Đủ 6 Cảm Xúc Tự Biến Mất Khi Đã Đọc (`DONE`) — 2026-11-30

Nhóm Frontend hoàn thành nghiên cứu Phase 0 đối chiếu trực tiếp Zalo PC / Zalo Web và triển khai `MSG-SYNC-05C` theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 §6 (`0` migration SQL mới); Trưởng nhóm kỹ thuật duyệt giữ đồng nhất bộ 6 glyph `ADR-0042` (`👍 ❤️ 🤣 😮 😭 😡`), chạy kiểm chứng tích hợp thực tế trên PostgreSQL 17 dùng một lần (`TestPostgresClassPinSettingsAndUnseenReactions` & `TestPostgresConversationAndMessageRuntimeExactACL`), chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, `23/23` Playwright E2E), commit nguyên tử, push lên `origin/main` và phát hành live lên Render Core API cùng Cloudflare Pages (`https://tutorhub.vn`):

- **Chiếu Đủ 6 Cảm Xúc & Người Thả Mới Nhất Từ Server (`postgres_reaction_reads_repository.go`, `openapi/tutorhub.yaml`)**:
  - Mở rộng `unseenReactionsQuery` lấy cảm xúc chưa xem mới nhất trong tối đa `99` tin được đếm theo thứ tự tất định (`last_tapped_at DESC`, tin mới hơn, `user_id`, `reaction_key`), chiếu thêm `unseen_reaction_key` (`like | love | haha | wow | sad | angry`) và `unseen_reaction_actor` (chỉ khi cả `memberships` và `users` đều `active` theo `ADR-0040`) lên `Conversation`, `MessagePage` và `ConversationChangesPage` có thay đổi (`0` migration mới, giữ nguyên `0` quyền `DELETE`).
- **Dòng Phụ Cảm Xúc Kiểu Zalo & Tự Động Biến Mất Khi Mở Đọc (`ChatUnseenReactionLine.tsx`, `ConversationsPage.tsx`, `ConversationMessages.tsx`)**:
  - Cột danh sách hội thoại bỏ hẳn icon `<Heart />` cứng, thay bằng dòng thứ 3 chuẩn Zalo ngay dưới preview tin nhắn cuối (`<emoji Noto Color của cảm xúc mới nhất> <Tên người thả>`, ví dụ `🤣 Nguyễn Minh Anh`, một dòng cắt `…`, không in đậm tiêu đề và không cộng vào `unread_count`).
  - Khi hội thoại đang mở và tab đang hiển thị (`document.visibilityState === "visible" && messages.isSuccess`), web tự động gọi `POST .../reactions/read` đúng một lần cho mỗi đợt cảm xúc mới (lưu chữ ký `unseenAckKey` để lỗi mạng không bao giờ lặp vô hạn), xóa lạc quan `0ms` và hủy các truy vấn list/detail cũ đang bay; nút nổi trong khung chat chỉ xuất hiện làm đường thử lại thủ công nếu tự đánh dấu thất bại và hiển thị đúng emoji của cảm xúc đó.
- **Click Tin Trả Lời Cuộn Mượt Vào Giữa Khung & Nháy Sáng Khởi Động Lại (`chatJump.ts`, `ConversationQuote.ts`, `ConversationMessages.tsx`, `chatActions.css`)**:
  - `centeredScrollTop` cuộn trực tiếp `.conversation-messages__scroller` (không làm trôi khung ngoài của trang); hỗ trợ bấm vào hộp trích dẫn (chuột/chạm/bàn phím) lẫn click chuột trái đơn vào phần nền bong bóng trả lời (không cản trở bôi đen copy chữ, bấm link, tệp, poll hay cảm xúc), đồng thời dò khớp an toàn các tin trả lời lịch sử `> Tên: trích đoạn` gửi trước `MSG-SYNC-01` với tin `active` gần nhất phía trước trong trang đã tải (tin gốc đã thu hồi / bị gỡ / bị ẩn giữ nguyên chữ nghiêng không bấm được).
  - Hiệu ứng nháy sáng cả hàng + viền bong bóng hiển thị rõ trên cả văn bản, sticker, bình chọn, thẻ nhúng, tệp đính kèm và tự khởi động lại ngay mỗi lần bấm (`data-highlight-cycle` luân phiên keyframes, tôn trọng `prefers-reduced-motion`).
- **Kiểm chứng Reviewer kỹ thuật**: PostgreSQL 17 `-tags=integration` **PASS**, `pnpm verify` **PASS** (`@tutorhub/web` **`1859/1859`** trên `162` file, `@tutorhub/api-client` **`195/195`** trên `27` file, Go `41` package PASS), cả 2 cổng bundle **PASS** (`yjsCopies = 1`, `issues: []`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`23/23` PASS** (`0` lỗi Axe).

### Checkpoint `MSG-SYNC-05B` (Lát 5B / 5 — Web UI & E2E, Đóng Trọn 100% `ADR-0048` v2) Chuyển Tiếp Nhiều Tin Kèm Lời Nhắn, `"Tạo Lại Bình Chọn"`, Chỉ Báo Cảm Xúc `❤️` & Công Tắc Học Sinh Ghim Tin (`DONE`) — 2026-11-30

Nhóm Frontend hoàn thành trọn bộ giao diện Web và E2E cho `MSG-SYNC-05B` trên nền `MSG-SYNC-05A` theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 §6; Trưởng nhóm kỹ thuật duyệt các quyết định trợ năng (`aria-disabled` giữ focus bàn phím khi lưu công tắc và biểu tượng vector `Heart` đạt chuẩn AA sáng/tối), chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, `21/21` Playwright E2E), commit nguyên tử, push đồng thời `MSG-SYNC-05A + MSG-SYNC-05B` lên `origin/main` và phát hành live lên Render Core API cùng Cloudflare Pages (`https://tutorhub.vn`), chính thức hoàn tất **5/5 lát** của `ADR-0048` v2:

- **Chuyển Tiếp Nhiều Tin Nhắn (`1..20` Tin) & Lời Nhắn Kèm Theo (`chatForward.ts`, `ChatMultiSelectBar.tsx`, `ChatForwardDialog.tsx`)**:
  - `buildChatForwardSelection` sắp xếp các tin chọn theo `sequence ASC` (từ cũ đến mới đúng mạch câu chuyện), tách riêng `skippedCount` cho bình chọn / lớp tức thì / thẻ hết hiệu lực và chặn vượt trần `20` tin; `ChatMultiSelectBar` bổ sung nút `Chuyển tiếp` ngay sau `Sao chép`.
  - `ChatForwardDialog` hiển thị xem trước 3 dòng đầu + `"+N tin nhắn khác"` kèm ghi chú số tin bỏ qua, thêm ô `Lời nhắn kèm theo` (`<= 500` ký tự), và giữ danh sách bước gửi riêng cho từng hội thoại đích để khi bấm `Thử lại` tự động bỏ qua các bước đã gửi thành công và gửi lại bước lỗi với đúng `clientMessageID` + `staged` map cũ (chống trùng 100%); đóng hộp thoại sau khi gửi thành công tự thoát chế độ chọn nhiều.
- **`"Tạo Lại Bình Chọn"` (`D6` Follow-up — `ChatPollDialog.tsx`, `ChatMessageMoreMenu.tsx`)**:
  - Mọi tin bình chọn đang `active` (cả bình chọn máy chủ đang mở/đã khóa lẫn bình chọn lịch sử `::: poll`) trong hội thoại có `can_create_polls == true` đều có mục `"Tạo lại bình chọn"` trong menu `"…"`, mở `ChatPollDialog` điền sẵn câu hỏi, các phương án và thiết lập `⚙️` (để tắt hạn chót & ghim để người tạo chọn mới).
- **Chỉ Báo Cảm Xúc Mới `❤️` (`D10` Follow-up) & Công Tắc Lớp `"Cho Phép Học Sinh Ghim Tin Nhắn"` (`D5` Follow-up)**:
  - `ConversationsPage` hiển thị huy hiệu `Heart` màu hồng cạnh số tin chưa đọc (tách class riêng không làm in đậm tiêu đề và không đổi thứ tự hội thoại); `ConversationMessages` hiển thị nút nổi `ChatUnseenReactionsButton` xếp chồng trên nút `↓` — bấm vào nhảy thẳng tới `unseen_reaction_message_id` và gọi `POST .../reactions/read` xóa chỉ báo lạc quan trên cả trang tin, `detail` và `lists` (mở hộp `"Biểu cảm"` trên tin của chính mình cũng tự ghi nhận đã xem).
  - `ChatBoardPanel` bổ sung công tắc `role="switch"` `"Cho phép học sinh ghim tin nhắn"` trong vùng `"Của lớp"` cho giáo viên/moderator (`can_manage_pin_settings == true`), gộp kết quả `{ ...previous, ...conversation }` vào cache (cập nhật đồng bộ cho cả `useUpdateRoomConversationSettings`).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` **PASS** (`@tutorhub/web` **`1841/1841`** trên `161` file — tăng `24` test mới, `@tutorhub/api-client` **`193/193`** trên `27` file, Go `41` package PASS), cả 2 cổng bundle **PASS** (`yjsCopies = 1`, `issues: []`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`21/21` PASS** (`0` lỗi Axe).

### Checkpoint `MSG-SYNC-05A` (Lát 5A / 5 — Backend & Contract) Migration `000065_class_pins_and_reaction_seen`, OpenAPI & Go Core API Cài Đặt Ghim Của Lớp + Chỉ Báo Cảm Xúc Chưa Xem Cho Tác Giả (`DONE`) — 2026-11-30

Nhóm Frontend hoàn thành trọn bộ `MSG-SYNC-05A` (Migration `000065`, OpenAPI, `@tutorhub/api-client` và Go Core API) theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 §6; Trưởng nhóm kỹ thuật chạy kiểm chứng tích hợp thực tế trên PostgreSQL 17 dùng một lần (`TestPostgresClassPinSettingsAndUnseenReactions`, `TestPostgresConversationAndMessageRuntimeExactACL` và chặn hạ cấp `23001`), chạy `pnpm verify` toàn repo, nâng cấp trước Neon PostgreSQL 17 lên `000065` (`64 false -> 65 false -> 65 false` kèm runtime ACL chính xác, hoàn toàn tương thích ngược với bản live `2f58d00`), và commit cục bộ trên `main` chờ `MSG-SYNC-05B` để push & phát hành đồng thời:

- **Migration `000065_class_pins_and_reaction_seen` & Exact Runtime ACL (`docs/DATABASE.md`, `postgres_repository_integration_test.go`)**:
  - Tạo 2 bảng `tutorhub.class_conversation_settings` (`UPDATE (allow_member_pins, updated_by_user_id, updated_at)`) và `tutorhub.conversation_reaction_reads` (`UPDATE (seen_at, updated_at)`, `CHECK (seen_at <= updated_at)`), kèm 2 partial index `messages_author_active_idx` và `message_reactions_tapped_idx` (`0` quyền `DELETE`, `0` `PUBLIC` grants, chặn hạ cấp bằng `restrict_violation`).
- **OpenAPI, `@tutorhub/api-client` (`193/193` trên `27` file) & Go Core API (`postgres_class_settings_repository.go`, `postgres_reaction_reads_repository.go`)**:
  - Cung cấp `PUT /api/v1/conversations/{id}/class-settings` (khóa theo thứ tự `P4-08`, chỉ moderator của lớp chưa `archived` được bật/tắt `allow_member_pins`, mở quyền `can_pin_messages` cho mọi thành viên đăng được tin trong lớp trên cả `SetMessagePin` lẫn `pin_on_create`) và `POST /api/v1/conversations/{id}/reactions/read` (chỉ cần quyền đọc nên dùng được cả ở lớp `archived`, tiến `seen_at` đơn điệu, giới hạn `120` lần/phút/actor).
  - Đếm gộp `unseen_reaction_count` (`0..99`) và `unseen_reaction_message_id` (bỏ qua cảm xúc tự thả và tin tác giả đã ẩn, không bao giờ tăng `unread_count`, `updated_at` hay `activity_seq`) trên `Conversation`, `MessagePage` và `ConversationChangesPage` có thay đổi.

### Checkpoint `MSG-SYNC-04` (Lát 4 / 4 Cốt Lõi — Hoàn Tất Đồng Bộ Máy Chủ `ADR-0048` v2) Dấu Cá Nhân Đa Thiết Bị `000064_message_user_marks` (`starred` & `hidden` _"Xóa chỉ ở phía tôi"_) & Xóa Sổ Hoàn Toàn `chatThreadActionsStore.ts` (`DONE`) — 2026-11-30

Nhóm Frontend triển khai trọn bộ Lát 4 `MSG-SYNC-04` theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 (`Accepted`); Trưởng nhóm kỹ thuật bổ sung hỗ trợ trực tiếp `state: "hidden"` trong `ConversationQuote.ts`, tinh chỉnh kiểm thử tích hợp `postgres_message_marks_integration_test.go` và chạy kiểm chứng thực tế trên PostgreSQL 17 dùng một lần (`TestPostgresMessageUserMarksLifecycle`, `TestPostgresConversationAndMessageRuntimeExactACL`, khóa `23001` khi hạ cấp và `pg_advisory_xact_lock`), chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, `19/19` Playwright E2E), nâng cấp Neon staging lên `000064` (`63 false -> 64 false -> 64 false`) kèm runtime ACL chính xác và phát hành live lên Render Core API cùng Cloudflare Pages (`https://tutorhub.vn`):

- **Migration `000064_message_user_marks` & Exact Runtime ACL (`docs/DATABASE.md`, `postgres_repository_integration_test.go`)**:
  - Tạo bảng `tutorhub.message_user_marks` (PK `(tenant_id, user_id, message_id)`, `starred`/`starred_at`, `hidden`/`hidden_at`, `CHECK (NOT (hidden AND starred))` đảm bảo ẩn tin luôn xóa đánh dấu sao, kèm 3 chỉ mục `sync_idx`, `starred_idx`, `hidden_idx`); bản `down` chặn hạ cấp bằng `restrict_violation` khi đã có dấu cá nhân.
  - Cấp đúng `GRANT SELECT, INSERT` và `GRANT UPDATE (starred, starred_at, hidden, hidden_at, updated_at)` cho runtime (`0` quyền `DELETE`, `0` table-level `UPDATE`, `0` `PUBLIC` grants).
- **Go Core API, OpenAPI & `@tutorhub/api-client` (`postgres_marks_repository.go`, `marks_cursor.go`, `marks_service.go`)**:
  - Cung cấp batch `PUT /api/v1/conversations/{id}/viewer-marks` (`1..100` ID, tuần tự hóa theo `(tenant, user, conversation)` qua `pg_advisory_xact_lock` trước `clock_timestamp()` để con trỏ luôn đơn điệu tuyệt đối, cho phép đánh dấu/ẩn ngay cả khi phòng tạm tắt chat, lớp `archived` hoặc phòng đã đóng; chặn đánh dấu tombstone `409 message_deleted`, cho phép ẩn tombstone; giới hạn `120` lần/60s/actor; **không bao giờ** tăng `activity_seq`, `change_seq`, `version`, `unread` hay ghi `audit`/`outbox`) và `GET /api/v1/conversations/{id}/viewer-marks?starred=true` (chiếu trực tiếp `PollEmbed` cho thẻ bình chọn đã đánh dấu).
  - Mở rộng `GET .../changes?marks_after=` trả `viewer_marks` + `marks_cursor` ngay cả khi watermark chung đứng yên (con trỏ `thmarksv1_` / `thstarsv1_` không chứa `user_id`); lọc triệt để tin người xem đã ẩn khỏi `ListMessages`, `GetMessageContext` (`404` nếu đích bị ẩn), `ListChanges`, `ListPins`, `ListPolls`, `applyLastMessages`, `unread_count` của luồng lẫn danh sách hội thoại, và chiếu `reply_to = { message_id, state: "hidden" }` (`0` ký tự lộ).
- **Web UI, Hòa Giải Đa Thiết Bị & Nghỉ Hưu Hoàn Toàn `chatThreadActionsStore.ts`**:
  - **Xóa hẳn** `chatThreadActionsStore.ts` và `chatThreadActionsStore.test.ts`; `session.tsx` tự quét sạch mọi key `tutorhub:chat-thread-state:*` cũ khi phiên chuyển sang `authenticated` cũng như khi đăng xuất (không bao giờ tự tải dữ liệu cục bộ cũ lên server).
  - `useUpdateConversationViewerMarks` & `useConversationChangesSync` cập nhật lạc quan `0ms` kèm bản chụp bộ nhớ cho nút **"Hoàn tác"** (khôi phục tin đúng vị trí `sequence` không cần tải lại luồng) và đồng bộ tức thì dấu từ thiết bị khác; `ChatBoardPanel` nâng vùng `"🔒 Của tôi"` lên `ChatBoardSource<ChatBoardStarEntry>` phân trang thật từ server (bỏ hẳn ghi chú `"Chỉ lưu trên thiết bị này"`).
- **Kiểm chứng Reviewer kỹ thuật**: PostgreSQL 17 `-tags=integration` **PASS** (`TestPostgresMessageUserMarksLifecycle`, `TestPostgresMessagePollsAndPinsLifecycle`, `TestPostgresConversationAndMessageRuntimeExactACL`), `pnpm verify` **PASS** (`@tutorhub/web` **`1817/1817`** trên `160` file, `@tutorhub/api-client` **`186/186`** trên `26` file, Go `41` package PASS), cả 2 cổng bundle **PASS** (`yjsCopies = 1`, `issues: []`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`19/19` PASS** (`0` lỗi Axe, `localStorage` sạch `[]`).

### Checkpoint `MSG-SYNC-03B` (Lát 3B / 5 — Web UI & E2E, Hoàn Tất Trọn Bộ `MSG-SYNC-03`) Bình Chọn Máy Chủ Chuẩn Zalo (`⚙️` Thiết Lập & `"N người bình chọn ▸"`), Ghim Dùng Chung & Tách `ChatBoardPanel` (`DONE`) — 2026-11-29

Nhóm Frontend hoàn thành trọn bộ giao diện Web và E2E cho `MSG-SYNC-03B` trên nền `MSG-SYNC-03A` theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 (`Accepted`); Trưởng nhóm kỹ thuật bổ sung hiển thị & sao chép tóm tắt bình chọn máy chủ trong `ClassroomChatPanel.tsx`, chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, `17/17` Playwright E2E), commit nguyên tử, push đồng thời `MSG-SYNC-03A + MSG-SYNC-03B` lên `origin/main` và phát hành live lên Render Core API cùng Cloudflare Pages (`https://tutorhub.vn`):

- **Hộp Thoại Tạo Bình Chọn `⚙️`, Thẻ Bình Chọn Máy Chủ & Bảng `"N người bình chọn ▸"` (`ChatPollDialog.tsx`, `ChatPollCard.tsx`, `ChatPollVotersDialog.tsx`, `chatPoll.ts`)**:
  - `ChatPollDialog` khớp chuẩn Zalo (`D2`–`D8`): `Chọn nhiều phương án` bật sẵn, `Ẩn người bình chọn` tắt sẵn (công khai mặc định chuẩn Zalo, khi bật hiện chú thích không thể tắt sau khi tạo), `Ẩn kết quả khi chưa bình chọn`, `Cho phép thành viên thêm phương án` tắt sẵn (`D8`), `Đặt thời hạn` (`15 phút / 1 giờ / 1 ngày / 7 ngày / Chọn giờ…`, cố định `closes_at` khi retry để giữ idempotency) và `Ghim lên đầu trò chuyện` khi `can_pin_messages = true`; ẩn nút tạo bình chọn ở chat `1-1` (`D4`) và giữ nguyên dữ liệu đã gõ khi lỗi (`409 conversation_pin_limit_reached`, `403`).
  - `ChatPollCard` đếm ngược theo đồng hồ đơn điệu `performance.now()` từ `remaining_seconds` (không lệch theo giờ máy khách), hỗ trợ bầu / đổi lựa chọn / rút phiếu (`[]`), thêm phương án trực tiếp tại chỗ và xác nhận trước khi khóa bình chọn; tin `::: poll` lịch sử hiển thị thẻ chỉ đọc.
  - `ChatPollVotersDialog` phân tab `"Tất cả (N)"` và từng phương án, ghim dòng `"Bạn"` lên đầu trang 1, hỗ trợ `"Xem thêm"`, `"Thành viên cũ"` và màn hình ẩn danh/chưa công bố kết quả.
- **Ghim Dùng Chung, Tách 2 Vùng `ChatBoardPanel`, Chặn Chuyển Tiếp Poll (`D6`) & Dọn Pin Cục Bộ (`D11`)**:
  - `ChatPinnedBanner` đọc `GET .../pins` dùng chung cho cả hội thoại, chỉ hiện nút `"Bỏ ghim"` khi `can_pin_messages = true` (`D5`), nhảy tới cả tin chưa tải qua `GET .../context`; `ChatBoardPanel` tách rõ vùng **_"Của lớp"_ / _"Dùng chung"_** (`Đã ghim`, `Bình chọn` phân trang thật từ server) và vùng **_"🔒 Của tôi"_** (`Đánh dấu`).
  - `conversations.ts` bổ sung 7 hook (`useConversationPins`, `useConversationPolls`, `useConversationPollVoters`, `useSetConversationMessagePin`, `useVoteConversationPoll`, `useAddConversationPollOption`, `useCloseConversationPoll`) kèm `syncSharedBoardCaches` hòa giải tức thì sau mỗi nhịp `/changes`, gửi tin hoặc thu hồi.
  - `chatForward.ts` chặn chuyển tiếp cả `message.poll` lẫn `::: poll` lịch sử (`D6`); `ClassroomChatPanel.tsx` hiển thị và cho sao chép tóm tắt `[Bình chọn]` cho hội thoại phòng học; `chatThreadActionsStore.ts` xóa `pinned`/`pollVotes` cục bộ cũ kèm thông báo một lần (`D11`, không bao giờ tự đẩy lên server).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1814/1814`** trên `161` file — tăng `33` test mới so với `MSG-SYNC-02`, `@tutorhub/api-client` **`181/181`** trên `25` file, Go `41` package PASS), cả 2 cổng bundle PASS (`yjsCopies = 1`, `issues: []`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`17/17` PASS** (`0` lỗi Axe trên cả thẻ bình chọn máy chủ, hộp thoại `"Người bình chọn"` và Bảng tin tách 2 vùng).

### Checkpoint `MSG-SYNC-03A` (Lát 3A / 5 — Backend & Contract) Migration `000063_message_polls_and_pins`, OpenAPI 7 Endpoint & Go Core API Bình Chọn Chuẩn Zalo + Ghim Nguyên Tử (`DONE`) — 2026-11-29

Nhóm Frontend hoàn thành trọn bộ `MSG-SYNC-03A` (Migration `000063`, OpenAPI, `@tutorhub/api-client` và Go Core API cho Bình chọn & Ghim dùng chung) theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 (`Accepted`); Trưởng nhóm kỹ thuật duyệt chiếu `ActiveMessage.poll` tách khỏi union `MessageEmbed`, chạy `pnpm verify` toàn repo, nâng cấp trước Neon PostgreSQL 17 lên `000063` (`62 false -> 63 false -> 63 false` trong `3.94s`, kiểm chứng `ACL_VERIFY` cả 5 bảng + `RUNTIME_SMOKE` PASS, hoàn toàn tương thích ngược với bản live `9207f97`), và commit cục bộ trên `main` để giữ cây làm việc sạch cho `MSG-SYNC-03B` trước khi push & phát hành đồng thời cả Backend lẫn Web:

- **Migration `000063_message_polls_and_pins` & Exact Runtime ACL (`docs/DATABASE.md`, `postgres_repository_integration_test.go`)**:
  - Mở rộng `tutorhub.message_embeds` thêm nhánh `kind = 'poll'` (giữ nguyên `SELECT, INSERT`); tạo 4 bảng `tutorhub.message_polls` (`UPDATE (close_reason, closed_at, closed_by_user_id, state, updated_at)`), `tutorhub.message_poll_options` (`0` cột `UPDATE`, chống trùng không dấu `label_key`), `tutorhub.message_poll_votes` (`UPDATE (option_indexes, updated_at)`) và `tutorhub.message_pins` (`UPDATE (pinned_at, pinned_by_user_id, state, unpin_reason, unpinned_by_user_id, updated_at)`), `0` quyền `DELETE` và `0` `PUBLIC` grants.
- **OpenAPI, `@tutorhub/api-client` (`181/181` PASS) & Go Core API (`postgres_poll_repository.go`, `postgres_pin_repository.go`)**:
  - Cung cấp đủ 7 endpoint (`PUT .../poll/vote`, `POST .../poll/options`, `POST .../poll/close`, `GET .../poll/voters`, `GET .../polls`, `PUT .../pin`, `GET .../pins`), chiếu `ActiveMessage.poll` + `ActiveMessage.pinned`, `viewer_access.can_create_polls` (`false` ở `direct` theo `D4`, trả `403 poll_forbidden`) & `can_pin_messages` (`D5`).
  - Hỗ trợ `pin_on_create` nguyên tử dưới khóa `conversations` (trần `10` tin ghim `409 conversation_pin_limit_reached`), bầu/khóa qua `authorizeMessageReact` (`D7` — học sinh vẫn bầu được khi phòng tạm khóa chat), tự động gỡ ghim & đóng bình chọn (`message_recalled`) trong `DeleteMessage`, tính hết hạn `deadline` lúc đọc không cần worker, và con trỏ `poll/voters` không lộ `user_id`.

### Checkpoint `MSG-SYNC-02` (Lát 2 / 5) Đồng Bộ Máy Chủ Cho Cảm Xúc Cộng Dồn Kiểu Zalo (`000062`, Sổ Cái Delta `message_reaction_mutations`, `authorizeMessageReact` & Hộp Thoại `"Biểu cảm"` Đa Người Dùng) (`DONE`) — 2026-11-29

Nhóm Frontend triển khai trọn bộ Lát 2 `MSG-SYNC-02` theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 (`Accepted`); Trưởng nhóm kỹ thuật rà soát an toàn hàm `SECURITY DEFINER`, con trỏ phân trang không lộ `user_id` và ranh giới `P4-08`, chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, `17/17` Playwright E2E), chạy forward migration `000062` trên Neon staging (`61 false -> 62 false -> 62 false` trong `2.67s`) kèm cấp quyền runtime ACL chính xác và phát hành đồng thời lên Render Core API cùng Cloudflare Pages (`https://tutorhub.vn`):

- **Migration `000062_message_reactions` & Exact Runtime ACL (`docs/DATABASE.md`, `postgres_repository_integration_test.go`)**:
  - Tạo bảng `tutorhub.message_reactions` (PK `(tenant_id, message_id, user_id, reaction_key)`, `tap_count 0..99`, `first_reacted_at <= last_tapped_at <= updated_at`, gỡ cảm xúc đặt `tap_count = 0`) và sổ cái chống trùng insert-only `tutorhub.message_reaction_mutations` (PK `(tenant_id, actor_user_id, client_mutation_id)`, `operation IN ('add', 'clear')`, `request_fingerprint` 32B) kèm hàm bảo trì `SECURITY DEFINER` `tutorhub.prune_message_reaction_mutations` (`>= 7 ngày`, `FOR UPDATE SKIP LOCKED`, `REVOKE ALL FROM PUBLIC`, `0` quyền `EXECUTE` cho runtime).
  - Trên Neon staging: chạy idempotent `61 false -> 62 false -> 62 false`, cấp đúng `GRANT SELECT, INSERT` trên cả hai bảng và `GRANT UPDATE (tap_count, first_reacted_at, last_tapped_at, updated_at)` trên `message_reactions` (`0` cột `UPDATE` trên `message_reaction_mutations`, `0` quyền `DELETE`, `0` `PUBLIC` grants, `RUNTIME_SMOKE` PASS).
- **Go Core API & OpenAPI (`postgres_reaction_repository.go`, `reaction_cursor.go`, `httpapi/conversation.go`, `@tutorhub/api-client`)**:
  - **`authorizeMessageReact` (`D7`)**: tách khỏi công tắc `participant_chat_enabled` để khi giáo viên tạm khóa đăng tin trong phòng học, học sinh **vẫn thả/gỡ được cảm xúc** như chuẩn Zalo (vẫn giữ nguyên thứ tự khóa `P4-08` và khóa hội thoại `archived`/đóng).
  - **`ApplyReactionMutation` (`POST .../reactions`) & `ListMessageReactions` (`GET .../reactions`)**: kiểm tra replay sổ cái trước và sau `RequireFeature`, giới hạn tốc độ `120` mutation/60s/actor (`429` + `Retry-After`), kẹp trần `99` lượt trên cả 6 khóa cho mỗi `(user, message)`, chỉ tăng `activity_seq`/`change_seq` khi thực sự có thay đổi (không đụng `updated_at`, `version`, `unread_count`), và chiếu `reactions` đồng nhất trong `loadMessagePageExtras`. Danh sách người thả ghim dòng `"Bạn"` lên đầu trang 1, ẩn `user_id`/`display_name` của thành viên cũ và dùng con trỏ `(total, last_tapped_at, skip)` không chứa `user_id`.
- **Web UI, Lớp Lạc Quan Lúc Render & Gom Lượt `300ms` (`chatReactionSync.ts`, `ChatReactionDetailsDialog.tsx`, `chatThreadActionsStore.ts`)**:
  - Xếp chồng các delta chưa gửi ngay lúc render (`0ms` phản hồi, không bị một nhịp `/changes` đang bay xóa mất lượt bấm), gom lượt `300ms` (tối đa `1s`), tối đa `1` request đang bay mỗi tin, giữ nguyên `client_mutation_id` khi retry và tự flush khi rời luồng chat; chạm trần `99` báo qua `role="status"`, lỗi thật rollback về bản server; dọn sạch trường `reactions` khỏi `chatThreadActionsStore.ts`.
  - Hộp thoại `"Biểu cảm"` tải phân trang thật từ server (nút gỡ nằm trên dòng `"Bạn"` đầu danh sách, hỗ trợ `"Xem thêm"`, `"Thành viên cũ"`, `loading / empty / error + Thử lại`, tự đóng khi `404`).
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1781/1781`** trên `157` file — tăng `19` test mới, `@tutorhub/api-client` **`172/172`** trên `24` file, Go `675` test trong `conversation` + `httpapi` PASS), cả 2 cổng bundle PASS (`entryRawBytes = 709,773 / 786,432` B, `issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`17/17` PASS** (`0` lỗi Axe).

### Checkpoint `MSG-SYNC-01` (Lát 1 / 5) Trả Lời Theo ID (`reply_to_message_id`), Thu Hồi `24h` & Gỡ Kiểm Duyệt Giáo Viên, Đồng Bộ Delta `/changes`, Nhảy Lịch Sử Sâu `/context` & `Conversation.last_message` (`DONE`) — 2026-11-29

Nhóm Frontend triển khai trọn bộ Lát 1 `MSG-SYNC-01` theo [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 (`Accepted`); Trưởng nhóm kỹ thuật bổ sung cập nhật tức thì `reprojectReply` + `activity_seq` + invalidate `lists` ngay trong `upsertCachedConversationMessage` / `useDeleteConversationMessage`, sửa kiểu TypeScript E2E root (`e2e:typecheck`), chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, `17/17` Playwright E2E), chạy forward migration `000061` trên Neon staging (`60 false -> 61 false -> 61 false` trong `2.89s`) kèm cấp quyền `GRANT UPDATE` mức cột chính xác và phát hành đồng thời lên Render Core API cùng Cloudflare Pages (`https://tutorhub.vn`):

- **Migration `000061_message_reply_moderation_and_sync` & Exact Runtime ACL (`docs/DATABASE.md`, `postgres_repository_integration_test.go`)**:
  - Mở rộng `tutorhub.messages` thêm `reply_to_message_id uuid` (bất biến sau `INSERT`, `0` quyền `UPDATE`), `deletion_kind IN ('recalled', 'moderated')`, `deleted_by_user_id uuid`, `change_seq bigint` (backfill tombstone cũ về `'recalled'` và `change_seq = sequence`) và thêm `activity_seq bigint` vào `tutorhub.conversations`; giữ nguyên ranh giới `P4-08` không ghi sang `audit_events`/`outbox_events` và chặn rollback bằng `restrict_violation` khi đã có dữ liệu mới.
  - Trên Neon staging: chạy idempotent `60 false -> 61 false -> 61 false`, cấp đúng `GRANT UPDATE (updated_at, activity_seq)` cho `conversations` và `GRANT UPDATE (content, state, version, edited_at, deleted_at, updated_at, deletion_kind, deleted_by_user_id, change_seq)` cho `messages` (`0` quyền `DELETE`, `0` table-level `UPDATE`, `0` `PUBLIC` grants, `RUNTIME_SMOKE` PASS).
- **Go Core API & OpenAPI (`postgres_sync_repository.go`, `sync_service.go`, `httpapi/conversation.go`, `@tutorhub/api-client`)**:
  - **Khử rò trích dẫn sau thu hồi (`reply_to_message_id`)**: tách miền SHA-256 fingerprint `\x00reply\x00` khi gửi tin trả lời; chiếu động `ActiveMessage.reply_to` lúc đọc (`state = "active"` trả tên hiện tại + trích đoạn `<= 240` rune; tin gốc đã xóa chỉ trả `{ message_id, state: "recalled" | "moderated" }`, `0` ký tự nội dung/tác giả).
  - **Thu hồi `24h` (`D1`) & Gỡ kiểm duyệt Giáo viên (`can_moderate_messages`, `D5`/`D12`)**: thành viên thường thu hồi tin của mình trong `24 giờ` (`409 message_recall_window_expired` khi quá hạn); giáo viên/chủ lớp/TA/`org_admin` ở `class` và moderator ở `room` thu hồi tin của mình không giới hạn và gỡ được tin vi phạm của người khác (`deletion_kind = 'moderated'`, không có quyền trả `403 message_moderation_forbidden`).
  - **Đồng bộ Delta Watermark (`GET .../changes`), Nhảy Lịch Sử Sâu (`GET .../context`) & `Conversation.last_message`**: khi `after_seq == activity_seq` chỉ kiểm tra quyền đọc hội thoại và trả ngay không đọc bảng `messages`; `GetMessageContext` nạp cửa sổ `before`/`after` quanh tin đích chưa tải; `applyLastMessages` chiếu tin cuối cùng của từng hội thoại trong 1 truy vấn `LATERAL` có chỉ mục.
- **Web UI, Re-project Reply & Delta Poller (`chatSync.ts`, `conversations.ts`, `ConversationMessages.tsx`, `ConversationsPage.tsx`, `ClassroomChatPanel.tsx`)**:
  - Ngưng chèn tiền tố `> Tên:` vào `content` mới (vẫn giữ `parseQuotedMessage` chỉ đọc cho tin cũ); hiển thị 4 trạng thái khung trích dẫn (`active` bấm cuộn mượt + nháy sáng `1.8s`, `recalled`, `moderated`, `hidden` _"Bạn đã xóa tin này ở phía bạn"_), tự tính lại `reply_to` ngay trong cache (`reprojectReply`) khi tin gốc bị thu hồi/sửa.
  - Áp dụng `messageRemovalKind` (đồng hồ cập nhật mỗi `60s`) và mục đỏ _"Gỡ tin nhắn"_ cho giáo viên trên cả trang Tin nhắn lẫn Chat phòng học; mở chế độ xem ngữ cảnh khi nhảy tới tin chưa tải kèm nút `↓` quay lại tin mới nhất; chạy `useConversationChangesSync` thích ứng `4s -> 8s -> 15s` khi tab hiển thị và làm mới nhẹ danh sách `ConversationsPage` mỗi `15s` ưu tiên `last_message`.
- **Kiểm chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1762/1762`** trên `155` file — tăng `29` test mới, `@tutorhub/api-client` **`166/166`** trên `23` file, Go `41` package PASS), cả 2 cổng bundle PASS (`entryRawBytes = 708,546 / 786,432` B, `issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`17/17` PASS** (`0` lỗi Axe trước và sau khi thu hồi tin gốc có trích dẫn).

### Checkpoint `MSG-SYNC-00-RESEARCH` & `ADR-0048` v2 (`Accepted`) Đối Sánh Chuẩn Zalo / Telegram / Teams & Chốt Quyết Định `D1–D12` Cho 5 Lát Đồng Bộ Tin Nhắn (`DONE`) — 2026-11-29

Nhóm Frontend hoàn thành nghiên cứu đối sánh chuyên sâu 8 mảng nghiệp vụ & kỹ thuật giữa Zalo (PC/Mobile), Telegram, Messenger và Microsoft Teams / Google Classroom tại [MSG_SYNC_00_PLATFORM_RESEARCH.md](MSG_SYNC_00_PLATFORM_RESEARCH.md); chủ dự án chốt toàn bộ quyết định sản phẩm (`D1–D12`: tự thu hồi `24h` cho thành viên thường / không giới hạn với tin của giáo viên, bình chọn mặc định công khai tên người bầu chuẩn Zalo kèm công tắc `Ẩn người bình chọn` trong `⚙️`, tắt bình chọn ở chat `1-1`, mọi thành viên tạo bình chọn nhưng chỉ giáo viên/quản trị ghim & gỡ tin vi phạm trong lớp); Trưởng nhóm kỹ thuật kiểm chứng tương thích `ADR-0040` + `P4-08` và ban hành [ADR-0048](adr/0048-server-synced-message-actions-and-polls.md) v2 (`Accepted`):

- **Phát hiện 2 lỗi sẵn có trên `main` cần xử lý ngay ở Lát 1 (`MSG-SYNC-01`, migration `000061`)**:
  1. **Rò rỉ nội dung tin đã thu hồi qua Trích dẫn trả lời (`Reply Quote`)**: `ConversationQuote.ts` đang chép cứng `> Tên: trích đoạn` vào `content`; cần chuyển sang `messages.reply_to_message_id` bất biến để khi tin gốc thu hồi/bị gỡ thì khung trích dẫn tự chuyển thành _"Tin nhắn đã được thu hồi"_ / _"Tin nhắn đã bị giáo viên gỡ"_ (`0` ký tự lộ).
  2. **Nút `"Thu hồi"` của người kiểm duyệt bị lỗi `404` & giáo viên lớp chưa gỡ được tin vi phạm**: bổ sung `deletion_kind IN ('recalled', 'moderated')`, `deleted_by_user_id`, hạn thu hồi cho tác giả và quyền `can_moderate_messages` cho giáo viên/chủ lớp/TA/org admin ở cả `class` lẫn `room` (kèm audit `message.moderated.v1` không chứa nội dung).
- **Điều chỉnh kiến trúc cốt lõi trong `ADR-0048` v2 so với bản nháp v1**:
  - **Đồng bộ Delta tiết kiệm tài nguyên (`conversations.activity_seq` + `messages.change_seq` + `GET .../changes`)**: thay cho `refetchInterval` tải lại toàn bộ các trang của `useInfiniteQuery`, giúp tick rảnh chỉ tốn ~3 truy vấn chỉ mục nhỏ (`< 100 B`), kèm `GET .../messages/{id}/context` để nhảy tới tin ghim/trích dẫn ở lịch sử sâu và `Conversation.last_message` chiếu từ server.
  - **Cảm xúc đa thiết bị không mất lượt (`MSG-SYNC-02`, migration `000062`)**: thay `PUT` toàn phần bằng `POST` cộng delta (`add` / `clear`) kèm sổ cái chống trùng `message_reaction_mutations` (`client_mutation_id`), dùng `last_tapped_at` thay `is_last`, và tách `authorizeMessageReact` để học sinh vẫn thả được emoji khi giáo viên tạm khóa đăng tin (đúng chuẩn Zalo).
  - **Gộp Bình chọn đầy đủ chuẩn Zalo + Ghim vào cùng Lát 3 (`MSG-SYNC-03`, migration `000063`)**: tách bảng `message_polls`, `message_poll_options`, `message_poll_votes` (vì `message_embeds` insert-only không khóa `FOR UPDATE` và không lưu được trạng thái đóng/hạn/thêm phương án), hỗ trợ đủ menu `⚙️` (`voter_visibility: public | moderators | anonymous`, `hide_results_until_voted`, `allow_member_options`, `closes_at`, khóa bình chọn, `pin_on_create` nguyên tử cùng `message_pins`), tách rõ vùng _"Của lớp"_ và _"🔒 Của tôi"_ trên `ChatBoardPanel`, và chặn chuyển tiếp thẻ bình chọn.
  - **Đồng bộ dấu cá nhân ở Lát 4 (`MSG-SYNC-04`, migration `000064`)**: `message_user_marks` (`starred`, `hidden`) đồng bộ đa thiết bị không làm tăng `activity_seq` chung, loại tin đã ẩn khỏi `last_message` và xóa sổ hoàn toàn `chatThreadActionsStore.ts` ở `localStorage`.
  - **Tương thích `ADR-0040` & Zero-`DELETE` ACL**: xác nhận khóa ngoại `user_id` trỏ tới `memberships` nội bộ hoàn toàn tương thích quy trình xóa ASID của `ADR-0040` §7; mọi bảng mới giữ nguyên `0` quyền `DELETE` và chỉ cấp `GRANT UPDATE` mức cột.

### Checkpoint `MSG-REACT-ZALO-02` & `MSG-TEXT-SIZE-01` Thả Cảm Xúc Cộng Dồn Lượt Bấm Kiểu Zalo (Nút Gỡ `✕` & Bảng `"Biểu cảm"`) + Nâng Cỡ Chữ Tin Nhắn `15px` / Mobile Composer `16px` (`DONE`) — 2026-11-29

Nhóm Frontend hoàn thành triển khai `MSG-REACT-ZALO-02` (mô hình thả cảm xúc cộng dồn lượt bấm, nút gửi nhanh đổi hình theo cảm xúc cuối, nút gỡ `✕` cuối thanh và bảng `"Biểu cảm"` xem chi tiết) cùng `MSG-TEXT-SIZE-01` (nâng cỡ chữ nội dung tin nhắn và ô soạn lên `15px`, mobile `16px` chống iOS Safari tự phóng to) theo [ADR-0042](adr/0042-classroom-chat-rich-ux-attachments-and-moderation.md); Trưởng nhóm kỹ thuật cập nhật kiểm thử E2E `msg-composer-tools-01.spec.ts` + `ADR-0042`, chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, Playwright E2E), tách 2 commit nguyên tử và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **`MSG-REACT-ZALO-02` — Logic & Giao Diện Thả Cảm Xúc Cộng Dồn Chuẩn Zalo (`chatReactions.ts`, `ChatReactionBar.tsx`, `ChatReactionDetailsDialog.tsx`)**:
  - Nâng cấp cấu trúc lưu cảm xúc mỗi tin thành `{ counts: { [key]: số_lượt }, last }` (tương thích ngược tự động với dữ liệu `v1` cũ, giới hạn tối đa `99` lượt mỗi người trên mỗi tin): mỗi lần bấm nút tròn góc phải bong bóng cộng thêm `+1` lượt cho cảm xúc gần nhất (`👍` khi chưa thả, sau khi thả hiện đúng emoji kèm hiệu ứng nảy tôn trọng `prefers-reduced-motion`).
  - Rê chuột (`250ms`), nhấn giữ cảm ứng (`450ms`, chặn menu ngữ cảnh hệ thống) hoặc nhấn `ArrowUp` mở thanh 6 cảm xúc có chấm đánh dấu bên dưới các emoji đã thả và nút `✕` (`"Gỡ cảm xúc"`) ở cuối thanh giống Zalo PC.
  - Bấm vào huy hiệu tổng hợp (ví dụ `❤️ 2`) mở hộp thoại **`Biểu cảm`** (`ChatReactionDetailsDialog`) gồm tab `"Tất cả"` và các tab theo từng emoji (dọc trên desktop, ngang trên màn hình `<= 420px`), danh sách người thả kèm số lượt và nút `"Gỡ cảm xúc của bạn"` (tự trả focus về nút tròn của tin nhắn khi gỡ hết).
- **`MSG-TEXT-SIZE-01` — Cỡ Chữ Tin Nhắn `15px` & Chống Auto-Zoom Trên iPhone (`ConversationsPage.css`, `chatFormat.css`)**:
  - Nâng cỡ chữ nội dung tin nhắn (`.conversation-message__content`) và ô soạn tin (`textarea`, lớp gương `.conversation-composer__mirror`, `.chat-rich__editor`) từ `14px` lên **`15px`** (`line-height: 1.45`) để hiển thị tiếng Việt có dấu chồng thoáng rõ ngang Zalo/Messenger (trích dẫn trả lời `13px`, tin thu hồi `14px`); trên màn hình `<= 680px` ô soạn dùng **`16px`** để Safari trên iOS không tự phóng to khung nhìn khi chạm.
- **Kiểm chứng Reviewer kỹ thuật**:
  - `pnpm verify` PASS (`@tutorhub/web` **`1733/1733`** trên `154` file), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`13/13` PASS** (kiểm chứng `15px` bubble / `16px` mobile composer, `ArrowUp` mở thanh cảm xúc, bấm cộng dồn `2` lượt và mở hộp thoại `"Biểu cảm"` ở cả `1440px`/`375px`/`320px` sáng/tối, `0` lỗi Axe).

### Checkpoint `MSG-FORWARD-01` Thay Thế Sửa Tin Nhắn Bằng Chuyển Tiếp (`Forward`) Kiểu Zalo/Messenger Trên Cả Trang Tin Nhắn & Chat Phòng Học (`DONE`) — 2026-11-29

Nhóm Frontend hoàn thành triển khai `MSG-FORWARD-01` thay nút `"Chỉnh sửa"` trên tin nhắn bằng luồng **Chuyển tiếp (`Forward`)** kiểu Zalo/Messenger cho cả trang Tin nhắn (`ConversationMessages`) và Chat trong phòng học trực tuyến (`ClassroomChatPanel` / `MediaSpaceChatPanel`) theo [ADR-0042](adr/0042-classroom-chat-rich-ux-attachments-and-moderation.md); Trưởng nhóm kỹ thuật rà soát bảo mật quyền chuyển tiếp, bổ sung kiểm thử E2E hộp thoại Chuyển tiếp (kể cả chồng 2 lớp Radix `Dialog`/`Drawer` trong phòng học tối và màn hình `375px`/`320px`), cập nhật `ADR-0042`, chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, Playwright E2E) và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **Hộp Thoại Dùng Chung `ChatForwardDialog` & Cụm Nút Hover Mới (`ChatForwardDialog.tsx`, `ConversationMessages.tsx`, `ClassroomChatPanel.tsx`)**:
  - Cụm hover trên trang Tin nhắn đổi thành **Trả lời · Chuyển tiếp · Thêm (`…`)**; trên Chat phòng học trực tuyến đổi thành **Chuyển tiếp · Xóa · Sao chép** (dọn sạch khung sửa inline và CSS/i18n chết, vẫn giữ hiển thị nhãn `"Đã chỉnh sửa"` cho tin lịch sử và giữ nguyên endpoint `PATCH` trong `@tutorhub/api-client`).
  - Hộp thoại `ChatForwardDialog` hiển thị khung xem trước tin nhắn, ô tìm kiếm không dấu, danh sách `"Gần đây"` có phân trang và nút **Gửi** độc lập trên từng dòng (`Gửi -> Đang gửi -> Đã gửi / Thử lại`, giữ focus qua `aria-disabled`, chặn đóng khi đang gửi, trả focus về đúng nút đã mở).
- **Quy Tắc Bảo Mật Nội Dung & Idempotent Tệp Đính Kèm (`chatForward.ts`, `useForwardConversationMessage`, `RoomChatForwardDialog.tsx`)**:
  - Tự tách bỏ phần trích dẫn trả lời, cho phép chuyển tiếp văn bản, bình chọn (`::: poll`), sticker và danh thiếp còn khả dụng; **chặn cứng chuyển tiếp thẻ `instant_class`** để không vô tình cấp quyền vào phòng học tạm thời cho cuộc trò chuyện khác (`ADR-0046`).
  - Chỉ liệt kê hội thoại có `can_post_messages === true` (khóa dòng và nêu lý do nếu tin có tệp mà nơi nhận không bật `can_upload_attachments`); khi chuyển tiếp tệp, tải blob nguồn và stage lại vào hội thoại đích kèm bộ nhớ đệm `sourceAttachmentID -> stagedID` và `clientMessageID` cố định để thử lại không tải/gửi trùng.
  - Trong phòng học trực tuyến, `RoomChatForwardDialog` (`data-theme="dark"`) được lazy-load khi bấm Chuyển tiếp nên không làm nặng gói tải sẵn của `MediaSpaceRoomPage`; tách `ConversationAvatar` sang `components/ConversationAvatar.tsx`.
- **Kiểm chứng Reviewer kỹ thuật**:
  - `pnpm verify` PASS (`@tutorhub/web` **`1731/1731`** trên `154` file), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`13/13` PASS** (kiểm chứng đầy đủ `ChatForwardDialog` sáng/tối ở `1440px`/`375px`/`320px`, chồng `RoomChatForwardDialog` tối trên ngăn `Drawer` chat phòng học và nhấn `Escape` chỉ đóng lớp trên cùng, `0` lỗi Axe).

### Checkpoint `MSG-ACTIONS-ZALO-01` Bộ Tương Tác Trong Đoạn Chat Theo Chuẩn Zalo × Telegram (`6` Cảm Xúc, Menu `...`, Ghim & Bảng Tin `4` Tab, Đánh Dấu, Thu Hồi / Xóa Phía Tôi, Chọn Nhiều, Nút `↓` Cuộn Mới Nhất, Bình Chọn `::: poll`) (`DONE`) — 2026-11-29

Nhóm Frontend hoàn thành nghiên cứu 8 ảnh tham chiếu Zalo & Telegram (`RESEARCH.md` + `50` ảnh bằng chứng trực quan ở `1440px`/`375px`/`320px`, Light/Dark, `vi`/`en`) và triển khai trọn bộ 9 hạng mục `MSG-ACTIONS-ZALO-01` theo [ADR-0042](adr/0042-classroom-chat-rich-ux-attachments-and-moderation.md); Trưởng nhóm kỹ thuật rà soát bảo mật XSS/quyền riêng tư/dọn phiên đăng xuất, cập nhật `ADR-0042`, chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, Playwright E2E) và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **Bày Tỏ Cảm Xúc (`ChatReactionBar`) & Cụm Nút Nhanh + Menu `...` Kiểu Zalo (`ChatMessageMoreMenu`, `ChatMessageDetailsDialog`)**:
  - Nút tròn `👍` ở góc dưới-phải bong bóng mở thanh nổi 6 cảm xúc chuẩn Zalo (`👍 ❤️ 🤣 😮 😭 😡` bằng font `TutorHub Noto Emoji`, trễ hover `250ms` hoặc bấm/`Enter`, điều hướng mũi tên, `Escape` đóng trả focus) kèm huy hiệu đếm cảm xúc (`data-reacted="true"`, bấm bật/tắt nhanh).
  - Cụm nút tròn cạnh bong bóng (`Trả lời`, `Chỉnh sửa` với tin văn bản của chính mình, và `...`) mở menu theo đúng thứ tự Zalo: `Copy tin nhắn`, `Ghim tin nhắn` / `Bỏ ghim`, `Đánh dấu tin nhắn` / `Bỏ đánh dấu`, `Chọn nhiều tin nhắn`, `Xem chi tiết`, đường phân cách, `Thu hồi` (màu đỏ, gọi API `DELETE` khi có quyền) và `Xóa chỉ ở phía tôi` (màu đỏ, ẩn cục bộ kèm nút Hoàn tác).
- **Thanh Ghim Dưới Header (`ChatPinnedBanner`), Ngăn Bảng Tin 4 Tab (`ChatBoardPanel`) & Đánh Dấu Sao (`★`)**:
  - Thanh ghim hiển thị ngay dưới header hội thoại (kèm `+N ghim ▾` mở danh sách tại chỗ và menu `...`), bấm vào cuộn mượt tới tin gốc và nháy viền nổi bật `1.8` giây.
  - Ngăn **Bảng tin** bên phải gồm 4 tab `Tất cả | Tin ghim | Đánh dấu | Bình chọn`, nút `+` mở nhanh `Tạo bình chọn`, liên kết `"Xem tin nhắn gốc"`, nút `Bỏ ghim` / `Bỏ đánh dấu`, nút `"Tải tin nhắn cũ hơn"` khi mục ghim nằm ở trang lịch sử chưa tải, và ghi chú rõ phạm vi lưu trên thiết bị hiện tại.
- **Chọn Nhiều Tin Nhắn (`ChatMultiSelectBar`), Nút `↓` Cuộn Về Tin Mới Nhất Kiểu Telegram (`ChatScrollLatestButton`) & Bình Chọn (`ChatPollDialog`, `ChatPollCard`, `chatPoll.ts`)**:
  - Chế độ `Chọn nhiều tin nhắn` hiện checkbox tròn đầu dòng và thanh hành động phía trên ô soạn (`[N] Đã chọn` | `Sao chép` định dạng `[Tên - HH:mm]`, `Đánh dấu`, `Thu hồi` chỉ bật khi mọi tin đang chọn đều được phép thu hồi, `Xóa`, `Hủy` / `Escape`).
  - Nút tròn nổi `↓` kiểu Telegram xuất hiện khi cuộn cách đáy từ `120px` (kèm huy hiệu số tin chưa đọc nếu có).
  - Hộp thoại `Tạo bình chọn` (phong cách ChatGPT monochrome đồng bộ, bộ đếm `200` ký tự, `2–10` lựa chọn kiểm tra trùng không phân biệt dấu, công tắc `Chọn nhiều phương án` & `Ghim lên đầu trò chuyện`) gửi khối `::: poll` qua API `POST .../messages` hiện có (hiển thị `ChatPollCard` tương tác với thanh tiến trình xanh nhạt và `[Bình chọn] Chủ đề` ở preview/trích dẫn/tìm kiếm/sao chép, `0` HTML injection).
- **Bảo Mật Lưu Trữ Cục Bộ & Xóa Sạch Khi Đăng Xuất (`chatThreadActionsStore.ts`, `session.tsx`)**:
  - Chỉ lưu ID tin nhắn và enum/chỉ số nhỏ có giới hạn kích thước tại `tutorhub:chat-thread-state:v1:<tenant>:<user>:<conversation>` (tuyệt đối không lưu nội dung tin nhắn); đăng xuất xóa `localStorage` trước khi dọn bộ nhớ RAM trong `clearPrivateSessionCache` nên không thể nạp lại trạng thái cũ.
- **Kiểm chứng Reviewer kỹ thuật**:
  - `pnpm verify` PASS (`@tutorhub/web` **`1721/1721`** trên `152` file — tăng `24` unit/component test mới), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`13/13` PASS** (`1440px`/`375px`/`320px`, Light/Dark, `vi`/`en`, không tràn ngang, `0` lỗi Axe).

### Checkpoint `MSG-ZALO-WEIGHT-01` & `CARD-DIALOG-NEUTRAL-01..03` Tinh Chỉnh Phân Cấp Độ Đậm Chữ Tên Trên Trang Tin Nhắn Theo Chuẩn Zalo, Đồng Bộ Hộp Thoại & Thanh Tìm Kiếm Kiểu ChatGPT Monochrome & `--font-weight-dialog-action: 500` (`DONE`) — 2026-11-28

Nhóm Frontend hoàn thành tinh chỉnh phân cấp độ đậm chữ (`font-weight` / `font-size`) trên trang Tin nhắn theo chuẩn Zalo (`MSG-ZALO-WEIGHT-01`), đồng thời khử lỗi hai viền lồng nhau trong các ô nhập, gỡ bỏ chú thích (`data-tooltip`) bị che khuất của hai nút đầu cột danh sách, hợp nhất hệ token `--neutral-*` kiểu ChatGPT cho cả 3 hộp thoại (`.conversations-dialog`, `.composer-card-dialog`) lẫn 2 thanh tìm kiếm (`.conversation-search`, `.conversation-thread-search`), và đưa token `--font-weight-dialog-action: 500` vào `@tutorhub/design-tokens` & `@tutorhub/ui`; Trưởng nhóm kỹ thuật nghiệm thu, chạy cổng kiểm chứng (`pnpm verify`, bundle gates, Playwright E2E) và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **Phân Cấp Độ Đậm Chữ Tên & Dòng Xem Trước Theo Chuẩn Zalo (`MSG-ZALO-WEIGHT-01` — `ConversationsPage.css`)**:
  - Danh sách hội thoại: tên cuộc trò chuyện (`.conversation-list__title`) dùng chữ thường `font-weight: 400`, `15px` (`line-height: 1.35`) và dòng xem trước (`.conversation-list__preview`) cỡ `13px`; chỉ khi cuộc trò chuyện có tin chưa đọc (`.conversation-list__item:has(.conversation-list__unread)`) tên mới in đậm `font-weight: 600` kèm dòng xem trước nổi bật (`color: var(--msg-ink); font-weight: 500`).
  - Khung hội thoại chi tiết: tiêu đề đầu khung chat (`.conversation-detail-panel__identity h2`) giảm từ `700` xuống `500` (`17px`), tên người gửi phía trên bong bóng tin nhắn đến (`.conversation-message__meta strong`) giảm từ `600` xuống `400` đồng điệu với nhãn giờ gửi bên cạnh, và tên tác giả trong khối trích dẫn trả lời (`.conversation-message__quote strong`) giảm từ `650` xuống `500`.
- **Hợp Nhất Token `--neutral-*` & Khử Viền Vuông Kép Trên Cả 3 Hộp Thoại và 2 Thanh Tìm Kiếm**:
  - Định nghĩa bộ biến `--neutral-*` dùng chung cho cả trang Tin nhắn và các hộp thoại portalled (`.conversations-dialog`, `.composer-card-dialog`) với độ tương phản chuẩn WCAG 2.1 AA (`#0d0d0d` / `#5d5d5d` ở Light mode `19.3:1` / `6.6:1`; `#ececec` / `#b4b4b4` ở Dark mode `14.2:1` / `8.1:1`).
  - Khử vòng `outline` vuông mặc định của `input:focus-visible` bên trong `.conversation-search`, `.conversation-thread-search` (`"Tìm trong tin nhắn đã tải"`), `.conversations-dialog` (`"Email thành viên"` trong `"Bắt đầu trò chuyện trực tiếp"`) và `.composer-card-dialog` (`"Lớp học tạm thời"`, `"Gửi danh thiếp"`): khi nhập liệu chỉ còn duy nhất một đường viền viên thuốc màu đậm (`var(--neutral-ink)`), chuyển sang viền đỏ (`var(--color-danger)`) khi `aria-invalid="true"`.
  - Đồng bộ hộp thoại `"Bắt đầu trò chuyện trực tiếp"` (`.conversations-dialog`): bo góc `20px`, huy hiệu icon thư nền xám nhạt biểu tượng đen, nút `"Tạo trò chuyện"` nền đen chữ trắng và nút `"Hủy"` viền mảnh dáng viên thuốc không nhích khi hover.
  - Gỡ `data-tooltip` trên hai nút `.conversations-page__icon-action` (`"Làm mới"`, `"Tạo trò chuyện"`) để không hiện hộp tooltip bị khung tìm kiếm che khuất, vẫn giữ nguyên `aria-label` cho trình đọc màn hình.
- **Chuẩn Hóa Độ Đậm Nút Trong Mọi Hộp Thoại Ứng Dụng (`--font-weight-dialog-action: 500`)**:
  - Thêm token `--font-weight-dialog-action: 500` vào `packages/design-tokens/src/tokens.css`, áp dụng `.th-dialog-content:not(.th-drawer-content) .th-button { font-weight: var(--font-weight-dialog-action); }` trong `packages/ui/src/styles.css` và `.classroom-files-dialog .th-button` trong `ClassroomFilesTool.css` (giữ nguyên độ đậm `650` cho ngăn kéo trượt `.th-drawer-content` và các nút ngoài hộp thoại).
- **Kiểm chứng Reviewer kỹ thuật**:
  - `pnpm verify` PASS (`@tutorhub/web` **`1697/1697`** trên `150` file, `@tutorhub/ui` `6/6` PASS, `@tutorhub/design-tokens` contrast gate `20/20` PASS), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`8/8` PASS** (`0` lỗi Axe).

### Checkpoint `MSG-RICH-COMPOSE-01` Nút & Thanh Công Cụ Định Dạng Văn Bản Kiểu Zoom/Gmail (`ChatRichComposer`, `ChatFormattedText`, Zero-HTML Chat Markup) (`DONE`) — 2026-11-28

Nhóm Frontend hoàn thành thiết kế và triển khai bộ công cụ **Định dạng văn bản (`Format text`)** kết hợp phong cách nút bật/tắt của Zoom với thanh công cụ WYSIWYG của Gmail cho cả trang Tin nhắn (`/app/messages`) và Chat trong phòng học (`ClassroomChatPanel`) theo [ADR-0042](adr/0042-classroom-chat-rich-ux-attachments-and-moderation.md); Trưởng nhóm kỹ thuật rà soát bảo mật XSS/a11y, đồng bộ font `"TutorHub Noto Emoji"` vào `.chat-rich__editor`, cập nhật E2E `msg-composer-tools-01.spec.ts` + `ADR-0042`, chạy toàn bộ cổng kiểm chứng (`pnpm verify`, bundle gates, Playwright E2E) và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **Trải nghiệm Soạn thảo WYSIWYG Kiểu Zoom × Gmail (`ChatRichComposer.tsx`, `chatEditorDom.ts`, `chatFormat.css`)**:
  - Thêm nút **Định dạng văn bản** (icon bút `PenLine`, `aria-pressed`) ở đầu thanh công cụ của cả `ConversationMessages.tsx` và `ClassroomChatPanel.tsx`.
  - Khi bật, thanh định dạng WAI-ARIA APG `role="toolbar"` mở phía trên ô nhập (`contenteditable="true"`, `role="textbox"`, `aria-multiline="true"`) theo đúng thứ tự Gmail: **Hoàn tác / Làm lại | Cỡ chữ ▾ (`Nhỏ`, `Thường`, `Lớn`, `Rất lớn`) | Đậm (`Ctrl+B`), Nghiêng (`Ctrl+I`), Gạch chân (`Ctrl+U`), Gạch ngang (`Ctrl+Shift+X`), Màu chữ ▾ (6 màu chuẩn WCAG AA + Mặc định) | Căn lề ▾ (`Trái` `Ctrl+Shift+L`, `Giữa` `Ctrl+Shift+E`, `Phải` `Ctrl+Shift+R`), Danh sách số (`Ctrl+Shift+7`), Danh sách chấm (`Ctrl+Shift+8`) | Xoá định dạng (`Ctrl+\`)**.
  - Nếu đã định dạng mà bấm ẩn thanh công cụ thì ô soạn vẫn giữ chế độ hiển thị định dạng (như Zoom); nếu chưa định dạng gì thì tự quay về `<textarea>` thuần. Trong khung hẹp của phòng học (`@container (max-width: 400px)`), nút Hoàn tác/Làm lại và mũi tên phụ tự ẩn để thanh nằm gọn 1 hàng mà vẫn dùng được `Ctrl+Z` / `Ctrl+Y`.
  - Hỗ trợ điều hướng bàn phím đầy đủ (roving `tabIndex` với phím mũi tên/`Home`/`End`, `Alt+F10` nhảy lên thanh công cụ, `Escape` trả focus về ô soạn), chặn gửi nhầm khi đang gõ bộ gõ tiếng Việt (`isComposing` / `keyCode === 229`), và dán `Ctrl+V` chỉ nhận chữ thuần `text/plain` (vẫn chuyển tiếp file/ảnh đính kèm).
- **Cú pháp Lưu Trữ Zero-Schema & Hiển Thị Zero-HTML An Toàn Tuyệt Đối (`chatMarkup.ts`, `ChatFormattedText.tsx`)**:
  - Không đổi schema DB hay OpenAPI: định dạng đi trong trường `content` bằng cú pháp tương thích Markdown (`**đậm**`, `*nghiêng*`, `~~gạch ngang~~`, `[văn bản]{.underline .red .large}`, `- mục`, `1. mục`, `::: center ... :::`), tự bảo toàn biểu thức toán `2*3*4`, tên hàm Python `__init__`, URL và khối mã ` ``` `.
  - `ChatFormattedText` chỉ dựng phần tử React từ cây cú pháp đã phân tích, **tuyệt đối không chèn HTML** từ nội dung tin nhắn (`0` nguy cơ XSS), tích hợp mượt với link tự động và tô xanh `@mention`, đồng thời `chatMarkupToPlainText` làm sạch ký hiệu ở dòng xem trước danh sách hội thoại, trích dẫn trả lời, tìm kiếm và sao chép.
  - Bảng 6 màu chữ đạt độ tương phản WCAG 2.1 AA (`>= 4.5:1`) trên cả nền sáng, nền tối và bong bóng xanh dương của chính mình trong phòng học.
- **Kiểm chứng Reviewer kỹ thuật**:
  - `pnpm verify` PASS (`@tutorhub/web` **`1697/1697`** trên `150` file — tăng `32` unit/property test mới bao gồm fuzz test `3,000` tài liệu ngẫu nhiên kiểm tra round-trip `serialize -> parse`), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`8/8` PASS** (`0` lỗi Axe).

### Checkpoint `MSG-EMOJI-NOTO-01` Font Emoji Tự Host `Noto Color Emoji` (`COLRv1`, Cờ Quốc Gia `🇻🇳`, `SIL OFL 1.1`) & Thu Gọn Ghi Nguồn Sticker Thành Nút `ⓘ` (`DONE`) — 2026-11-28

Nhóm Frontend hoàn thành chẩn đoán hiển thị emoji trên Windows (`RESEARCH.md` + `14` ảnh bằng chứng trực quan) và triển khai `MSG-EMOJI-NOTO-01` theo [ADR-0047](adr/0047-sticker-packs-and-message-embeds.md) §1 & §1b; Trưởng nhóm kỹ thuật nghiệm thu mã nguồn/giấy phép/a11y, cập nhật `ADR-0047`, chạy toàn bộ cổng kiểm chứng (`generate-emoji-font.mjs --check`, `generate-sticker-catalog.mjs --check`, `pnpm verify`, bundle gates, Playwright E2E) và phát hành live lên Cloudflare Pages (`https://tutorhub.vn`):

- **Font Emoji Tự Host `Noto Color Emoji` (`COLRv1` Vector WOFF2, `SIL OFL 1.1`) & Hiển Thị Đầy Đủ Cờ Quốc Gia (`generate-emoji-font.mjs`, `notoEmojiFont.css`, `_headers`, `THIRD_PARTY_NOTICES.*`)**:
  - Khắc phục triệt để 3 hạn chế của font `Segoe UI Emoji` trên Windows (kiểu 3D bóng đổ làm nhạt nét mép trên/dưới ở cỡ `25px`, màu kém tươi và không có glyph cờ quốc gia nên hiện chữ `VN`, `AC`...): ghim cứng SHA-256 bản `Noto-COLRv1.ttf` từ release `googlefonts/noto-emoji` (`v2026-09-24-unicode18_0`, commit `e20cbc2`) và cắt bằng `fontTools` thành 2 file WOFF2 tự host cùng origin (`font-src 'self'`):
    - `apps/web/public/fonts/noto-emoji/v1/noto-emoji.woff2` (`1.31 MB`): toàn bộ emoji trừ cờ (gồm biến thể màu da và chuỗi ZWJ).
    - `apps/web/public/fonts/noto-emoji/v1/noto-emoji-flags.woff2` (`0.71 MB`): cờ quốc gia (`U+1F1E6–1F1FF`), tách riêng để trình duyệt chỉ tải khi hiển thị cờ (hoặc mở mục `Cờ` trong picker).
  - Sinh `apps/web/src/features/media/notoEmojiFont.css` khai báo `@font-face` `"TutorHub Noto Emoji"` với `tech(color-COLRv1)` và `unicode-range` chính xác (loại trừ ASCII, `©`, `®`, `™`, `U+20E3` để chữ cái và chữ số giữ nguyên font giao diện; trình duyệt không hỗ trợ `COLRv1` như Safari tự rơi về `Apple Color Emoji`).
  - Áp dụng `"TutorHub Noto Emoji"` cho ô chọn emoji (`.classroom-chat-emoji__cell`), nội dung tin nhắn, trích dẫn, chat phòng học và **đồng bộ 1:1 giữa `.conversation-composer textarea` với `.conversation-composer__mirror`** để lớp gương tô xanh `@mention` luôn khớp con trỏ.
  - Lưu nguyên văn giấy phép `SIL Open Font License 1.1` tại `apps/web/public/fonts/noto-emoji/v1/OFL.txt`, cập nhật `THIRD_PARTY_NOTICES.md` & `apps/web/public/THIRD_PARTY_NOTICES.txt`, và thêm `/fonts/noto-emoji/*` (`Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`) vào `apps/web/public/_headers`.
- **Thu Gọn Dòng Ghi Nguồn Sticker `CC BY 4.0` Thành Nút `ⓘ` (`ChatExpressionPicker.tsx`, `ConversationsPage.css`, `ClassroomRoomStage.css`)**:
  - Thay dòng chữ `"Biểu cảm Noto · CC BY 4.0 · Ghi nguồn"` bằng nút liên kết icon `ⓘ` (`30x30px`, `<Info aria-hidden="true" />`) đặt gọn ở mép phải thanh chọn bộ sticker (`href="/THIRD_PARTY_NOTICES.txt"`, `title="Biểu cảm Noto · CC BY 4.0"`, `aria-label` song ngữ `vi`/`en` đầy đủ cho trình đọc màn hình), vẫn đáp ứng chặt chẽ điều 3(a) `CC BY 4.0`.
- **Kiểm chứng Reviewer kỹ thuật**:
  - `node apps/web/scripts/generate-emoji-font.mjs --check` PASS, `node apps/web/scripts/generate-sticker-catalog.mjs --check` PASS, `pnpm verify` PASS (`@tutorhub/web` **`1665/1665`** trên `148` file), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`8/8` PASS** (xác nhận `document.fonts.check('25px "TutorHub Noto Emoji"', '😀') === true`, `document.fonts.check('25px "TutorHub Noto Emoji"', '🇻🇳') === true` và `0` lỗi Axe).

### Checkpoint `MSG-STICKER-01..03` & `MSG-MENTION-BLUE-01` Hệ thống Sticker `Noto Animated Emoji` (`CC BY 4.0`, `000060`), `ChatExpressionPicker` (`Sticker | Emoji`) & Tô Màu Xanh `@mention` Kiểu Zalo (`DONE`) — 2026-11-28

Nhóm Frontend hoàn thành nghiên cứu Phase 0 (`RESEARCH.md` + `28` ảnh bằng chứng trực quan) và triển khai trọn bộ 4 lát cắt `MSG-STICKER-01..03` + `MSG-MENTION-BLUE-01` theo [ADR-0047](adr/0047-sticker-packs-and-message-embeds.md); Trưởng nhóm kỹ thuật rà soát bảo mật/bản quyền/a11y, cập nhật `docs/DATABASE.md`, chạy kiểm thử PostgreSQL integration + toàn bộ cổng `pnpm verify`, chạy forward migration `000060` (`59 false -> 60 false -> 60 false`) trên Neon staging và phát hành live lên Render Core API cùng Cloudflare Pages (`https://tutorhub.vn`):

- **Slice 02 — Bộ `103` Sticker `Noto Animated Emoji` (`CC BY 4.0`), Khung Tĩnh Biểu cảm & Ghi nguồn (`generate-sticker-catalog.mjs`, `THIRD_PARTY_NOTICES.*`, `_headers`)**:
  - Tuyển chọn **`103` sticker** Noto Animated Emoji (khuôn mặt biểu cảm, cử chỉ khích lệ, chúc mừng, học tập) ghim cứng SHA-256 cho từng file gốc upstream (sai lệch mã băm tự dừng build), chuyển mã build-time sang `206` file tại `apps/web/public/stickers/noto_animated/v1/<codepoint>.webp` (`160x160` động, lớn nhất `81.9 KB <= 100 KB`) và `<codepoint>.static.webp` (chọn khung hình khác biệt rõ nhất so với khung 0 để các mặt cười không bị trùng hình trung tính trên lưới tĩnh, lớn nhất `13.8 KB <= 15 KB`); **tổng dung lượng `7.17 MB / 10 MB` (`206 / 300` file)**, `0` runtime dependency thêm vào bundle web.
  - Bổ sung `THIRD_PARTY_NOTICES.md` (gốc repo), `apps/web/public/THIRD_PARTY_NOTICES.txt` (`/THIRD_PARTY_NOTICES.txt`) theo điều 3(a) `CC BY 4.0` và cấu hình `_headers` `/stickers/*` (`Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`).
- **Slice 01 — Migration `000060_message_embed_stickers`, Manifest `go:embed`, Feature `chat_stickers` & OpenAPI (`conversation`, `featurecontrol`, `httpapi`)**:
  - Mở rộng `tutorhub.message_embeds` thêm `sticker_id text` kèm `CHECK message_embeds_sticker_id_valid` (`^[a-z0-9_]{1,32}:[a-z0-9_-]{1,64}$`), cập nhật `message_embeds_kind_valid` thành 3 nhánh (`contact_card | instant_class | sticker`, rollback `.down.sql` chặn hạ cấp khi đã có tin sticker) và thêm `'chat_stickers'` vào `tenant_feature_overrides_key_valid` (`DefaultEnabled: true`, giữ nguyên quyền runtime `SELECT, INSERT`).
  - Nhúng `stickers/catalog.json` qua `go:embed`, kiểm tra tính hợp lệ một lần khi khởi động; cung cấp `GET /api/v1/conversations/sticker-packs` (`ETag`, `If-None-Match` -> `304`, `Cache-Control: private, max-age=300`); cho phép gửi và đọc `embed: { kind: "sticker", sticker_id }` trên **cả 3 loại hội thoại `direct`, `class`, `room`** (tự chặn lớp `archived` và phòng tạm khóa chat `409 conversation_read_only`, tách miền fingerprint `\x00embed:sticker\x00`, chặn sửa `409 message_not_editable`, chiếu URL từ manifest theo `active | retired | removed`).
- **Slice 03 — `ChatExpressionPicker` (`Sticker | Emoji`) & Bảo vệ CPU Trên Cả Tin nhắn và Phòng học (`ChatExpressionPicker.tsx`, `ConversationMessages.tsx`, `ClassroomChatPanel.tsx`)**:
  - Bọc `ClassroomEmojiPicker` trong `ChatExpressionPicker` có `role="tablist"` `Sticker | Emoji` (điều hướng phím mũi tên, tìm kiếm không dấu `vi`/`en`, hàng `Gần đây` lưu tối đa `24` ID theo `tutorhub:chat-sticker-recent:v1:<tenantId>:<userId>` và xóa khi đăng xuất, dòng ghi nguồn `CC BY 4.0`, tự ẩn tab Sticker khi `chat_stickers` tắt).
  - Bấm sticker gửi ngay qua mutation độc lập (không chạm chữ đang gõ dở trong composer, hỗ trợ thử lại idempotent cùng `client_message_id`). Các ô trong picker hiển thị `static_url` mặc định và chỉ phát `animated_url` khi hover/focus; trong luồng tin nhắn hiển thị không bong bóng (`140px` ở Tin nhắn, `128px` ở Phòng học) kèm `<picture>` (`prefers-reduced-motion: reduce`) + `IntersectionObserver` tự chuyển về `static_url` khi cuộn khuất.
- **Slice 04 — Tô Màu Xanh Dương `@mention` Kiểu Zalo Ở Cả Ô Soạn Tin & Bong Bóng Tin Nhắn (`classroomChatMedia.ts`, `ConversationMessages.tsx`, `ConversationsPage.css`)**:
  - Nhận diện `@Tên thành viên` theo danh sách thành viên hội thoại & tác giả tin nhắn (ưu tiên tên dài nhất trước, kiểm tra ranh giới từ để không khớp nhầm vào email `an@example.com` hay tên con `@An` ≠ `@Anh`), hiển thị màu xanh dương chuẩn WCAG AA (`#0b5cbd` ở Light mode `>= 5.65:1`, `#79b8e8` ở Dark mode `>= 5.67:1`, `#93c5fd` trong Phòng học tối `>= 6.7:1`, `LinkText` ở `forced-colors`).
  - Trong ô soạn tin `<textarea>`, khi bản nháp có `@Tên thành viên`, dựng lớp gương `aria-hidden="true"` đồng bộ 1:1 bên dưới `<textarea>` để tô xanh cụm `@Tên` và tắt `spellCheck` (bỏ gạch đỏ dưới tên tiếng Việt) mà vẫn giữ `<textarea>` gốc làm phần tử nhập liệu duy nhất.
- **Bằng chứng Reviewer kỹ thuật & Hạ tầng**:
  - **Neon Staging (`000060`)**: chạy forward-only idempotent `59 false -> 60 false -> 60 false`, xác nhận exact runtime ACL (`SELECT, INSERT` trên `message_embeds`, `0` quyền dư) và triển khai Render Core API + Cloudflare Pages live.
  - **Kiểm chứng mã nguồn**: `generate-sticker-catalog.mjs --check` PASS (`7.17 MB / 206` file), `pnpm verify` PASS (`@tutorhub/web` **`1665/1665`** trên `148` file — tăng `26` test mới, `@tutorhub/api-client` **`160/160`**, Go `41` package + PostgreSQL integration `TestPostgresStickerMessagesFollowCatalogAndConversationRules` & `TestPostgresFeatureCatalogMatchesOverrideConstraint` PASS), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`) và Playwright `e2e/msg-composer-tools-01.spec.ts` **`8/8` PASS** (`0` lỗi Axe).

### Checkpoint `MSG-STICKER-00` & `ADR-0047` Đề xuất Kỹ thuật & Chốt Kiến trúc Hệ thống Sticker (`Noto Animated Emoji CC BY 4.0`, `000060_message_embed_stickers`, `ChatExpressionPicker`) (`DONE`) — 2026-11-28

Nhóm Frontend hoàn thành khảo sát nguồn sticker, giấy phép và soạn đề xuất kỹ thuật tại `docs/MSG_STICKER_00_PROPOSAL.md`; chủ dự án và Trưởng nhóm kỹ thuật chốt toàn bộ 5 câu hỏi kiến trúc/sản phẩm (`Q1–Q5`) và ban hành [ADR-0047](adr/0047-sticker-packs-and-message-embeds.md) (`Accepted`):

- **Nguồn Sticker, Giấy phép `CC BY 4.0` & Ngân sách Tài nguyên (`Q3`, `Q4`, `Q5`)**:
  - Chọn **Google Noto Animated Emoji (`CC BY 4.0`)** làm bộ sticker duy nhất cho đợt phát hành này (tuyển chọn `80–120` sticker biểu cảm khuôn mặt, cử chỉ khích lệ, chúc mừng và học tập; chưa làm bộ Mascot riêng `MSG-STICKER-04` và chưa làm Tab GIF bên thứ ba).
  - Script `apps/web/scripts/generate-sticker-catalog.mjs` ghim phiên bản/checksum upstream, sinh cặp ảnh tĩnh & động cùng origin tại `apps/web/public/stickers/<pack_id>/<pack_version>/<codepoint>.webp` (`160x160`, `<= 100 KB`) + `<codepoint>.static.webp` (`<= 15 KB`, **tổng dung lượng toàn thư mục `<= 10 MB`**), kèm `_headers` `Cache-Control: public, max-age=31536000, immutable` + `X-Content-Type-Options: nosniff` (giữ nguyên CSP `img-src 'self'`, `0` request ra bên thứ ba) và xuất `catalog.json` trực tiếp vào thư mục `go:embed` của Core API.
  - Ghi nguồn `CC BY 4.0` tại `THIRD_PARTY_NOTICES.md` (gốc repo), `apps/web/public/THIRD_PARTY_NOTICES.txt` (`/THIRD_PARTY_NOTICES.txt`) và dòng ghi nguồn cuối tab Sticker.
- **Mô hình Dữ liệu (`000060`), Feature Control & Contract (`Q1`, `Q2`, `Q5`)**:
  - Mở rộng `tutorhub.message_embeds` qua migration `000060_message_embed_stickers` (`ADD COLUMN sticker_id text`, cập nhật `CHECK message_embeds_kind_valid` cho nhánh `kind = 'sticker'`, giữ nguyên bảng insert-only với quyền runtime `SELECT, INSERT`).
  - Đăng ký cờ tính năng `chat_stickers` mặc định **BẬT (`default_enabled: true`)**; hỗ trợ gửi và đọc sticker ở **cả Tab Tin nhắn (`direct`, `class`) lẫn Chat Phòng học trực tuyến (`room` — `ClassroomChatPanel`)**, kế thừa toàn bộ kiểm tra quyền `authorizeMessageWrite` (`ADR-0042`) và fingerprint idempotency tách miền `\x00embed:sticker\x00` (`ADR-0046`).
  - Cung cấp `GET /api/v1/conversations/sticker-packs` (`ETag`, `Cache-Control: private, max-age=300`) và chiếu URL ảnh từ manifest phía server theo vòng đời `active | retired | removed`.
- **Giao diện `ChatExpressionPicker` & Bảo vệ CPU**:
  - Hộp chọn biểu cảm có `tablist` `Sticker | Emoji` (tái dùng nguyên `ClassroomEmojiPicker`, tìm kiếm không dấu `vi`/`en`, hàng `Gần đây` xóa khi đăng xuất, bấm gửi ngay không mất chữ đang gõ dở).
  - Bảo vệ CPU: lưới picker mặc định hiển thị khung tĩnh `static_url` và chỉ phát `animated_url` khi hover/focus; luồng tin nhắn dùng `<picture>` cho `prefers-reduced-motion: reduce` kết hợp `IntersectionObserver` tự chuyển sticker ngoài khung nhìn về `static_url`.

### Checkpoint `SHELL-TOPBAR-SETTINGS-01` & `MSG-AVATAR-SEARCH-CLASSIN-01` (F1–F4) Bộ Lọc Hội thoại Kiểu Zalo (`Phân loại ▾`), Thanh Cuộn Tự Ẩn & Gỡ Topbar Desktop Chuyển Về `Thiết lập > Hệ thống` (`DONE`) — 2026-11-28

Nhóm Frontend triển khai 4 hạng mục tinh chỉnh UX `F1–F4` theo yêu cầu trực tiếp của chủ dự án (`71` ảnh cột Tin nhắn + `13` ảnh Shell/Settings); Trưởng nhóm kỹ thuật bổ sung lưu cờ ngôn ngữ thiết bị thuần UI `tutorhub.language`, đồng bộ thêm bộ E2E `apps/web/e2e/*` (`home-p312`, `calendar-p302c/d`, `calendar-route`), chạy độc lập toàn bộ cổng kiểm chứng và phát hành live lên `https://tutorhub.vn`:

- **F1 — Thanh Lọc Hội thoại 1 Dòng Chuẩn Zalo (`ConversationsPage.tsx`, `ConversationsPage.css`, `i18n.tsx`)**:
  - Thay 5 chip viền bằng thanh lọc phẳng cao `35px` luôn nằm trọn trên **1 dòng** ở mọi độ rộng `320px–1440px` (`vi`/`en`): gồm 2 tab chữ `Tất cả` và `Chưa đọc` (kèm badge số đếm, gạch chân `2px` khi chọn, cố định `font-weight: 600` chống nhảy hàng) kết hợp nút `Phân loại ▾` căn phải mở `MenuRadioGroup` phi modal (`modal={false}`, `0` lỗi Axe `aria-hidden-focus`) chứa `Lớp học`, `Trực tiếp` và `Phòng trực tuyến` (khi chọn hiện tên loại kèm `aria-label="Phân loại: {loại}"`, cắt chữ `…` thay vì xuống dòng); đưa độ rộng cột trái về đúng chuẩn `minmax(19.5rem, 21.5rem)` (`minmax(17.5rem, 19.5rem)` ở `<= 1100px`).
- **F2 & F3 — Tinh giản Khung Soạn Tin & Thanh Cuộn Tự Ẩn (`ConversationMessages.tsx`, `autoHideScrollbars.ts`, `styles.css`)**:
  - Xóa nhãn đếm ký tự hiển thị `.conversation-composer__count` (`0/4000 ký tự`) nhưng vẫn giữ nguyên kiểm tra giới hạn `4000` ký tự / `16 KiB` khi gửi.
  - Bổ sung `useAutoHideScrollbars()` (1 listener `scroll` `capture + passive` dùng chung trên `document`, gắn `data-scrolling` cho `.scroll-autohide` và tự ẩn sau `900ms` dừng cuộn, giữ nguyên `scrollbar-width: thin` nên không xô lệch layout, có fallback `::-webkit-scrollbar` và trả về thanh cuộn hệ thống khi `forced-colors: active`) áp cho danh sách hội thoại, luồng tin nhắn, bảng lối tắt tìm kiếm và menu `AppSidebar`.
- **F4 — Gỡ Thanh Header Desktop (`.app-topbar`) & Thẻ `Thiết lập > Hệ thống` (`AppShell.tsx`, `SystemSettingsCard.tsx`, `ProfileSettingsPage.tsx`, `onlineStatus.ts`, `i18n.tsx`)**:
  - Ẩn `.app-topbar` trên desktop (`>= 681px`, `--msg-offset: 0` mở rộng tối đa chiều cao làm việc toàn màn hình); trên điện thoại (`<= 680px`) giữ thanh mảnh chỉ gồm nút mở ngăn kéo `☰` và tên trang; giữ nguyên banner cảnh báo mất mạng toàn cục `.connectivity-notice`.
  - Bổ sung `SystemSettingsCard` ở đầu trang `/app/settings` (hiển thị ngay cả khi hồ sơ đang tải hoặc lỗi mạng để luôn đăng xuất / đổi ngôn ngữ được) gồm: `Ngôn ngữ` (lưu cờ thuần giao diện `tutorhub.language` vào `localStorage` khi chọn `en`, tự xóa khóa khi về mặc định `vi`, không chứa PII hay token), `Kết nối` (`role="status"`), `Thông báo` (`NotificationBell` đọc qua `SystemSettingsProvider` từ `AppShell` nên không phát sinh request capabilities thừa) và `Phiên đăng nhập` (`Đăng xuất`). Đồng bộ toàn bộ E2E đăng xuất & chọn ngôn ngữ (`auth-02/03/08`, `p2-08`, `home-p312`, `calendar-*`).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1639/1639`** trên `146` file, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle`, Go `40` package), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`), và Chromium Playwright (`msg-composer-tools-01`, `home-p312`, `calendar-p302c`, `calendar-p302d`, `calendar-route`) đều PASS (`0` lỗi Axe).

### Checkpoint `MSG-AVATAR-SEARCH-CLASSIN-01` Thiết kế lại Hệ Avatar (Người dùng Mặc định Kiểu Zalo, Lớp học & Phòng học Dùng Ảnh nền Kiểu ClassIn) & Chuẩn hóa Tìm kiếm / Chip Lọc Cột Tin nhắn (`DONE`) — 2026-11-28

Nhóm Frontend hoàn thành nghiên cứu đối chiếu thực tế Zalo PC & ClassIn (`RESEARCH.md` + `63` ảnh bằng chứng trực quan) và triển khai trọn bộ `MSG-AVATAR-SEARCH-CLASSIN-01` (`0` thay đổi DB/Backend/OpenAPI, `0` npm dependency mới); Trưởng nhóm kỹ thuật rà soát diff/a11y/`forced-colors`, chạy độc lập toàn bộ cổng kiểm chứng và phát hành live lên `https://tutorhub.vn`:

- **Avatar Người dùng Mặc định Chuẩn Zalo (`UserAvatar.tsx`, `ConversationMessages.tsx`, `AppSidebar.tsx`, `styles.css`, `App.test.tsx`)**:
  - Bổ sung component dùng chung `UserAvatar` (`xs 22px`, `sm 32/36px`, `md 42px`, `lg 64px`, hỗ trợ sẵn prop `src` kèm fallback tự động về hình mặc định khi ảnh lỗi): hình tròn nền xám trung tính `#cfd5de` (dark mode `#3a4352`), viền nội mảnh `1px` tách nền trắng & hàng đang chọn `#e8f1f8`, bên trong là silhouette đầu–vai màu trắng đặc cắt khít theo cung đáy vòng tròn qua `<clipPath>` (hỗ trợ đầy đủ `forced-colors: active` với `1px solid CanvasText`).
  - Thay thế đồng bộ toàn bộ chữ viết tắt nền pastel ở danh sách hội thoại `direct`, header khung chat `direct` (giữ nguyên chấm xanh `.conversation-presence-dot`), khối chào đầu hội thoại `lg`, tin nhắn đến, thẻ `Danh thiếp`, menu `@Nhắc tên` và ô tài khoản cuối `AppSidebar`.
- **Ảnh bìa Lớp học & Phòng học / Lớp tạm thời Chuẩn ClassIn (`ClassCoverArt.tsx`, `ConversationAvatar`, `ConversationsPage.css`)**:
  - Hợp nhất hiển thị ảnh bìa bo góc vuông (`8px / 10px / 14px` kèm viền nội mảnh và huy hiệu tròn xanh lá góc dưới phải: icon `Users` cho `class`, `Video` cho `room`) cho **cả `kind === "class"` lẫn `kind === "room"`**: hội thoại gắn `class_id` dùng chung đúng `coverFor(class_id)` của lớp; phòng độc lập / lớp học tạm thời lấy ảnh bìa ổn định theo `defaultCoverTheme(media_space_id ?? id)`.
  - Vẽ lại toàn bộ `8` chủ đề trong `ClassCoverArt.tsx` (giữ nguyên `8` khóa `ClassCoverTheme` tương thích `localStorage`) với bầu trời giàu sắc độ và trọng tâm hội họa nằm gọn ở vùng vuông trung tâm (`x = 70..250`), sắc nét không bệt trắng ở cả thẻ lớp lớn lẫn thumbnail `36px–64px`.
- **Sửa Triệt để Lỗi Cắt Khuất Chip Lọc & Chuẩn hóa Chế độ Tìm kiếm Kiểu ClassIn (`ConversationsPage.tsx`, `ConversationsPage.css`)**:
  - Đặt `flex: 0 0 auto` cho toàn bộ phần tử cố định đầu cột `.conversation-list-panel` và chuyển `.conversation-filters` sang `flex-wrap: wrap` (`min-height: 28px`, `padding: 0 9px`, `gap: 5px`, `font-weight: 600` cố định chống nhảy hàng, cột trái `minmax(19.5rem, 21.5rem)` ở desktop và `minmax(17.5rem, 20.5rem)` ở `941–1100px`): `4` chip mặc định nằm trọn 1 hàng không cắt viền ở `1440/1280/1024/375/320px` (`vi`/`en`), chip thứ `5` tự xuống dòng gọn.
  - Chuẩn hóa 3 trạng thái tìm kiếm chuẩn ClassIn: (1) Để nguyên hiện thanh Tìm + chip lọc + danh sách; (2) Focus vào ô Tìm khi chưa gõ chữ chuyển sang bảng gợi ý tìm kiếm nhanh toàn chiều cao (`.conversation-shortcuts--panel`), ẩn tạm chip lọc & danh sách bằng `hidden` (kèm `.conversation-list-panel > [hidden] { display: none }`) để bảo toàn vị trí cuộn; (3) Khi gõ từ khóa hiện lại chip lọc + kết quả khớp + khối `Lối tắt` nằm bên trong vùng cuộn; `Escape` / nút `✕` thoát gọn 1 bước.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1637/1637`** trên `145` file, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle`, Go `40` package), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`), Playwright `e2e/msg-composer-tools-01.spec.ts` PASS và `24/24` lượt quét Axe (`1440/1280/1024/860/375/320px`, `vi`/`en`, sáng/tối/`forced-colors`) đạt `0` vi phạm.

### Checkpoint `MSG-COMPOSER-TOOLS-01` Bộ Công cụ Ô Soạn tin (`Chụp màn hình`, `Gửi tệp`, `Danh thiếp`, `Lớp học tạm thời`), Mở rộng Đính kèm Hội thoại & Thẻ Tin nhắn Có Cấu trúc (`000059`, `ADR-0042` Amendment, `ADR-0046`, `DONE`) — 2026-11-28

Nhóm Frontend hoàn thành nghiên cứu đối chiếu ClassIn/Zalo/Teams (`RESEARCH.md`, `DESIGN.md`) và triển khai trọn bộ 3 lát cắt `1A/1B/1C` của `MSG-COMPOSER-TOOLS-01`; Trưởng nhóm kỹ thuật rà soát bảo mật/tenant/thứ tự khóa transaction, ban hành bản sửa đổi `ADR-0042` cùng `ADR-0046` mới, cập nhật `docs/DATABASE.md`, chạy độc lập toàn bộ cổng kiểm chứng, chạy forward migration `000059` (`58 false -> 59 false -> 59 false`) + cấp quyền `SELECT, INSERT` tối thiểu trên Neon staging trước khi Render auto-deploy, và phát hành live lên `https://tutorhub.vn`:

- **Slice 1A — Thanh Công cụ Soạn tin Kiểu ClassIn, Chụp/Cắt Màn hình Trình duyệt, `Ctrl+V` & Kéo–Thả (`conversation-composer/*`, `ConversationMessages.tsx`)**:
  - Sắp xếp thanh công cụ theo đúng thứ tự ClassIn: `Emoji · @Nhắc tên · Chụp màn hình ▾ · Gửi tệp ▾ · Danh thiếp · Lớp học tạm thời`.
  - **Chụp màn hình (`getDisplayMedia`, `Ctrl+Alt+X` bỏ qua `AltGr`)**: hỗ trợ `Chụp màn hình` ngay và `Chụp sau 3 giây` (`selfBrowserSurface: "exclude"`, thanh đếm ngược có nút `Huỷ`), đọc đúng 1 khung hình rồi dừng mọi `MediaStreamTrack` trong `finally`; trình cắt modal `ScreenshotEditor` hỗ trợ cả chuột lẫn bàn phím (`Arrow` / `Shift+Arrow` / `Enter`), xuất `PNG` sắc nét (tự chuyển `JPEG` nếu `> 4.5 MiB`, cạnh dài `<= 2048 px`) và chỉ tải lên hàng chờ khi bấm `Dùng ảnh`.
  - **Menu `Gửi tệp` (`Gửi từ máy` + `Mở kho tài liệu lớp`)**, dán ảnh/tệp `Ctrl+V` (giữ nguyên dán chữ nếu có đồng thời) và kéo–thả tệp vào khung hội thoại.
- **Slice 1B — Mở rộng Đính kèm Mọi Loại Hội thoại (`ADR-0042` Amendment), Migration `000059_message_embeds` & `media.ShareInstantStudySpace` (`ADR-0046`)**:
  - Mở khóa đính kèm ảnh/tệp có kiểm soát (`<= 4` tệp, `5 MiB` ảnh / `10 MiB` tệp, kiểm magic-byte, khử EXIF) cho cả hội thoại `direct` và `class` theo đúng `authorizeMessageWrite` (lớp `archived` trả `409 conversation_read_only`; giữ nguyên kill-switch `conversations` và `OBJECT_STORAGE_ENABLED`).
  - Tạo bảng con insert-only `tutorhub.message_embeds` (`000059`, PK `(tenant_id, message_id)`, FK tổng hợp tới `messages ON DELETE CASCADE`, `memberships`, `media_spaces`, `CHECK` phân nhánh `contact_card | instant_class`, `REVOKE ALL FROM PUBLIC`). Tin mang `embed` có `content = ""`, không đính kèm, giữ nguyên fingerprint idempotency lịch sử cho tin thường, chặn sửa `409 message_not_editable`, và tự ẩn khi thu hồi tin nhắn.
  - **Danh thiếp (`contact_card`)**: chỉ cho chia sẻ chính mình hoặc đối phương đã có hội thoại `direct` cùng tenant; chiếu theo người đọc chỉ gồm `{ available, user_id, display_name }` (`0` rò rỉ email/SĐT; ẩn tên khi rời workspace); mở chat 1-1 qua biến thể `POST /api/v1/conversations/direct` `{ source_message_id }` che giấu `404` nếu người gọi không đọc được tin gốc.
  - **Lớp học tạm thời (`instant_class`)**: gọi `media.ShareInstantStudySpace` trong cùng transaction gửi tin theo thứ tự khóa DAG không vòng lặp (`tenant advisory lock -> conversations -> media_spaces FOR UPDATE -> study_meetings FOR UPDATE -> media_space_members`); xác minh phòng tức thì không gắn lớp do chính người gửi sở hữu, còn hạn, trạng thái `scheduled|open`, rồi cấp quyền thành viên tường minh (`<= 500`, `ON CONFLICT DO NOTHING` giữ nguyên người đã bị `revoked`, ghi `media_space_member.invited.v1` vào outbox/audit) và chiếu `{ media_space_id, title, status, ends_at, remaining_seconds, viewer_can_join }`.
- **Slice 1C — Hộp thoại Danh thiếp / Lớp Tạm Thời & Thẻ Luồng Tin (`ComposerCardDialogs.tsx`, `MessageEmbedCard.tsx`, `ConversationsPage.tsx`)**:
  - Hộp thoại `Gửi danh thiếp` (tìm không dấu, xem trước) và `Lớp học tạm thời` (`15/30/45/60 phút`, khóa idempotency ổn định chống tạo trùng khi retry, tự gọi `startMediaSpace` ngay sau `createMediaSpace` để mở phòng `status = "open"` tức thì; đồng thời nút `Vào lớp` trên thẻ `scheduled` tự mở phòng nếu người bấm là chủ lớp); thẻ trong luồng tin dựng **chỉ từ `message.embed`**, đếm ngược bằng đồng hồ đơn điệu `performance.now()` từ `remaining_seconds`, `aria-live` chỉ đọc mốc `5 phút / 1 phút / hết giờ`, dòng xem trước danh sách hội thoại & trích dẫn trả lời hiển thị `[Danh thiếp] …` / `[Lớp học tạm thời] …`.
  - **Các hạng mục chủ động hoãn sang task sau**: `Gửi từ Tài liệu / Drive` (`MSG-COMPOSER-TOOLS-02`), công cụ vẽ trực tiếp lên ảnh chụp màn hình, chọn người tham gia / `1VN` cho lớp tạm thời và chọn danh thiếp từ roster lớp.
- **Bằng chứng Reviewer kỹ thuật & Hạ tầng Neon Staging**:
  - **Neon Staging (`000059` + Exact Runtime ACL)**: chạy forward-only idempotent `58 false -> 59 false -> 59 false`, cấp đúng `GRANT SELECT, INSERT ON TABLE tutorhub.message_embeds` cho runtime role (`ACL_VERIFY`: `select=true, insert=true, update=false, col_update=false, delete=false, truncate=false, references=false, trigger=false, public_grants=0`; `RUNTIME_SMOKE` trên pooled URL PASS).
  - **Kiểm chứng mã nguồn**: `pnpm verify` PASS (`@tutorhub/web` **`1629/1629`** trên `145` file — tăng `24` unit test mới, `@tutorhub/api-client` `156/156`, `storybook build` PASS, `security:bundle` PASS, Go `40` package + `go vet -tags=integration` PASS; Worker PostgreSQL `17.10` integration `conversation` + `content` gồm `TestPostgresConversationAndMessageRuntimeExactACL` & `TestPostgresComposerAttachmentsContactCardsAndInstantClassShares` PASS), cả 2 cổng bundle PASS (`entryRawBytes = 697,139 / 786,432` B — chỉ tăng `+31` B ở entry chunk, `issues: []`, `yjsCopies = 1`), và Chromium Playwright `e2e/msg-composer-tools-01.spec.ts` **`2/2` PASS** (`0` lỗi Axe, `0` tràn ngang ở `375px`).

### Checkpoint `MSG-HEADER-ZALO-01` Tinh gọn Đầu Khung Hội thoại (`/app/messages/:conversationId`) Phong cách Zalo (`DONE`) — 2026-11-27

Nhóm Frontend hoàn thành tinh chỉnh đầu khung trò chuyện theo phong cách Zalo; Trưởng nhóm kỹ thuật bổ sung hỗ trợ `@media (forced-colors: active)` cho chấm trạng thái, cập nhật đồng bộ kịch bản E2E `e2e/p2-08-core-workflows.spec.ts`, chạy độc lập toàn bộ cổng kiểm chứng và phát hành live lên `https://tutorhub.vn`:

- **Đầu Khung Chat Tối Giản Kiểu Zalo (`ConversationsPage.tsx`, `ConversationsPage.css`, `i18n.tsx`)**:
  - Loại bỏ danh sách thẻ thành viên (`.conversation-participants`) bên phải thanh phụ `Chat` và bỏ nhãn phân loại (`Trực tiếp` / `Lớp học` / `Phòng học`) ở đầu khung hội thoại phải (vẫn giữ nhãn loại ở cột danh sách trái).
  - Thay huy hiệu viền xanh `StatusBadge` bằng dòng chữ xám nhỏ gọn `.conversation-detail-panel__meta` ngay dưới tiêu đề (`Đang hoạt động` hoặc `Chỉ đọc`), kèm chấm tròn xanh lá `.conversation-presence-dot` (`#16a34a`, viền tách nền `2px`, hỗ trợ `forced-colors`) ở góc dưới phải avatar cuộc trò chuyện 1-1 đang mở (tránh chồng chéo với huy hiệu góc có sẵn của avatar lớp `ClassCoverArt`); dọn sạch 2 khóa dịch không còn dùng trong `i18n.tsx`.
- **Đồng bộ Kiểm thử Đơn vị & E2E (`ConversationsPage.test.tsx`, `e2e/p2-08-core-workflows.spec.ts`)**:
  - Cập nhật 4 bài kiểm thử trong `ConversationsPage.test.tsx` và 2 bước kiểm tra luồng hội thoại trong `e2e/p2-08-core-workflows.spec.ts` để xác nhận dòng trạng thái phẳng, chấm xanh ở hội thoại 1-1, không lộ địa chỉ email thành viên trong `.conversation-detail-panel` và `0` lỗi Axe.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1605/1605`** trên `143` file, ESLint `e2e/p2-08-core-workflows.spec.ts` PASS, `security:bundle` `271` file, Go `40` package) và cả 2 cổng bundle PASS (`entryRawBytes = 697,108 / 786,432` B, `issues: []`, `yjsCopies = 1`).

### Checkpoint `NAV-SIDEBAR-SAAS-01` Thiết kế lại Thanh Điều hướng Trái (`AppSidebar` & `WorkspaceSwitcher`) Phong cách SaaS Hiện đại (Cloudflare × ClassIn) (`DONE`) — 2026-11-27

Worker hoàn thành nghiên cứu đối chiếu Cloudflare Dashboard, ClassIn, Linear/Vercel và triển khai trọn bộ `NAV-SIDEBAR-SAAS-01` (`0` thay đổi DB/Backend/OpenAPI, `0` npm dependency mới); Trưởng nhóm kỹ thuật rà soát các bất biến E2E (`p2-08`, `home-p312`), chuẩn hóa định dạng Prettier, đồng bộ `--msg-offset: 64px` trong `ConversationsPage.css` khớp chiều cao `.app-topbar` mới (`64px`), chạy độc lập toàn bộ cổng kiểm chứng và phát hành live lên `https://tutorhub.vn`:

- **Bộ Chuyển Workspace Đầu Sidebar Kiểu Cloudflare & Logo Thương hiệu Tối ưu (`AppSidebar.tsx`, `AppShell.tsx`, `styles.css`, `tutorhub-logo-64.png`)**:
  - Đưa bộ chuyển workspace từ topbar lên đầu sidebar (`min-height: 64px` thẳng hàng 1:1 với `.app-topbar` `64px`): hiển thị logo thương hiệu `apps/web/public/images/brand/tutorhub-logo-64.png` (`64x64` RGBA thu nhỏ từ `logomoi.png` `455 KB` xuống **`8.6 KB`**, sạch metadata `IHDR/IDAT/IEND`, sắc nét ở `28x28px` trên màn hình `2x`, `alt=""` trang trí không lặp tên thương hiệu cho screen reader), tên workspace đậm, dòng phụ `TutorHub` và icon `ChevronsUpDown`; giữ nguyên `<select>` gốc phủ trong suốt phía trên (`.workspace-select`, `role="combobox"`, `aria-busy`, `disabled`) để bảo toàn 100% ngữ nghĩa bàn phím, trình đọc màn hình và bộ kiểm thử `p2-08-core-workflows.spec.ts`. Khi chỉ có 1 workspace hiển thị tên tĩnh; khi chưa có workspace hiển thị liên kết `Chọn hoặc tạo workspace` kèm logo thương hiệu.
- **Điều hướng Phân Nhóm Có Biểu tượng & Trạng thái Active Chuẩn `[aria-current="page"]`**:
  - Giữ nguyên bộ lọc phân quyền `getVisibleNavigationItems` trong `routes.tsx`, gom thành 3 nhóm hợp lý: mục gốc không nhãn (`Tổng quan`), **`Học tập`** (`Lớp học`, `Tin nhắn`, `Lịch`) và **`Quản lý`** (`Workspace`, `Thiết lập`) kèm icon `lucide-react` `18px` nét `1.75`; nhóm bị lọc rỗng theo quyền/tenantless tự ẩn luôn cả nhãn nhóm.
  - Định kiểu trạng thái active qua `.app-navigation__link[aria-current="page"]` (nền xám bo tròn `--color-surface-subtle`, chữ đậm `650`, icon màu nhấn `--color-accent`), tránh xung đột nối chuỗi `className` của Radix `Slot` khi bọc `Tooltip`.
- **Thu Gọn Icon Rail Trên Desktop (`60px`) & Ngăn Kéo Mobile Có Khóa `inert`**:
  - Trên desktop (`> 680px`), nút `Thu gọn / Mở rộng thanh bên` ở đáy chuyển mượt sidebar sang cột icon `3.75rem` (`60px`) có `Tooltip` bên phải (`TooltipProvider` nội bộ), giữ nguyên accessible name và lưu lựa chọn qua khóa cờ giao diện thuần `tutorhub.sidebar-collapsed` (mặc định mở rộng không ghi storage, xóa khóa khi mở lại).
  - Trên mobile (`<= 680px`), ngăn kéo có lớp phủ `--color-overlay`, nút đóng `×` nhận focus khi mở, khóa `inert` lên `.skip-link` + `.app-workspace` và khóa cuộn trang `body:has(.app-sidebar--open)`; bấm `Escape`, lớp phủ hoặc nút `×` đều đóng ngăn kéo và trả focus về nút mở trên topbar. Hỗ trợ đầy đủ `prefers-reduced-motion: reduce` và `@media (forced-colors: active)`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1605/1605`** trên `143` file — tăng `14` unit test mới trong `AppSidebar.test.tsx`, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle` `271` file, Go `40` package), Playwright `home-p312.spec.ts` PASS (`0` lỗi Axe) và cả 2 cổng bundle PASS (`entryRawBytes = 697,108 / 786,432` B, `issues: []`, `yjsCopies = 1`).

### Checkpoint `MSG-WELCOME-3D-01` Slide Chào mừng 3D Isometric Lơ lửng Kiểu Zalo PC ở Khung Trống Tab Tin nhắn (`/app/messages`) (`DONE`) — 2026-11-27

Nhóm Frontend hoàn thành nghiên cứu đối chiếu Zalo PC Welcome Tour, Discord/Telegram/Linear/Figma onboarding và triển khai trọn bộ `MSG-WELCOME-3D-01` (`0` thay đổi DB/Backend/OpenAPI, `0` npm dependency mới, `0` sao chép vector bản quyền từ ảnh tham chiếu `Mau2`); Trưởng nhóm kỹ thuật rà soát bản quyền/bảo mật/a11y/hiệu năng 60fps, chạy độc lập toàn bộ cổng kiểm chứng và phát hành live lên `https://tutorhub.vn`:

- **Bố cục Chào mừng Kiểu Zalo PC & Tải Lười Đúng Ngữ cảnh (`ConversationsPage.tsx`, `ConversationsPage.css`)**:
  - Khi mở `/app/messages` chưa chọn cuộc trò chuyện trên màn hình desktop (`>= 860px`), khung phải hiển thị trình chiếu chào mừng gồm tiêu đề `Chào mừng đến với TutorHub!`, mô tả ngắn, sân khấu 3D, tiêu đề tính năng màu xanh `#1d4ed8` (`6.70:1`), mô tả có nhấn chữ đậm, nút CTA hình viên thuốc, mũi tên `‹ ›`, chấm phân trang và nút `Tạm dừng / Phát`.
  - Màn hình `< 860px` giữ nguyên `EmptyState` gọn nhẹ và không tải chunk `MessagesWelcomeCarousel` (`React.lazy` + `useSyncExternalStore` theo `matchMedia("(min-width: 860px)")`; `Suspense` fallback giữ kích thước cố định `--mw-total-h` nên `CLS = 0`).
- **6 Cảnh Minh họa 3D Isometric Đa Lớp Tự Dựng 100% & Hiệu ứng Lơ lửng (`welcomeScenes.tsx`, `MessagesWelcomeCarousel.css`, `useTiltParallax.ts`)**:
  - Xây dựng hàm chiếu hình học isometric `30°` thuần toán học (`iso([x, y, z])`, `onPlane`, `<Box />`) với nét mảnh `#2b3240`, bảng màu xám lam mát kết hợp điểm nhấn xanh chanh `#c6f432` và xanh TutorHub `#3b82f6` — tách mỗi cảnh thành **5–6 chi tiết SVG độc lập + 3 hạt trang trí** trên các mặt phẳng chiều sâu `translateZ(-30px .. +90px)` (`preserve-3d`, `perspective: 1100px`).
  - Chỉ biến thiên `transform` và `opacity` trên compositor: từng chi tiết lơ lửng lệch pha (`mw-float`), bóng đổ dưới sàn co giãn đối xứng (`mw-shadow`), chi tiết cơ khí xoay tròn/lắc nhẹ (`mw-spin`, `mw-swing`), hiệu ứng tách–ghép 3D khi chuyển slide (`mw-assemble`, `mw-disperse`), và nghiêng theo chuột tối đa `±6°` qua `requestAnimationFrame` ghi biến CSS `--mw-tx` / `--mw-ty` (`0` lần React re-render khi di chuột, bỏ qua cảm ứng `touch`).
- **Lọc Tính năng Thật Theo `TenantCapabilities` & Chuẩn WAI-ARIA APG Carousel / WCAG 2.2.2 (`MessagesWelcomeCarousel.tsx`)**:
  - Chỉ giới thiệu tính năng thật của TutorHub và tự lọc theo `capabilities.data?.features`: `Nhắn tin lớp học & trò chuyện riêng` (mở hộp thoại tạo hội thoại sẵn có; tự disable kèm `aria-describedby` lý do khi workspace khóa quyền), `Phòng học trực tuyến`, `Bảng trắng cộng tác` (`classroom_whiteboards.enabled`), `Tài liệu & trình chiếu PDF` (`classroom_files_tool.enabled`), `Lịch học & nhắc lịch` (`/app/calendar`), và `Code cùng nhau trong lớp` (`classroom_code_tool.enabled`).
  - Đạt chuẩn WAI-ARIA APG Carousel (`role="region"`, `aria-roledescription`, từng slide `role="group"` gắn `inert` + `aria-hidden="true"` khi ẩn, chỉ render SVG cảnh đang hiển thị, điều hướng phím `← / →`, `aria-live="off"` khi tự chạy và `"polite"` khi dừng). Tự chuyển sau `6s` bằng `setTimeout` có dọn sạch khi unmount; tự tạm dừng khi hover, tab ẩn (`document.hidden`), khuất khung nhìn (`IntersectionObserver`) hoặc khi focus vào bên trong; tôn trọng tuyệt đối `prefers-reduced-motion: reduce`, `[data-theme="dark"]` và `@media (forced-colors: active)`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1591/1591`** trên `142` file — tăng `15` unit/integration test mới, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle` `270` file, Go `40` package) và cả 2 cổng bundle PASS (`entryRawBytes = 691,892 / 786,432` B — chỉ tăng `+147` B ở entry chunk, chunk riêng `MessagesWelcomeCarousel` tách độc lập, `issues: []`, `yjsCopies = 1`).

### Checkpoint `MSG-CLASSIN-TEAMS-01` Thiết kế lại Toàn diện Tab Tin nhắn (`/app/messages` & `/app/messages/:conversationId`) Phong cách Trắng ClassIn × Microsoft Teams (`DONE`) — 2026-11-27

Nhóm Frontend hoàn thành nghiên cứu đối chiếu 4 màn hình thực tế của Microsoft Teams v2 Chat và ClassIn `Tin nhắn` (`ref-01` → `ref-04`) và triển khai trọn bộ `MSG-CLASSIN-TEAMS-01` (`0` thay đổi DB/Backend/OpenAPI, `0` npm dependency mới); Trưởng nhóm kỹ thuật rà soát bảo mật/quyền riêng tư/a11y/bundle, chạy độc lập toàn bộ cổng kiểm chứng và phát hành live lên `https://tutorhub.vn`:

- **Bố cục 2 Cột Mặt Phẳng Trắng Liền Mạch (`ConversationsPage.css`, `styles.css`)**:
  - Mở rộng mặt phẳng trắng `#ffffff` sang `.app-workspace:has(.conversations-page)` (thích ứng hoàn chỉnh với `[data-theme="dark"]` và `forced-colors`), phân tách Cột Danh sách trái (`~320px`) và Khung Hội thoại phải (`minmax(0, 1fr)`) bằng đường kẻ mảnh `1px #eceff3` cuộn độc lập toàn chiều cao dưới `.app-topbar`; tự chuyển sang chế độ 1 khung master–detail kèm nút `← Tin nhắn` dưới `860px` (`0` tràn ngang ở `320px`).
- **Cột Danh sách Hội thoại, Lối tắt Tìm kiếm & Nhóm `Đã ghim` (`ConversationsPage.tsx`, `conversationPreferences.ts`, `session.tsx`)**:
  - Đặt `.conversations-page__header` (`Tin nhắn` `20px` + làm mới + nút `Bắt đầu trò chuyện`) gọn đầu cột trái; ô tìm kiếm viên thuốc bỏ dấu tiếng Việt (`NFD` + `Đ/đ → d`) hiển thị khối **Lối tắt tìm kiếm nhanh** chuẩn ClassIn khi focus (`Nhắn tin trực tiếp bằng email ↗` tự điền email nếu khớp, `Tìm hoặc tham gia lớp học ↗` → `/app/classrooms`).
  - Hàng chip lọc kiểu Teams (`Tất cả`, `Chưa đọc` + số đếm, `Lớp học`, `Trực tiếp`, `Phòng trực tuyến`), nhóm thu/mở `▾ Đã ghim` / `▾ Trò chuyện` lưu theo khóa `tutorhub.conversation-prefs:<tenantId>:<userId>` (chỉ ghi khi thao tác, tự `removeItem` khi về mặc định, không lưu nội dung/nháp tin nhắn và xóa sạch khi đăng xuất trong `clearPrivateSessionCache`), kèm avatar đồng bộ toàn hệ thống (`ClassCoverArt` bo vuông + chấm xanh lá cho lớp học; avatar tròn phẳng pastel 2 chữ cái `ROOM-TILE-TEAMS-01` cho trực tiếp; ô video cho phòng trực tuyến).
- **Khung Hội thoại, Thanh Phụ `Chat | Vào lớp học ↗`, Trích dẫn Trả lời & Chỉnh sửa/Thu hồi (`ConversationMessages.tsx`, `ConversationQuote.ts`)**:
  - Đầu khung giữ tự động `.focus()` vào `<h2>` khi chọn hội thoại, tích hợp nút `Vào lớp học ↗` / `Vào phòng học ↗`, tìm kiếm ngay trong luồng, ghim hội thoại và thanh phụ `Chat | Vào lớp học ↗ | Kho tài liệu lớp ↗` kèm danh sách `.conversation-participants` chỉ hiện `display_name` (`0` rò rỉ email).
  - Thẻ chào mừng `"Lớp học mới bắt đầu từ đây"` khi hội thoại lớp chưa có tin nhắn (`Thêm thành viên` & `Quản lý buổi học`); dải ngày `role="presentation"` nằm bên trong `<li key={message.id}>` (giữ nguyên tỉ lệ `1:1` giữa `listitem` và mảng tin nhắn), gom nhóm tin liên tiếp cùng người gửi trong `5 phút`, trả lời trích dẫn qua khối đầu `> Tên: ...` dựng lại thành thẻ trích dẫn có vạch dọc, cùng hành động `Sao chép`, `Chỉnh sửa` (`PATCH`) và `Thu hồi` (`DELETE` có xác nhận cho tác giả hoặc moderator).
- **Khung Soạn thảo Bo Tròn, `ClassroomEmojiPicker`, `@Nhắc tên` & Đính kèm An toàn**:
  - Khung composer trắng bo `16px` tự co giãn (giữ `Ctrl/Cmd+Enter` và retry idempotent `client_message_id`), tích hợp bảng chọn `ClassroomEmojiPicker` giao diện sáng, menu `@Nhắc tên`, đính kèm tệp/ảnh qua `prepareChatImage` (tự khử EXIF/GPS khi `can_upload_attachments === true`, thu hồi `URL.revokeObjectURL` khi unmount), lối tắt mở Kho tài liệu lớp, nút gửi tròn chuyển xanh lá `#15803d` (`5.02:1`) khi có nội dung và thanh khóa lịch sự khi cuộc trò chuyện ở chế độ chỉ đọc.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1576/1576`** trên `141` file — tăng `28` unit test mới, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle` `267` file, Go `40` package) và cả 2 cổng bundle PASS (`entryRawBytes = 691,745 / 786,432` B — giảm thêm `~69 KB` nhờ tách chunk dùng chung, `issues: []`, `yjsCopies = 1`).

### Checkpoint `CLASS-CLASSIN-UI-01` Thiết kế lại Toàn diện Tab Lớp học, Thẻ Lớp, Chi tiết Lớp 3 Cột & Hệ thống Hộp thoại Phong cách Trắng ClassIn (`DONE`) — 2026-11-27

Nhóm Frontend hoàn thành nghiên cứu đối chiếu 8 màn hình thực tế của ClassIn (`ref-01` → `ref-08`) và triển khai trọn bộ `CLASS-CLASSIN-UI-01` (`0` thay đổi DB/Backend/OpenAPI, `0` npm dependency mới); Trưởng nhóm kỹ thuật rà soát bảo mật/a11y/bundle, đồng bộ `App.test.tsx` với luồng `Tùy chọn nâng cao`, nối hàm dọn sạch `tutorhub.classroom-prefs:` khi đăng xuất trong `session.tsx`, chạy độc lập toàn bộ cổng kiểm chứng và phát hành live lên `https://tutorhub.vn`:

- **Mặt Phẳng Trắng Tinh Khiết Chuẩn ClassIn & Loại Bỏ Hoàn Toàn To-do List (`ClassroomPages.css`, `styles.css`)**:
  - Áp mặt phẳng trắng `#ffffff` khu trú riêng cho `/app/classrooms` và `/app/classrooms/:classId` qua `.app-workspace:has(.classroom-page, .classroom-detail)` (không ảnh hưởng visual snapshot của trang Lịch `/app/calendar` hay các route khác), đường phân tách mảnh `1px #eceff3`, nút CTA pill đen `#14161a` (`18.11:1`), nhấn xanh lá đạt chuẩn WCAG AA (`#15803d` / trắng `5.02:1`), hỗ trợ đầy đủ `[data-theme="dark"]`, `@media (forced-colors: active)` và `prefers-reduced-motion`; loại bỏ hoàn toàn cột To-do list ở cả 2 trang.
- **Tab Lớp học (`/app/classrooms`) & Lưới 4 Cột Thẻ Lớp Nghệ thuật (`ClassroomPages.tsx`, `ClassCoverArt.tsx`, `classroomPreferences.ts`)**:
  - Thanh công cụ 1 hàng tối giản: dropdown `Tất cả ▾` (bổ sung mục `Đã ghim`), ô tìm kiếm viên thuốc không phân biệt dấu tiếng Việt, nút `Tham gia bằng mã`, menu thao tác nhanh `⊕` (`Tham gia lớp`, `Tham gia buổi học công khai`, `Tạo buổi học công khai`, `Quản lý & mời thành viên workspace`) và nút pill đen `+ Tạo lớp học` (vẫn ẩn toàn bộ khi danh sách lớp trả `401/403/404`), kèm dải nhắc mảnh cho các buổi học công khai đang mở/sắp diễn ra trong 2 giờ.
  - Lưới `4/3/2/1` cột thẻ lớp học với **8 chủ đề ảnh bìa phong cảnh SVG nội tuyến** (`0` request mạng ngoài), avatar lớp bo vuông `44px` chồng lên mép dưới trái ảnh bìa kèm chấm huy hiệu vai trò xanh lá (`#16a34a` + icon người), và menu `⋯` (`Ghim / Bỏ ghim`, `Mời thành viên`, `Chi tiết lớp`, `Cài đặt lớp`). Dữ liệu ghim & ảnh bìa lưu theo khóa `tutorhub.classroom-prefs:<tenantId>:<userId>`, chỉ ghi khi người dùng thao tác, tự `removeItem` khi về mặc định và tự xóa sạch khi đăng xuất.
- **Bộ 4 Hộp thoại Phong cách ClassIn Nối 100% API Thật (`CreateClassDialog`, `ClassJoinDialog.tsx`, `ClassQuickInviteDialog.tsx`, `PublicStudySessionDialogs.tsx`)**:
  - **Tạo lớp học 1 bước (`ref-07`)**: Chỉ cần nhập `Tên lớp` và chọn ảnh bìa — tự động sinh `Mã lớp` hợp lệ từ tên tiếng Việt (`deriveClassCode`, tự gắn hậu tố thử lại 1 lần khi `POST` gặp `409` trùng mã tự sinh); các trường tùy chỉnh cũ đặt gọn dưới mục mở rộng `Tùy chọn nâng cao`.
  - **Tham gia lớp bằng mã/liên kết (`ref-05`) & Mời nhanh (`ref-06`)**: Thanh nhập hình viên thuốc có nút nằm gọn trong viền, giữ nguyên bất biến bảo mật chỉ lưu token trong `useRef` + body request; hộp thoại mời nhanh nạp qua `React.lazy` hỗ trợ thêm trực tiếp theo email và tạo liên kết mời (mặc định 7 ngày / 30 lượt).
  - **Tạo & Tham gia buổi học công khai (`ref-04`, `ref-05`)**: Nạp qua `React.lazy`, nối trực tiếp vào `StudyMeeting` + `launchMediaSpace` thật (`Ngay bây giờ` mở thẳng `/app/media/spaces/:id/prejoin`, `Hẹn giờ` hiển thị thẻ xác nhận & sao chép mã; hộp thoại tham gia liệt kê buổi học sắp tới và xác thực chặt liên kết phòng chờ cùng origin, không có công tắc giả).
- **Trang Chi tiết Lớp học 3 Cột (`ClassroomDetailPage`, `ClassSessionPanel.tsx`)**:
  - Bố cục 3/2/1 cột đáp ứng theo `@container` vùng nội dung: cột trái gồm định danh lớp + `tablist` dọc 4 mục (`↑↓←→` & đồng bộ `?tab=`); cột giữa gồm banner ngang `152px` có nút đổi ảnh bìa, viên thuốc lọc buổi học, nút đảo thứ tự, nút pill đen `+ Lên lịch buổi học`, 2 thẻ hành động nhanh màu pastel (`#eef6ff` & `#f5f0ff`) và danh sách buổi học dạng hàng phẳng; cột phải gồm `Thành viên` (không gọi API roster với học sinh tránh `403`), `Thông tin lớp` (sao chép mã lớp 1 chạm) và `Trò chuyện lớp` (`Mở trao đổi lớp`).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1548/1548`** trên `139` file — tăng `21` unit test mới, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle`, Go `40` package) và cả 2 cổng bundle PASS (`entryRawBytes = 760,726 / 786,432` B, `issues: []`, `yjsCopies = 1`).

### Checkpoint `ROOM-TILE-TEAMS-01` Khung Video Phẳng Sáng Phong Cách Microsoft Teams (Fluent 2 Pastel), Chữ Viết Tắt 2 Ký Tự & Chuyển Đổi Avatar Sang Icon Người Khi Bật Mic (`DONE`) — 2026-11-27

Nhóm Frontend hoàn thành nghiên cứu đối chiếu thực tế Microsoft Teams (Fluent 2 Avatar / Light Stage) — Google Meet — Zoom và triển khai trọn bộ `ROOM-TILE-TEAMS-01` (`0` npm dependency mới); Trưởng nhóm kỹ thuật kiểm tra trực quan ảnh chụp E2E, rà soát bảo mật/cleanup sự kiện LiveKit, chạy độc lập cổng kiểm chứng tổng thể và phát hành live lên `https://tutorhub.vn`:

- **Nền Khung Video Pastel Sáng Dịu, Phẳng, Trơn (`.media-p405-tile`, `ClassroomRoomStage.css`)**:
  - Loại bỏ toàn bộ nền tối đậm, `radial-gradient` bóng sáng tâm, `inset` highlight và bóng đổ dày; chuyển sang 8 tông nền phẳng sáng dịu (`Mint Mist #e6f3ed`, `Rose Tint #f8e9e7`, `Sage Mist #ebeee7`, `Lavender Tint #edebf8`, `Ice Blue #e6eff8`, `Warm Alabaster #f6efe4`, `Aqua Tint #e3f2f3`, `Blush Mist #f7eaf0`, độ chói `L = 0.84–0.87` êm mắt cho buổi học 90 phút) kèm viền mảnh `1px` đồng tông (riêng `screen_share` và `<video>` thật giữ nền `#0b0d13` không ám màu).
  - Nhãn tên góc dưới trái chuyển sang viên xám than phẳng `rgb(36 40 48 / 78%)` chữ trắng (`>= 7.21:1` trên mọi nền kể cả khung camera trắng tinh) kèm icon trạng thái `Mic` / `MicOff` (`aria-hidden="true"`, giữ nguyên `textContent === displayName`).
- **Avatar Tròn Phẳng Mịn & Hàm Chữ Viết Tắt 2 Ký Tự `participantInitials()` (`classroomSignals.ts`, `ClassroomPeoplePanel.tsx`)**:
  - Bỏ sạch hiệu ứng quả cầu nổi 3D (`box-shadow: none`, `text-shadow: none`), đồng bộ 8 cặp `--avatar-bg` / `--avatar-fg` tương phản cao (`5.79:1` → `7.87:1`, vượt xa chuẩn WCAG AA `4.5:1`) dùng chung 1:1 giữa ô video và ngăn `Người tham gia`.
  - Bổ sung `participantInitials()` chuẩn hóa NFC, lọc phần phụ trong ngoặc `(Unverified)` / `[Khách]` và học hàm đầu tên (`ThS.`, `PGS.TS`, `Dr.`, ...), lấy chữ cái đầu của từ đầu + từ cuối theo quy tắc tiếng Việt (`"Đức Huy"` → `"ĐH"`, `"Minh Anh"` → `"MA"`).
- **Khi Bật Mic → Chuyển Avatar Giữa Khung Sang Icon Người Phẳng (`ClassroomMediaShell.tsx`)**:
  - Đọc tức thì trạng thái mic cục bộ từ `useLocalParticipant()` và mic/speaking từ xa qua `useRemoteTileMediaState` (`useSyncExternalStore` lắng nghe `TrackMuted`/`TrackUnmuted`/`TrackPublished`/`TrackUnpublished`/`IsSpeakingChanged` có dọn sạch listener khi unmount) + `audioTrackRefs` + `speakingParticipants` mà **không đổi `key` hay cấu trúc mount (`0` lần remount `<video>`)**.
  - Khi `data-mic-state="on"`, vòng tròn avatar chuyển mượt sang nền xám slate phẳng `#7d838d` chứa `<UserRound strokeWidth={1.75} />` trắng (`3.82:1`), viền ô chuyển `#5f6670`, và khi đang nói (`data-speaking="true"` / `data-lk-speaking="true"`) hiển thị vòng phẳng `#5b5fc7` không xê dịch layout, hỗ trợ đầy đủ `forced-colors` và `prefers-reduced-motion`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1527/1527`**, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle` `258` file, Go `40` package), cả 2 cổng bundle PASS (`issues: []`, `yjsCopies = 1`), và Chromium E2E `p4-05` + `p4-06` + `room-tools-files-01` (**`48/48`** PASS, Axe `0` vi phạm ở chế độ thường & `forced-colors`, `0` remount `<video>`).

### Checkpoint `ROOM-UI-POLISH-01` Nút Xem Toàn Màn Hình & Mở Rộng Sân Khấu (Phong cách Zoom/Teams/Meet), Chuẩn Hóa Tiêu đề `TutorHub`, Bộ Icon Định dạng Tệp `FileTypeIcon` & Tinh Giản Thanh Trình chiếu (`DONE`) — 2026-11-26

Nhóm Frontend hoàn thành nghiên cứu Phase 0 và triển khai trọn bộ `ROOM-UI-POLISH-01` (`0` npm dependency mới); Trưởng nhóm kỹ thuật rà soát bảo mật/bundle/a11y, mở khóa nút `Toàn màn hình` hiển thị thường trực ngay từ khi vào phòng học trên Top Bar (thay vì chờ mở công cụ), chuẩn hóa thuộc tính `data-active` theo WAI-ARIA APG cho hai nút đổi nhãn động từ (`Toàn màn hình` / `Mở rộng sân khấu`), đồng bộ `e2e/p4-05-classroom-shell.spec.ts` và chạy độc lập trọn bộ `pnpm verify`, 2 cổng bundle cùng `76/76` bài Chromium E2E:

- **Chuẩn hóa Thương hiệu `TutorHub` (`apps/web/index.html`, `SignInPage.tsx`)**: Đổi tiêu đề tab trình duyệt sau favicon từ `TutorHub V2` sang `TutorHub`, cập nhật meta description tiếng Việt và đồng bộ các chuỗi hướng người dùng trên trang đăng nhập.
- **Hai Tầng Mở Rộng Không Gian Phòng học (`ClassroomMediaShell.tsx`, `ClassroomRoomStage.css`)**:
  - **Nút `Toàn màn hình` (`Maximize2`/`Minimize2`, `Shift+F`)** đặt ở góc phải Top Bar tách xa nút Rời phòng: gọi trực tiếp `document.documentElement.(webkit)RequestFullscreen()` / `exitFullscreen()` để toàn bộ portal Radix (`Menu`, `Dialog`, `Drawer`, `StudyExportDialog`, tooltip) trên `document.body` vẫn hiển thị nguyên vẹn và `0` lần remount `LiveKitRoom` hay `<video>`; tự đồng bộ `fullscreenchange`, chặn `Shift+F` trong vùng nhập liệu/CodeMirror/modal, có fallback `data-pseudo-fullscreen="true"` khi Fullscreen API bị chặn và tự thoát khi rời phòng.
  - **Nút `Mở rộng sân khấu` (`PanelRightClose`/`PanelRightOpen`, kiểu `Focus on content` của Teams)** khi mở công cụ ở `>= 960px`: ẩn cột camera `256px` bên phải thuần bằng CSS (`.media-p405-classroom--stage-focus`, giữ nguyên node `<video>` đang kết nối) để trả thêm `256px` chiều ngang cho trang đề/bảng trắng/code; đồng thời thu mảnh viên thông báo đồng bộ danh sách lớp.
- **Bộ Icon Định dạng Tệp Giàu Màu Sắc & Làm Gọn `Kho tài liệu` (`FileTypeIcon.tsx`, `DocumentLibrary.tsx`, `ClassFilesPanel.tsx`, `DocumentLoader.tsx`)**:
  - Tạo `FileTypeIcon` phân loại theo MIME + đuôi tệp cho `PDF` (đỏ), `Word` (xanh dương), `Excel/CSV` (xanh lá), `PowerPoint` (cam), `Ảnh` (tím), `Code/Text` (cyan), `Tệp nén` (vàng) và `Audio/Video` đạt chuẩn tương phản trên cả nền sáng, nền tối Liquid Glass và `forced-colors`.
  - Khóa header `Kho tài liệu` trên 1 hàng không rớt dòng (`✕` luôn neo góc trên phải, khử viền focus trắng trên `<h3>`), gom thẻ tệp gọn đẹp kèm công tắc tải ngắn gọn và hiển thị định dạng thân thiện trên `ClassFilesPanel`; bổ sung tự thử lại `700ms` / `1600ms` + nút `Thử lại` trong `DocumentLoader` để triệt tiêu lỗi `404` giả do nhịp đua kết nối phòng lúc mới vào.
- **Tinh Giản Nhãn Nút Phần Trình chiếu (`DocumentViewer.tsx`, `PdfPresentationStage.tsx`, `ClassroomFilesTool.css`)**: Chuyển `Đưa sang Bảng trắng`, `Trình chiếu cho lớp`, chế độ khớp trang (`MenuRadioGroup` `28px`), `Khóa theo dõi`, `Ẩn/Hiện trang` và `Điều khiển trình chiếu` (`26px`) thành các nút icon đồng bộ có `data-tooltip` (giữ nguyên tên truy cập `.classroom-files-sr-only` / `aria-label` và giữ chữ định hướng cho `Trình chiếu lớp | Xem riêng`, tên tệp, số trang, `Theo dõi GV` / `Quay về trang GV`).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1517/1517`** trên `138` file — tăng `47` unit test mới, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle` `258` file, Go `40` package), cả 2 cổng bundle PASS (`entryRawBytes` dưới trần `786,432` B, `LazyDocumentViewer` tăng thêm **`~161.9 KiB` / trần `240 KiB` gzip**, `yjsCopies = 1`, `issues: []`), và `pnpm e2e:media-fixture` (**`76/76`** PASS, Axe `0` vi phạm ở `1440×900` & `320×640` `forced-colors`, `0` remount `<video>`).

### Checkpoint `ROOM-TOOLS-FILES-03B` Giao diện Liên thông Hai Chiều Chat ↔ `Tài liệu`, Ghi chú Học tập Riêng Theo Trang & Xuất PDF Học bài Giữ Nguyên Vector Gốc (`ADR-0045` Slice 3 Hoàn tất 100%, `DONE`) — 2026-11-26

Worker hoàn thành nghiên cứu Phase 0 và triển khai trọn bộ nửa cuối của Slice 3 (`ROOM-TOOLS-FILES-03B` — liên thông Chat ↔ `Tài liệu`, ngăn `Ghi chú riêng` tự lưu CAS theo trang, bộ xuất PDF tăng dần giữ nguyên vector gốc kèm nét chữa bài và phụ lục tiếng Việt nạp động, cùng kịch bản E2E 3 vai trò); Trưởng nhóm kỹ thuật rà soát bảo mật/bundle, gia cố thêm tuân thủ ISO 32000-1 §7.5.8.1 trong `pdfStudyExport.ts` / `pdfStudyReader.ts` (giữ nguyên định dạng `/Type /XRef` stream trong bản cập nhật tăng dần khi tệp gốc dùng `XRef` stream để mở không lỗi trên mọi trình đọc Acrobat, macOS Preview và Chrome PDFium), và chạy độc lập trọn bộ `pnpm verify`, 2 cổng bundle cùng `76/76` bài Chromium E2E:

- **Liên thông Hai Chiều Trò chuyện ↔ `Tài liệu` Không Lộ URL (`documentReference.ts`, `roomChatDocuments.ts`, `ClassroomChatPanel.tsx`, `DocumentShareMenuItem.tsx`)**:
  - Nút **`Chia sẻ vào Trò chuyện (Trang N)`** chèn khối ` ```tutorhub-doc ` chuẩn hóa (chặn khóa trùng JSON, chặn ký tự đường dẫn/URL/query, chỉ chứa `fileId` UUID, `name <= 160` ký tự, `page 1..300`, `mediaType`); `ClassroomChatPanel` dựng thẻ React thuần có nút **`Mở trong Tài liệu`**, còn `openReference` luôn truy vấn lại Kho phòng từ server để kiểm `status === "ready"` và `can_view` thay vì tin dữ liệu trong tin nhắn.
  - Trên đính kèm PDF và hộp xem ảnh trong Chat: mọi thành viên đều bấm được **`Mở trong Tài liệu`** (xem tạm `<= 10 MiB` ngay trong RAM của `ClassroomFilesSession`, tự dọn khi `releaseBytes()`/`clear()`), còn nhân sự giảng dạy có thêm nút 1 chạm **`Lưu vào Kho tài liệu`** (`client_request_id` UUIDv8 xác định theo `SHA-256`) để lưu sang `content_files` `ready` và trình chiếu ngay.
- **Ghi chú Học tập Cá nhân Theo Trang (`roomStudyNotes.ts`, `StudyNotesPanel.tsx`)**:
  - Khả dụng ở cả `Trình chiếu lớp` và `Xem riêng` với cam kết _"Chỉ mình bạn thấy · Tự động lưu 30 ngày"_, tự lưu debounce `800ms` + flush khi đổi trang/đóng ngăn theo CAS `expected_version`, giữ nguyên các trang đang sửa cục bộ khi tải lại sau xung đột `409`, cô lập phím tắt trình xem khi gõ trong `<textarea>` và nhảy nhanh tới từng trang có ghi chú.
- **Xuất PDF Học bài Giữ Nguyên Vector Gốc + Lớp Nét Vẽ Vector (`pdfStudyExport.ts`, `pdfStudyReader.ts`, `pdfStudyImages.ts`, `StudyExportDialog.tsx`, `studyExportSource.ts`)**:
  - Tách trọn bộ ghép PDF vào chunk nạp động `pdfStudyExport-*.js` (`~6.2 KiB` gzip, `0` npm dependency mới); kiểm tra lại quyền tải trên server (`authorizeRoomStudyExport`) ngay cả khi trình duyệt đã có bytes trong RAM, lọc bỏ các trang đang bị giáo viên ẩn (`hiddenPages`) đối với học sinh, và hỗ trợ tải đủ + kiểm `SHA-256` có thanh tiến trình / `AbortController` cho PDF `30–50 MiB`.
  - Hỗ trợ cả PDF bảng `xref` cổ điển lẫn PDF 1.5+ `/Type /XRef` + `/ObjStm` (kể cả hybrid `XRefStm`, giải nén Flate + predictor PNG/TIFF qua `DecompressionStream`): giữ nguyên byte-for-byte toàn bộ phần đầu tệp gốc, bọc `/Contents` gốc trong `q ... Q` rồi vẽ đường nét `pen` và `highlighter` (`/BM /Multiply`, `/ca 0.35`) bằng toán tử vector `m/l/S` khớp chính xác `/MediaBox`/`/CropBox` và `/Rotate` (`0|90|180|270`), kèm phụ lục ghi chú tiếng Việt `2x` DPI và xuất PDF 1 trang từ ảnh `PNG/JPEG/WebP`.
- **Bằng chứng Reviewer kỹ thuật & Hotfix Capabilities / Whiteboard Rollout Live**: `pnpm verify` PASS (`@tutorhub/web` **`1470/1470`**, `@tutorhub/api-client` `156/156`, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle` `258` file, Go `40` package), cả 2 cổng bundle PASS (`entryRawBytes = 723,511` B, `LazyDocumentViewer` tăng thêm **`165,104` B ≈ `161.2 KiB` / trần `240 KiB` gzip**, `documentDynamicChunks = 2`, `yjsCopies = 1`, `issues: []`), `pnpm e2e:media-fixture` (**`76/76`** PASS), bổ sung chiếu đủ 3 khóa tính năng (`code_snippet_library`, `classroom_files_tool`, `classroom_pdf_collaboration`) + 2 hạn mức Code trong `httpapi/feature_control.go` (kèm unit test đối chiếu 1-1 với `Catalog`) và `?.enabled` phòng vệ trên `MediaSpaceRoomPage.tsx` / `TenantFeatureControlsPanel.tsx`, đồng thời mở khóa `FEATURE_CONTROL_ENABLE_CLASSROOM_WHITEBOARD_ROLLOUT` + đếm hạn mức `whiteboard_documents_per_tenant` chỉ trên bảng trắng đang mở thuộc phòng học hoạt động (`document.status <> 'closed' AND space.status IN ('scheduled', 'open')`) để gỡ trần canary `2` bảng cố định thời `P5-COLLAB-20` khi dùng `"Đưa trang / Cắt vùng sang Bảng trắng"` trên các phòng học mới.

### Checkpoint `ROOM-TOOLS-FILES-03A` Hậu phương Ghi chú Học tập Cá nhân (`000058`), Lưu Đính kèm Trò chuyện vào Kho Tài liệu & Dọn Tệp Phòng Hết hạn `30 Ngày` `SKIP LOCKED` (`ADR-0045`, `DONE` — Chờ `03B` để Push Nguyên Khối) — 2026-11-26

Nhóm Backend hoàn thành nghiên cứu Phase 0 và triển khai trọn bộ nửa đầu của Slice 3 (`ROOM-TOOLS-FILES-03A` — SQL migration `000058`, API ghi chú học tập cá nhân theo trang, cầu nối lưu đính kèm Chat vào Kho tài liệu phòng/lớp, tác vụ nền neo hạn `30 ngày` sau đóng phòng + dọn lô `SKIP LOCKED`, OpenAPI + `@tutorhub/api-client` và bộ kiểm thử PostgreSQL `17.12` disposable); Trưởng nhóm kỹ thuật rà soát bảo mật/ACL, vá tương thích Backblaze B2 S3 trên `B2Store.PutVersioned` / `Head` (loại bỏ `If-None-Match: *` vì B2 S3 trả `501 Not Implemented`, giữ `RetryMaxAttempts = 1` dưới khóa `FOR UPDATE` PostgreSQL và nhận diện cả HTTP `404` trên `Head`), chạy độc lập toàn bộ cổng kiểm chứng và ghi commit cục bộ trên `main` (giữ chưa `git push` cho tới khi `03B` xong để migrate nguyên tử `000058` + cấp quyền cột cho `tutorhub_runtime` trên Neon trước khi Render auto-deploy):

- **Migration `000058_room_document_notes_and_retention.{up,down}.sql` & Exact Runtime ACL (`docs/DATABASE.md`)**:
  - Tạo bảng `tutorhub.document_study_notes` theo khóa tự nhiên `(tenant_id, owner_user_id, media_space_id, content_file_id)` với FK tổng hợp tới `tenants`, `memberships`, `media_spaces` và `content_files` (`ON DELETE CASCADE`), `notes_json` chuẩn hóa (`2..98304` B), `byte_length` (`0..65536` B = `64 KiB`), CAS `version > 0`, `expires_at` (`30 ngày`, ghi đè tại chỗ khi hết hạn hoặc lưu mảng rỗng `'[]'` nên `tutorhub_runtime` **không bao giờ cần quyền `DELETE`**), cùng `REVOKE ALL FROM PUBLIC`.
  - Bổ sung hai partial index `content_files_media_space_retention_idx` và `media_spaces_document_retention_closed_idx`; quyền mới của `tutorhub_runtime` chỉ gồm `SELECT`/`INSERT`/`UPDATE` theo cột trên `document_study_notes` và `UPDATE (expires_at)` trên `content_files` (`0` thay đổi cho `tutorhub_collab_worker`).
- **Ghi chú Học tập Riêng Theo Trang & Lưu Tệp Chat 1 Chạm vào Kho Tài liệu (`room_study_note*.go`, `room_chat_import*.go`, `room_document_study.go`, `b2.go`, `openapi/tutorhub.yaml`)**:
  - Triển khai `GET`/`PUT /api/v1/media/spaces/{space_id}/documents/{file_id}/study-note`: `owner_user_id` luôn lấy từ phiên đăng nhập (không nhận ở path/query/body, không lộ ra JSON, không có API cho GV/Admin đọc ghi chú riêng của HS), kiểm tra surrogate UTF-16/NUL trên wire JSON, ràng buộc `1 <= page <= doc.PageCount`, tối đa `200` ghi chú hoạt động/thành viên và CAS `expected_version`.
  - Triển khai `POST /api/v1/media/spaces/{space_id}/documents/from-chat-attachment`: xác minh chặt `conversations.media_space_id = space_id`, `kind = 'room'`, `state = 'attached'` và `message_id IS NOT NULL` (chặn đính kèm `staged`, đã xóa hoặc thuộc hội thoại khác), đọc từ cả `b2` lẫn `inline_dev` (`<= 10 MiB`), chạy `VerifyViewerDocument` trên RAM trước khi giữ quota, phục hồi phiên bản qua `Head` khi mất phản hồi `PUT` và tự hủy intent + xóa object nếu nguồn Chat bị thu hồi giữa lúc ghi.
- **Neo Hạn `30 Ngày` Sau Đóng Phòng & Dọn Lô `FOR UPDATE SKIP LOCKED` (`room_retention.go`, `postgres_room_retention.go`, `main.go`)**:
  - Vòng lặp nền `RunRetentionCleanup` (`5 phút/lần`) neo `expires_at = GREATEST(created_at + 1s, COALESCE(ended_at, cancelled_at, updated_at) + 30 days)` cho tệp `media_space` của các phòng `ended`/`cancelled`, xóa mềm theo lô `SKIP LOCKED` (`deletion_reason = 'retention_expired'`), đóng các phiên multipart `pending` còn mở, hoàn trả đúng `file_count` + `reserved_bytes`/`committed_bytes` theo thứ tự khóa `tenant_id ASC` chống deadlock, rồi xóa `DeleteVersion` / `AbortMultipart` best-effort sau khi commit.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm api:check` PASS, Nhóm Backend PostgreSQL `17.12` disposable suite **`53/53`** test (`8` bài PostgreSQL `57 -> 58 -> 57 -> 58`, exact ACL, cô lập riêng tư, CAS đồng thời, `2` transaction `SKIP LOCKED`), `pnpm verify` PASS (`@tutorhub/api-client` **`156/156`**, `@tutorhub/web` **`1427/1427`**, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `security:bundle` `257` file, Go `40` package + `go vet -tags=integration`) **`PASS`**.

### Checkpoint `ROOM-TOOLS-FILES-02B` Giao diện Trình chiếu PDF Đồng bộ (`Theo dõi GV` / `Tự xem`), Lớp Bút Chữa bài Theo Trang (`pen` / `highlighter` / `eraser`), Laser `20 Hz`, Cấp Quyền Vẽ trong `Người tham gia` & HTTP Range `30–50 MiB` (`ADR-0045` Slice 2 Hoàn tất, `DONE`) — 2026-11-26

Nhóm Frontend hoàn thành nghiên cứu Phase 0 và triển khai trọn bộ nửa sau của Slice 2 (`ROOM-TOOLS-FILES-02B`); Trưởng nhóm kỹ thuật rà soát bảo mật/bundle, chỉnh từ khóa chú thích trong `pdfAnnotationModel.ts` khớp cổng quét telemetry tĩnh, và chạy độc lập trọn bộ `pnpm verify`, 2 cổng bundle cùng `75/75` bài Chromium E2E:

- **Điều khiển Trình chiếu 1 Chạm, `Trình chiếu lớp | Xem riêng` & Sư phạm `Theo dõi GV` (`pdfPresentations.ts`, `PdfPresentationStage.tsx`, `pdfPresentationModel.ts`, `DocumentLibrary.tsx`, `MediaSpaceRoomPage.tsx`)**:
  - Giữ nguyên 100% hành vi Slice 1 (`0` request `/pdf-presentation`) khi `classroom_pdf_collaboration` tắt; khi đủ 3 khóa `file_uploads`, `classroom_files_tool` và `classroom_pdf_collaboration`, nút **`Trình chiếu cho lớp`** mở/chuyển đề nguyên tử 1 chạm (`A → B → A` giữ nguyên toàn bộ nét chữa cũ), tự mở sân khấu Học sinh đúng 1 lần mỗi thế hệ trình chiếu qua `pdfPresentationAutoOpenKey = "${id}:${current_generation}:${revoke_generation}"`.
  - Hỗ trợ đầy đủ **`Theo dõi GV`** (mặc định), tự nhả sang **`Tự xem`** + nút nổi **`Quay về trang GV (Trang N)`** khi cuộn tay/nhảy trang nhưng **không bao giờ tắt `Theo dõi GV` khi vẽ/tẩy nét**, **`Khóa theo dõi`** (`followLock`), và **`Ẩn trang với HS`** (`hiddenPages` giữ nguyên số trang gốc 1-based để khóa Yjs `p:<page>` luôn khớp tuyệt đối giữa GV và HS).
- **Lớp Bút Chữa bài Cộng tác Theo Trang, Laser `20 Hz` & Cấp Quyền Vẽ trong `Người tham gia` (`livePdfCollaboration.ts`, `PdfAnnotationOverlay.tsx`, `pdfAnnotationModel.ts`, `ClassroomPeoplePanel.tsx`, `ClassroomModerationControls.tsx`)**:
  - Cô lập toàn bộ mã CRDT vào chunk nạp động `livePdfCollaboration-*.js` (`1.23 kB` gzip trực tiếp, dùng chung duy nhất `yjsCopies = 1`); hoán đổi quyền `view ↔ edit` ngay tại chỗ không remount `DocumentViewer` hay tải lại PDF.
  - Chỉ gắn overlay SVG (`viewBox` `1000` đơn vị chuẩn hóa tỉ lệ trang) lên các trang đang sống (`<= 5` desktop / `<= 2` mobile): hỗ trợ `pen`, `highlighter` (nhân màu `multiply` đọc rõ chữ đề), `eraser` (chỉ xóa nét chính chủ với `edit`), bảng 8 tông màu, 3 cỡ nét `S/M/L`, chống tỳ tay stylus (`pointerType === "pen"`), `Ctrl+Z` / `Ctrl+Y` cô lập theo `actorId`, xóa trang có xác nhận cho GV, tùy chọn **`Kèm nét chữa trên trang`** khi đưa vùng cắt sang Bảng trắng, và **Laser `20 Hz`** chỉ hiển thị trạng thái mang dấu máy chủ `isTrustedPresenterAwareness`.
  - Ngăn `Người tham gia` bổ sung mục độc lập **`Cho phép vẽ lên Tài liệu (10 phút)`** / **`Thu hồi quyền vẽ Tài liệu`** (tối đa `3` học sinh đồng thời, huy hiệu hổ phách trên dòng học sinh).
- **Streaming PDF Lớn `30–50 MiB` Qua `PDFDataRangeTransport` (`pdfRangeTransport.ts`, `DocumentLoader.tsx`, `pdfRuntime.ts`, `filesSession.ts`)**:
  - Giữ đường tải toàn tệp kiểm `SHA-256` cho PDF `<= 30 MiB` và ảnh `<= 10 MiB`; với PDF `> 30 MiB` đến `<= 50 MiB`, stream từng khúc `256 KiB` qua `Range: bytes=start-end` (`credentials: "omit"`, `no-referrer`, `no-store`), chỉ chấp nhận `206 Partial Content` khớp chặt `Content-Range`, tự gia hạn `view-capabilities` trước `30s` hoặc khi gặp `401/403` và hủy ngay (fail-closed) nếu `version_id` thay đổi, kèm bộ đệm chunk LRU `<= 32 MiB` chỉ trong RAM.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1427/1427`** trên `131` file — tăng `67` unit test mới, `@tutorhub/collaboration-client` `70/70`, `@tutorhub/whiteboard-runtime` `171/171`, `@tutorhub/api-client` `153/153`, `security:bundle` `257` file, Go `40` package), `check-whiteboard-performance-bundle.mjs` & `check-classroom-tools-bundle.mjs` PASS (`entryRawBytes = 723,454` B, `LazyDocumentViewer` tăng thêm **`162,400` B ≈ `158.6 KiB` gzip** / trần `240 KiB`, `yjsCopies = 1`, `issues: []`), và `pnpm e2e:media-fixture` (**`75/75`** bài Chromium E2E trên `@hocuspocus/server` thật, PDF `35 MiB` tải `< 4 MiB` qua `206`, Axe `0` vi phạm ở `1440×900` & `320×640` `forced-colors`) **`PASS`**.

### Checkpoint `ROOM-TOOLS-FILES-02A` Hậu phương Trình chiếu PDF (`000057`), Khóa `classroom_pdf_collaboration`, Đa Tài liệu `pdf.annotations.v1` (`pd_*`) trên Runtime Cộng tác & `CanonicalPdfAnnotationAuthority` (`ADR-0045`, `DONE` — Chờ `02B` để Push Nguyên Khối) — 2026-11-26

Nhóm Frontend hoàn thành nghiên cứu Phase 0 và triển khai trọn bộ nửa đầu của Slice 2 (`ROOM-TOOLS-FILES-02A` — SQL migration `000057`, Go Control Plane, OpenAPI + `@tutorhub/api-client`, mở rộng loại tài liệu thứ ba `pdf.annotations.v1` trên `whiteboard-runtime` giữ nguyên `5` runtime dependencies, và `CanonicalPdfAnnotationAuthority` Yjs); Trưởng nhóm kỹ thuật rà soát bảo mật/ACL, gia cố thêm kiểm tra `DescribeRoomDocument` trong `ExchangeGrant`, `validateGrantResolution` và `CanExchangeGrant` (đảm bảo tệp bị xóa mềm, hết hạn hoặc mất quyền xem sẽ thu hồi/từ chối ngay mọi phiên chú thích), chạy độc lập toàn bộ cổng kiểm chứng và ghi commit cục bộ trên `main` (giữ chưa `git push` cho tới khi `02B` hoàn tất để migrate nguyên tử `000057` + cấp quyền `tutorhub_runtime` & `tutorhub_collab_worker` trên Neon trước khi Render auto-deploy):

- **Migration `000057_pdf_presentations_and_annotations.{up,down}.sql` & Khóa `classroom_pdf_collaboration` (`catalog.go`, `featureControlCatalog.ts`, `docs/DATABASE.md`)**:
  - Mở rộng `tenant_feature_overrides_key_valid` với `classroom_pdf_collaboration` (mặc định tắt `false`, guardrail `FEATURE_CONTROL_ENABLE_CLASSROOM_PDF_COLLABORATION=false`); bắt buộc đồng thời 3 khóa `file_uploads`, `classroom_files_tool` và `classroom_pdf_collaboration` (`RequireFeatureForRead` cho đường đọc để không nghẽn khóa khi cả lớp cùng vào phòng).
  - Tạo 5 bảng chuẩn hóa theo `tenant_id` (`REVOKE ALL FROM PUBLIC`, tuyệt đối không lưu bytes PDF, văn bản hay presigned URL): `pdf_presentations` (`UNIQUE (tenant_id, media_space_id, content_file_id, file_version_id)`, partial unique `pdf_presentations_one_open_per_space_idx WHERE status = 'open'`, `page_count 1..300`), `pdf_presentation_generations` (bất biến `^pd_[A-Za-z0-9_-]{22,125}$`, pin `yjs 13.6.27` / `hocuspocus 4.6.0`), `pdf_presentation_checkpoints` (`<= 1 MiB`, `checksum`, `writer_fence`), `pdf_presentation_actor_grants` (TTL `60..1800s`, thu hồi qua `revoked_at` không cần `DELETE`) và `pdf_presentation_mutation_receipts`.
- **Chuyển Đề 1 Chạm `A → B → A` Giữ Nguyên Nét Chữa & Cấp Quyền Vẽ Tạm Thời (`pdf_presentation_service.go`, `pdf_presentation_postgres_repository.go`, `pdf_presentation.go`, `openapi/tutorhub.yaml`)**:
  - Triển khai `/api/v1/media/spaces/{space_id}/pdf-presentation` (`GET`, `POST` mở/chuyển nguyên tử dưới khóa `pg_advisory_xact_lock`) và `/api/v1/pdf-presentations/{presentation_id}/{suspend,resume,close,grant-exchanges,actor-grants/{participant_key}}`.
  - Đổi đề `A → B → A` tự động `suspend` đề đang mở (tăng `revoke_generation` và thu hồi lease ngay) rồi mở lại đúng dòng, `generation`, tên `pd_*` và checkpoint cũ của `A` mà không mất nét; ma trận quyền máy chủ tính lại mỗi request (`Admin`/`Host`/`Co-host` kể cả chủ lớp/đồng giáo viên và co-host thăng cấp → `present`; `TA` → `edit`; `Attendee` đang kết nối → `view` hoặc `edit` khi có grant còn hạn, tối đa **`3` học sinh đồng thời**, không lộ `user_id` ra JSON).
  - Khóa bằng unit test rằng `PresignDownload` của `view-capabilities` chỉ ký `X-Amz-SignedHeaders=host`, sẵn sàng 100% cho `PDFDataRangeTransport` (`Range` header) ở `02B`.
- **Cô lập `pdf.annotations.v1` (`pd_*`) trên Runtime & `CanonicalPdfAnnotationAuthority` (`documentKind.ts`, `checkpointStore.ts`, `runtimeServer.ts`, `pdfAnnotationAuthority.ts`, `pdfAnnotationSession.ts`)**:
  - Tách không gian tên `pd_*` (`1 MiB` doc / `32 KiB` update) độc lập khỏi `wb_*` và `cw_*` ở cả `InternalKindRouter`, `MemoryGrantBroker`, `NeonCheckpointStore` lẫn `runtimeServer.ts` (`0` npm dependency mới).
  - `CanonicalPdfAnnotationAuthority` rút gọn đường nét Ramer–Douglas–Peucker, lượng tử hóa `[0..1] → uint16 (0..65535)` + delta zigzag varint base64url (`<= 512` điểm/nét, `<= 4 KiB`/nét, `<= 300` nét/trang, `<= 2.500` nét / `<= 768 KiB` mỗi tài liệu, tự chia giao dịch `< 24 KiB`), hỗ trợ `presenterPage` / `followLock` / `hiddenPages`, tẩy nét cá nhân (`eraseOwnStroke`), xóa trang của GV (`clearPageStrokes`), `Y.UndoManager` cô lập theo `actorId`, và `isTrustedPresenterAwareness` xác thực laser thuần bằng dấu máy chủ `tutorhub.capability === "present"`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm api:check` PASS, `check-whiteboard-runtime-oci.mjs` PASS (`5` runtime deps), `pnpm verify` PASS (`@tutorhub/collaboration-client` **`70/70`**, `@tutorhub/whiteboard-runtime` **`171/171`**, `@tutorhub/api-client` **`153/153`**, `@tutorhub/web` **`1360/1360`**, Go `40` package + `go vet -tags=integration`), và cả 2 cổng bundle (`entryRawBytes = 723,526` B, `issues: []`) **`PASS`**.

### Checkpoint `ROOM-TOOLS-FILES-01B` Giao diện Công cụ `Tài liệu` (`files`), Trình xem `pdfjs-dist@6.5.438` Ảo hóa (`<= 5` Canvas), Kho Tài liệu Phòng/Lớp & `"Đưa trang / Cắt vùng sang Bảng trắng"` (`ADR-0045` Slice 1 Hoàn tất, `DONE`) — 2026-11-26

Nhóm Frontend hoàn thành nghiên cứu Phase 0 và triển khai trọn bộ nửa sau của Slice 1 (`ROOM-TOOLS-FILES-01B`); Trưởng nhóm kỹ thuật rà soát bảo mật/bundle/ảnh chụp thực tế, phát hiện qua screenshot E2E và sửa triệt để thứ tự `api.updateScene` → `api.addFiles` cùng `initialData.files` trong `LazyWhiteboardEngine.tsx` (giúp Excalidraw nạp ngay `imageCache` và vẽ sắc nét vùng đề PDF thay vì hiện khung xám placeholder cho cả người gửi lẫn người vào sau), rồi chạy độc lập trọn bộ `pnpm verify`, 2 cổng bundle và bài E2E Chromium:

- **Tự Host `pdfjs-dist@6.5.438` (`Apache-2.0`) dưới `/pdf-runtime/` & Cổng Chặn Kịch Bản (`apps/web/vite.config.ts`, `pdfRuntime.ts`, `scripts/check-classroom-tools-bundle.mjs`)**:
  - Pin exact `pdfjs-dist@6.5.438`; plugin `classroomPdfRuntime()` phục vụ ở dev/preview và đóng gói `190` tệp runtime (`pdf.worker.min.mjs`, `openjpeg`/`jbig2`/`qcms` wasm, `168` CMaps, `14` font chuẩn, `1` ICC và `NOTICE.txt`, mỗi tệp `< 10 MiB`, tự gắn header `CORP: same-origin` + `nosniff` vào `dist/_headers`).
  - Loại trừ cứng `pdf.sandbox*` và `quickjs-eval*` ở cả plugin lẫn bundle guard (`0` `eval`, `0` `innerHTML`, `enableXfa: false`, `withCredentials: false`, `maxImageSize: 50_000_000`, `disableWorkerRendering: true` để zero hóa `canvas.width = 0` giải phóng bộ nhớ an toàn).
- **Kho Tài liệu Phòng/Lớp & Quản lý Phiên RAM Cô lập (`ClassroomFilesTool.tsx`, `DocumentLibrary.tsx`, `roomDocuments.ts`, `filesSession.ts`, `session.tsx`)**:
  - Đăng ký công cụ `files` (`Tài liệu`, nhóm `present`, `order: 30`) vào `ClassroomToolRegistry`; hỗ trợ upload đơn & multipart `8 MB/part` tái dùng `sha256Hex`, kiểm sớm PDF `<= 50 MiB` / ảnh `<= 10 MiB`, chọn lưu `Chỉ phòng này (30 ngày)` hoặc `Lưu vào Kho lớp`, tự poll `2.5s` khi verifier đang kiểm tra tệp, hiển thị lý do `rejected` song ngữ và cảnh báo bắt buộc trước khi tải bản gốc có `active_content`.
  - Dữ liệu bytes PDF chỉ giữ trong bộ nhớ RAM của phiên phòng (`LRU <= 2` tài liệu / `<= 64 MiB`) để chuyển qua lại `Tài liệu` ↔ `Code` ↔ `Bảng trắng` không tải lại tệp và không remount `<video>`; tự xóa sạch khi đóng sân khấu (`onStageClose`), rời phòng hoặc đăng xuất (`registerPrivateSessionMemoryCleanup`).
- **Trình xem Ảo hóa (`<= 5` Canvas Desktop / `<= 2` Mobile), Tìm kiếm Bỏ dấu & Liên kết An toàn (`DocumentViewer.tsx`, `documentViewerModel.ts`)**:
  - Dựng khung giữ chỗ theo `first_page_aspect` cho tới `300` trang, chỉ giữ tối đa `5` `<canvas>` trang sống ở `>= 768px` và `2` ở `< 768px` (`<= 16 MP` / `<= 8 MP`, watchdog `15s`/trang), thanh thumbnail LRU `40` ảnh (ngăn kéo trên màn hình hẹp), `TextLayer` thuần `textContent`, tìm kiếm hỗ trợ bỏ dấu tiếng Việt (`"phuong trinh"` khớp `"phương trình"`, phát hiện _"Tài liệu dạng ảnh quét"_), và lớp link chỉ cho phép `https:` / `mailto:` qua hộp xác nhận tên miền (`noopener,noreferrer`).
- **Luồng `"Đưa trang / Cắt vùng sang Bảng trắng"` (`documentSnippet.ts`, `whiteboardSnippetBridge.ts`, `LazyWhiteboardEngine.tsx`)**:
  - Kéo khung cắt vùng trực quan (hoặc đưa nguyên trang), nén WebP `8` bậc xuống **`<= 40 KiB` nhị phân** (thực đo E2E `13,390` B), tự chuyển sân khấu sang Bảng trắng (`autoStart`), kiểm trần `<= 12` ảnh trích/bảng và chèn phần tử `image` (`locked: true`) + chú thích nguồn sắc nét lên Excalidraw.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1360/1360`** trên `125` file — tăng `62` unit test mới, `@tutorhub/api-client` `150/150`, `@tutorhub/collaboration-client` `58/58`, `security:bundle` `253` file, Go `40` package), `check-whiteboard-performance-bundle.mjs` & `check-classroom-tools-bundle.mjs` PASS (`entryRawBytes = 723,356` B, `LazyDocumentViewer` tăng thêm **`149,440` B ≈ `146 KiB` gzip** / trần `240 KiB`, `issues: []`), và Chromium E2E (**`69/69`** bài media-fixture PASS, PDF `150` trang `desktopMax = 5` / `mobileMax = 2`, PDF độc hại `0` dialog / `0` external request, Axe `0` vi phạm ở `1440×900` & `320×640` `forced-colors`) **`PASS`**.

### Checkpoint `ROOM-TOOLS-FILES-01A` Hậu phương Kho Tài liệu Phòng/Lớp (`000056`), Bộ Xác minh `P3-10-PDF/Image` Go Thuần, 4 Endpoint `documents` & OpenAPI Client (`ADR-0045`, `DONE` — Chờ `01B` để Push Nguyên Khối) — 2026-11-26

Nhóm Frontend hoàn thành nghiên cứu Phase 0 và triển khai trọn bộ nửa đầu của Slice 1 (`ROOM-TOOLS-FILES-01A`); Trưởng nhóm kỹ thuật rà soát bảo mật/ACL/parser PDF, phê duyệt 3 điểm căn chỉnh phạm vi (`apps/web/src/app/i18n.tsx`, trường tùy chọn tương thích ngược trên `ContentFile` và ràng buộc DB `verifier_output_consistent`), chuyển `ListRoomDocuments` & `PrepareRoomView` sang `RequireFeatureForRead` (khóa chia sẻ để `30–50` học sinh mở đề đồng thời không bị nghẽn khóa độc quyền), bổ sung `FEATURE_CONTROL_ENABLE_CLASSROOM_FILES_TOOL=false` vào `.env.example`, chạy độc lập `pnpm api:check` + `pnpm verify` và ghi commit cục bộ trên `main` (giữ chưa `git push` cho tới khi `01B` xong để migrate nguyên tử `000056` + cấp quyền cột mới trên `tutorhub.content_files` cho `tutorhub_runtime` trước khi Render auto-deploy):

- **Migration `000056_classroom_files_and_ready_verifier.{up,down}.sql`, Feature `classroom_files_tool` & Exact Runtime ACL (`catalog.go`, `config.go`, `docs/DATABASE.md`)**:
  - Mở rộng `tenant_feature_overrides_key_valid` thêm `classroom_files_tool` (mặc định tắt `false`, guardrail `FEATURE_CONTROL_ENABLE_CLASSROOM_FILES_TOOL=false`); đồng bộ `catalog.go`, OpenAPI, `@tutorhub/api-client`, `featureControlCatalog.ts`, `TenantFeatureControlsPanel.tsx` và nhãn song ngữ `vi`/`en`.
  - Mở rộng `tutorhub.content_files` với `owner_kind IN ('class', 'media_space')` (`class_id` nullable, `media_space_id` FK `(tenant_id, media_space_id) → media_spaces ON DELETE CASCADE`), `allow_student_download`, `expires_at` (`30 ngày` cho tệp phòng), `page_count` (`1..300`), `first_page_aspect` (`0.1..10.0`), `active_content` và `rejection_reason`; giữ nguyên văn `content_files_storage_proof_consistent` của `000027`, giữ `discovery` `INNER JOIN authorized_classes` để tệp phòng `study_meeting` không bao giờ rò sang tìm kiếm, và xóa mềm `deleted_at` để `tutorhub_runtime` **không bao giờ cần quyền `DELETE`**.
- **Bộ Xác minh `P3-10-PDF/Image` Bằng Go Chuẩn Thuần (`verifier.go`, `pdf_inspector.go`, `b2.go`)**:
  - Bổ sung `B2Store.GetVersion` đọc đúng `storage_version_id` bất biến (từ chối nếu phản hồi lệch version), giới hạn `io.LimitReader(expected+1)` kèm semaphore tối đa `2` luồng xác minh đồng thời và so khớp `SHA-256` hằng thời gian (`subtle.ConstantTimeCompare`).
  - Không dùng CGo hay thư viện bên ngoài: kiểm magic bytes + chống polyglot (`DetectContentType`), đọc kích thước PNG/JPEG/WebP (`VP8 `/`VP8L`/`VP8X` RFC 9649, chặn `> 50 MP`), và quét cấu trúc PDF có trần chặt (`<= 64` độ sâu, `<= 500k` object, giải nén `/ObjStm` `/FlateDecode` tối đa `16 MiB`/stream & `64 MiB` tổng chống zip bomb) để chặn `/Encrypt` (`pdf_encrypted`), chặn `> 300` trang (`pdf_too_many_pages`), tính `first_page_aspect` có xét `/Rotate`, và giải mã cả tên viết tắt `#xx` để gắn cờ `active_content = true` cho `/JavaScript`/`/JS`/`/OpenAction`/`/AA`/`/XFA`/`/Launch`/`/EmbeddedFile`.
  - Chạy trực tiếp ngay trong `Finalize` cho 4 MIME viewer (`application/pdf` `<= 50 MiB`, `image/png|jpeg|webp` `<= 10 MiB`) trả luôn `ready` hoặc `rejected` trong 1 vòng gọi, kèm vòng nền `RunVerificationRecovery` (`FOR UPDATE SKIP LOCKED` mỗi phút) phục hồi hàng kẹt `uploaded`/`processing`.
- **4 Endpoint Tài liệu Phòng học Chống IDOR & OpenAPI Client (`room_service.go`, `postgres_room_repository.go`, `room_document.go`, `openapi/tutorhub.yaml`, `packages/api-client`)**:
  - Triển khai `GET /api/v1/media/spaces/{space_id}/documents`, `POST .../upload-intents`, `POST .../{file_id}/view-capabilities` (TTL `5 phút`, `Content-Disposition: inline`, gắn đúng `VersionID`, không lộ `creator_user_id` hay ghi log URL) và `PATCH .../{file_id}` (bật/tắt `allow_student_download` hoặc xóa mềm tệp phòng hoàn trả quota); quyền phòng tính lại mỗi request trên trường không export `AccessContext.room`, người chưa được nhận vào `RoomInstance` hoặc đã rời phòng nhận **`404` đồng nhất**, học sinh xem được đề qua `view-capabilities` kể cả khi `allow_student_download = false` nhưng bị chặn tải bản gốc.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm api:check` PASS, `pnpm verify` PASS (`@tutorhub/web` **`1298/1298`**, `@tutorhub/api-client` **`150/150`** — tăng `6` test mới, `@tutorhub/collaboration-client` `58/58`, `@tutorhub/whiteboard-runtime` `161/161`, Go `40` package + `go vet -tags=integration`) **`PASS`**.

### Checkpoint `ROOM-TOOLS-FILES-00` Khảo sát Công cụ `Files / PDF` (V1 → Ngành → V2) & Ban hành `ADR-0045` (`DONE`) — 2026-11-26

Nhóm Frontend hoàn thành nghiên cứu chuyên sâu `ROOM-TOOLS-FILES-00` (`.tmp/room-tools-files-00/RESEARCH.md` — giải phẫu V1, đối chiếu `ClassIn`, `Lessonspace`, `Pencil Spaces`, `BigBlueButton`, `Teams PowerPoint Live`, `Zoom`, `Figma Spotlight`, kiểm toán bảo mật `pdfjs-dist@6.5.438`); chủ dự án và Trưởng nhóm kỹ thuật chốt toàn bộ `Q1–Q6` và ban hành **`ADR-0045`** (`docs/adr/0045-classroom-files-pdf-tool-and-collaborative-annotations.md`):

- **Loại bỏ nợ bảo mật V1 & Trần `64 KiB` của Bảng trắng**: Không mang sang V2 luồng render PNG đẩy ẩn danh lên `/upload-document`, proxy SSRF `/proxy-image`, phát URL 7 ngày qua DataChannel hay `pdf.js@3.11` dính `CVE-2024-4367`; tách PDF khỏi `whiteboard_documents` (`wb_*` trần `2 MiB/doc`, `64 KiB/update`) nhưng giữ trải nghiệm giải bài trên giấy ô ly bằng nút 1 chạm **`"Đưa trang / Cắt vùng sang Bảng trắng"`** (WebP `<= 40 KiB` nhị phân, `locked: true`, tối đa `12` ảnh trích/bảng).
- **Gỡ nút thắt `P3-10` bằng Go thuần (`0 USD`) & Hỗ trợ `study_meeting`**: Mở rộng `tutorhub.content_files` với `owner_kind IN ('class', 'media_space')` (giữ `30 ngày` sau khi đóng phòng `study_meeting`, xóa mềm `deleted_at` không cần quyền `DELETE`), bổ sung bộ xác minh **P3-10-PDF/Image bằng Go thuần** ngay trong `core-api` (stream `SHA-256` theo `VersionID`, kiểm magic bytes `%PDF-`/PNG/JPEG/WebP, đếm trang `1..300`, từ chối PDF có mật khẩu, gắn cờ `active_content`) để chuyển tệp hợp lệ sang `status = 'ready'` cho cả Kho lớp lẫn phòng học.
- **Lộ trình 3 Slice chia đôi `A/B` bảo vệ Quota**: Pin cứng `pdfjs-dist@6.5.438` (`Apache-2.0`) tự host `/pdf-runtime/*` (cấm tuyệt đối `pdf.sandbox`/`quickjs-eval`, ảo hóa `<= 5` canvas desktop / `<= 2` mobile, link ngoài chỉ `https:`/`mailto:` có xác nhận) ở Slice 1 (`01A`/`01B`), mở rộng `pdf.annotations.v1` (`pd_*`, `1 MiB`/`32 KiB`, `Theo dõi GV` + laser `present` + cấp quyền vẽ cho `<= 3` HS) ở Slice 2 (`02A`/`02B`), và liên thông Chat ↔ `Tài liệu` + xuất PDF kèm nét chữa ở Slice 3 (`03A`/`03B`).

### Checkpoint `ROOM-TOOLS-CODE-03B` Giao diện Kho Snippet 3 Nguồn, Bản nháp Server Autosave, Luồng `"Gửi bài cho GV"` ↔ `"Bài học sinh"`, Tô màu Cú pháp Nạp Lười trong Chat & Xuất/Nhập Gói `.json` (`ADR-0043` Slice 3 Hoàn tất, `DONE`) — 2026-11-26

Nhóm Frontend triển khai trọn bộ nửa sau của Slice 3 (`ROOM-TOOLS-CODE-03B`); Trưởng nhóm kỹ thuật rà soát bảo mật/bundle, bổ sung chiếu `class_id` cho `MediaSpaceSource` (`lifecycle_model.go`, `postgres_lifecycle_repository.go`, `openapi/tutorhub.yaml`) để tab `Của lớp` hoạt động trọn vẹn trong các phòng lớp học thật, và chạy độc lập `pnpm verify`, 2 cổng bundle cùng `65/65` bài Chromium E2E:

- **Kho Snippet 3 Nguồn (`Mẫu có sẵn` · `Của tôi` · `Của lớp`) & Lưu/Sửa/Xóa (`CodeSnippetDrawer.tsx`, `CodeLibraryPanels.tsx`, `codeLibrary.ts`)**:
  - Giữ nguyên kho mẫu cục bộ khi `code_snippet_library` tắt; khi bật, bổ sung tab `Của tôi` và `Của lớp` (tự động nhận `class_id` từ `MediaSpaceSource` của phòng lớp học, ẩn gọn trong phòng học nhóm), tìm kiếm debounce `250ms` + lọc ngôn ngữ + phân trang keyset, tải nội dung chi tiết qua `getCodeSnippet` có cache khi bấm mở/chèn (không bao giờ tự chạy mã), và hỗ trợ lưu/cập nhật CAS/xóa mềm theo đúng `viewer_capabilities`.
- **Đồng bộ Bản nháp Server (`256 KB`) & Luồng `"Gửi bài cho GV"` ↔ `"Bài học sinh"` Chống IDOR (`codeScratchpadSync.ts`, `CodeSharedWorkDrawer.tsx`, `LazyCodeWorkspace.tsx`)**:
  - Bộ điều khiển `CodeScratchpadSync` neo trên `ClassroomCodeSession` giữ nguyên trạng thái qua các lần chuyển `Bảng trắng` ↔ `Code`, tự nạp bản server nếu người dùng chưa gõ mới, autosave debounce `1.200ms` tuần tự 1 request/lần, và hiển thị thanh giải quyết xung đột `409` (`Tải bản trên máy chủ` / `Ghi đè bằng bản đang gõ`) cùng thông báo rõ cho `413` / vượt quota lưu trữ.
  - Học sinh chủ động bật/tắt công tắc **`Gửi bài cho GV`** (`aria-pressed`, tự flush bản nháp trước khi bật chia sẻ, hiện nhãn xanh ngọc `Đã gửi GV · Ngừng chia sẻ`); Giáo viên/Co-host/Trợ giảng mở ngăn **`Bài học sinh (N)`** xem chỉ đọc các tệp học sinh đã gửi, bấm **`Mở bản sao vào Nháp của tôi`** để chạy kiểm thử trong client sandbox cô lập của Giáo viên hoặc **`Gửi nhận xét vào Trò chuyện`**.
- **Xuất / Nhập Gói Dự án `.tutorhub-code.json` & Tô màu Cú pháp Nạp Lười trong Chat (`codePortable.ts`, `chatCodeHighlight.ts`, `ClassroomChatPanel.tsx`)**:
  - Menu `⋯` bổ sung `Xuất gói dự án (.json)` và `Nhập gói dự án (.json)` nạp động qua `import()` (chặn sớm file `> 512 KiB`, từ chối mọi file sửa đổi lệch `SHA-256` hoặc chứa khóa độc hại).
  - Thẻ Code trong Chat nạp lười `@lezer/highlight` + parser `@codemirror/lang-*` có sẵn chỉ khi xuất hiện khối mã biết ngôn ngữ `<= 4.000` ký tự, render thuần bằng các phần tử React `<span>` chứa text node (`0` `innerHTML`, không nhảy layout, giữ nguyên `CanvasText` trong `forced-colors`).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1298/1298`** trên `119` file — tăng `47` unit test mới, `@tutorhub/api-client` `144/144`, `@tutorhub/collaboration-client` `58/58`, Go `40` package), `check-whiteboard-performance-bundle.mjs` & `check-classroom-tools-bundle.mjs` PASS (`entryRawBytes = 722,846` B — giảm `936` B so với HEAD, `LazyCodeWorkspace` tăng thêm `151,695` B ≈ `148 KiB` gzip / trần `260 KiB`, `issues: []`), và `pnpm e2e:media-fixture` (**`65/65`** bài Chromium E2E, Axe `0` vi phạm ở `1440px` & `320px` `forced-colors`) **`PASS`**.

### Checkpoint `ROOM-TOOLS-CODE-03A` Hậu phương Kho Snippet & Bản nháp Bền vững (`000055`), Chia sẻ Bài cho Giáo viên Có Đồng ý, Quota `code_*` & Gói Dự án Di động (`ADR-0043`, `DONE` — Chờ `03B` để Push Nguyên Khối) — 2026-11-25

Nhóm Frontend hoàn thành nghiên cứu Phase 0 và triển khai trọn bộ hậu phương của Slice 3 (`ROOM-TOOLS-CODE-03A`); Trưởng nhóm kỹ thuật rà soát bảo mật/ACL, phê duyệt ma trận mã lỗi, cập nhật `docs/DATABASE.md` và ghi commit cục bộ trên `main` (giữ chưa `git push` cho tới khi `03B` xong để migrate nguyên tử `000055` + cấp quyền `SELECT/INSERT/UPDATE` trên `code_snippets` & `code_scratchpads` cho `tutorhub_runtime` trước khi Render auto-deploy):

- **Migration `000055_code_snippets_and_scratchpads.{up,down}.sql` & Feature/Quota (`catalog.go`, `featureControlCatalog.ts`)**:
  - Mở rộng `tenant_feature_overrides_key_valid` với `code_snippet_library` (mặc định tắt, guardrail `FEATURE_CONTROL_ENABLE_CODE_SNIPPET_LIBRARY=false`) cùng 2 khóa quota `code_snippets_per_member` (`200`, `1..1000`) và `code_storage_bytes_per_tenant` (`50 MiB`, `1..500 MiB`).
  - Tạo 2 bảng `code_snippets` (`personal` / `class`, xóa mềm `deleted_at`) và `code_scratchpads` (`UNIQUE (tenant_id, owner_user_id, media_space_id)`, hết hạn `30 ngày`, cờ chủ động `shared_with_staff` / `shared_at`); xóa mềm và ghi đè bản hết hạn tại chỗ nên `tutorhub_runtime` **không bao giờ cần quyền `DELETE`**.
- **Go Control Plane Chống IDOR & OpenAPI Client (`code_library_service.go`, `code_library_postgres_repository.go`, `code_library.go`, `openapi/tutorhub.yaml`)**:
  - Triển khai `/api/v1/code-snippets[/{id}]`, `/api/v1/media/spaces/{space_id}/code-scratchpad[/share]` và `/api/v1/media/spaces/{space_id}/shared-scratchpads[/{id}]`; mọi quyết định quyền chạy sau khi khóa dòng trong cùng transaction, ẩn tuyệt đối `owner_user_id` ra ngoài JSON, học sinh gọi vào `shared-scratchpads` hoặc Giáo viên gọi bài chưa bật `shared_with_staff = true` đều nhận **`404` đồng nhất**.
- **Gói Dự án Di động `tutorhub.code.workspace.v1` (`portableCodeWorkspace.ts`)**:
  - Xuất subpath độc lập `@tutorhub/collaboration-client/portable-code-workspace` (`0` dependency runtime, không kéo `yjs`), chuẩn hóa thứ tự khóa JSON, niêm phong `contentSha256` (`SHA-256`) và quarantine khi nhập (chặn vượt `512 KiB`, sai UTF-8, `__proto__`/`constructor`/`prototype`, thừa khóa hoặc lệch mã băm).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm format:check`, `pnpm api:check`, `@tutorhub/collaboration-client` (`58/58`), `@tutorhub/api-client` (`144/144`), `@tutorhub/web` (`1251/1251`) và Go `40` package + `go vet -tags=integration` **`PASS`**.

### Checkpoint `ROOM-TOOLS-CODE-02B` Giao diện Cộng tác Code Thời gian thực (`Chung lớp` ↔ `Nháp của tôi`), `y-codemirror.next`, Con trỏ 8 Tông Màu, `Theo dõi GV`, Fork 1 Chạm & Cấp Quyền Sửa Tạm Thời (`ADR-0043` Slice 2 Hoàn tất, `DONE`) — 2026-11-25

Nhóm Frontend triển khai nửa sau của Slice 2 (`02B` + `02B-CONT`); Trưởng nhóm kỹ thuật rà soát bảo mật/awareness, bổ sung `enabled: true` cho fixture `e2e/room-tools-code-01.spec.ts` để khớp cơ chế fail-closed của `02A`, và chạy độc lập trọn bộ `pnpm verify`, 2 cổng bundle cùng `61/61` bài Chromium E2E:

- **Chuyển chế độ `Chung lớp` ↔ `Nháp của tôi` & Giữ Nhẹ Ngân sách Bundle (`LiveCodeWorkspace.tsx`, `LazyCodeWorkspace.tsx`, `liveCodeCollaboration.ts`, `codeWorkspaces.ts`, `MediaSpaceRoomPage.tsx`)**:
  - Giữ nguyên 100% giao diện cá nhân Slice 1 khi `classroom_code_collaboration` tắt; khi cả 2 khóa `classroom_code_tool` & `classroom_code_collaboration` cùng bật, portal thanh chuyển chế độ `Chung lớp | Nháp của tôi` lên Top Bar, tự động mở sân khấu của Học sinh theo `codeAutoOpenKey = "${id}:${current_generation}"` khi Giáo viên bấm `Bắt đầu buổi code chung` (seed từ nháp hiện có hoặc mẫu mặc định).
  - Tách riêng phần phụ thuộc Yjs (`@tutorhub/collaboration-client`, `y-codemirror.next@0.3.6` MIT, singleton `yjs@13.6.27`) sang chunk động `liveCodeCollaboration-*.js` (`3,366` B gzip) chỉ nạp khi mở `Chung lớp`, giữ closure tĩnh tăng thêm của `LazyCodeWorkspace-*` ở mức **`142,277` B (`~139 KiB` gzip / trần `260 KiB`)**.
- **Binding `y-codemirror.next`, Undo Cô lập Theo Người & Con trỏ 8 Tông Màu An toàn (`liveCodeCollaboration.ts`, `codePresence.ts`, `codeEditor.ts`, `ClassroomRoomStage.css`)**:
  - Gắn `yCollab` kèm `authority.undoManager(fileId)` và tắt `history()` cục bộ để `Ctrl+Z` chỉ hoàn tác đúng thao tác của chính người đó; dùng `EditorState.changeFilter` chặn gõ cục bộ vượt trần `64 KB`/tệp hoặc `256 KB`/workspace mà không bao giờ chặn gói đồng bộ `ySyncAnnotation` từ xa; bổ sung `tabindex="0"` trên `.cm-content` đạt chuẩn cuộn ngang `320px`.
  - Tương thích chặt chẽ với bộ lọc awareness của `runtimeServer.ts`: công bố `codePresence`, suy diễn vai trò trình bày thuần từ dấu máy chủ `tutorhub.capability === "present"` và tô màu con trỏ/nhãn tên + chấm hiện diện trên tab tệp từ bảng **8 tông màu cố định** ghép với `roster` phòng học (triệt tiêu vector chèn chuỗi CSS `user.color` tùy ý từ xa và tiết lưu `<= 8` tin con trỏ/giây).
- **Nghiệp vụ Sư phạm (`⇆ Theo dõi GV`, `Tạo bản nháp từ mẫu` Fork 1 Chạm) & Cấp Quyền Sửa trong `Người tham gia` (`codeWorkspaceModel.ts`, `ClassroomPeoplePanel.tsx`, `ClassroomModerationControls.tsx`)**:
  - Học sinh ở quyền `view` được khóa `readOnly` nhưng vẫn chạy thử mã trực tiếp trong client sandbox của chính mình, tự động đi theo tệp của Giáo viên khi bật `⇆ Theo dõi GV` (tự nhả về `false` ngay khi học sinh chủ động chọn tab khác), và bấm **`Tạo bản nháp từ mẫu`** để chép sang `Nháp của tôi` (tự ưu tiên tệp đang mở khi workspace chung `256 KB` lớn hơn trần nháp cục bộ `64 KB` nên không bao giờ lỗi).
  - Giáo viên/Co-host mở ngăn `Người tham gia` cấp/thu hồi **`Cho phép sửa Code (10 phút)`** (tối đa `3` học sinh đồng thời, hiện huy hiệu `✎` trên dòng học sinh đang được cấp quyền); phiên trình duyệt của Học sinh tự hoán đổi `view ↔ edit` mượt mà trên sân khấu mà không bị văng.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1251/1251`** trên `115` file — tăng `47` unit test mới trong Slice 2B, Go `40` package, `security:bundle`), `check-whiteboard-performance-bundle.mjs` & `check-classroom-tools-bundle.mjs` PASS (`entryRawBytes = 723,211` B, `issues: []`), và `pnpm e2e:media-fixture` (**`61/61`** bài Chromium E2E chạy qua `@hocuspocus/server` thật, Axe `0` vi phạm, `320px` + `forced-colors`) **`PASS`**.

### Checkpoint `ROOM-TOOLS-CODE-02A` Hậu phương `code_workspaces`, Hai Khóa Feature Control, Đa Tài liệu `code.workspace.v1` trên Runtime Cộng tác & `CanonicalCodeWorkspaceAuthority` (`ADR-0043`, `DONE` — Chờ `02B` để Push Nguyên Khối) — 2026-11-25

Nhóm Frontend hoàn thành nghiên cứu Phase 0 và triển khai trọn vẹn nửa đầu của Slice 2 (`ROOM-TOOLS-CODE-02A` — SQL migration `000054`, Go Control Plane, OpenAPI + TypeScript client, mở rộng đa loại tài liệu trên `whiteboard-runtime` không thêm dependency, và `CanonicalCodeWorkspaceAuthority` Yjs); Trưởng nhóm kỹ thuật rà soát bảo mật/ACL, chạy độc lập bộ kiểm chứng đa gói và ghi commit cục bộ trên `main` (giữ chưa `git push` cho tới khi `02B` hoàn tất để đồng bộ nguyên tử migration `000054` + quyền `tutorhub_runtime`/collaboration role trên Neon trước khi Render auto-deploy):

- **Migration `000054_code_workspace_collaboration.{up,down}.sql` & Hai Khóa Feature Control (`catalog.go`, `featureControlCatalog.ts`, `MediaSpaceRoomPage.tsx`, `ClassroomCodeTool.tsx`)**:
  - Mở rộng `tenant_feature_overrides_key_valid` với `classroom_code_tool` (mặc định bật `true`, công tắc khẩn cấp `FEATURE_CONTROL_DISABLE_CLASSROOM_CODE_TOOL=false`, nối xuống `ClassroomCodeTool` fail-closed khi capability tắt/lỗi) và `classroom_code_collaboration` (mặc định tắt `false`, guardrail `FEATURE_CONTROL_ENABLE_CLASSROOM_CODE_COLLABORATION=false`).
  - Tạo 5 bảng chuẩn hóa theo `tenant_id` (`REVOKE ALL FROM PUBLIC`, không lưu mã nguồn trần ngoài checkpoint nhị phân): `code_workspaces` (`1-1` với `media_spaces`, vòng đời `created|open|suspended|closed`), `code_workspace_generations` (ràng buộc `^cw_[A-Za-z0-9_-]{22,125}$`, `yjs 13.6.27`, `hocuspocus 4.6.0`), `code_workspace_checkpoints` (`<= 512 KiB`, `checksum`, `writer_fence`), `code_workspace_actor_grants` (quyền `edit` tạm thời TTL `60..1800s`, tối đa `30 phút`) và `code_workspace_mutation_receipts`.
- **Go Control Plane, Cấp Quyền Tạm Thời Theo `participant_key` & OpenAPI (`code_workspace_service.go`, `code_workspace.go`, `grant_broker.go`, `openapi/tutorhub.yaml`)**:
  - Triển khai các endpoint chuẩn `/api/v1/media/spaces/{space_id}/code-workspace` (`GET`, `POST`) và `/api/v1/code-workspaces/{workspace_id}/{open,suspend,resume,close,grant-exchanges,actor-grants/{participant_key}}`.
  - Ma trận quyền máy chủ tính lại ở mỗi lần `Validate`: Admin/Host → `present` (quản trị grant), Co-host → `edit` (quản trị grant), TA → `edit`, Học sinh → `view` (chỉ nâng lên `edit` khi có actor grant còn hạn VÀ đang kết nối trong `RoomInstance`, tối đa **`3` học sinh đồng thời**, tự thu hồi grant của người đã rời phòng và gọi `RevokeActor` cắt phiên ghi ngay khi `DELETE`); mảng `active_editor_grants` chỉ chiếu `{ participant_key, expires_at }`, tuyệt đối không lộ `user_id`.
- **Mở rộng `services/whiteboard-runtime` & `@tutorhub/collaboration-client` Không Thêm Dependency (`documentKind.ts`, `checkpointStore.ts`, `runtimeServer.ts`, `codeWorkspaceAuthority.ts`, `codeWorkspaceSession.ts`)**:
  - Tách không gian tên `wb_*` (`whiteboard.excalidraw.v1`, `2 MiB` doc / `64 KiB` update) và `cw_*` (`code.workspace.v1`, `512 KiB` doc / `32 KiB` update) trên cùng container Hocuspocus (`check-whiteboard-runtime-oci.mjs` giữ nguyên `5` runtime dependencies); chặn chéo credential giữa Bảng trắng và Code ở cả broker lẫn runtime.
  - `CanonicalCodeWorkspaceAuthority` quản lý `Y.Doc` đa tệp (`<= 8` tệp, `<= 64 KB`/tệp, `<= 256 KB` tổng, ghi chia khúc `4.096` UTF-16 unit dưới trần `32 KiB` update, `Y.UndoManager` cô lập theo `actorId`, `allowsTextChange()`, `snapshot()` khớp cấu trúc Fork sang nháp cá nhân, client `readOnly` không bao giờ phát giao dịch ghi).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm format:check`, `pnpm api:check`, `check-whiteboard-runtime-oci.mjs`, `@tutorhub/collaboration-client` (`52/52`), `@tutorhub/whiteboard-runtime` (`161/161`), `@tutorhub/api-client` (`139/139`), `@tutorhub/web` (`1204/1204`) và Go `40` package + `go vet -tags=integration` **`PASS`**.

### Checkpoint `ROOM-TOOLS-CODE-01` Popover Lưới `Công cụ lớp học`, Không gian `Code` (`CodeMirror 6` + `Kho Snippet` + Nháp 8h), Client Sandbox Cô lập Tuyệt đối & Thẻ Code trong Chat (`ADR-0043`, `DONE`) — 2026-11-25

Nhóm Frontend hoàn thành khảo sát kiến trúc V1→V2 (`ROOM-TOOLS-CODE-00`), Reviewer kỹ thuật ban hành `ADR-0043` và Nhóm Frontend triển khai trọn bộ Slice 1 (`01` + `01B`); Trưởng nhóm kỹ thuật rà soát bảo mật Sandbox, duyệt cơ chế xóa nháp khi `/me` trả `401`, gia cố `z-index` ngăn Inspector kèm kiểm chứng hình học Top Bar ↔ Chat, đồng bộ thêm cột `participant_session_id` của `tutorhub.media_reaction_events` trong `postgres_acl_provision_integration_test.go` khớp với Neon Live (`53 false`), và chạy độc lập trọn bộ `pnpm verify`, hai cổng bundle cùng `57/57` bài Chromium E2E:

- **Nút `Công cụ` (`#media-p506-control-tools`) & Popover Lưới 4 Cột Liquid Glass (`ClassroomToolsPopover.tsx`, `registry.ts`, `ClassroomMediaShell.tsx`)**:
  - Hợp nhất các nút công cụ trên Thanh Dock thành 1 nút tròn `#media-p506-control-tools` (tự đổi sang icon công cụ đang mở + chấm xanh + nền sapphire `variant="primary"` khi sân khấu công cụ bật), mở Popover non-modal `role="dialog"` lưới 4 cột hỗ trợ điều hướng bàn phím roving `tabindex` 2 chiều (`Arrow*`, `Home`, `End`, `Escape` trả focus), sẵn sàng mở rộng cho toàn bộ hệ công cụ lớp học mà không làm phình Dock hay remount `<video>` khi chuyển đổi `Bảng trắng` ↔ `Code`.
- **Không gian `Code` Nạp Động (`LazyCodeWorkspace.tsx`, `codeEditor.ts`, `CodeSnippetDrawer.tsx`, `codeDraftStorage.ts`)**:
  - Tích hợp `CodeMirror 6` (`MIT`) cho 8 ngôn ngữ (`Python`, `JavaScript`, `TypeScript`, `HTML / CSS / JS`, `SQL`, `C`, `C++`, `Java`), đạt chuẩn WCAG 2.2 SC 2.1.2 (_No Keyboard Trap_: `Esc` → `Tab` hoặc `Ctrl+M` chuyển chế độ Tab di chuyển focus, kể cả khi hộp tìm kiếm đang mở), hỗ trợ `forced-colors` và co giãn `320px` (tách tab `Mã | Kết quả`).
  - Portal thanh điều khiển (`[Ngôn ngữ ▾]`, `[▶ Chạy]` / `[■ Dừng]`, `⋯`, `✕`) lên góc phải Top Bar `40px`; quản lý tối đa `8` tệp (`<= 64 KB` UTF-8), ngăn trượt **`Kho Snippet`** mẫu sư phạm lọc theo ngôn ngữ + tìm kiếm, tải tệp về máy, và lưu nháp tạm `8 giờ` theo `(tenantId, actorId, mediaSpaceId)` (tự xóa sạch trong `clearPrivateSessionCache()` và khi mất phiên `/me` `401`).
- **Client Sandbox Cô lập `null`-Origin (`0 USD` Server Cost — `runnerDocument.ts`, `previewDocument.ts`, `sandboxRunner.ts`, `apps/web/vite.config.ts`)**:
  - Thực thi `Python` (`Pyodide` `314.0.8` `MPL-2.0` nguyên bản), `JavaScript`, `TypeScript` (`sucrase` `MIT`), `SQL` (`sql.js` `MIT` bảng kết quả `<= 500×50`) và `HTML/CSS/JS Preview` bên trong `<iframe sandbox="allow-scripts" referrerpolicy="no-referrer" allow="">` (`window.origin === "null"`, tuyệt đối không `allow-same-origin`) khóa cứng `<meta http-equiv="Content-Security-Policy" content="... connect-src 'none' ...">` trước mọi mã người dùng; plugin Vite phục vụ/đóng gói cục bộ 7 tệp runtime (`< 10 MiB`/tệp, `0` byte nhị phân commit vào Git, kèm `NOTICE.txt`) và truyền byte qua `MessageChannel` vào classic `blob:` Worker; watchdog `5 giây` cắt gọn vòng lặp vô hạn (`while(true)` / `while True`), giới hạn `stdout+stderr <= 64 KB`.
- **Liên thông `Gửi vào Trò chuyện` ↔ `Mở trong Code` (`ClassroomChatPanel.tsx`, `codeFence.ts`, `MediaSpaceRoomPage.tsx`)**:
  - Điền sẵn khối fenced Markdown (`<= 4.000` ký tự) vào composer Chat mà không tự gửi (tôn trọng khóa chat của Giáo viên); tin nhắn chứa fenced code hiển thị thành **Thẻ Code chỉ đọc** bằng React text node chống XSS, có nút `Sao chép mã` và `Mở trong Code` (tạo tab mới, không bao giờ tự chạy mã).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1203/1203`** trên `111` file, `@tutorhub/api-client` `136/136`, `security:test` `93/93`, `security:bundle` `238` file, Storybook build, Go `40` package + `go vet -tags=integration`), `check-whiteboard-performance-bundle.mjs` & `check-classroom-tools-bundle.mjs` PASS (`entryRawBytes = 722,847` B — `0` import tĩnh vào lazy engine, mở `Code` chỉ tải thêm `134,441` B gzip so với trần `266,240` B), và `pnpm e2e:media-fixture` (**`57/57`** bài Chromium E2E gồm chạy thật Python/JS/TS/SQL/HTML, chặn thoát sandbox `0` API hit, cắt vòng lặp vô hạn `<= 5s`, Axe `0` vi phạm) **`PASS`**. _(Đã đồng thời phát hành lại toàn bộ stack `https://tutorhub.vn` trên repo `basangnguyen12-tech/TUTORHUB_WEB`, Neon `53 false` và đồng bộ `SELECT (participant_session_id)` cho `tutorhub_runtime`)._

### Checkpoint `ROOM-STAGE-POLISH-04` Nút Bảng vẽ `Palette` Chọn Chế độ Giấy, Huy hiệu Giơ tay/Cảm xúc Góc Trên Phải Khung Video, Cảm xúc Bay Lên Kiểu Zoom & 8 Tông Màu Nền Video Kiểu Google Meet (`DONE`) — 2026-11-25

Reviewer kỹ thuật cập nhật kiến trúc `ADR-0031` (§6.1, §8, §9) và chuẩn bị 4 ảnh đối chiếu; Nhóm Frontend hoàn thành khảo sát `Google Meet`, `Zoom Workplace`, `Microsoft Teams` ở Phase 0 (`RESEARCH.md`) và triển khai đồng bộ 4 hạng mục không cần thêm SQL migration; Trưởng nhóm kỹ thuật review bảo mật/diff, đồng bộ thêm bảng 8 tông màu sang avatar ngăn `Người tham gia` (`ClassroomPeoplePanel.tsx` khớp 1:1 với khung video), gỡ chốt cứng phiên bản ledger `42`/`52` trong các bài tích hợp Go để sẵn sàng cho GitHub Actions CI, chạy độc lập bộ kiểm thử tích hợp PostgreSQL 17 thực tế, `pnpm verify`, cổng bundle và trọn bộ Chromium Playwright E2E:

- **Nút Tròn `28×28 px` Icon Bảng vẽ `Palette` Trên Top Bar (`WhiteboardPaperPicker.tsx`, `ClassroomRoomStage.css`)**:
  - Thay viên thuốc `[ô mẫu giấy 22×15 + ▾]` trên Top Bar bằng nút tròn kính mờ `28×28 px` (`blur(18px)`) mang icon `<Palette />` `15×15 px` (`stroke-width: 1.9`), đồng bộ tuyệt đối với nút `⋯` và `✕` kế bên; mở popover chuyển nền xanh sapphire, giữ nguyên `accessibleName` và tooltip `"Giấy: <chế độ>"` cùng nhánh `readOnly` của Học sinh.
- **Chiếu `participant_reactions` Không Cần Migration & Huy hiệu Góc Trên Bên Phải Khung Video (`postgres_signal_repository.go`, `signal_service.go`, `openapi/tutorhub.yaml`, `classroomSignals.ts`, `ClassroomMediaShell.tsx`)**:
  - `LEFT JOIN tutorhub.media_participant_sessions` trực tiếp khi đọc `tutorhub.media_reaction_events` (cùng `tenant_id`, `space_id`, `room_instance_id` và trạng thái `joining/connected/reconnecting`) để giữ nguyên 100% `reaction_clusters` cấp phòng VÀ chiếu thêm mảng tùy chọn `participant_reactions` (tối đa `50` mục — cảm xúc chưa hết hạn `10s` mới nhất theo `signal_sequence` của từng `participant_key` trong roster, không lộ user/session/provider ID).
  - Gắn cụm `.media-p406-tile-signals` (`aria-hidden="true"`, `pointer-events: none`, `top/right: 10px` và thu gọn `6px` trên ô hẹp `<= 280px`) ở **góc trên bên phải** đúng khung video của người gửi trên lưới chính, main stage cá nhân, rail và dải camera `256px` cạnh Bảng trắng (tuyệt đối không gắn lên tile `screen_share`): huy hiệu **Giơ tay** màu hổ phách tương phản `>= 8.4:1` (hiện số thứ tự FIFO khi `>= 2` người giơ tay) đứng cạnh huy hiệu **Cảm xúc** có nhịp pop-in mỗi khi `signal_sequence` tăng.
- **Luồng Cảm xúc Tự Bay Lên Kiểu Zoom / Google Meet (`ClassroomMediaShell.tsx`, `styles.css`, `ClassroomRoomStage.css`)**:
  - Neo vùng phóng `.media-p406-reactions` ở đáy trái sân khấu (tự nâng lên `bottom: 64px` khi mở Bảng trắng để né thanh zoom/undo của Excalidraw, không bao giờ bị ngăn phải `360px` hay cột camera `256px` che); giới hạn nghiêm ngặt tối đa `3` làn cluster theo `ADR-0031 §9`, bay dọc `12px → -210px` trong `3.2s` kèm độ phồng `scale(1.18)`, lượn ngang tất định `±28px` theo FNV-1a, tối đa `2` hạt vọng phụ và nhãn `×N` khi `count > 1`; tự chuyển về viên thuốc tĩnh (`animation-name: none`) khi `prefers-reduced-motion: reduce` hoặc `forced-colors: active`.
- **Hệ 8 Tông Màu Nền Khung Video Camera-Off Kiểu Google Meet & Đồng bộ Avatar Ngăn Người tham gia (`ClassroomMediaShell.tsx`, `ClassroomPeoplePanel.tsx`, `ClassroomRoomStage.css`, `styles.css`)**:
  - Thay nền đen xám đơn điệu bằng **8 chủ đề bề mặt trầm hài hòa kiểu Google Meet** (`Deep Slate Teal`, `Royal Indigo`, `Warm Terracotta`, `Forest Emerald`, `Mulberry Plum`, `Warm Bronze`, `Ocean Petrol`, `Deep Rosewood`) phối cùng huy chương chữ cái đồng tông sáng hơn (tương phản chữ trắng trên nền khung `>= 9.37:1`, trên huy chương avatar `>= 5.35:1`), chọn tất định theo `(FNV-1a(room_instance_id) + roster_sequence) mod 8` giúp 8 người vào lớp liên tiếp luôn mang 8 màu khác nhau, không ám màu lên `<video>` đang bật hay `screen_share`, và đồng bộ khớp 1:1 với màu avatar trong ngăn `Người tham gia`.
- **Bằng chứng Reviewer kỹ thuật**: Kiểm thử tích hợp PostgreSQL 17 thực tế (`TestAuthFoundationMigrationRoundTripAndRollbackPreflight`, `conversation`, `TestProvisionPostgresMediaDiagnosticsExactACL`, `TestPostgresMediaSignalMaintenanceACLRetentionAndSkipLocked`, `TestPostgresMediaParticipantSignalsLifecycleAndConcurrency`, `collaboration`) **PASS 100%**, `pnpm verify` PASS (`@tutorhub/web` **`1167/1167`** trên `106` file, `@tutorhub/api-client` **`136/136`**, `security:bundle` `220` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`entryRawBytes = 722,500` B, `issues: []`), và Chromium Playwright E2E `p4-05..07` (**`46/46`** bài, Axe `0` vi phạm) **`PASS`**.

### Checkpoint `ROOM-PEOPLE-03` Thiết kế lại Ngăn `Người tham gia (N)` Chuẩn Google Meet × Microsoft Teams × Zoom (`DONE`) — 2026-11-24

Nhóm Frontend khảo sát trực quan 3 nền tảng (`Google Meet`, `Microsoft Teams`, `Zoom Workplace`) ở Phase 0 và triển khai `ROOM-PEOPLE-03` trong phạm vi module; Trưởng nhóm kỹ thuật review `RESEARCH.md`, phê duyệt cơ chế ẩn tạm `media-p406-lobby-banner` khi ngăn People đang mở (tránh đọc lặp trình đọc màn hình) và phép ghép `tutorhub.participant_key` do server ký, chạy độc lập `pnpm verify`, cổng bundle và trọn bộ 43 bài Chromium Playwright E2E `p4-05..07`:

- **Bố cục Mật độ Cao gấp `4×` & Ẩn Hoàn Toàn Hàng Chờ Khi Rỗng (`ClassroomPeoplePanel.tsx`, `MediaLobbyPanel.tsx`, `ClassroomMediaShell.tsx`)**:
  - Đổi tiêu đề sang `Người tham gia (N)` + `✕` (bỏ nút `Làm mới` thủ công và nút `Đóng` thừa ở đáy), bổ sung ô tìm kiếm `36px` lọc **không dấu Tiếng Việt + Tiếng Anh** xuyên suốt cả hàng chờ lẫn danh sách trong lớp (`MediaLobbyFilterContext`, nhấn `Escape` khi có chữ chỉ xóa ô tìm mà không đóng ngăn).
  - Nhóm `ĐANG CHỜ VÀO LỚP` ẩn hoàn toàn về **`0px`** khi không có ai chờ (trước đây chiếm cứng `335px`), tự mở lại kèm thông báo `polite` khi có người mới xin vào; mỗi dòng chờ gọn `48px` gồm avatar `32px`, tên, nút `Chấp nhận` trực tiếp và menu `⋮` chứa `Từ chối` (bảo toàn 100% CAS, idempotency và hộp xác nhận).
- **Phân Nhóm Vai Trò Thu Gọn, Dòng `52px` Sạch Nhãn Thừa & Thao Tác Hiện Khi Hover/Focus (`ClassroomPeoplePanel.tsx`, `ClassroomModerationControls.tsx`, `ClassroomRoomStage.css`)**:
  - Chia 2 hộp thu gọn được (`Giáo viên & người tổ chức · N` và `Học sinh · N`, tự gộp thành `Người tham gia · N` khi chỉ có 1 vai trò); giữ thứ tự chuẩn `Bạn` → người giơ tay theo FIFO → `roster_sequence`.
  - Thu gọn mỗi dòng người từ `107–122px` xuống **`52px`** (tăng số người thấy trọn trong 1 màn `1440×900` từ `3` lên **`12` người**): bỏ số thứ tự `1.`, đổi vai trò sang dòng phụ mảnh, ẩn nhãn mặc định `"Đã kết nối"` (chỉ hiện khi `Đang kết nối lại...` / `Đang vào...`), ghép an toàn icon mic tắt & vạch đang nói qua attribute `tutorhub.participant_key` do server ký trong LiveKit token (không lộ khóa hay identity), ẩn nút `Hạ tay` / `⋮` bằng `opacity` cho tới khi hover hoặc focus bàn phím (luôn hiện trên cảm ứng & `forced-colors`), và ghim nút `Hạ tất cả tay (N)` ở đáy ngăn.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1158/1158`** trên `106` file — tăng `15` unit test mới, `security:bundle` `220` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`issues: []`), và Chromium Playwright E2E `p4-05..07` (**`43/43`** bài gồm đo dòng `<= 56px`, ẩn/mở hàng chờ + CAS admit, cuộn & lọc không dấu lớp `25`/`50` người, `320px` `forced-colors` và Axe `0` vi phạm) **`PASS` (`1.2m`)**.

### Checkpoint `ROOM-CHAT-EMOJI-02` Thiết kế lại Popup Emoji Lớp học theo Bố cục & Logic Zalo kèm Kho `1.898` Emoji Unicode CLDR Song ngữ Nạp Động (`DONE`) — 2026-11-24

Nhóm Frontend khảo sát mẫu Zalo và kho mở `emojibase-data@18.0.0` (MIT — Unicode CLDR `vi` + `en`) ở Phase 0, triển khai `ROOM-CHAT-EMOJI-02` trong phạm vi module; Trưởng nhóm kỹ thuật review `RESEARCH.md` và bộ 4 ảnh nghiệm thu, gia cố thêm phím `Escape` hai tầng trong `ClassroomMediaShell.tsx` + `ClassroomEmojiPicker.tsx` (nhấn `Escape` khi đang gõ trong `<textarea>` chỉ đóng popup Emoji mà giữ nguyên ngăn Chat và con trỏ gõ chữ), kiểm định độc lập `--check`, `pnpm verify`, cổng bundle và trọn bộ 38 bài Chromium Playwright E2E `p4-05..07`:

- **Kho `1.898` Emoji Chuẩn Unicode CLDR Song ngữ Việt–Anh Nạp Động (`apps/web/scripts/generate-emoji-catalog.mjs`, `emojiCatalog.data.ts`, `classroomChatMedia.ts`)**:
  - Sinh tái lập từ `emojibase-data@18.0.0` (MIT + Unicode License v3, kiểm tra chống cũ bằng `--check`), giữ bản vàng mặc định (`<= Unicode 15.1`, lọc sạch skin-tone rời, từ lóng không phù hợp lớp học và mọi từ khóa trùng cổng telemetry `check-calendar-production-gate.mjs`).
  - Phân đủ **9 chủ đề cố định theo thứ tự Zalo** (kèm mục `Gần đây` động trên đỉnh): `Cảm xúc` (`168`) · `Con người & Cử chỉ` (`385`) · `Động vật & Thiên nhiên` (`205`) · `Ẩm thực & Đồ uống` (`130`) · `Hoạt động & Thể thao` (`105`) · `Du lịch & Địa điểm` (`140`) · `Đồ vật & Học tập` (`273`) · `Biểu tượng & Toán học` (`223`) · `Cờ` (`269`, đưa `🇻🇳` lên vị trí đầu tiên).
  - Tách riêng chunk `emojiCatalog.data-*.js` (`54 KB` gzip) chỉ nạp qua `import()` (prefetch khi mở ngăn Chat hoặc hover/focus nút `😊`), hỗ trợ tìm kiếm **không dấu và có dấu Tiếng Việt + Tiếng Anh** (`"vo tay"` → `👏`, `"trai tim"` → `❤️`, `"mu tot nghiep"` → `🎓`, `"viet nam"` → `🇻🇳`).
- **Popup `344×410 px` Ba Tầng Kiểu Zalo, Ảo hóa Hàng Mượt `~130` Nút DOM & Scroll-Spy Hai Chiều (`ClassroomEmojiPicker.tsx`, `ClassroomChatPanel.tsx`, `ClassroomRoomStage.css`, `session.tsx`)**:
  - Bố cục đúng chuẩn Zalo trên nền kính mờ tối: ô tìm kiếm có nút xóa `✕` ở đỉnh → **1 luồng cuộn dọc liên tục 8 cột** có tiêu đề nhóm bám dính ở giữa → **thanh 10 icon đơn sắc ở đáy** có vạch gạch chân xanh `2.5px` và nút `<` / `>` tự ẩn/hiện khi tràn ngang.
  - Ảo hóa theo chiều cao hàng cố định (`38px`/hàng, chỉ giữ `~130` nút trong DOM thay vì `1.898`, commit mở lại `~16ms`) giúp bấm bất kỳ icon chủ đề nào ở đáy (kể cả _Biểu tượng_ và _Cờ_ ở cuối) đều nhảy chính xác tới đầu nhóm ngay lần bấm đầu tiên, đồng thời cuộn chuột tự cập nhật vạch xanh ở đáy (**Scroll-Spy**).
  - Hỗ trợ **chọn liên tiếp nhiều emoji (multi-pick)** nối tiếp tại vị trí con trỏ mà không tự đóng popup, bù `scrollTop` chống giật khi hàng `Gần đây` tăng chiều cao (`<= 1px`), chỉ ghi `localStorage` theo `(tenantId, actorId)` khi người dùng thực sự chọn emoji và tự xóa sạch trong `clearPrivateSessionCache()` khi đăng xuất.
- **Bằng chứng Reviewer kỹ thuật**: `generate-emoji-catalog.mjs --check` PASS, `pnpm verify` PASS (`@tutorhub/web` **`1143/1143`** trên `105` file, `security:bundle` `220` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`entryRawBytes = 722,500` B, `issues: []`), và Chromium Playwright E2E `p4-05..07` (**`38/38`** bài gồm kiểm chứng Scroll-Spy, nhảy chủ đề đáy, multi-pick + `Gần đây`, tìm kiếm không dấu, `320px` `forced-colors` và Axe `0` vi phạm) **`PASS` (`1.1m`)**.

### Checkpoint `ROOM-CHAT-01` Đại tu Toàn diện Chat Lớp học Non-Modal `360px`, Popover Emoji, Gửi Ảnh/File Kèm Lightbox & Công tắc Quyền Chat (`ADR-0042`, `DONE`) — 2026-11-24

Reviewer kỹ thuật ban hành `ADR-0042` và chuẩn bị bộ 5 ảnh tham chiếu (`Google Meet`, `Microsoft Teams`, `Zoom Workplace`, `TutorHub V2` cũ); Nhóm Frontend hoàn thành `RESEARCH.md` và triển khai trọn bộ 3 chặng (Migration `000053` + Go API + OpenAPI, Giao diện Chat Non-Modal Liquid Glass, Unit + E2E); Trưởng nhóm kỹ thuật review bảo mật/diff, bổ sung hiển thị chip tệp đính kèm cho `ConversationMessages.tsx` ngoài phòng học và tài liệu phân quyền `tutorhub_runtime` trong `docs/DATABASE.md`, chạy độc lập bộ test tích hợp PostgreSQL 17 thực tế (gồm `migrate down/up`), `pnpm verify`, cổng ngân sách bundle và trọn bộ 36 bài Chromium Playwright E2E `p4-05..07`:

- **Bố cục Non-Modal `360px` Một Khe Inspector Duy Nhất — Không Che Bảng trắng & Camera (`ClassroomMediaShell.tsx`, `ClassroomRoomStage.css`)**:
  - Hợp nhất 3 ngăn bên phải (`Trò chuyện`, `Thành viên`, `Hiệu ứng`) vào 1 khe Inspector `360px` non-modal (`modal={false}`, `onInteractOutside` chặn đóng nhầm khi vẽ bảng, mở 1 ngăn tự đóng 2 ngăn kia); trên màn `>= 1024px`, `.media-p405-shell--inspector-open` dịch gọn sân khấu sang trái (`padding-inline-end: calc(360px + 12px)`).
  - Đo thực tế ở `1440×900` khi mở đồng thời Bảng trắng + Chat: ngăn Chat nằm gọn tại `x = 1080..1440` (`360×900 px`), cột camera `256px` nằm tại `x = 812..1068` (trước đây bị che kín 100%), vùng vẽ Bảng trắng tại `x = 13..799` (`0px` bị che khuất, `<video>` không bị remount).
  - Nút `#media-p408-control-chat` trên Dock mang `aria-expanded`, chuyển nền xanh sapphire khi mở và hiển thị huy hiệu số tin chưa đọc (`1..99`, `99+`) ngay cả khi chưa mở ngăn lần đầu; tự đồng bộ `2.5s` khi mở / `5s` khi đóng (xóa hẳn nút `"Làm mới tin nhắn"` và nút `"Đóng"` thừa ở đáy).
- **Giao diện `ClassroomChatPanel` & `ClassroomEmojiPicker` Chuẩn Google Meet × MS Teams × Zoom (`ClassroomChatPanel.tsx`, `ClassroomEmojiPicker.tsx`, `classroomChatMedia.ts`, `MediaSpaceChatPanel.tsx`)**:
  - Thẻ công tắc Giáo viên (`role="switch"`, `"Cho phép người tham gia gửi tin nhắn"`) khi `can_moderate_chat === true` và banner chỉ đọc êm dịu cho Học sinh khi tạm khóa hoặc phòng kết thúc.
  - Luồng tin nhắn neo đáy (`role="log"`): mốc ngày (`Hôm nay`), gom nhóm bong bóng cùng người gửi trong `5` phút với avatar huy chương 6 tông, tự gắn link `http(s)://` an toàn, **Jumbo Emoji** cho `1–3` emoji đơn lẻ, thao tác nổi `Sửa` inline / `Xóa` thu hồi / `Sao chép`, viên thuốc nổi `"↓ Tin nhắn mới"` khi cuộn đọc lịch sử, khung xem ảnh **Lightbox** phóng to kèm tải gốc, và thẻ file (`PDF`, `DOCX`, `XLSX`, `PPTX`, `ZIP`, `TXT`...) tải 1 chạm.
  - Khung soạn thảo ghim đáy kiểu MS Teams: `Enter` gửi ngay / `Shift+Enter` xuống dòng (an toàn bộ gõ tiếng Việt IME `isComposing`), dán ảnh trực tiếp bằng `Ctrl+V`, kéo-thả tệp vào ngăn Chat, tự vẽ lại ảnh tĩnh qua `<canvas>` (`<= 2048px`) tẩy sạch EXIF/GPS, dải xem trước tối đa `4` tệp chờ gửi và thanh công cụ `😊 Emoji` (4 danh mục + tìm kiếm `vi`/`en`, không thêm package ngoài) · `🖼️ Gửi ảnh` · `📎 Đính kèm tệp` | `➤ Gửi`.
- **Hậu phương Bền vững & Bảo mật Tệp Đính kèm (`000053_room_chat_moderation_and_attachments.{up,down}.sql`, `services/core-api/internal/modules/conversation/`, `openapi/tutorhub.yaml`)**:
  - Bảng con `tutorhub.room_conversation_settings` và `tutorhub.message_attachments` (khóa ngoại tổng hợp theo `tenant_id`, `REVOKE ALL FROM PUBLIC`, bảo toàn nguyên vẹn thứ tự khóa `P4-08` và tập cột `UPDATE` của `conversations`).
  - Ba endpoint mới (`PATCH .../room-settings`, `POST .../attachments`, `GET .../attachments/{id}/content`): kiểm tra magic bytes bằng `http.DetectContentType` chặn tuyệt đối SVG/HTML/script/executable (`415`), giới hạn `5 MiB` ảnh / `10 MiB` tệp / `30` lượt upload mỗi phút, lưu Backblaze B2 theo khóa opaque hoặc `inline_dev` chỉ ngoài `staging`/`production`, xóa message tự thu hồi tệp về `404`, và trả `nosniff` + `CSP: default-src 'none'` + `Content-Disposition: attachment` + `Cache-Control: private, no-store`. _(Lưu ý vận hành trước khi chạy migration `000053` trên Neon staging: cấp quyền `SELECT, INSERT` + `UPDATE` cột tương ứng cho role runtime theo `docs/DATABASE.md` §Conversation)._
- **Bằng chứng Reviewer kỹ thuật**: Kiểm thử tích hợp PostgreSQL 17 thực tế (`TestPostgresConversationRuntimeRoleLeastPrivilege`, `TestPostgresRoomChatModerationAndAttachmentLifecycle`, `TestPostgresPersistentRoomChatAuthorityIdempotencyAndConcurrencyBarrier` + `migrate down/up`) **PASS (`4.08s`)**, `pnpm verify` PASS (`@tutorhub/web` **`1137/1137`** trên `105` file, `@tutorhub/api-client` **`136/136`**, Go `299` bài unit `conversation`+`httpapi` PASS, `security:bundle` PASS, Storybook build PASS), `check-whiteboard-performance-bundle.mjs` PASS (`issues: []`), và Chromium Playwright E2E `p4-05..07` (**`36/36`** bài gồm đo hình học Bảng trắng + Chat không chồng lấp, Emoji + Ảnh Lightbox + File PDF, công tắc Giáo viên + huy hiệu unread Học sinh, `320px` `forced-colors` và Axe `0` vi phạm) **`PASS`**.

### Checkpoint `ROOM-COMPACT-05` Tối giản Thanh Top Bar 1 Hàng `40px` Toàn Chiều Ngang, Bảng trắng Tràn Viền Không Thanh Phụ & Nút Cúp Máy Gộp Kết thúc / Rời Phòng (`DONE`) — 2026-11-24

Reviewer kỹ thuật dựng ảnh xem trước Retina `1440×900` để chủ dự án duyệt mẫu `target-design.jpg`; Nhóm Frontend triển khai mã sản phẩm & unit test (`05`), worker tiếp nối hoàn tất E2E & kiểm chứng (`05B`); Trưởng nhóm kỹ thuật review `RESEARCH.md`, kiểm tra chéo xử lý `Escape` của popover hover và bộ 3 ảnh chụp nghiệm thu, chạy độc lập `pnpm verify`, cổng ngân sách bundle và trọn bộ 33 bài Chromium Playwright E2E `p4-05..07`:

- **Một Thanh Top Bar Mảnh `40px` Tràn Ngang Duy Nhất & Đường Dẫn Tên Lớp Học (`ClassroomMediaShell.tsx`, `ClassroomModerationControls.tsx`, `MediaSpacePages.tsx`, `MediaSpaceRoomPage.tsx`, `ClassroomLiveKitRoom.tsx`, `mediaPrejoin.ts`)**:
  - Đưa Header phòng học về đúng 1 hàng `1440×40 px` tại `y = 0`: bên trái gồm viên đồng hồ kết nối `[🟢 MM:SS]`, `👥 N người` (giữ đầy đủ live region cho AT), nút `🔒 Khóa phòng` `28×28 px` (khi `canLockRoom`) và vạch ngăn `|` kèm **tên lớp/buổi học thực tế** truyền qua memory escrow (`classTitle` → fallback tên workspace; bỏ hẳn chữ chung chung `"Phòng học TutorHub"` trên giao diện và đảm bảo màu `CanvasText` trong `forced-colors`).
  - Xóa hoàn toàn nút trùng lặp `✨ Hiệu ứng` và nút `↪ Kết thúc phòng` khỏi góc trên phải; bổ sung `ClassroomHeaderSlotContext` để khi mở Bảng trắng, cụm `[Mẫu giấy ▾]`, menu `⋯` (`Tạm dừng` / `Tiếp tục` / `Kết thúc bảng trắng` theo `viewer_capabilities`) và nút đóng `✕` `28×28 px` được portal thẳng lên góc phải thanh Top Bar mà không kéo LiveKit vào closure chunk Bảng trắng.
- **Bảng trắng Tràn Viền Không Thanh Phụ — Giải phóng `+110px` Chiều Cao Vùng Vẽ (`ClassroomWhiteboardTool.tsx`, `LazyWhiteboardEngine.tsx`, `ClassroomRoomStage.css`)**:
  - Xóa bỏ `Thông tin phiên bản` (`WhiteboardTrialDisclosure`), nút `Đọc bảng trắng dạng văn bản` và toàn bộ 3 thanh ngang bên trong cửa sổ Bảng trắng khi chạy trong phòng học (vẫn giữ live region kết nối ẩn trực quan và giữ nguyên thanh engine cho `P515AccessibilityHarness` độc lập); bổ sung vòng focus hiển thị `.media-p506-tool-stage:has(> h2:focus-visible)` khi mở bằng bàn phím.
  - Vùng vẽ `.whiteboard-engine-canvas` ở `1440×900` tăng vọt từ `1126×666 px` lên **`1146×776 px`** (`+110px` chiều cao, `+18.6%` diện tích), độ lệch mép trên với ô Video cột phải giảm từ `87px` xuống **`1px`**.
- **Thanh Dock Viên Thuốc `631×56 px`, Nút Bố Cục `⊞` Gộp & Popover `Kết thúc phòng / Rời phòng` (`ClassroomMediaShell.tsx`, `ClassroomRoomStage.css`, `styles.css`)**:
  - Bo tròn hoàn toàn Thanh Dock (`border-radius: 999px`, nút `42×42 px`, nút đang bật phủ xanh sapphire đặc `#3b82f6 → #2563eb` đạt tương phản `5.17:1`, chỉ giữ 1 vạch ngăn trước nút đỏ) và gộp 3 nút bố cục thành 1 nút tròn `#media-p405-control-layout` mở `MenuRadioGroup`.
  - Gộp hành động rời/kết thúc vào nút cúp máy màu đỏ `#media-p405-control-leave`: với **Host (`moderation.canEndRoom`)**, rê chuột (có cầu nối hover `12px` + trễ đóng `150ms`) hoặc nhấn `Enter`/`Space` mở Popover Liquid Glass 2 lựa chọn (**`Kết thúc phòng`** đỏ `#dc2626` + **`Rời phòng`** kính tối; nhấn `Escape` đóng ngay cả khi mở bằng hover mà không cướp focus của control khác); với **Học sinh**, giữ nguyên tooltip đơn `"Rời phòng"` và hộp thoại rời phòng.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS liền mạch (`@tutorhub/web` **`1113/1113`** trên `104` file — tăng `19` unit test mới, `security:bundle` `218` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`issues: []`), và Chromium Playwright E2E `p4-05..07` (**`33/33`** bài gồm kiểm chứng hình học Top Bar/Bảng trắng/Video, hover-bridge Popover Kết thúc/Rời phòng, góc nhìn Học sinh, menu Bố cục, `320px` `forced-colors` và Axe `0` vi phạm) **`PASS` (`51.1s`)**.

### Checkpoint `ROOM-MEET-DOCK-04` Tinh gọn Thanh Công cụ Icon-Only & Hệ thống Tooltip Nổi Chuẩn Google Meet × macOS Liquid Glass (`DONE`) — 2026-11-24

Nhóm Frontend khảo sát thông số Material Design 3 Tooltip & Google Meet ở Phase 0 và triển khai `ROOM-MEET-DOCK-04` trong phạm vi module; Trưởng nhóm kỹ thuật review `RESEARCH.md` và bộ 8 ảnh trước/sau, bổ sung `data-tooltip` tường minh trên `WhiteboardPaperPicker.tsx` cùng chặn lan truyền `Escape` khi đóng tooltip trong `RoomTooltipLayer`, kiểm định độc lập `pnpm verify`, ngân sách bundle và trọn bộ 30 bài Chromium Playwright E2E `p4-05..07`:

- **Tinh gọn Toàn diện Nút Điều khiển sang Chuẩn Icon-Only Kiểu Google Meet (`ClassroomMediaShell.tsx`, `ClassroomModerationControls.tsx`, `ClassroomWhiteboardTool.tsx`, `LazyWhiteboardEngine.tsx`, `ClassroomRoomStage.css`)**:
  - Loại bỏ hoàn toàn nhãn chữ cố định dưới các nút trên Thanh Dock ở mọi kích thước màn hình (gỡ 13 khóa `media.room.dock.*` không còn dùng): chuyển toàn bộ nút chức năng sang nút tròn `44×44 px` (`border-radius: 999px`), rãnh `Bố cục` tròn `44px` chứa 3 nút `38×38 px`, và nút `Rời phòng` thành viên thuốc đỏ ruby ngang `58×44 px` mang icon `PhoneOff` — giúp Thanh Dock thu gọn từ `946×68 px` xuống **`727×58 px`**.
  - Thu gọn 3 nút chữ dài trên Header góc phải (`Hiệu ứng`, `Khóa phòng`, `Kết thúc phòng`) trong `.media-p405-room` thành 3 nút tròn `36×36 px` (cụm Header phải giảm từ `450×32 px` xuống **`124×36 px`**; các fixture ngoài phòng học như `p4-06`/`p4-07` vẫn hiện chữ nguyên vẹn).
  - Tinh gọn thanh tiêu đề và thanh phụ cửa sổ Bảng trắng: nút `Đóng` tròn `30×30 px` (`X`), các nút `Tạm dừng`, `Tiếp tục`, `Kết thúc bảng trắng`, `Thông tin phiên bản` và `Đọc bảng trắng dạng văn bản` thành nút icon `32×32 px`, nút chọn giấy gọn còn `[mẫu giấy 22×15 + ▾]`; đồng thời ẩn cột phụ `.media-p405-rail` khi rỗng ở chế độ `Người đang nói` 1 người để sân khấu sạch sẽ tuyệt đối.
  - Bảo toàn 100% tên truy cập (`accessible name`), `id`, `data-media-control` và điều hướng `roving tabindex` qua class `.media-p405-sr-only` riêng (miễn nhiễm với `.visually-hidden` của Excalidraw).
- **Lớp `<RoomTooltipLayer>` Uỷ quyền Sự kiện — Nhịp Warm-Hover Google Meet & Chuẩn WCAG 1.4.13 (`ClassroomMediaShell.tsx`, `WhiteboardPaperPicker.tsx`, `styles.css`)**:
  - Không bọc thêm Radix `<TooltipTrigger asChild>` quanh các nút để không ảnh hưởng `ref` hay đọc lặp screen reader; một lớp `<RoomTooltipLayer>` duy nhất (`aria-hidden="true"`, `position: fixed`) lắng nghe uỷ quyền trên `.media-p405-shell` và theo dõi `MutationObserver` để cập nhật nhãn động theo trạng thái nút (`Tắt camera` ↔ `Bật camera`, `Giấy: Vở học sinh`, v.v.).
  - Rê chuột lần đầu trễ `140ms`, chuyển tiếp **tức thì `0ms` (warm handoff trong cửa sổ `400ms`)** khi lướt ngang qua dải nút trên Dock, hiện tức thì khi focus bàn phím, không dính trên cảm ứng; nhấn `Escape` ẩn riêng tooltip mà không làm mất focus hay đóng nhầm ngăn Hiệu ứng bên dưới; tự ẩn ngay khi nút mở Popover/Menu/Drawer (`aria-expanded="true"` / `data-state="open"`, trừ nút sân khấu Bảng trắng `data-tooltip-expanded="show"`) và tự kẹp cách mép viewport `>= 8px` (treo phía dưới với nút trên Header/thanh tiêu đề Bảng trắng).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS liền mạch (`@tutorhub/web` **`1094/1094`** trên `104` file — tăng `8` unit test mới, `security:bundle` `218` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`entryRawBytes = 720,578` B, `issues: []`), và Chromium Playwright E2E `p4-05..07` (**`30/30`** bài gồm 4 kịch bản `ROOM-MEET-DOCK-04` kiểm chứng warm-handoff trên Dock, kẹp biên Header, chế độ Người đang nói 1 người sạch chữ rỗng, không che Popover giấy và quét Axe `0` vi phạm kể cả khi đang mở tooltip) **`PASS` (`44.2s`)**.

### Checkpoint `WHITEBOARD-PAPER-01` Hệ thống 9 Chế độ Giấy Bảng trắng Lớp học — Clone 1:1 TutorHub V1 + Canvas, Neo Pan/Zoom 60fps, Đồng bộ Yjs Thời gian thực & Popover Liquid Glass (`DONE`) — 2026-11-24

Reviewer kỹ thuật cập nhật trước phụ lục kiến trúc trong `ADR-0034` và `docs/P5_COLLAB_01_CANONICAL_AUTHORITY.md`; Nhóm Frontend triển khai `WHITEBOARD-PAPER-01` trong phạm vi module; Trưởng nhóm kỹ thuật review `RESEARCH.md` và bộ 7 ảnh chụp nghiệm thu, gia cố thêm `undo()` / `redo()` trong `canonicalAuthority.ts` để `Ctrl+Z` sau khi đổi giấy chỉ hoàn tác bước đổi giấy mà không nuốt nét vẽ liền trước, chạy độc lập `pnpm verify`, cổng ngân sách bundle và trọn bộ 26 bài Chromium Playwright E2E `p4-05..07`:

- **Mở rộng Tương thích Ngược `CanonicalPageV1` & Đồng bộ Thời gian thực Giáo viên → Học sinh (`packages/collaboration-client/src/canonicalAuthority.ts`, `canonicalAuthority.p512.test.ts`, `portableScene.test.ts`)**:
  - Bổ sung allowlist `WHITEBOARD_PAPER_MODES` (`plain`, `lined`, `grid`, `notebook`, `dots`, `music`, `canvas`, `blueprint`, `blackboard`), `isWhiteboardPaperMode()` và hai trường tùy chọn độc lập `paperMode?: WhiteboardPaperMode`, `paperDark?: boolean` vào `CanonicalPageV1` (`tutorhub.excalidraw.page.v1`, `schemaVersion = 1`).
  - Bảo toàn tuyệt đối tương thích ngược: khi trang chưa đặt trường giấy, JSON lưu trữ chỉ gồm `{ backgroundColor, id, name }` — giữ nguyên từng bit `semanticHash` của mọi bảng và snapshot B2 cũ (`fnv1a64:7a4a512a7b8a73e1`, `fnv1a64:32048562f4a9921b`); mọi giá trị ngoài allowlist hoặc sai kiểu (kể cả qua Yjs remote update) đều bị từ chối fail-closed với `CanonicalSceneError("scene_invalid")`.
  - Mở rộng điều kiện dừng của `undo()` / `redo()` theo `roots.page.get("state")` để giáo viên đổi giấy rồi bấm `Ctrl+Z` / `Ctrl+Shift+Z` hoàn tác/làm lại đúng 1 bước chế độ giấy, giữ nguyên các nét đã vẽ.
- **9 Chế độ Giấy Chuẩn Sư phạm Neo Theo Pan/Zoom 60fps & Tự động Đổi Màu Phấn (`whiteboardPaper.ts`, `WhiteboardPaperBackdrop.tsx`, `WhiteboardPaperPicker.tsx`, `LazyWhiteboardEngine.tsx`, `ClassroomRoomStage.css`, `styles.css`)**:
  - Khớp 1:1 thông số màu và bước dòng của TutorHub V1 kèm chế độ **Giấy vẽ (`canvas`)**: `Bảng trắng (Trơn)`, `Kẻ ngang` (`32px`), `Ô ly vuông` (`32×32px`), `Vở học sinh` (kẻ ngang `32px` + lề đỏ dọc `2px` `#fca5a5` / `#7f1d1d` neo tại scene `x = 80`), `Chấm bi` (`24×24px`), `Khuông nhạc` (chu kỳ `160px`, 5 dòng kẻ cách nhau `12px` tại `y = 40..88`), `Giấy vẽ (Canvas)` (`#f7f3ea` / `#232220` vân vải dệt), `Bản thiết kế` (`#1e3a8a`, lưới `100px` + `20px`) và `Bảng phấn` (`#1b3d2b`).
  - Vẽ nền bằng một thẻ `<canvas aria-hidden="true">` DPR-aware nằm dưới Excalidraw trong suốt (`viewBackgroundColor: "transparent"`, giữ `theme="light"` để không bị CSS `invert()` làm sai màu ảnh/bảng); `onScrollChange` cập nhật thẳng qua `requestAnimationFrame` (`0` lần gọi React `setState` khi kéo/phóng to, tự nhân đôi bước lưới khi zoom quá nhỏ để tránh nhiễu xám).
  - Tự động thích ứng màu bút tiếp theo khi chuyển bề mặt Sáng ↔ Tối (`#1e1e1e`/`#000000` ↔ phấn trắng `#ffffff`) mà không đụng tới màu mực riêng hay các phần tử đã vẽ.
  - Bổ sung nút & **Popover Liquid Glass** (`role="dialog"`, công tắc `Nền sáng | Nền tối` + lưới `3×3` thẻ mẫu giấy dùng `button[aria-pressed]` không dùng `role="radio"`, đóng bằng `Escape` trả focus hoặc bấm ngoài) cho giáo viên (`!readOnly`) và huy hiệu chỉ đọc cập nhật tức thì qua `authority.subscribe` cho học sinh (`readOnly`).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS liền mạch lần đầu (`@tutorhub/collaboration-client` **`43/43`**, `@tutorhub/whiteboard-runtime` **`156` PASS**, `@tutorhub/web` **`1086/1086`** trên `104` file, `security:bundle` `218` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`entryRawBytes = 720,529` B — tăng `0 B` cho entry JS, `issues: []`), và Chromium Playwright E2E `p4-05..07` (**`26/26`** bài gồm mở Popover Liquid Glass, chuyển qua các chế độ giấy, vẽ phấn trắng trên Bảng phấn, neo pan/zoom và quét Axe `0` vi phạm) **`PASS` (`37.5s`)**. _(Lưu ý tồn đọng độc lập đã ghi nhận: script tùy chọn `p5-collab-15:browser` đang vướng tương phản `forced-colors` trên chữ tiêu đề trang bao ngoài `.p515-harness` từ sau khi Chrome/Edge lên bản 157/158, không liên quan phần tử giấy)._

### Checkpoint `ROOM-MACOS-03` Nâng cấp Phòng học Trực tuyến sang Ngôn ngữ Thiết kế Sang trọng macOS Liquid Glass (`FaceTime · Control Center · Keynote`) (`DONE`) — 2026-11-24

Nhóm Frontend nghiên cứu và triển khai `ROOM-MACOS-03` thuần CSS trong phạm vi module (không chạm `ClassroomMediaShell.tsx` hay `tokens.css` toàn cục); Trưởng nhóm kỹ thuật review `RESEARCH.md`, kiểm tra bảng tương phản kịch bản nền sáng xấu nhất (`>= 4.73:1`), đối chiếu bộ 6 ảnh thực tế, chạy độc lập `pnpm verify`, ngân sách bundle và trọn bộ 44 bài Chromium Playwright E2E `p4-03..07`:

- **Hệ Vật liệu Kính Mờ Đa Lớp, Specular Top Rim & Tách Backdrop Root (`apps/web/src/pages/ClassroomRoomStage.css`, `apps/web/src/components/VisualEffectsPicker.css`)**:
  - Khai báo bộ token vật liệu cục bộ trên `.media-p405-room` và 6 portal tối của lớp học: font stack hệ sinh thái Apple (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter"`), đường cong đàn hồi `--room-ease-spring` (`cubic-bezier(0.22, 1, 0.36, 1)`) kèm phản hồi lún xúc giác `scale(0.965)` khi nhấn (`:active`, tự tắt khi `prefers-reduced-motion`).
  - Tách lớp kính mờ của Thanh Dock (`blur(28px) saturate(185%)`) sang pseudo-element `.media-p405-footer::before` để tránh tạo Backdrop Root chặn hiệu ứng làm mờ xuyên thấu của Popover Thiết bị con (`blur(30px) saturate(190%)`) đối với sân khấu phía sau.
  - Phủ viền ánh sáng vát mép trên (`inset 0 1px 0 rgb(255 255 255 / 15%..28%)`) và bóng đổ kép cho toàn bộ tấm kính nổi, nút keycap AV, nút Sapphire đang bật (`Bảng trắng`, `Hiệu ứng`, `Giơ tay`, `Thiết bị`), nút Ruby kim loại (`#dc2626` giữ nguyên `background-color` cho Playwright và đạt tương phản `>= 4.73:1`), rãnh lõm Segmented Control (`Bố cục` và tab `Phông nền | Ánh sáng` trong ngăn Hiệu ứng) cùng nhóm thẻ lồng kiểu macOS System Settings.
- **Sàn Khí quyển FaceTime, Góc Cong Liên tục `squircle` & Medallion Avatar (`ClassroomRoomStage.css`, `e2e/p4-05-classroom-shell.spec.ts`)**:
  - Tạo chiều sâu ánh sáng dịu trên sàn `.media-p405-shell` (`#1a2030 → #10131b → #0b0d13`); bo góc ô camera `20px` (`1–2` người) / `16px` (`>= 3` người) / `12px` (dải phụ cạnh Bảng trắng) kèm progressive `@supports (corner-shape: squircle)` (bù bán kính `× 1.8` giữ độ cong mềm chuẩn Apple); nâng cấp 6 tông avatar huy chương có tương phản chữ trắng thấp nhất `5.07:1` và cửa sổ Bảng trắng thanh tiêu đề trong mờ kiểu Keynote.
  - Tính kiểm chứng tương phản composite trên nền video trắng xấu nhất đạt `>= 4.76:1` cho cả Popover Thiết bị, Menu Cảm xúc, viên tên người tham gia và 3 ngăn Inspector bên phải; đồng thời khai báo nền `Canvas` đặc tường minh cho mọi bề mặt kính dưới `@media (forced-colors: active)`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1082/1082`** trên `104` file, `security:bundle` `218` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`entryRawBytes = 720,529` B, `issues: []`), và trọn bộ Chromium Playwright E2E `p4-03..07` (**`44/44`** bài kiểm chứng thêm `backdrop-filter`, viền sáng, `squircle`, font stack, tactile press, không chồng lấp nhãn dưới icon, `320px` `forced-colors` và Axe `0` vi phạm) **`PASS` (`55.5s`)**.

### Checkpoint `ROOM-STUDIO-02` Đại tu Toàn diện Giao diện Phòng học Trực tuyến — Sân khấu Cinema Thích ứng 1–12 Người, Thanh Dock Nổi Phân cụm Có Nhãn & Chuẩn Tương phản `#dc2626` (`DONE`) — 2026-11-24

Nhóm Frontend nghiên cứu đối chiếu trực tiếp 4 bề mặt (TutorHub V2 cũ, Google Meet, Microsoft Teams, TutorHub V1) và triển khai `ROOM-STUDIO-02` trong phạm vi module; Trưởng nhóm kỹ thuật review `RESEARCH.md` và bộ 6 ảnh chụp thực tế, gỡ bỏ ngoại lệ `.exclude("#media-p405-control-leave")` trong bài quét Axe cũ, kiểm định độc lập `pnpm verify`, ngân sách bundle và trọn bộ 44 bài Chromium Playwright E2E `p4-03..07`:

- **Sửa Triệt để Tương phản Nút Danger Nền tối & Hệ màu Obsidian Broadcast Studio (`packages/ui/src/styles.css`, `apps/web/src/pages/ClassroomRoomStage.css`)**:
  - Đặt nền đỏ crimson `#dc2626` (hover `#b91c1c`, chữ trắng `#ffffff`, đạt tương phản **`4.83:1` >= `4.5:1`** chuẩn WCAG AA) cho `:is([data-theme="dark"] .th-button--danger, .th-button--danger[data-theme="dark"])` mà không sửa `--color-danger` gốc của `StatusBadge`; chấm dứt màu hồng nhạt `#f09aa0` (`2.13:1`) trên nút `Rời phòng`, `Kết thúc phòng`, hộp thoại xác nhận và nút tắt `Micro`/`Camera`.
  - Chuyển nền `.media-p405-shell` sang tông đen than chì sâu liền mạch (`#111318`), bỏ hộp viền lồng nhau trên `.media-p405-stage`; thiết kế ô `.media-p405-tile` bo `16px` với gradient than đá tinh tế, vòng sáng người đang nói, 6 tông màu avatar ổn định theo tên, viên thuốc kính mờ tên người tham gia ở góc dưới-trái, nút ghim tròn ở góc trên-phải và lật gương `scaleX(-1)` riêng cho camera cục bộ (không lật `screen_share` hay camera người khác).
- **Sân khấu Video Tự Thích ứng Số Người (`1–12`) Không Cuộn Dọc & Thanh Dock Nổi Có Nhãn Chữ Ngắn (`ClassroomMediaShell.tsx`, `ClassroomRoomStage.css`, `i18n.tsx`)**:
  - Bổ sung `data-tile-count` trên `.media-p405-grid` kết hợp container query `cqh` để sân khấu tự bố cục theo số người thực tế mà không sinh thanh cuộn dọc: `1` người → khung `16:9` lớn chính giữa (`1120×630 px` ở `1440×900`, chấm dứt lỗi dạt sang cột 1 góc trái); `2` người → `2` khung lớn song song cân tâm; `3–4` → `2×2`; `5–6` → `3×2` căn giữa hàng lẻ; `7–9` → `3×3`; `10–12` → `4×3`.
  - Biến `<footer className="media-p405-footer">` thành **Floating Studio Dock** kính mờ căn chính giữa dưới đáy, chia 4 cụm bằng vạch ngăn dọc mảnh (`Micro · Camera | Chia sẻ · Thiết bị · Hiệu ứng · Giơ tay · Cảm xúc · Trò chuyện · Bảng trắng · Thành viên | Bố cục | Rời phòng`) với icon + nhãn ngắn song ngữ `aria-hidden="true"` trên màn `>= 1024px` (ẩn/hiện độc lập bằng `display: none` / `display: block` trên `.media-p405-dock-caption`, tách khỏi `.visually-hidden` để miễn nhiễm với quy tắc toàn cục `.visually-hidden { position: absolute !important; }` của `@excalidraw/excalidraw`; dưới `1024px` tự thu gọn về icon `44px`), giữ nguyên 100% `id`, `aria-label`, thứ tự DOM và `roving tabindex` của `p4-05..07`.
  - Bổ sung chấm trạng thái kết nối và component riêng `<SessionClock>` (`MM:SS` / `HH:MM:SS` `aria-hidden="true"`, chỉ tự re-render phần tử đồng hồ mỗi giây) trên Header; neo Popover thiết bị nổi chính giữa phía trên Dock (tự dịch chuyển cân tâm khi mở ngăn Hiệu ứng phải `360px`); đồng bộ giao diện Sân khấu Bảng trắng (`256px` dải camera phụ), menu Cảm xúc, ngăn Thành viên và cặp màu tường minh cho `@media (forced-colors: active)`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1082/1082`** trên `104` file — tăng `9` unit test mới, `security:bundle` `218` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`entryRawBytes = 720,529` B, `issues: []`), và trọn bộ Chromium Playwright E2E `p4-03..07` (**`44/44`** bài — tăng `6` bài `ROOM-STUDIO-02` cho phòng `1` người, `2` người, `5` người, Bảng trắng không remount `<video>`, Popover thiết bị + ngăn Hiệu ứng, reflow `320px` `forced-colors` và quét Axe toàn bộ `.media-p405-shell` `0` ngoại lệ `0` vi phạm) **`PASS` (`51.2s`)**.

### Checkpoint `PREJOIN-SCALE-06` Khôi phục Bố cục Chuẩn `f13c383` & Nhân Đồng đều Tỷ lệ `× 1.10` (`110%`) Toàn khối Pre-Join Khớp 1:1 Ảnh mẫu (`DONE`) — 2026-11-23

Theo phản hồi của chủ dự án sau khi thử trực tiếp trên trình duyệt (bản `PREJOIN-SCALE-05` mở theo `dvh` lên `1020×574 px` quá to), Nhóm Frontend triển khai `PREJOIN-SCALE-06` viết lại từ baseline `f13c383` và nhân đồng đều `× 1.10` cho toàn bộ khối ở mức zoom trình duyệt `100%`; Trưởng nhóm kỹ thuật đối chiếu ảnh blend `50/50` + anaglyph (sai lệch độ sáng trung bình chỉ `2.44/255`), chạy độc lập `pnpm verify`, cổng ngân sách bundle và trọn bộ 38 bài Chromium Playwright E2E:

- **Khớp Chuẩn 1:1 với Phiên bản `f13c383` ở Chrome Zoom `110%` (`apps/web/src/pages/MediaSpacePrejoin.css`, `e2e/p4-03-prejoin.spec.ts`)**:
  - Khôi phục `--prejoin-rule-width: min(91%, calc(100% - 35px))`, lề đường kẻ đáy `clamp(18px, 8dvh, 96px)` và căn mép trên `align-items: start` giữa khung video với tiêu đề `Vào phòng học`.
  - Cố định khối 2 cột `.media-p403-clone` ở `max-width: 1144px` (`1040px × 1.10`, `grid-template-columns: minmax(0, 1.45fr) minmax(352px, 418px)`, `gap: 48.4px`), cho ra khung camera `16:9` đúng **`677.6 × 381.1 px`** ở mọi viewport desktop (`1280×800`, `1440×900`, `1536×732`, `1920×1080`) với `0` tràn ngang/dọc.
  - Phóng đồng bộ `× 1.10` toàn bộ chi tiết hai bên: header `55px`, monogram `123px`, 3 nút tròn `53×53 px`, 4 pill `35px` (`font-size: 13.2px`, `line-height: 1.35` bảo toàn dấu tiếng Việt), cột phải rộng `418px` (`h1` `28.6px`, ô tên `48.4px` chữ `16.5px`, checkbox `17.6px`, nút `Tham gia` `50.6px` chữ `17.6px`) và Studio Modal hiệu ứng `1012×704 px`; trên mobile `<= 480px` (`320×900`) giữ header 1 hàng `50px` không tràn ngang.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1073/1073`** trên `104` file, `security:bundle` `218` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`issues: []`), `p4-03` + `p4-04` PASS `19/19` trực tiếp trên bundle production cổng `5173`, và trọn bộ Chromium Playwright E2E `p4-03..07` (**`38/38`** bài gồm 4 mốc desktop `vi`/`en`, `320px` `forced-colors` và Axe `0` vi phạm) **`PASS` (`60.0s`)**.

### Checkpoint `PREJOIN-SCALE-05` Phóng to Khung Video `16:9` Pre-Join theo Ngân sách Chiều cao `dvh`, Thu gọn Khoảng trắng Bốn phía & Căn tâm Quang học Cột Form (`DONE`) — 2026-11-23

Nhóm Frontend triển khai `PREJOIN-SCALE-05` khắc phục khung video Pre-Join bị nhỏ (`616×346.5 px`) và dư thừa khoảng trắng trên màn hình laptop/desktop; Trưởng nhóm kỹ thuật review `RESEARCH.md` và ảnh chụp đối chiếu, tinh chỉnh thêm `line-height: 1.4` cho `select` trong `.media-p403-pill` để không cắt chân chữ có dấu tiếng Việt (`g`, `ọ`), kiểm chứng độc lập `pnpm verify`, ngân sách bundle và trọn bộ 38 bài Chromium Playwright E2E `p4-03..07`:

- **Co giãn Khung Video `16:9` theo Cả Chiều rộng lẫn Chiều cao `100dvh` (`apps/web/src/pages/MediaSpacePrejoin.css`)**:
  - Gỡ trần cứng `max-width: 1040px` trên `.media-p403-clone` và `.media-p404-invites`; áp dụng công thức `min(1560px, max(980px, calc((100dvh - 176px) * 16 / 9 + clamp(28px, 2.8vw, 48px) + 392px)))` (kèm fallback `100vh`) và tăng tỷ trọng cột trái `minmax(0, 1.9fr) minmax(320px, 392px)`.
  - Kích thước thực tế của `.media-p403-preview` tăng vọt mà vẫn giữ `0` thanh cuộn ngang/dọc: `788×443 px` ở `1280×800`, `936×526 px` ở `1440×900`, **`1020×574 px` (diện tích gấp `2.74×`)** ở `1536×750` (laptop Full HD Windows scale 125%), và **`1120×630 px` (diện tích gấp `3.0×`)** ở `1920×1080`.
  - Mở rộng `--prejoin-rule-width` lên `min(95%, 1640px)`, thu gọn lề dưới đường kẻ đáy từ `88px` xuống `clamp(10px, 1.8dvh, 20px)` và thu gọn padding của `.media-p403-studio__main` khớp thẳng hàng với hai đường kẻ trên/dưới.
- **Đồng bộ Tỷ lệ Chi tiết & Căn tâm Quang học Cột Phải (`MediaSpacePrejoin.css`, `e2e/p4-03-prejoin.spec.ts`)**:
  - Căn giữa cột form `.media-p403-side` đúng tâm dọc của khung video `16:9` (`align-self: center` + bù chiều cao hàng pill qua `--prejoin-pill-height`, sai số tâm `<= 0.1px` trên desktop, tự bỏ bù trừ khi về 1 cột `<= 880px`).
  - Nâng 3 nút tròn `.media-p403-round` lên `52×52 px` (`svg` `22px`), hàng 4 pill `.media-p403-pill` lên cao `36px` (`font-size: 13px`, `line-height: 1.4` — rộng `247px`/pill ở `1536×750` hiển thị trọn tên thiết bị dài), tinh chỉnh cỡ chữ/chiều cao ô nhập tên (`48px`) & nút `Tham gia` (`50px`), và mở rộng Studio Modal Nền & Hiệu ứng lên `1080×700 px`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1073/1073`** trên `104` file, `security:bundle` `218` file, Storybook build, Go `40` package + `go vet`), `check-whiteboard-performance-bundle.mjs` PASS (`entryRawBytes = 720,529` B, `issues: []`), `p4-03` + `p4-04` PASS `19/19` trên bundle `apps/web/dist` cổng `5173`, và trọn bộ Chromium Playwright E2E `p4-03..07` (**`38/38`** bài gồm 4 mốc desktop `1280×800`, `1440×900`, `1536×750`, `1920×1080` cho cả `vi` và `en`, `320px` `forced-colors` và Axe `0` vi phạm) **`PASS` (`57.5s`)**.

### Checkpoint `VIDEO-FX-01` Hệ thống Nền & Hiệu ứng Hình ảnh Phòng học Public Beta — Một Lõi Xử lý, Hai Bề mặt Thích ứng (`ADR-0041`, `DONE`) — 2026-11-23

Reviewer kỹ thuật lập và chấp nhận `ADR-0041`; Nhóm Frontend triển khai `VIDEO-FX-01` trong phạm vi module; Reviewer kỹ thuật bổ sung `.gitattributes` bảo toàn nhị phân/`-text` cho `apps/web/public/vendor/**`, kiểm định độc lập `SHA-256` bộ MediaPipe, `pnpm verify`, cổng bundle và trọn bộ 36 bài Chromium Playwright E2E `p4-03..07`:

- **Một Đường ống Xử lý Video Duy nhất Nạp Động & Tự Phục vụ Cùng Origin (`visualEffectsProcessor.ts`, `vite.config.ts`, `apps/web/public/vendor/mediapipe/**`)**:
  - Tách chunk động `media-effects` (`priority: 110` cho `@livekit/track-processors@0.8.3` và `@mediapipe/tasks-vision@0.10.14`) chỉ nạp qua `import()` khi có hiệu ứng bật trên camera đang sống (`entryRawBytes = 720,529` B `< 768` KiB; giữ nguyên cô lập `MediaSpacePages-*.js` không import tĩnh `livekit-*.js`).
  - Tự phục vụ 100% WASM và `selfie_segmenter.tflite` (`249,537` bytes, `SHA-256: 191ac952...38226658b`, kèm `NOTICE.txt` và `SHA256SUMS.txt`) tại `/vendor/mediapipe/*` — probe Chromium xác nhận `0` request tới CDN ngoài, khởi tạo `215–252ms` và canh khung `cover` không méo với track `4:3`.
  - Hai chế độ trên cùng một vòng đời `ProcessorWrapper`: chế độ **Ánh sáng** dùng `LightingTransformer` 2D canvas filter siêu nhẹ không nạp MediaPipe; chế độ **Phông nền** mở rộng `BackgroundTransformer` (bọc `controller.enqueue` để nối bước tăng sáng trên cùng 1 segmenter, đóng sạch `VideoFrame` trong `finally` và đóng `ImageBitmap` cũ khi đổi nền/hủy) kèm bộ bảo vệ quá tải `ADR-0031` §11 (`3` cửa sổ `5s` liên tiếp `< 12` FPS hoặc `p95 > 50ms` tự quay về camera gốc).
- **7 Phông nền Giáo dục Tự dựng, Ảnh Cá nhân Tẩy EXIF Lưu IndexedDB & Hai Bề mặt Giao diện (`visualEffects.ts`, `VisualEffectsPicker.tsx`, `MediaSpacePages.tsx`, `ClassroomMediaShell.tsx`, `ClassroomLiveKitRoom.tsx`)**:
  - Dựng 7 cảnh SVG `1600×900` có chiều sâu trường ảnh sạch bản quyền (`Thư viện`, `Phòng học`, `Góc Bắc Âu`, `Giảng đường`, `Phòng làm việc`, `Phòng đọc sách`, `Không gian xanh`); ảnh cá nhân tải lên được kiểm tra MIME/`<= 8 MiB`, crop `cover` tối đa `1920×1080` và mã hóa lại JPEG `0.88` tẩy sạch EXIF/GPS, lưu tối đa `4` ảnh trong IndexedDB theo `(tenantId, userId)` và xóa sạch cùng tùy chọn khi đăng xuất (`clearPrivateSessionCache`).
  - **Trên Pre-Join**: nút tròn thứ 3 (`Sparkles`) mở **Studio Modal 2 cột kiểu Google Meet (`max-width: 920px`)** (khung preview `16:9` `#202124`, nút tắt nhanh mọi hiệu ứng, không tự mở webcam khi chọn nền lúc camera tắt — `0` lần gọi `getUserMedia`/`enumerateDevices`); lựa chọn đi thẳng vào phòng qua `MediaJoinChoices.visualEffects` trong memory escrow.
  - **Trong Phòng học**: nút `effects` đặt sau `devices` và trước `hand` (bảo toàn thứ tự phím mũi tên `p4-05`/`p4-06`, ẩn khi listen-only) cùng huy hiệu động trên Header mở **Ngăn phải `360px` non-modal kiểu MS Teams** tự thu gọn sân khấu trên màn `>= 1024px` để không che Bảng trắng Excalidraw và không remount ô `<video>`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1073/1073`** trên `104` file — tăng `48` bài test mới, `security:bundle` `218` file, Storybook build, Go `40` package + `go vet`), `SHA256SUMS.txt` `5/5` khớp tuyệt đối, `check-whiteboard-performance-bundle.mjs` PASS (`issues: []`), và trọn bộ Chromium Playwright E2E `p4-03..07` (`36/36` bài chạy thực tế gồm mở Studio Modal ở Pre-Join, `320px` `forced-colors`, mở Drawer phải trong Phòng học không remount `<video>` và Axe `0` vi phạm) **`PASS` (`44.3s`)**.

### Checkpoint `PREJOIN-CLONE-04` Dựng Chuẩn 1:1 Màn Pre-Join Tinh Gọn (Khung `16:9` `#202124` + 3 Nút Tròn + 4 Pill & Form `Enter Meeting` / `Vào phòng học`) (`DONE`) — 2026-11-23

Nhóm Frontend triển khai `PREJOIN-CLONE-04` theo đúng mẫu chuẩn của chủ dự án; Trưởng nhóm kỹ thuật review `RESEARCH.md`, đối chiếu ảnh render `1440×900` với mẫu chuẩn, cập nhật 1 dòng kiểm tra tiêu đề tại `apps/web/src/App.test.tsx:1104`, chạy độc lập `pnpm verify`, cổng giới hạn bundle `LazyWhiteboardEngine` và trọn bộ 33 bài Chromium Playwright E2E `p4-03..07`:

- **Bố cục Nền trắng `#ffffff` Tinh gọn 2 Đường kẻ ngang & Header mảnh `50px` (`MediaSpacePages.tsx`, `MediaSpacePrejoin.css`, `i18n.tsx`)**:
  - Loại bỏ toàn bộ các khối chữ/badge/thẻ thừa và xóa hẳn `<footer>` + nút chẩn đoán trên Pre-Join; giữ header mảnh `50px` (link quay lại, tên lớp · workspace, `.language-select`) cùng đường kẻ ngang trên/dưới `#d1d5db` trên nền `#ffffff`.
  - **Cột trái (`16:9` `#202124`, bo `12px`)**: góc trên-trái hiển thị chữ trắng phẳng tên người dùng đồng bộ trực tiếp theo ô nhập tên, góc trên-phải có nút `⋮` mở `<Menu>` của `@tutorhub/ui` (`Thử loa`, `Giọng nói / Âm thanh gốc`, `Tắt xem trước`); chính giữa khi chưa cấp quyền chỉ hiển thị đúng câu hỏi mời và nút `#1a73e8` `Cho phép micro và camera` / `Allow microphone and camera` (khi tắt camera hiện monogram tròn); cạnh dưới gồm 3 nút tròn `48px` rời nhau (Micro, Camera có chấm vàng `!` trước khi cấp quyền / nền đỏ `#ea4335` khi tắt, và nút tròn thứ 3 `#5f6368` chuyển chế độ lọc ồn); ngay bên dưới khung là 1 hàng 4 pill mảnh `32px` (`Cần cấp quyền` / `Permission needed` bị khóa trước khi cấp quyền, sau khi cấp quyền mở chọn `Micro`, `Loa`, `Camera`, `Chế độ âm thanh`).
  - **Cột phải (form phẳng không viền trên nền trắng)**: tiêu đề `<h1>` `Vào phòng học` / `Enter Meeting` căn ngang mép trên khung video, ô `Tên của bạn` / `Your Name` (`44px`), checkbox `Ghi nhớ tên của tôi cho các buổi học sau` (mặc định tích; chỉ gọi `PATCH /api/v1/me` `updateProfile` khi đang tích và tên đã chuẩn hóa `NFC` khác tên tài khoản, giữ nguyên thứ tự `csrf -> attempt -> credential` và `0` lần gọi media khi bấm `Tham gia` / `Join` lúc chưa bật thiết bị), nút `#0e71eb` `Tham gia` / `Join` (`46px` full-width) và dòng điều khoản mở trực tiếp `<SignInLegalDialog>` (`agreement` / `privacy`) có sẵn kèm trả focus chuẩn.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1025/1025`** trên `101` file, `security:bundle` `212` file, Storybook build, Go `40` package + `go vet`), `node scripts/check-whiteboard-performance-bundle.mjs apps/web/dist` PASS (`issues: []`), `git diff --check` sạch, và trọn bộ Chromium Playwright E2E `p4-03..07` (`33/33` bài chạy thực tế — tăng `4` bài E2E mới cho lưu/bỏ lưu tên hiển thị, mở hộp thoại điều khoản, đo kích thước 3 nút tròn `48px` + 4 pill `32px` trong 1 viewport `1280×800`/`1440×900` và Axe `forced-colors`) **`PASS` (`40.2s`)**.

### Checkpoint `PREJOIN-STUDIO-02` Thiết kế lại Màn Chuẩn bị Vào lớp (Pre-Join Studio) Chuẩn Public Beta Kết hợp Google Meet, Zoom & Microsoft Teams (`DONE`) — 2026-11-23

Nhóm Frontend (kích hoạt bộ 3 plugin `frontend-design`, `design`, `ui-design-review`) nghiên cứu đối chiếu trực quan Zoom, Microsoft Teams và Google Meet rồi triển khai `PREJOIN-STUDIO-02`; Trưởng nhóm kỹ thuật review `RESEARCH.md` và toàn bộ diff/bảo mật, tinh chỉnh 1 comment CSS vướng bộ lọc từ khóa telemetry, chạy độc lập `pnpm verify`, cổng giới hạn bundle `LazyWhiteboardEngine` và trọn bộ 29 bài Chromium Playwright E2E `p4-03..07`:

- **Bật/Tắt Độc lập Micro & Camera Tôn trọng Quyền riêng tư Phần cứng (`apps/web/src/app/mediaPrejoin.ts`, `mediaPrejoin.test.ts`)**:
  - Mở rộng `MediaPrejoinSnapshot` với `audioEnabled`/`videoEnabled` cùng `toggleMicrophone()` và `toggleCamera()` quản lý track theo từng loại (`ownedTracks` đảm bảo mỗi track `stop()` đúng `1` lần).
  - Khi chưa cấp quyền, bấm nút Micro chỉ xin quyền âm thanh (`{ audio: true, video: false }`) — tuyệt đối không tự mở webcam của học viên — và bấm nút Camera chỉ xin quyền hình ảnh; nút trung tâm `Kiểm tra camera và micro` giữ nguyên `startPreview()` (`1` `getUserMedia` + `1` `enumerateDevices`).
  - Tắt Camera dừng hẳn `MediaStreamTrack` video để đèn cứng webcam tắt thật như Zoom/Meet/Teams trong khi vẫn giữ micro và đo mức âm; đổi chế độ âm thanh chỉ xin lại micro không làm nháy camera; đổi thiết bị đang tắt chỉ ghi nhận lựa chọn không mở phần cứng; lượng tử hóa `micLevel` theo bước `5%` và cố định callback `ref` cho `<video>` để loại bỏ re-render mỗi khung hình.
- **Sân khấu Broadcast Studio `16:9` Không Cuộn & Cột Sẵn sàng Vào lớp (`MediaSpacePages.tsx`, `MediaSpacePrejoin.css`, `MediaDiagnosticsPanel.tsx`, `i18n.tsx`)**:
  - Header mảnh `56px` bổ sung chip danh tính kiểu MS Teams (monogram chữ cái đầu + `display_name`, tuyệt đối không render `user.email`); bỏ khối tiêu đề thừa phía trên lưới và căn tâm dọc 2 cột (`max-width: 1140px`) để ở `1280×800` và `1440×900` hiển thị trọn vẹn không cuộn dọc kể cả khi ở Phòng chờ.
  - Cột trái gỡ thẻ trắng bọc ngoài, giữ khung tối `#0f172a` bo `20px` kiểu Google Meet/Zoom với lớp HUD trên (tên + sóng âm 3 vạch, trạng thái mạng trực tiếp), self-view lật gương, vòng tròn monogram `76px` khi tắt camera, thanh dock kính mờ cạnh dưới (nút tròn `48px` kèm huy hiệu `!` hổ phách khi chưa cấp quyền và nền đỏ `#dc2626` khi tắt) và hàng pill chọn nhanh `[Micro ▾] [Loa ▾] [Camera ▾]` kèm segmented chế độ âm thanh, nút `Thử loa` và disclosure xử lý âm thanh.
  - Cột phải đưa `<h1>` (`media.p403.title`), huy hiệu phòng/vai trò, thẻ tóm tắt `Bạn sẽ vào lớp với` (khóa theo `joinState.choices` đã gửi khi sang trạng thái chờ) và tích hợp trực tiếp khối Phòng chờ / Kết thúc yêu cầu ngay trong cột phải thay vì đẩy rơi xuống dưới lưới.
  - Đưa `MediaDiagnosticsPanel` (chỉ `org_admin`) vào hộp thoại `<Dialog>` mở từ link mảnh `Chẩn đoán kết nối (24h)` ở chân trang (thêm biến thể `embedded` dùng `Button` của `@tutorhub/ui`), loại bỏ khối thẻ lớn làm vỡ bố cục single-viewport.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1018/1018`** trên `101` file — tăng `13` bài test mới, `security:bundle` `212` file, Storybook build, Go `40` package + `go vet`), `node scripts/check-whiteboard-performance-bundle.mjs apps/web/dist` PASS (`issues: []`), `git diff --check` sạch, và trọn bộ Chromium Playwright E2E `p4-03..07` (`29/29` bài chạy thực tế gồm viewport `1280×800` / `1440×900`, reflow `320px`, `forced-colors`, `reduced-motion` và Axe `0` vi phạm) **`PASS` (`33.4s`)**.

### Checkpoint `ROOM-SYNC-FIX-01` Sửa Bắt tay Yjs `SyncStep2` Chỉ đọc của Bảng trắng, Tự khôi phục Phiên LiveKit Reconnect Thoáng qua & Thu hồi Phiên Pre-Connect (`DONE`) — 2026-11-23

Nhóm Frontend triển khai `ROOM-SYNC-FIX-01` khắc phục 3 lỗi thực tế phát hiện khi kiểm thử song song Giáo viên + Học sinh trên trình duyệt thật; Trưởng nhóm kỹ thuật review `RESEARCH.md` và toàn bộ diff/bảo mật, kiểm chứng độc lập `pnpm verify`, cổng giới hạn bundle `LazyWhiteboardEngine` và bộ Go integration test trên cụm PostgreSQL 17.12 thật với role tách biệt:

- **Cho phép Bắt tay Yjs `SyncStep2` Không ghi Đối với Quyền `view` & Chế độ `read_only` (`services/whiteboard-runtime/src/runtimeServer.ts`, `runtimeServer.test.ts`)**:
  - Bổ sung `isNonMutatingSyncStep2(document, payload, config.maxUpdateBytes)` trong `beforeSync`: kiểm tra giới hạn kích thước trước, nhận nhanh gói Yjs V1 rỗng `[0, 0]` và kiểm tra `Y.snapshotContainsUpdate(Y.snapshot(document), payload)` trong `try/catch` cho trường hợp học sinh reconnect khi đã có dữ liệu tài liệu.
  - Phân loại `SyncStep1` (`type === 0`) và `SyncStep2` không tạo thay đổi (`type === 1` non-mutating) là frame chỉ đọc (`requireAdmissionReady(false)`, không trừ quota thao tác hay dung lượng tài liệu), giúp kết nối `capability === "view"` của học sinh và chế độ suy giảm `read_only` hoàn tất bắt tay và nhận cập nhật trực tiếp từ giáo viên; giữ nguyên chặn `write_disabled` với mọi gói `Update` (`type === 2`) hoặc `SyncStep2` mang thay đổi mới từ quyền `view`.
- **Tự khôi phục Phiên LiveKit Reconnect Thoáng qua & Dọn Phiên Pre-Connect Bị bỏ dở (`services/core-api/internal/modules/media/postgres_instance_repository.go`)**:
  - Bổ sung `canResumeLeftWebhookParticipant` + `classifyResumableParticipantWebhook`: khi kết nối WebRTC chập chờn ngắn hạn khiến LiveKit gửi `participant_left` rồi gửi tiếp `participant_joined` trên cùng `provider_participant_identity` trong cửa sổ `2` phút, hệ thống thẩm định lại đầy đủ quyền hiện hành trong transaction giữ khóa điều khiển tenant (space đang `open`, không có rào cản `removed`, không có phiên active khác của cùng user, membership + feature gate + `authorizeSource` còn hiệu lực với cùng `instance_role`, còn hạn mức sức chứa phòng) rồi khôi phục hàng từ `'left'` về `'connected'` và tăng `projection_version` để không rớt danh sách/ô video. Đồng thời kẹp `GREATEST($5::timestamptz, joining_at)` cho `joining -> connected` để tránh vi phạm `CHECK` khi timestamp giây chẵn của LiveKit rơi cùng giây với `joining_at` có micro-giây.
  - Bổ sung `retireAbandonedPreconnectParticipants` chạy trước `hasActiveParticipant` trong `CreateOrReuseJoinAttempt`: tự đóng sang `'left'` (kèm hạ tay và tăng `projection_version`) các phiên `'admitted'`/`'joining'` chưa từng `connected` của chính người dùng đó khi đã quá `90` giây hoặc đã ghi nhận diagnostic `'disconnected'`/`'leave'`, chấm dứt kẹt `409 participant_session_conflict` khi bắt tay WebRTC đầu tiên bị ngắt hoặc người dùng tải lại trang Pre-Join.
- **Giữ Đồng bộ Phòng học Qua Nhịp `reconnecting` & Hiển thị Rõ Mã `problem.code` trên Pre-Join (`MediaSpaceRoomPage.tsx`, `MediaSpacePages.tsx`, `i18n.tsx`)**:
  - Giữ `useMediaSignalSnapshot`, `useWhiteboardTool` và nhịp đồng hồ `500ms` hoạt động xuyên suốt trạng thái `"connected" || "reconnecting"` để một nhịp khôi phục ICE ngắn không làm sập danh sách lớp hay Sân khấu Bảng trắng.
  - Cập nhật `joinProblemKey` khớp cả `error.problem?.code` (chuẩn `writeCodedProblem` của Core API) lẫn hậu tố `problem.type`, bổ sung thông báo rõ nghĩa `media.p403.participantConflict` (`vi`/`en`).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1005/1005`** trên `101` file, `@tutorhub/whiteboard-runtime` **`156` PASS / `0` FAIL**, `security:bundle` `212` file, Storybook build, Go `40` package + `go vet`), `node scripts/check-whiteboard-performance-bundle.mjs` PASS (`issues: []`), và trên cụm **PostgreSQL 17.12 loopback tạm lập tách role `migrator`/`runtime`**: `TestPostgresMediaRoomInstanceCredentialAndSignedWebhookBinding` (bao gồm `stage=room_sync_fix`) **`PASS` (`0.56s`)** + `TestPostgresMediaLobbyAdmissionInviteRaceAndRestoreBarrier` **`PASS` (`0.48s`)**.

### Checkpoint `PREJOIN-UX-01` Màn Pre-Join `16:9` Studio Độc lập Ngoài `AppShell` & Tự động Đồng bộ Sân khấu Bảng trắng Phía Học sinh (`DONE`) — 2026-11-23

Nhóm Frontend triển khai `PREJOIN-UX-01` hoàn thiện mảnh ghép giao diện trước khi vào phòng (`/app/media/spaces/:spaceId/prejoin`) và đồng bộ tự động Sân khấu Bảng trắng cho người học; Trưởng nhóm kỹ thuật review `RESEARCH.md` và toàn bộ diff/bảo mật, kiểm chứng độc lập `pnpm verify`, cổng giới hạn bundle `LazyWhiteboardEngine` và trọn bộ 29 bài Chromium E2E `p4-03..07`:

- **Màn Pre-Join Studio `16:9` Độc lập Ngoài `<AppShell />` (`routes.tsx`, `MediaSpacePages.tsx`, `MediaSpacePrejoin.css`, `styles.css`, `i18n.tsx`)**:
  - Chuyển route `media/spaces/:spaceId/prejoin` ra ngoài `<AppShell />` (đặt cùng cấp với route phòng học dưới `<WorkspaceRoute />`, có `RouteErrorBoundary`); giữ nguyên route legacy `classrooms/:classId/prejoin`.
  - Bổ sung thanh Header tập trung mảnh `56px` ở mọi trạng thái Pre-Join (loading, lỗi, khôi phục, mở): link quay lại theo `returnTo`, cụm thương hiệu `TutorHub` kèm `classTitle` đã lọc ký tự điều khiển (`<= 80` code point), badge tên Workspace và bộ chọn ngôn ngữ `.language-select select`.
  - Thiết kế lại lưới 2 cột căn giữa (`max-width: 1120px`) vừa gọn trong viewport `1280×800` và `1440×900`: cột trái là khung Camera `aspect-ratio: 16 / 9` nền `#0f172a` (giữ nguyên bất biến `getUserMedia = 0` và `enumerateDevices = 0` trước khi bấm kiểm tra, bảo toàn focus bàn phím khi nút kiểm tra đổi vị trí, lưới 2 cột chọn thiết bị không tràn chữ); cột phải là thẻ sẵn sàng sticky với nút CTA chính `<Button variant="primary" size="lg">` (`48px`), nút phụ `secondary` (`42px`, gỡ quy tắc cũ dùng nhầm biến `--color-primary` không tồn tại) và ngôn ngữ tự nhiên thay thế các thuật ngữ nội bộ (`Core API`, `SDP/ICE/IP`, `credential`).
- **Tự động Bung Sân khấu Bảng trắng Phía Học sinh Khi Giáo viên Trình bày (`whiteboards.ts`, `MediaSpaceRoomPage.tsx`, `ClassroomMediaShell.tsx`)**:
  - Bổ sung tùy chọn `pollIntervalMs` cho `useWhiteboardTool` (mặc định tắt; trên `MediaSpaceRoomPage` poll mỗi `4_000ms` khi phòng đã `connected`, `refetchIntervalInBackground: false` và tự dừng khi gặp mã lỗi đầu cuối `401`/`403`/`404`/`503`, chia sẻ chung query cache với `ClassroomWhiteboardTool`).
  - Thêm `autoOpenKey?: string | null` vào `ClassroomToolDefinition`: khi `whiteboardDocument.status === "open"` và `can_exchange_grant === true`, `ClassroomMediaShell` tự động bung Sân khấu Bảng trắng tối đa `1` lần cho mỗi `id:current_generation` mà không tự cướp focus bàn phím, tôn trọng quyết định đóng tay của học sinh trong cùng generation và phát thông báo `role="status"` cho trình đọc màn hình.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`1002/1002`** trên `101` file — tăng `25` bài test mới, `security:bundle` `212` file, Storybook build, Go `40` package + `go vet`), `node scripts/check-whiteboard-performance-bundle.mjs apps/web/dist` PASS (`issues: []`), `git diff --check` sạch, và trọn bộ Chromium Playwright E2E `p4-03..07` (`29/29` bài chạy thực tế gồm 2 bài đo khung hình `1280×800` / `1440×900` mới trên `p4-03`, reflow `320px`, forced-colors, reduced-motion và Axe `0` vi phạm) **`PASS` (`31.7s`)**.

### Checkpoint `ROOM-STAGE-01` Sân khấu Phòng học `100dvh`, Bảng trắng Excalidraw Sân khấu chính 1 Chạm & Khắc phục Burst `grant-exchanges` (`DONE`) — 2026-11-23

Nhóm Frontend triển khai `ROOM-STAGE-01` nâng cấp toàn bộ trải nghiệm bên trong phòng học trực tuyến (`/app/media/spaces/:spaceId/instances/:roomInstanceId/room`) theo mô hình studio chia sân khấu chuẩn ClassIn/Zoom; Trưởng nhóm kỹ thuật review `RESEARCH.md` và toàn bộ diff/bảo mật, kiểm chứng độc lập `pnpm verify`, cổng giới hạn bundle `LazyWhiteboardEngine` và bộ 18 bài Chromium E2E `p4-05..07`:

- **Sân khấu Trung tâm Bảng trắng + Dải Camera Cạnh bên Không Remount `<video>` (`ClassroomMediaShell.tsx`, `ClassroomRoomStage.css`)**:
  - Gỡ bỏ `<Drawer>` modal quanh `tools` trên thanh Dock đáy; nút công cụ bật/tắt trực tiếp (`aria-expanded` + `aria-controls`) để mở vùng `<section className="media-p506-tool-stage">` không khóa focus, cho phép người dùng vừa vẽ Bảng trắng vừa thao tác trực tiếp thanh Dock (`Mic`, `Camera`, `Share`, `Giơ tay`, `Cảm xúc`, `Chat`, `Thành viên`).
  - Bảo toàn tuyệt đối cấu trúc DOM của `.media-p405-stage` và giới hạn subscription camera (`projectClassroomLayout` + `attachedCameraVideoItemIDs`); chỉ dùng CSS Grid (`.media-p405-classroom--tool-stage`: `minmax(0, 1fr) 264px` trên `>= 960px`, xếp chồng ngang `116px` dưới `960px`) để thu dải Camera sang bên phải mà không remount các thẻ `<video>`. Mở công cụ tự chuyển focus vào tiêu đề sân khấu; bấm `Đóng` unmount công cụ và trả focus về đúng nút công cụ trên thanh Dock.
- **Khắc phục triệt để Burst `grant-exchanges` (`429`), Mở Bảng trắng 1 Chạm & Tối ưu Diện tích Excalidraw (`LazyWhiteboardEngine.tsx`, `ClassroomWhiteboardTool.tsx`, `MediaSpaceRoomPage.tsx`)**:
  - Giữ `document` và `onRecoveryRequired` trong `useRef` để `useEffect` mở phiên Hocuspocus của `LazyWhiteboardEngine` chỉ phụ thuộc vào hàng rào thẩm quyền nguyên thủy (`actorID`, `attempt`, `capability`, `document.id`, `document.current_generation`, `document.revoke_generation`, `tenantID`), chấm dứt việc nhịp đồng hồ `500ms` của trang phòng học làm hủy phiên và gọi lặp `POST .../grant-exchanges` dẫn đến `429` (kèm unit test chống tái phát).
  - Bổ sung `autoStart` (mặc định `false`, bật `true` trên `MediaSpaceRoomPage`): tự động gọi `prepare` `1` lần khi chưa có bảng và tự động chuyển `status === "created"` sang `"open"` `1` lần để giáo viên mở thẳng khung vẽ Excalidraw chỉ bằng `1` chạm trên thanh Dock; tôn trọng chủ ý người dùng khi bấm `Tạm dừng` / `Kết thúc` (`manualPauseOrCloseRef`).
  - Thu gọn `PrivateAlphaNotice` trên màn đang vẽ vào `<details className="whiteboard-trial-disclosure">` (giữ nguyên hiển thị đầy đủ ở nhánh lỗi), gom trạng thái kết nối và nút `Đọc bảng trắng dạng văn bản` lên thanh mảnh `32px`, và ẩn trực quan mặc định `WhiteboardSemanticFallback` (vẫn giữ trong DOM cho `aria-describedby` và trình đọc màn hình; mở thành panel nổi khi bấm nút hoặc nhận focus, đóng bằng nút đóng hoặc `Escape`).
- **Khóa Khung Phòng học `100dvh` Không Cuộn & Cất Hàng chờ (`MediaLobbyPanel`) vào Ngăn Thành viên (`ClassroomMediaShell.tsx`, `MediaLobbyPanel.tsx`, `i18n.tsx`)**:
  - Khóa `.media-p403-room.media-p405-room` ở `100dvh` (`overflow: hidden`): Header mảnh 1 hàng → Sân khấu co giãn `flex: 1; min-height: 0` → Thanh Dock neo cố định dưới đáy (thanh phân trang 1 trang ẩn trực quan cho đến khi nhận focus).
  - Chuyển `MediaLobbyPanel` từ dưới `<footer>` vào đầu `DrawerContent` của ngăn Thành viên kết hợp `MediaLobbyWaitingCountProvider` chia sẻ cache `useMediaAdmissions`: khi có người chờ duyệt mới hiện huy hiệu số trên nút Thành viên kèm dải thông báo `Xem hàng chờ`; khi `0` người chờ không chiếm diện tích màn hình. Thay thuật ngữ nội bộ `"Core API"` trong chuỗi dịch hàng chờ sang ngôn ngữ tự nhiên.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`977/977`** trên `100` file — tăng `16` bài test mới, `security:bundle` `211` file, Storybook build, Go `40` package + `go vet`), `node scripts/check-whiteboard-performance-bundle.mjs apps/web/dist` PASS (`issues: []`, `LazyWhiteboardEngine` giữ nguyên chunk động tách rời), `git diff --check` sạch, và bộ Chromium Playwright E2E `p4-05..07` (`18/18` bài gồm reflow `320px` `200%` + Axe + forced-colors + reduced-motion) **`PASS` (`17.1s`)**.

### Checkpoint `CLASS-UX-01` Đại tu Danh sách & Chi tiết Lớp học (Hero + 4 Tab), Vào Phòng học 1 Chạm & Mở khóa Loopback LiveKit (`DONE`) — 2026-11-23

Nhóm Frontend triển khai `CLASS-UX-01` nâng cấp toàn diện luồng từ Danh sách lớp (`/app/classrooms`) → Chi tiết lớp (`/app/classrooms/:classId`) → Pre-Join phòng học trực tuyến; Trưởng nhóm kỹ thuật review `RESEARCH.md` và toàn bộ diff/bảo mật, kiểm chứng độc lập `pnpm verify` cùng bộ Chromium Playwright E2E `p2-08` trên cụm PostgreSQL 17.12 loopback disposable:

- **Mở khóa LiveKit loopback `ws://` an toàn & Tự phục hồi `409` trên Pre-Join (`apps/web/src/app/media.ts`, `apps/web/src/pages/MediaSpacePages.tsx`)**:
  - Bổ sung `isAllowedLiveKitServerURL(serverUrl, currentHostname)` dùng chung cho `readMediaRoomState` và `completeCredentialHandoff`: chặn mọi URL có `username`/`password`, `search`, `hash` hoặc `pathname` khác `/` (khớp ràng buộc `LIVEKIT_URL` của Go server); `wss:` luôn hợp lệ, còn `ws:` chỉ được chấp nhận khi cả origin trang web lẫn hostname của máy chủ media đều thuộc tập loopback (`localhost`, `127.0.0.1`, `[::1]`, `::1`).
  - Trong `submitJoin`, khi `createMediaSpaceJoinAttempt` trả về `409 Conflict` (ví dụ sau khi tải lại trang Pre-Join làm lệch `expected_space_version` hoặc phiên cũ), hệ thống tự xóa `attempt` cục bộ, gọi `mediaSpace.refetch()`, xoay CSRF mới và thử lại đúng `1` lần với `join_attempt_id` mới; đưa thông báo lỗi tham gia ngay dưới cụm nút cột phải và kiểm chứng chặt `prejoinReturnPath` (chỉ nhận đường dẫn nội bộ `/app/...`) cho nút `← Quay lại lớp học`.
- **Tạo lớp mặc định `Đang hoạt động` (`active`) & Kích hoạt 1 chạm (`apps/web/src/pages/ClassroomPages.tsx`, `apps/web/src/app/classes.ts`)**:
  - Bổ sung tùy chọn `Lưu làm bản nháp (chưa mở lớp ngay)` mặc định bỏ chọn trong `CreateClassDialog`; `useCreateClass` gộp bước tạo và kích hoạt (`status: "active"`) trong một mutation duy nhất nhưng bảo toàn lớp `draft` kèm cảnh báo lý do trên trang chi tiết nếu bước kích hoạt chạm giới hạn quota (`429`/`403`). Thêm nút `Kích hoạt lớp` 1 chạm trên thẻ lớp và dải nhắc `Kích hoạt lớp ngay` trên trang chi tiết.
- **Vào phòng học 1 chạm, Lưới thẻ lớp & Bố cục Hero + 4 Tab ngang (`apps/web/src/components/ClassroomQuickLaunchAction.tsx`, `apps/web/src/pages/ClassroomPages.tsx`, `apps/web/src/pages/ClassroomPages.css`, `apps/web/src/components/ClassSessionPanel.tsx`, `apps/web/src/components/ClassFilesPanel.tsx`)**:
  - `ClassroomQuickLaunchAction` ưu tiên buổi `live`, kế đến buổi `scheduled` đang diễn ra hoặc bắt đầu trong `60` phút tới; nếu chưa có buổi nào, giáo viên tự động tạo buổi trực tiếp `90` phút (dùng `instantInTimezone` làm tròn đầu phút, cắt tiêu đề `<= 200` code point) rồi mở thẳng `MediaSpace` chuyển sang Pre-Join chỉ bằng 1 chạm, trong khi học sinh thấy thông báo trạng thái rõ ràng (`role="status"`). Bảo toàn link legacy `/prejoin` khi `classroom_media_rooms` tắt.
  - Chuyển `/app/classrooms` sang lưới thẻ 2 cột (`.class-card-grid`, không lồng `<button>` trong `<Link>`); chuyển `/app/classrooms/:classId` sang Hero đầu trang (metadata tóm tắt, `ClassroomQuickLaunchAction` và `ClassConversationAction`) kết hợp 4 Tab ngang dùng `<Tabs>` của `@tutorhub/ui` đồng bộ `?tab=sessions|materials|members|settings`. Đổi nhãn sửa buổi học thành `Sửa buổi học` và hiển thị thông báo nhẹ nhàng trong tab `Tài liệu` khi `file_uploads` đang tắt (`503`/`feature_disabled`).
- **Sửa vỡ bố cục `AppShell` (`apps/web/src/components/AppShell.tsx`, `apps/web/src/styles.css`)**: chống xuống dòng cho bộ chọn ngôn ngữ (`Tiếng Việt`), giữ nguyên tiêu đề mục không bị cắt cụt ở `1280×800`, giới hạn chiều rộng kèm `title` cho `.workspace-select` và biến chân Sidebar thành link `/app/settings` có vòng tròn chữ cái đầu tên hiển thị.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`961/961`** trên `100` file — tăng `33` bài test mới, `security:bundle` `210` file, Storybook build, Go `40` package + `go vet`), `pnpm exec tsc -p tsconfig.e2e.json --noEmit` và `git diff --check` sạch. Trên Chromium thật + cụm **PostgreSQL 17.12 loopback disposable** (migration `52`, tự xóa sạch sau khi chạy): `e2e/p2-08-core-workflows.spec.ts` (gồm thêm 2 lượt quét Axe `0` vi phạm `serious`/`critical` trên lưới thẻ lớp, Hero, dải draft và thanh 4 Tab) **`1/1` PASS** (`16.9s`).

### Checkpoint `AUTH-16` Lập lịch GitHub Actions Hàng giờ Chạy `cmd/auth-maintenance` & Chuyển Đổi Repository Chính Thức (`DONE`) — 2026-11-22

Nhóm Frontend triển khai `AUTH-16` bổ sung workflow định kỳ `.github/workflows/auth-maintenance.yml`, bài kiểm thử chính sách bảo mật trong `scripts/check-github-actions-security.test.mjs` và hướng dẫn vận hành trong `docs/AUTH_PUBLIC_BETA_RUNBOOK.md`; đồng thời chủ dự án chuyển repository chính thức sang `https://github.com/basangnguyen12-tech/TUTORHUB_WEB` (giữ nguyên toàn bộ lịch sử Git, Neon, Cloudflare `tutorhub.vn`, Render, Resend và OAuth providers):

- **Workflow `.github/workflows/auth-maintenance.yml`**:
  - Chạy định kỳ mỗi giờ ở phút `17` UTC (`17 * * * *`) trên `refs/heads/main` và hỗ trợ `workflow_dispatch` với hai tham số `batch_size` (mặc định `500`, giới hạn `1..5000`) và `max_batches` (mặc định `10`, giới hạn `1..100`).
  - Tuân thủ nghiêm ngặt chính sách least-privilege: `permissions: { contents: read }`, `concurrency` đặt `cancel-in-progress: false` để không cắt ngang lô purge đang chạy dở trên Neon, `timeout-minutes: 10`, ghim cứng commit SHA 40 ký tự (`actions/checkout` với `persist-credentials: false` + `sparse-checkout: services/core-api`, `actions/setup-go` `1.26.8`).
  - Biên dịch `cmd/auth-maintenance` trước khi có secret trong môi trường; chỉ truyền `DATABASE_AUTH_MAINTENANCE_URL` vào `env:` của duy nhất step purge, kiểm tra định dạng số nguyên cho `INPUT_BATCH_SIZE` / `INPUT_MAX_BATCHES` trước khi gọi CLI và tuyệt đối không nội suy `${{ ... }}` vào `run:` hay in giá trị DSN.
- **Kiểm thử chính sách & Đồng bộ tài liệu**:
  - `scripts/check-github-actions-security.test.mjs` bổ sung 4 bài kiểm tra chuyên biệt cho `auth-maintenance.yml` (`11/11` test PASS, `pnpm security:actions` xác nhận `3 workflow files` sạch).
  - Cập nhật `docs/AUTH_PUBLIC_BETA_RUNBOOK.md` (§3–§4) và đồng bộ URL repository chính thức `https://github.com/basangnguyen12-tech/TUTORHUB_WEB` trên `README.md`, `README.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/config.yml`, `docs/DEVELOPMENT.md`, `docs/MASTER_PLAN.md` và `docs/PROJECT_STATE.md`.

### Checkpoint `UI-AUTH-08` Khóa Cố định Trục dọc `/sign-in` (`0px` nhảy) & `AUTH-15` Mẫu Email OTP Resend Phong cách ChatGPT (`DONE`) — 2026-11-22

Nhóm Frontend triển khai hai gói cải tiến độc lập theo phản hồi thực tế của chủ dự án trên `https://tutorhub.vn`: **`UI-AUTH-08`** phía Web (`SignInPage.*`, `e2e/auth-02`) khóa cố định vị trí dọc giữa màn Đăng nhập và Đăng ký, và **`AUTH-15`** phía Go Core API (`email_providers.go`, `email_providers_test.go`) nâng cấp giao diện thư OTP gửi qua Resend theo phong cách ChatGPT kèm tối ưu thẻ "Sao chép mã" tự động của Gmail; Trưởng nhóm kỹ thuật review diff/bảo mật, kiểm chứng độc lập `pnpm verify`, tích hợp PostgreSQL 17.12 disposable và bộ Chromium Playwright E2E:

- **`UI-AUTH-08` — Khóa trục dọc `0px` nhảy giữa Đăng nhập ↔ Đăng ký (`SignInPage.css`, `SignInPage.tsx`, `SignInPage.test.tsx`, `e2e/auth-02-native-signup-login.spec.ts`)**:
  - Đổi `.sign-in__panel` sang `align-items: flex-start` ở mọi breakpoint; trên `< 960px` đặt `.sign-in { grid-template-rows: auto 1fr }` để hero không tự giãn khi form ngắn hơn, và trên `>= 960px` neo `.sign-in__panel-inner` bằng `margin-block: max(0px, calc(50dvh - 317px)) auto` (kèm fallback `50vh`) khớp đúng vị trí cân đối của màn Đăng nhập chuẩn (~`544px`) → hàng `.sign-in__brand-row` (`Logo TutorHub` + nút `Đăng ký` / `Đăng nhập`) có `Δtop = 0px` xuyên suốt Đăng nhập, Đăng ký Bước 1–3, OTP, MFA và khi bung lỗi.
  - Căn chỉnh Bước 1 Đăng ký (`.sign-in-form--signup { margin-top: 8px }`, `line-height: 28px`, `.sign-in-form__heading--email { margin-bottom: -12px }`, chuyển `SchoolSSONotice` xuống dưới nút chính) để vừa giữ tiêu đề `Email` hiển thị vừa đặt ô nhập Email và nút `Lấy mã` **trùng khít tọa độ `(top, left, width, height)`** với ô định danh và nút `Đăng nhập` trên 6 viewport chuẩn (`1280×720`, `1366×650`, `1440×900`, `1920×1080`, `1280×560`, `375×812`). Bước 2 và Bước 3 gộp nút `<` lên cùng hàng `.sign-in-form__step-header` giúp kéo các ô nhập lên sát dưới hàng thương hiệu.
- **`AUTH-15` — Mẫu Email OTP Resend Phong cách ChatGPT & Chống nhiễu Bộ trích xuất Gmail (`services/core-api/internal/modules/identity/email_providers.go`, `email_providers_test.go`)**:
  - Loại bỏ toàn bộ con số gây nhiễu khỏi `Subject`, `Text` và phần chữ hiển thị của `HTML` (bỏ in chuỗi ngày giờ hết hạn `2006-01-02 15:04:05 UTC` và không dùng chữ số trong văn bản hướng dẫn) để **mã 6 chữ số `msg.Code` là chuỗi số duy nhất trong toàn bộ thư**; chuẩn hóa câu dẫn/tiêu đề theo mẫu nhận diện NLP của Gmail (`"Your temporary TutorHub ... code"`, `"Enter this temporary verification code to ...:"`, hỗ trợ `vi`, `en` và song ngữ khi `Locale == ""`), hoàn toàn tất định không đọc đồng hồ lúc render.
  - Dựng khung HTML email-safe chỉ dùng inline CSS (`max-width: 460px`, nền `#ffffff`, tiêu đề `TutorHub` đậm `28px`, hộp mã 1 ô bảng nền xám `#f3f4f6` bo góc `12px` tương thích cả Gmail/Apple Mail/Outlook, cỡ chữ mã monospace `30px` kèm `user-select: all` nhấp 1 lần chọn trọn mã, chân thư xám `#6b7280`), dùng chung vỏ giao diện cho cả 3 thông báo bảo mật `SendNotice`. Bảo toàn tuyệt đối bất biến riêng tư: `Subject` không bao giờ chứa mã, `HTML` không có `<img`, `<script`, `<a`, `href=`, `src=`, `url(`, mọi chuỗi động đều qua `html.EscapeString` và `resendPayload` giữ `[redacted]`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`928/928`** trên `100` file, `identity` Go package PASS gồm `6 mục đích × 3 locale = 18` subtest kiểm tra chống nhiễu chữ số + `40` package Go + `go vet`, `security:bundle` `209` file), `gofmt -l` rỗng, `pnpm exec tsc -p tsconfig.e2e.json --noEmit` và `git diff --check` sạch. Trên cụm **PostgreSQL 17.12 loopback disposable** (migration `52`, tự xóa sạch sau khi chạy): `TestResendEmailPostgresDelivery` **`PASS` (`0` skip)** dưới exact runtime ACL, Chromium E2E Phase A (`auth-02` gồm bài đo tọa độ 6 viewport của `UI-AUTH-08`, `auth-05`, `auth-08`, `auth-13`) **`13/13` PASS** và Phase B `p2-08` **`1/1` PASS**.

### Checkpoint `UI-AUTH-07` Luồng Đăng ký 3 Bước Phong cách ClassIn trên `/sign-in` (`DONE`) — 2026-11-22

Nhóm Frontend triển khai `UI-AUTH-07` tách `SignUpForm` trên `/sign-in` thành 3 bước tuần tự theo phong cách ClassIn (không đổi Go backend, SQL hay OpenAPI); Trưởng nhóm kỹ thuật review diff/bảo mật, kiểm chứng độc lập toàn bộ cổng `pnpm verify` cùng trọn bộ Playwright Chromium E2E trên cụm PostgreSQL 17.12 loopback disposable ở schema `000052`:

- **Cấu trúc 3 bước trong cùng `<form aria-label={c.signUpHeading}>` (`SignInPage.tsx`, `SignInPage.css`)**:
  - Giữ nguyên hàng thương hiệu trên cùng (`Logo 48px + TutorHub` bên trái, nút `Đăng nhập` / `Log In` bên phải) và ẩn hoàn toàn Google, Microsoft, Facebook, Passkey, SSO trường học cùng dòng pháp lý cuối trang khi `view === "signup"`; quản lý focus sau commit qua `requestFocus` và luôn ẩn mật khẩu khi đổi bước.
  - **Bước 1 (`step="email"`)**: tiêu đề `Email` (`24px` đậm căn trái), ô Email (`Vui lòng nhập email của bạn` / `Please enter your email`), checkbox điều khoản mở `SignInLegalDialog` và nút `Lấy mã` / `Get code` (nền xanh bạc hà `#dcfce7` / chữ `#064e3b` tương phản `8,85:1` khi chưa điền đủ nhưng vẫn cho submit để báo lỗi inline; chuyển xanh đậm `#047857` khi hợp lệ). Nếu từ Bước 2 quay lại mà không đổi email và `challenge` còn hạn thì sang thẳng Bước 2 không gọi lại `startEmailSignup`.
  - **Bước 2 (`step="code"`)**: nút `<` (`ChevronLeft` `36×36px`) quay lại Bước 1 giữ nguyên email và điều khoản, `<h2>` ẩn trực quan cho trình đọc màn hình (`Xác minh email` / `Verify your email`), hướng dẫn trung tính chống dò tài khoản kèm `{email}`, ô mã 6 chữ số tích hợp nút `Gửi lại sau {s}s` / `Gửi lại` bên phải ngay trong ô (`.sign-in-input--resend` + `.sign-in-input-group__action`) và nút `Tiếp tục` / `Continue` (xám `#e5e7eb` / `#374151` `8,3:1` khi chưa đủ 6 số, xanh `#047857` khi hợp lệ).
  - **Bước 3 (`step="account"`)**: nút `<` quay lại Bước 2, tiêu đề `Thiết lập tài khoản` / `Set up your account` kèm dòng phụ email, ô Họ tên có icon `User`, ô Mật khẩu có icon `Lock` + nút mắt nhấn giữ dùng chung (`usePasswordReveal` + `<PasswordRevealButton />`), và nút `Tạo tài khoản` gửi `keep_signed_in: true`. Xử lý kín 4 nhánh lỗi server: `passwordPolicy` ở lại Bước 3 xóa mật khẩu; `termsChanged` ở lại Bước 3 hiển thị lại điều khoản để đồng ý ngay không mất mã; `400`/`401` (`signUpFailed`) hoặc mã hết hạn tự lùi về Bước 2 focus ô OTP; `403 auth_sso_required` hủy challenge cũ và lùi về Bước 1 kèm `SchoolSSONotice`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`924/924`** trên `100` file, `@tutorhub/api-client` **`131/131`**, `security:test` **`89/89`**, `security:bundle` `209` file, Storybook build, Go `40` package + `go vet`), `pnpm exec tsc -p tsconfig.e2e.json --noEmit` và `git diff --check` sạch. Trên Chromium thật + cụm **PostgreSQL 17.12 loopback disposable** (migration `52`, tự xóa sạch sau khi chạy): Phase A native-auth gộp `auth-02..10` + `auth-12` + `auth-13` **`34/34` PASS** (gồm 4 lượt quét Axe `0` vi phạm `serious`/`critical` trên cả 3 bước Đăng ký trong `auth-02`, Web Storage rỗng) và Phase B hồi quy OIDC mặc định `p2-08` **`1/1` PASS**.

### Checkpoint `UI-AUTH-06` Đồng bộ Dòng Pháp lý Cuối Form `/sign-in` Theo Hành động Đăng nhập (`DONE`) — 2026-11-22

Nhóm Frontend cập nhật `socialLegalLead` trên `/sign-in` theo câu chốt của chủ dự án để khớp 100% với nhãn hành động trên các nút đăng nhập (_sign-in-wrap_); Trưởng nhóm kỹ thuật review diff, kiểm chứng độc lập `pnpm verify` và chạy bộ Playwright Chromium E2E `auth-05` + `auth-07` + `p2-08` trên cụm PostgreSQL 17.12 loopback disposable:

- **Nội dung đồng ý mới (`SignInPage.tsx`, `SignInPage.test.tsx`, `SignInPage.passkeys.test.tsx`, `AccountLinkPage.test.tsx`, `e2e/auth-05-google-federation.spec.ts`, `e2e/auth-07-microsoft.spec.ts`)**:
  - `vi`: `"Bằng việc đăng nhập, bạn đồng ý với Thỏa thuận người dùng và Chính sách quyền riêng tư của TutorHub."`
  - `en`: `"By signing in, you agree to the User Agreement and Privacy Policy of TutorHub."`
  - Dùng chung chữ nối `termsJoin` (`" và "` / `" and "`), xác nhận không còn sót chuỗi `"Bằng việc tiếp tục"` / `"By continuing"` trong `apps/` và `e2e/`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`919/919`** trên `100` file, `@tutorhub/api-client` **`131/131`**, `security:bundle` `209` file, Storybook build, Go `40` package + `go vet`) và `pnpm exec tsc -p tsconfig.e2e.json --noEmit` PASS. Trên Chromium thật + cụm **PostgreSQL 17.12 loopback disposable** (migration `52`): `auth-05` + `auth-07` **`12/12` PASS** và `p2-08` **`1/1` PASS**.

### Checkpoint `UI-AUTH-05` Đổi Tiêu đề Hero `/sign-in`, Bỏ Nhãn Enterprise / Tagline Logo & Nhấn Giữ Nút Mắt Hiện Mật Khẩu (`DONE`) — 2026-11-22

Nhóm Frontend triển khai theo yêu cầu chỉnh tinh trực tiếp của chủ dự án trên `/sign-in`; Trưởng nhóm kỹ thuật rà lại toàn bộ phạm vi, định dạng Prettier cho `SignInPage.tsx`, bổ sung `reducedMotion: "reduce"` cho `openDevice` trong `e2e/auth-05..09` để triệt tiêu hẳn race `color-contrast` của Axe trên hiệu ứng mở `StepUpAuthDialog`, và kiểm chứng độc lập `pnpm verify` cùng bộ Playwright Chromium E2E trên cụm PostgreSQL 17.12 loopback disposable:

- **Nội dung Hero bên trái & Gỡ nhãn `TutorHub Enterprise` (`SignInPage.tsx`, `SignInPage.css`, `App.test.tsx`)**:
  - Đổi tiêu đề `vi` sang `"Nền tảng học online thông minh"` (`titleAccent = "thông minh"`) kèm phụ đề `"Tham gia lớp học, kết nối gia sư và theo dõi lịch học, tất cả ở cùng một nơi."`; bản `en` đổi sang `"Smart Online Learning Platform"` (`titleAccent = "Smart"`) kèm `"Join classes, connect with tutors, and track your schedule, all in one place."`.
  - Xóa hoàn toàn thẻ `<p className="sign-in__badge">` (`TutorHub Enterprise`), key `badge` và style `.sign-in__badge` (kể cả trong `@media (forced-colors: active)`), đưa `margin-top` của `.sign-in__title` về `0`.
- **Cụm thương hiệu bên phải (`SignInPage.tsx`, `SignInPage.css`)**:
  - Xóa dòng phụ dưới logo (`Nền tảng gia sư` / `Tutoring Platform`, `.sign-in__brand-tagline`) và thẻ bọc `.sign-in__brand-text`; tăng `.sign-in__brand-name` lên `28px`, `line-height: 1`, `text-box: trim-both cap alphabetic` để chữ `TutorHub` nằm đúng tâm logo `48px` trên cả desktop và mobile.
- **Nút mắt nhấn giữ để hiện mật khẩu (`SignInPage.tsx`, `SignInPage.css`, `SignInPage.test.tsx`, `e2e/auth-02-native-signup-login.spec.ts`)**:
  - Chuyển từ click bật/tắt sang hành vi nhấn giữ giống Edge: chuột trái/cảm ứng/bút hiện mật khẩu khi `pointerdown` (`button === 0` + `setPointerCapture`) và ẩn ngay khi `pointerup`, `pointercancel`, `lostpointercapture` hoặc `window` `blur`; bàn phím giữ `Space`/`Enter` để hiện và ẩn khi `keyup` hoặc `blur`. `onMouseDown` gọi `preventDefault()` để giữ nguyên focus và con trỏ trong ô mật khẩu; `onContextMenu` chặn menu chạm giữ trên di động (`touch-action: none`, `user-select: none`).
  - Thay nhãn động bằng nhãn cố định song ngữ `holdToShowPassword` (`"Nhấn giữ để hiện mật khẩu"` / `"Press and hold to show password"`) cho cả `aria-label` và `title`, giữ `aria-pressed` + `aria-controls` và giữ nguyên mọi điểm tự ẩn khi submit hoặc chuyển chế độ/bước.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`919/919`** trên `100` file, `@tutorhub/api-client` **`131/131`**, `security:bundle` `209` file, Storybook build, Go `40` package + `go vet`) và `pnpm exec tsc -p tsconfig.e2e.json --noEmit` PASS. Trên Chromium thật + cụm **PostgreSQL 17.12 loopback disposable** (migration `52`): `auth-02` + `auth-05` + `auth-08` + `auth-13` **`12/12` PASS** (xác nhận giữ chuột hiện mật khẩu + Axe `0` lỗi `serious`/`critical` + nhả chuột tự ẩn) và `p2-08` **`1/1` PASS**.

### Checkpoint `UI-AUTH-04` Tinh gọn Giao diện `/sign-in` (Cách A) & Go-live Public Beta trên `https://tutorhub.vn` (`DONE`) — 2026-11-22

Nhóm Frontend triển khai `UI-AUTH-04` trên `/sign-in` và `/account-link` theo đúng mockup Cách A đã được chủ dự án duyệt (Phase 0 được Reviewer kỹ thuật duyệt mở rộng 1 dòng selector trong `AccountLinkPage.phone.test.tsx`); Trưởng nhóm kỹ thuật review diff/bảo mật, kiểm chứng độc lập toàn bộ cổng `pnpm verify` cùng bộ Playwright Chromium E2E trên cụm PostgreSQL 17.12 loopback disposable ở schema `000052`:

- **Ô nhập có icon & nút ẩn/hiện mật khẩu (`SignInPage.tsx`, `SignInPage.css`)**:
  - Ô định danh gắn icon `User` trang trí (`aria-hidden="true"`), giữ nguyên `autocomplete="username webauthn"` khi bật Passkey để trình duyệt tự gợi ý Passkey Conditional UI ngay tại ô nhập.
  - Ô mật khẩu gắn icon `Lock` và nút `Eye`/`EyeOff` (`40×40px`, tương phản `7,6:1` trên nền trắng, ẩn `::-ms-reveal`/`::-ms-clear` của Edge, nhãn song ngữ `Hiện mật khẩu` ↔ `Ẩn mật khẩu` / `Show password` ↔ `Hide password` kèm `aria-pressed`). Mật khẩu tự động trở về `type="password"` khi submit, khi đổi chế độ mật khẩu ↔ OTP, và khi chuyển sang bước MFA, luồng SSO trường học, khôi phục mật khẩu hoặc tab Đăng ký.
- **Cách A — Phiên bền mặc định trên `/sign-in` & Xóa sổ Web Storage (`SignInPage.tsx`, `AccountLinkPage.tsx`, `signInLegalContent.ts`)**:
  - Bỏ hoàn toàn hai checkbox `Duy trì đăng nhập` (`Keep me signed in`) và `Ghi nhớ tôi` (`Remember Me`) trên `/sign-in`; `LoginForm` mặc định `sessionPersistence="persistent"` gửi `keep_signed_in: true` cho cả 4 đường nội bộ (mật khẩu, mã email, mã SĐT, Passkey nút bấm + Conditional UI), trong khi server giữ quyền trần thời hạn theo `ADR-0039` §3.3 (`30` ngày cho học sinh/giáo viên, `24` giờ cho `org_admin`). `/account-link` truyền `sessionPersistence="optIn"` và `showLegalNotice={false}`, giữ nguyên checkbox `Duy trì đăng nhập` mặc định bỏ chọn.
  - Ngừng đọc và ghi khóa `tutorhub.remembered_email` trong `localStorage`; khi mount form đăng nhập sẽ gọi `localStorage.removeItem("tutorhub.remembered_email")` một lần (best-effort) để dọn sạch dấu vết bản cũ trên thiết bị. Cập nhật nội dung `signInLegalContent.ts` (`vi`/`en`) khớp hành vi mới và giữ nguyên `legal_terms_version` (`2026-11-16-v2.0`).
- **Hàng tiện ích 2 cột, Gộp OTP & Thứ tự Social/Passkey/SSO (`SignInPage.tsx`, `SignInPhoneForm.tsx`)**:
  - Ngay dưới nút `Đăng nhập` là hàng tiện ích gọn gồm `Quên mật khẩu` / `Forgot password` (trái, mở lại đúng hộp thoại khôi phục sẵn có; xóa nút cũ cuối trang) và `Đăng nhập với OTP` / `Log in with OTP` ↔ `Đăng nhập bằng mật khẩu` / `Log in with password` (phải). Khi cả `emailCodeEnabled` và `phoneAvailable` cùng bật mới hiện thanh chọn kênh `Email` | `Số điện thoại` (`role="group"` + `aria-pressed`); khi chỉ bật Email OTP (cấu hình Public Beta Tầng A) vào thẳng form mã email không dư bước chọn kênh.
  - Chuẩn hóa thứ tự nút Social cố định `Google` → `Microsoft` → `Facebook`; chuyển `Đăng nhập bằng Passkey` (`KeyRound` + nút chữ `#047857` `5,48:1` WCAG AA) và `Đăng nhập bằng SSO trường học` (khi `sso_domains_enabled=true`) xuống dưới cụm Social và ngay trên dòng pháp lý luôn hiển thị (`... của TutorHub.` / `... of TutorHub.`); giữ `SchoolSSONotice` ngay trên vạch `Hoặc`.
- **Mốc Go-live Hạ tầng Public Beta Tầng A trên `https://tutorhub.vn` (hoàn tất trong cùng phiên 2026-11-21/22)**:
  - Tên miền chính thức `tutorhub.vn` ủy quyền NS về Cloudflare, gắn Custom Domain vào Cloudflare Pages `tutorhub-web`; xác minh DNS SPF/DKIM trên **Resend** (`noreply@tutorhub.vn`, `Verified`, `Resend Forge: Ready`); khởi tạo OAuth credentials thật cho **Google** (External Published), **Microsoft Entra** (`a97916fe-a94f-44b1-b382-fb321d1764bc`, multitenant + personal MSA kèm optional claims `email`, `xms_edov`) và **Facebook** (App ID `1113608711488162`, tạm giữ `AUTH_PROVIDER_FACEBOOK_ENABLED=false` trên Render khi ứng dụng Meta còn ở Development Mode).
  - Nâng cấp nhánh **`staging`** (`neondb`) trên Neon `TUTORHUB_V2` lên ledger **`52 false`**, tạo role `tutorhub_auth_maintenance`, thu hẹp các quyền bảng lịch sử từ Phase 1 trên `tutorhub_runtime`/`PUBLIC` và chạy `cmd/auth-maintenance/provision` đạt `{"level":"INFO","msg":"auth ACL provisioned"}`. Deploy `tutorhub-core-api` (`Live`) trên Render và xác nhận `https://tutorhub.vn/api/ready` (`200`, `database: ready, object_storage: ready`) cùng `GET /api/v1/auth/providers` (`200`).
- **Bằng chứng Reviewer kỹ thuật cho `UI-AUTH-04`**: `pnpm verify` PASS (`@tutorhub/web` **`919/919`** trên `100` file — riêng nhóm `SignInPage*` + `AccountLinkPage*` `228/228` PASS, `@tutorhub/api-client` **`131/131`**, `security:test` **`89/89`**, `e2e:infra:test` **`18/18`**, `security:bundle` `209` file, Storybook build, Go `40` package + `go vet`), `pnpm exec tsc -p tsconfig.e2e.json --noEmit` và `git diff --check` sạch. Trên Chromium thật + cụm **PostgreSQL 17.12 loopback disposable** (migration `52`, tự xóa sạch sau khi chạy): Phase A native-auth `auth-02..10` + `auth-12` + `auth-13` **`34/34` PASS** (Axe `0` vi phạm `serious`/`critical`, Web Storage sạch) và Phase B hồi quy OIDC mặc định `p2-08` **`1/1` PASS**.

### Checkpoint `AUTH-14` Adapter gửi Email OTP thật qua Resend HTTPS, Migration `000052` & CLI Vận hành OCI (`AUTH-14` `DONE` — Hoàn tất trọn gói Mã nguồn Public Beta `AUTH-01..14`) — 2026-11-21

Trưởng nhóm kỹ thuật cập nhật `ADR-0039` (§5.4 & §6) phê duyệt `resend` cho đợt ra mắt Public Beta đầu tiên; Nhóm Backend triển khai trọn gói phía Server + Migration + OCI + Runbook của `AUTH-14` (Phase 0 không có BLOCKER ngoài phạm vi, không thêm Go dependency vào `go.mod`, không đổi OpenAPI/Web UI và giữ nguyên toàn bộ cờ gửi trả phí mặc định tắt); Trưởng nhóm kỹ thuật review diff/bảo mật và kiểm chứng độc lập trên cụm PostgreSQL 17.12 loopback disposable tạo mới:

- **Adapter `ResendEmailSender` & Gia cố Riêng tư (`services/core-api/internal/modules/identity/email_providers.go`, `delivery.go`, `httpapi/auth_privacy_test.go`)**:
  - Triển khai `EmailSender` cho đủ 6 mục đích OTP (`signup_email`, `login_code`, `password_recovery`, `link_identity`, `reauth`, `mfa`) và 3 thông báo tài khoản (`account_exists`, `password_changed`, `phone_released`), gửi `POST` JSON tới `AUTH_RESEND_API_URL` (mặc định `https://api.resend.com/emails`) kèm `Authorization: Bearer <key>` và `Idempotency-Key` tất định không chứa PII (`auth-challenge:<ChallengeID>` cho challenge; `auth-notice:<Kind>:<ChallengeID>` cho notice gắn challenge hoặc UUID mới cho từng notice độc lập). Thời điểm hết hạn ghi tuyệt đối theo UTC để retry cùng challenge giữ nguyên nội dung; khi thiếu `Locale` tự dùng bản mặc định song ngữ Việt–Anh; HTML chỉ gồm `<p>` đã escape `html.EscapeString`, cấm ảnh ngoài và liên kết theo dõi.
  - Tái sử dụng nguyên vẹn HTTP transport cô lập của `AUTH-11`: deadline `8s` (trong trần `10s` của dispatcher), TLS `>= 1.2`, `Proxy = nil`, chặn redirect (`http.ErrUseLastResponse`), `req.GetBody = nil`, tắt keep-alive (`DisableKeepAlives: true`), giới hạn header/body `16 KiB` kèm kiểm tra tràn chunked, kiểm tra toàn bộ IP sau DNS qua `config.PublicPhoneProviderIP` rồi quay số thẳng IP literal trong khi giữ hostname cho TLS SNI (`development`/`test` chỉ mở ngoại lệ tường minh `http://127.0.0.1:<port>` và `http://localhost:<port>`). Chỉ chấp nhận HTTP `2xx` kèm JSON object có trường chuỗi `id` `1..128` ký tự ASCII in được, không khoảng trắng.
  - Che `[redacted]` trên `String`/`GoString`/`LogValue` của `ResendConfig`, `ResendEmailSender`, `resendPayload`, `ChallengeMessage`, `DeliveryReceipt`, `AccountNotice` và `deliveryJob`; `GET /api/v1/auth/providers` trả cùng payload byte-for-byte giữa `devinbox` và `resend`, không lộ tên adapter hay địa chỉ gửi.
- **Cấu hình & Khóa Ngân sách (`config`, `cmd/api`, `.env.example`, `scripts/check-auth-delivery-guard.mjs`)**:
  - `AUTH_EMAIL_SENDER=resend` bắt buộc `AUTH_DELIVERY_BUDGET_APPROVED=true` ở mọi môi trường cả trong `config.Load()`, `scripts/check-auth-delivery-guard.mjs` lẫn `configuredEmailSender` khi khởi tạo trực tiếp `config.Config`. Kiểm tra chặt `AUTH_RESEND_API_KEY`, `AUTH_RESEND_FROM_EMAIL` (email trần viết thường chuẩn RFC 5322 `addr-spec` `<= 254` ký tự, không khoảng trắng/CRLF/`<>`) và `AUTH_RESEND_FROM_NAME` (mặc định `TutorHub`, `1..64` ký tự printable). Trong `.env.example` giữ mặc định `AUTH_EMAIL_SENDER=disabled` và `AUTH_DELIVERY_BUDGET_APPROVED=false`.
- **Migration `000052_auth_resend_provider` & Hồi quy Ledger động**:
  - `000052.up.sql` chỉ mở rộng `CHECK auth_deliveries_provider_valid` nhận thêm `'resend'`; quyền runtime và maintenance giữ nguyên theo `000051`, mỗi lượt gửi OTP trừ đúng `1` đơn vị `AuthRateLimitDeliveryDailyEmail` và lưu `provider_message_ref` dưới dạng HMAC hex `64` ký tự (`auth-delivery-ref-v1`).
  - `000052.down.sql` khóa `ACCESS EXCLUSIVE` trên `tutorhub.auth_challenge_deliveries` và chặn rollback (`SQLSTATE 55000`) khi còn bất kỳ biên nhận `provider = 'resend'` nào, kể cả biên nhận đã tách challenge (`challenge_id IS NULL`). Chuẩn hóa các bài test lùi migration trong `identity` sang tính số bước động theo `migrateAuthSchemaDownTo`.
- **OCI Image & Runbook (`infrastructure/huggingface/core-api/Dockerfile`, `docs/AUTH_PUBLIC_BETA_RUNBOOK.md`, `docs/DATABASE.md`)**:
  - Bổ sung `ca-certificates` vào runtime layer Alpine, giữ nguyên `USER tutorhub` và `CMD ["/app/tutorhub-core-api"]`, đồng thời đóng gói thêm 3 binary tĩnh `/app/tutorhub-migrate`, `/app/tutorhub-auth-provision` và `/app/tutorhub-auth-maintenance`. Runbook cập nhật ledger `52 false`, tách rõ role DB cho từng lệnh và giữ kênh điện thoại tắt (`disabled`) trong đợt mở Email OTP đầu tiên.
- **Bằng chứng Reviewer kỹ thuật**: `node --test scripts/check-auth-delivery-guard.test.mjs` **`10/10` PASS**, `gofmt -l` trên `21` tệp Go rỗng, `go test -count=1 ./services/core-api/...` **`40/40` package PASS**, `pnpm verify` PASS (`exit 0`) và 4 binary OCI Linux/amd64 tĩnh xác nhận ELF64 không có `PT_INTERP`/`PT_DYNAMIC`. Trên cụm **PostgreSQL 17.12 loopback disposable** tạo mới (4 database tách biệt, tự xóa sạch sau khi chạy): vòng CLI `52 false → 51 false → 52 false` PASS, lệnh runbook `provision` & `auth-maintenance` PASS, `TestResendEmailPostgresDelivery` + `TestResendMigrationRoundTripAndRollbackPreflight` PASS, bộ tích hợp `identity` **`64/64` test cấp cao + `26/26` subtest PASS (`0` skip)** và `cmd/auth-maintenance` **`2/2` PASS**.
- **Các mục vận hành còn chờ trước khi mở cờ Public Beta cho người dùng thật**: (1) chạy smoke container OCI hoàn chỉnh trên hạ tầng đích/Render (máy dev không cài Docker daemon nên mới xác nhận 4 binary ELF64 tĩnh và PostgreSQL thật), (2) gắn tên miền riêng trên Cloudflare, xác minh DNS SPF/DKIM trong Resend và thử nhận thư OTP thật vào inbox (Gmail/Outlook) trên canary được chủ dự án duyệt, (3) drain API cũ + chạy `/app/tutorhub-migrate up` (`52 false`) + `/app/tutorhub-auth-provision` + lập lịch `/app/tutorhub-auth-maintenance` trên Neon và (4) đối soát `Q12` trước khi gỡ ZITADEL. Giữ toàn bộ cờ gửi trả phí tắt trong repo cho tới đợt canary được duyệt.

### Checkpoint `AUTH-13B` Hoàn thiện UX `403 auth_sso_required` trên Passkey/Phone/MFA & E2E / Accessibility Chéo Phương thức (`AUTH-13` `DONE` — Đóng trọn Chương trình Mã nguồn `AUTH-01..13`) — 2026-11-21

Nhóm Frontend triển khai lát cắt Web UI + Unit Tests + Playwright E2E/a11y chéo phương thức của `AUTH-13` (Phase 0 không có BLOCKER ngoài phạm vi, không sửa mã Go/SQL/OpenAPI); Trưởng nhóm kỹ thuật review diff/bảo mật, nâng cờ `ssoRefused` lên `LoginFormBody` trong `SignInPage.tsx` để không tái kích hoạt Passkey Conditional UI sau khi SĐT/MFA bị từ chối `403 auth_sso_required`, và kiểm chứng độc lập toàn bộ bộ E2E trên cụm PostgreSQL 17.12 loopback disposable + Chromium thật:

- **Đồng bộ hai nhóm thông báo `403 auth_sso_required` trung tính song ngữ `vi`/`en` (không bao giờ lộ email)**:
  - **Nhánh đã nhập email** (mật khẩu, mã email, khôi phục mật khẩu, bước MFA mở từ email trường): giữ thông báo `ssoRequired` của `AUTH-12B` và kích hoạt ngay Home Realm Discovery cho địa chỉ đó.
  - **Nhánh không nhập email** (Passkey nút bấm + Conditional UI, SĐT OTP, bước MFA mở sau OAuth/SĐT): hiển thị thông báo cấp tài khoản `ssoRequiredAccount` hướng người dùng nhập email trường rồi chọn "Đăng nhập bằng SSO trường học".
  - **Xử lý dứt điểm trạng thái giao dịch đã bị Server tiêu thụ**:
    - **Passkey (`SignInPage.tsx` `usePasskeySignIn` + `ssoRefused`)**: hiện `role="alert"`, chuyển về chế độ mật khẩu (nơi có ô định danh và nút HRD), đặt focus vào ô định danh và giữ tắt Passkey Conditional UI trong suốt vòng đời form để không tự bắn lại WebAuthn vào cùng lời từ chối hay phát sinh cookie `auth_tx` mới.
    - **SĐT (`SignInPhoneForm.tsx`)**: khi `phone/verify` trả `403 auth_sso_required` (`phone/start` vẫn giữ `202` trung tính), xóa mã, SĐT, challenge và bộ đếm rồi gỡ form SĐT về ô định danh kèm `ssoRequiredAccount` (giữ tắt Conditional UI qua `ssoRefused`).
    - **Bước MFA (`SignInMfaStep.tsx`)**: hủy nghi thức passkey đang chờ, khóa đồng hồ hết hạn (`closedRef`) để không bắn `onExpired` trễ và trả về màn hình đăng nhập (hoặc form khôi phục trong hộp thoại mà không đặt lại mật khẩu).
    - **`/account-link` (`AccountLinkPage.tsx`) & `/complete-registration` (`CompleteRegistrationPage.tsx`)**: `/account-link` truyền `schoolSSOFallbackPath="/sign-in"` để cả 4 cách xác thực hiện liên kết quay lại `/sign-in` trong khi giữ nguyên cookie `link_tx`; `/complete-registration` hủy bước mã đã chết về bước nhập email cá nhân khác hoặc nút "Hủy và quay lại đăng nhập" (xóa `registration_tx`).
- **Kịch bản Playwright E2E & Accessibility Chéo Phương thức (`e2e/auth-13-public-beta-hardening.spec.ts`)**: bao phủ trọn hành trình 5 bước trên domain `.test` ngẫu nhiên và DNS UDP loopback `127.0.0.1:9095` (tự nhả cổng trong `afterAll` để chạy nối tiếp sau `auth-12`): tài khoản giáo viên đăng ký mật khẩu + SĐT `+84` + TOTP + Passkey trên Thiết bị A → `org_admin` xác minh DNS TXT và bật `enforce_sso=true` → Thiết bị B thử Passkey và SĐT đều bị chặn `403 auth_sso_required`, sạch cookie `auth_tx` và không lộ email → đăng nhập qua Google của trường đi thẳng tới `/sign-in?mfa=pending` (không qua `/account-link`), thu hồi ngay phiên cũ trên Thiết bị A (`401`), hoàn tất TOTP nhận phiên `AAL2`, thực hiện step-up bằng Passkey trong Settings tạo mới 10 mã khôi phục → Axe `0` vi phạm `serious`/`critical` trên cả 5 trạng thái và Web Storage/cookie/URL sạch trên cả hai thiết bị.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/web` **`915/915`** trên `100` file — gồm `272/272` test các trang auth với `16` test mới cả `vi`/`en`, `@tutorhub/api-client` **`131/131`**, `e2e:infra:test` **`18/18`**, `security:bundle` `207` file, Storybook build, Go `40` package), `tsc -p tsconfig.e2e.json --noEmit` và `git diff --check` sạch. Trên Chromium thật + cụm **PostgreSQL 17.12 loopback disposable** (migration `51`, tự xóa sạch sau khi chạy): Phase A native-auth gộp `auth-02..10` + `auth-12` + `auth-13` **`34/34` PASS** và Phase B hồi quy OIDC mặc định `p2-08` **`1/1` PASS**.
- **Tổng kết Chương trình `AUTH-01..13` & Các Gate Vận hành còn mở trước Public Beta**: toàn bộ 13/13 gói phát triển mã nguồn (`AUTH-01` → `AUTH-13`, đủ `8/8` phương thức đăng nhập + TOTP/Recovery MFA + Retention `000051` + Runbook) đã hoàn tất trên `main` với mọi cờ mới mặc định tắt. Trước khi mở cờ Public Beta trên môi trường dùng chung vẫn cần: (1) bổ sung adapter gửi email xác thực chạy được ở staging/production (ví dụ SES) cho các luồng OTP email, (2) drain API cũ + chạy migration `000043..000051` + `cmd/auth-maintenance/provision` + lập lịch `cmd/auth-maintenance` trên Neon staging, (3) duyệt ngân sách & smoke nhà cung cấp thật (ZNS/SMS/OAuth) và (4) đối soát `Q12` trước khi gỡ ZITADEL.

### Checkpoint `AUTH-13A` Hardening Xác thực phía Server trước Public Beta (`000051_auth_retention`, Maintenance ACL/CLI, Hai biên `enforce_sso`, Privacy Audit & Runbook) `DONE` — 2026-11-21

Nhóm Backend triển khai lát cắt Server + Migration + Maintenance CLI + Privacy Audit + Runbook của `AUTH-13` (Phase 0 không có BLOCKER ngoài phạm vi, giữ nguyên toàn bộ cờ `AUTH_*` mặc định tắt và không sửa OpenAPI/Web); Trưởng nhóm kỹ thuật review diff/bảo mật và kiểm chứng độc lập trên cụm PostgreSQL 17.12 loopback disposable tạo mới:

- **Migration `000051_auth_retention`, Role Bảo trì riêng & CLI `cmd/auth-maintenance`**:
  - Tách vòng đời biên nhận điều tra OTP pumping `auth_challenge_deliveries` (`30` ngày) khỏi `auth_transactions` / `auth_challenges` (`24` giờ sau `expires_at`): chuyển FK `challenge_id` sang cho phép `NULL` + `ON DELETE SET NULL`, đồng thời gắn trigger `BEFORE INSERT` `require_delivery_challenge` (`SQLSTATE 23502`) bắt buộc runtime `INSERT` luôn có `challenge_id`. `000051.down.sql` khóa độc quyền hai bảng và chặn rollback (`SQLSTATE 55000`) nếu đã phát sinh biên nhận tách cha (`challenge_id IS NULL`).
  - Bổ sung hàm `tutorhub.purge_expired_auth_artifacts(batch_size integer DEFAULT 500) RETURNS jsonb` (`SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`, `batch_size` `1..5000`, một mốc `clock_timestamp()` thống nhất, `FOR UPDATE SKIP LOCKED`, không dynamic SQL) dọn đủ 6 nhóm theo đúng cửa sổ lưu giữ: `auth_transactions` (+ cascade `auth_challenges`, `> 24h` sau `expires_at`), `auth_challenge_deliveries` (`> 30` ngày), `user_phone_numbers` `released`/`removed` (`> 90` ngày, không chạm `active`), `mfa_recovery_codes` đã dùng/hủy (`> 30` ngày, không chạm mã còn hiệu lực), `auth_flows` (`> 24h` sau `expires_at` — đồng thời gỡ câu `DELETE` sớm trong `CreateFlow` và thu hồi quyền `DELETE` trên `auth_flows` khỏi runtime role) và `external_data_deletion_requests` (`> 1` năm); nâng `purge_expired_deletion_receipts()` lên `SECURITY DEFINER` có `search_path` cố định, thu hồi `PUBLIC EXECUTE` trên các hàm nội bộ lịch sử và bảo toàn quyền `EXECUTE` trên 3 hàm CHECK bất biến cho các role ghi bảng.
  - `ProvisionAuthMaintenanceACL` kiểm tra role không có quyền quản trị/membership/ownership, thu hồi mọi quyền bảng/cột/hàm (kể cả `attacl` theo cột) và chỉ cấp `USAGE ON SCHEMA tutorhub` + `EXECUTE` đúng hai hàm purge. CLI `cmd/auth-maintenance` chỉ đọc `DATABASE_AUTH_MAINTENANCE_URL` direct (từ chối rỗng và mọi host `-pooler.` kể cả fallback), tắt in cờ lỗi ra output, dừng sớm ở vòng rỗng và chỉ log JSON 6 bộ đếm nguyên; `cmd/auth-maintenance/provision` chạy `ProvisionAuthFoundationRuntimeACL` và `ProvisionAuthMaintenanceACL` trong cùng một giao dịch của owner.
- **Khép kín hai biên School SSO (`enforce_sso=true`)**:
  - **Biên bậc 1 nội bộ**: `FinishPasskeyLogin` (cả `UV=true` lẫn `UV=false`), `VerifyPhoneLogin` (giữ `StartPhoneLogin` trả `202` trung tính chống dò số) và `validateMFAFirstFactor` (khi trường bật `enforce_sso` lúc đang chờ MFA nội bộ) kiểm tra `allowLocalAccountLogin` trên `users.email` dưới khóa chia sẻ chính sách tới lúc commit; vi phạm tiêu thụ giao dịch, xóa cookie `auth_tx` và trả `403 auth_sso_required` không lộ email. Bước MFA bậc 2 sau School SSO (`methods[0] == "fed"`) và step-up `Reauthenticate` / `FinishPasskeyReauth` tiếp tục hoạt động bình thường.
  - **Biên chuyển đổi tài khoản cũ**: `finishExistingFederatedLogin` (cho cả Google Workspace và Microsoft Entra, ở cả nhánh chưa có identity lẫn identity `unlinked`, trong khi `erased` luôn bị từ chối) chỉ tự gắn/tái kích hoạt danh tính trường khi `realm.Required == true` + `school.Proof.matches(...)` + tài khoản `active` có `email_verified_at IS NOT NULL` và khớp đúng địa chỉ canonical (`enforce_sso=false` giữ nguyên `link_intent`). Thứ tự giao dịch đánh giá `beginFederatedMFA` và sàn `requireLegacyFederationFloor` **trước** khi thu hồi phiên cũ (`revoked_reason = 'identity_linked'`) và ghi sự kiện `identity_linked`; nếu tài khoản có sàn `AAL2` hoặc yếu tố đã đăng ký không khả dụng thì từ chối an toàn trước khi thu hồi hay cấp phiên.
- **Gia cố Log, Problem Details & Runbook (`httpapi`, `docs/AUTH_PUBLIC_BETA_RUNBOOK.md`, `docs/DATABASE.md`)**: chuẩn hóa đường dẫn qua `requestTelemetryPath` trong `writeIdentityProblem` và `Problem.Instance` (ẩn mã biên nhận công khai), ẩn giá trị lỗi/panic tùy ý trong `writeJSON` (`%T`) và `recoverMiddleware` (`panicFunctions()`), kiểm chứng bằng `auth_privacy_test.go` capture `slog` + response/redirect với bộ canary tổng hợp. Ban hành `docs/AUTH_PUBLIC_BETA_RUNBOOK.md` ghi rõ quy trình drain API cũ trước khi thu hồi `DELETE` trên `auth_flows`, thứ tự mở cờ, xử lý OTP pumping/`409 auth_sso_lockout` và điều kiện `Q12` gỡ ZITADEL.
- **Bằng chứng Reviewer kỹ thuật**: trên cụm **PostgreSQL 17.12 loopback disposable** tạo mới (4 database tách biệt, tự xóa sạch sau khi chạy): vòng CLI migration `51 false → 50 false → 51 false` PASS, lệnh runbook `cmd/auth-maintenance/provision` & `cmd/auth-maintenance` PASS, bộ tích hợp `identity` **`62/62` test cấp cao PASS (`0` skip)**, `cmd/auth-maintenance` **`2/2` PASS**, `httpapi` privacy & Postgres HTTP **`10/10` test + `11/11` subtest PASS**, `cmd/api` School SSO **`2/2` PASS**. Toàn kho `go test -count=1 ./services/core-api/...` (**`40/40`** package có test PASS), `go vet`, `gofmt` (`0/36` tệp Go của task), `pnpm verify` (`exit 0`) và `git diff --check` đều PASS.
- **Các điều kiện Public Beta còn mở (ngoài phạm vi `AUTH-13A`)**: (1) lát cắt `AUTH-13B` phía Web/Playwright (cập nhật UX `403 auth_sso_required` trên Passkey/Phone/MFA và E2E/a11y chéo phương thức), (2) triển khai adapter gửi email xác thực chạy được trên staging/production (ví dụ SES) trước khi mở các cờ cần OTP email ở beta (`AUTH_SIGNUP_ENABLED`, `AUTH_METHOD_EMAIL_CODE_ENABLED`), (3) phê duyệt ngân sách + smoke nhà cung cấp thực cho ZNS/SMS/OAuth và (4) quyết định `Q12` gỡ ZITADEL sau khi đóng trọn `AUTH-13` và đối soát `0` tài khoản chỉ còn đường ZITADEL.

### Checkpoint `AUTH-12B` Giao diện Quản trị School SSO, Home Realm Discovery trên `/sign-in` & Playwright E2E (`AUTH-12` `DONE` — Hoàn tất `8/8` Phương thức Đăng nhập) — 2026-11-21

Nhóm Frontend triển khai lát cắt Web UI + `@tutorhub/api-client` + móc E2E loopback + Playwright cho `AUTH-12` (Phase 0 không có BLOCKER ngoài phạm vi, không chạm `openapi/tutorhub.yaml` hay `schema.ts`); Trưởng nhóm kỹ thuật review diff/bảo mật, sửa 1 biểu thức khớp URL `PATCH /sso-connections/{connection_id}` trong `e2e/auth-12-school-sso.spec.ts` và kiểm chứng trọn vẹn trên cụm PostgreSQL 17.12 loopback disposable + Chromium thật:

- **Typed Client (`packages/api-client/src/index.ts` & `authFoundation.test.ts`)**: bổ sung 8 hàm quản trị School SSO (`listTenantSSOConnections`, `createTenantSSOConnection`, `updateTenantSSOConnection`, `listTenantSSODomains`, `createTenantSSODomain`, `rotateTenantSSODomainChallenge`, `verifyTenantSSODomain`, `disableTenantSSODomain`); các hàm đọc đặt `cache: "no-store"`, các hàm ghi đính kèm CSRF + `Origin` và xoay CSRF từ phản hồi, chặn `tenantId` rỗng trước khi gửi mạng.
- **Bảng Quản trị School SSO (`TenantSchoolSSOPanel.tsx` trên `WorkspaceManagementPage.tsx`)**: chỉ hiển thị khi `sso_domains_enabled=true`, giới hạn thao tác cho `role === "org_admin"` + `tenant.manage` với đầy đủ trạng thái `loading`, `empty`, `error` có nút thử lại, `forbidden` và che dữ liệu khi gặp `401`/`403`/`404`. Hỗ trợ tạo kết nối Google Workspace (`hd`) hoặc Microsoft Entra (`tid`), bật/tắt kết nối, chỉnh danh sách tổ chức, chính sách tham gia (`auto_join_role`: gửi tường minh `null` cho chế độ cần lời mời hoặc `"student"` để tự động thêm học sinh), công tắc `enforce_sso` kèm hộp thoại cảnh báo khi đã có domain `verified`, khai báo/xoay/xác minh DNS TXT/tắt domain. Giá trị `txt_value` một lần chỉ giữ trong state cục bộ của component (`gcTime: 0`, `reset()` ngay sau khi nhận, không bao giờ ghi vào React Query cache hay Web Storage); nối `StepUpAuthDialog` chạy lại tối đa 1 lần cho cả recent-auth (`requireAal2: false`) và `AAL2` (`requireAal2: true`), đồng thời hiển thị rõ thông báo chống tự khóa khi gặp `409 auth_sso_lockout`.
- **Home Realm Discovery & Thực thi `enforce_sso` trên `/sign-in` (`SignInPage.tsx`, `SignInPage.shared.ts`)**: nút "Đăng nhập bằng SSO trường học" gọi `discoverAuthIdentifier`; khi `sso.available=true` hiện khối điều hướng về Google/Microsoft của trường (khóa mật khẩu/mã email nếu `sso.required=true`, vẫn giữ tùy chọn khi `required=false`); hủy sạch Passkey Conditional UI (`stopBackground`) trước khi chuyển hướng trang đầy đủ qua `buildOAuthStartURL(provider, returnTo, "login", { loginHint, domain })` và không lưu email trường vào `localStorage`/`sessionStorage`. Xử lý đồng nhất `403 auth_sso_required` trên đăng nhập mật khẩu, mã email, đăng ký, khôi phục mật khẩu và callback `?error=auth_sso_required` (xóa tham số lỗi khỏi thanh địa chỉ).
- **Móc E2E Loopback chỉ mở ở `APP_ENV=test` (`config`, `cmd/api`, `e2eoidc`, `scripts/e2e-local.mjs`)**: biến `AUTH_E2E_DNS_UDP_ADDR` từ chối khởi động ở mọi môi trường khác `test` và chỉ chấp nhận `127.0.0.1:<1-65535>` để bộ phân giải DNS gốc của Go truy vấn responder UDP trong bộ nhớ (`127.0.0.1:9095`) mà không chạm DNS công cộng; `e2eoidc` mở trường `custom_hd` (kiểm chặt domain chữ thường đa nhãn) khi `AllowCustomAccounts=true` trên loopback.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` PASS (`@tutorhub/api-client` `131/131`, `@tutorhub/web` `899/899` trên `97` file, `e2e:infra:test` `18/18`, `security:test` `86/86`, `security:bundle` `208` file, Storybook build, `39` package Go), `TestSchoolSSOLoopbackDNSResolver` PASS, `gofmt` và `git diff --check` sạch. Trên Chromium thật + cụm **PostgreSQL 17.12 loopback disposable** (migration `50`, tự xóa sạch sau khi chạy): Phase A native-auth gộp `auth-02..10` + `auth-12` **`33/33` PASS** — gồm `auth-12-school-sso.spec.ts` ×2 (quản trị viên xác minh DNS TXT, kiểm lỗi `409 auth_sso_dns_mismatch` và `409 auth_sso_lockout`, ghi sự kiện vào Audit Log, liên kết Google trường rồi bật `enforce_sso` + `auto_join_role="student"`; HRD đồng nhất cho địa chỉ cũ/mới, chặn mật khẩu `403 auth_sso_required`, JIT thêm học sinh mới, từ chối Google khác `hd` về `/sign-in?error=auth_sso_required`, Axe `0` serious/critical, Web Storage sạch) — và Phase B hồi quy OIDC mặc định `p2-08` **`1/1` PASS**.
- **Ghi chú chuyển giao sang `AUTH-13` (`AUTH-13A`)**: `AUTH-12` đã hoàn tất đủ `8/8` phương thức đăng nhập theo kế hoạch. Sang gói khóa sổ `AUTH-13`, bên cạnh migration `000051_auth_retention` (`purge_expired_auth_artifacts` + maintenance ACL), audit ASVS L2/log và runbook public beta, Nhóm Backend sẽ khép kín hai biên chuyển đổi `enforce_sso=true` cho tài khoản tồn tại từ trước trên domain trường: (1) chặn đăng nhập bậc 1 trực tiếp bằng Passkey/Phone OTP nội bộ khi domain của `users.email` đang chịu `enforce_sso=true` (vẫn giữ Passkey/TOTP làm bước MFA/step-up sau SSO), và (2) tự gắn danh tính SSO trường đã xác minh tổ chức (`hd`/`tid` khớp domain `verified` + `enforce_sso=true` + `users.email_verified_at IS NOT NULL`, vẫn bắt buộc qua MFA nếu tài khoản bật TOTP/Passkey và thu hồi phiên cũ) thay vì đẩy vào `/account-link` bị khóa mật khẩu.

### Checkpoint `AUTH-12A` School Domain SSO & Home Realm Discovery phía Server (`000050`, DNS TXT, `enforce_sso`, JIT & Audit) `DONE` — 2026-11-21

Nhóm Backend triển khai lát cắt Server + Migration + OpenAPI + `@tutorhub/api-client` + danh mục Audit của `AUTH-12` (Phase 0 dừng đúng quy trình để Reviewer kỹ thuật duyệt bổ sung 6 action SSO vào `audit/model.go` và ánh xạ nhãn `AuditLogPage.tsx`/`i18n.tsx` nhằm giữ `pnpm verify` xanh nguyên khối); Trưởng nhóm kỹ thuật review diff/bảo mật và kiểm chứng độc lập trên cụm PostgreSQL 17.12 loopback disposable tạo mới:

- **Migration `000050_sso_domains` & Exact Runtime ACL**: thêm hai hàm bất biến `sso_school_domain_valid` (chặn IP/wildcard và các domain hộp thư công cộng `gmail.com`, `googlemail.com`, `outlook.com`, `hotmail.com`, `live.com`, `msn.com`, `yahoo.com`, `icloud.com`) và `sso_org_ids_valid` (`google_workspace` kiểm domain chuẩn, `entra` kiểm UUID chữ thường và loại trừ zero UUID cùng Microsoft consumer tenant `9188040d-6c67-4c5b-b112-36a304b66dad`), bảng `tutorhub.auth_sso_connections` (`UNIQUE(tenant_id, id)`, `enforce_sso` chỉ bật khi `status='enabled'`, `auto_join_role` là `NULL` hoặc `'student'`) và `tutorhub.auth_sso_domains` (FK kép `(tenant_id, connection_id)` chống tham chiếu chéo tenant, `verification_token_hash` `32` byte chỉ tồn tại khi `pending` và tự xóa `NULL` khi `verified`/`disabled`, unique partial index `(domain) WHERE status='verified'` đảm bảo mỗi domain chỉ thuộc 1 tenant xác minh tại một thời điểm). `000050.down.sql` khóa độc quyền hai bảng và chặn rollback khi còn bất kỳ cấu hình nào (kể cả `disabled`). `ProvisionAuthFoundationRuntimeACL` cấp đúng các cột `UPDATE` trạng thái (`auth_sso_connections`: `status, allowed_org_ids, enforce_sso, auto_join_role, updated_at`; `auth_sso_domains`: `status, verification_token_hash, verified_at, updated_at`) và cấm `DELETE`.
- **Quản trị cấp Tenant, Xác minh DNS TXT & Chống tự khóa `org_admin`**: cụm endpoint `/api/v1/tenants/{tenant_id}/sso-connections` (`GET`, `POST`, `PATCH`) và `/sso-domains` (`GET`, `POST`, `rotate`, `verify`, `disable`) kiểm chặt `active_tenant_id`, role `org_admin` + `tenant.manage`, CSRF, recent-auth `10` phút và `AAL2` (khi `AUTH_REQUIRE_ADMIN_MFA=true` hoặc khi bật TOTP và tài khoản có TOTP/passkey đang hoạt động). Tạo/xoay domain trả `txt_name = "_tutorhub-challenge.<domain>."` và `txt_value = "tutorhub-site-verification=<token>"` một lần (`Cache-Control: no-store`); tra cứu DNS chạy ngoài transaction với hạn `5s`, tối đa `32` bản ghi × `512` byte và semaphore `32` slot rồi khóa đối chiếu lại HMAC trong transaction. Khi thay đổi làm domain của chính `org_admin` bắt đầu chịu `enforce_sso=true` hoặc đổi danh sách org trên domain đó, server đòi biên nhận đăng nhập SSO trường hợp lệ gắn đúng phiên hiện hành (TTL `10` phút, bảo toàn hạn gốc khi step-up xoay phiên); thiếu bằng chứng trả `409 auth_sso_lockout`.
- **Home Realm Discovery (`POST /api/v1/auth/identifier/discover`) & Thực thi `enforce_sso`**: khi `AUTH_SSO_DOMAINS_ENABLED=false` giữ nguyên `sso: { required: false }` và API quản trị trả `404`. Khi bật cờ, email thuộc domain `verified` + connection `enabled` + provider bật trả `{ required, available: true, provider, domain }` đồng nhất cho cả địa chỉ đã có lẫn chưa có tài khoản; `GET /api/v1/auth/oauth/{provider}/start` nhận tùy chọn `login_hint` + `domain` (truyền gợi ý `hd` cho Google sau tra cứu, vẫn xác thực độc lập bằng ID token đã ký ở callback). Với domain `enforce_sso=true`, đăng nhập mật khẩu/mã email, đăng ký và khôi phục mật khẩu bị từ chối đồng nhất `403 auth_sso_required`, đồng thời giữ khóa chia sẻ `pg_advisory_xact_lock_shared` ở biên commit để chặn cả giao dịch OTP/MFA mở trước lúc bật chính sách.
- **Chính sách OAuth Trường học & JIT Membership**: Google yêu cầu `email_verified=true` + `hd` thuộc `allowed_org_ids`; Entra yêu cầu `email` + `xms_edov=true` + issuer khớp `tid` trong `allowed_org_ids` (mã OTP nội bộ không thay thế bằng chứng tổ chức; kiểm lại chính sách sau bước MFA). Mặc định giữ chế độ mời (`auto_join_role = NULL`); khi bật `auto_join_role = 'student'`, kiểm tra hạn mức thành viên `RequireMemberCapacity` và chỉ chèn `student/active` khi chưa có membership (giữ nguyên role `org_admin`/`teacher` và không tự kích hoạt lại thành viên `suspended`/`removed`).
- **Audit & Đồng bộ hợp đồng**: đăng ký 6 action (`tenant.sso_connection.create|update`, `tenant.sso_domain.create|rotate|verify|disable`) kèm domain event, OpenAPI `AuditAction`, `@tutorhub/api-client` (`buildOAuthStartURL` hỗ trợ `loginHint`/`domain`) và nhãn song ngữ `vi`/`en` trên `AuditLogPage.tsx` (ghi đủ `succeeded`, `failed`, `denied` vào `audit_events` không chứa token/PII).
- **Bằng chứng Reviewer kỹ thuật**: `pnpm api:generate` + `pnpm api:check` PASS, `go test -count=1 ./services/core-api/...` PASS (`39/39` package có test), `pnpm verify` PASS (`@tutorhub/api-client` `124/124`, `@tutorhub/web` `874/874`), `gofmt` và `git diff --check` sạch. Trên cụm **PostgreSQL 17.12 loopback disposable** tạo mới độc lập (tự dọn sạch DB, role, cluster và binary tạm), toàn bộ bộ SSO + hồi quy migration `000043..000050` + `TestAuthFoundationRuntimeExactACL` + `TestPaidPhonePostgresDelivery` đều **PASS (`0` skip, ledger `50 false`)**.
- **Lưu ý vận hành**: `AUTH_SSO_DOMAINS_ENABLED=false` mặc định. Trước khi deploy bản API này lên môi trường dùng chung cần chạy migration `000050` và `ProvisionAuthFoundationRuntimeACL`. Lát cắt kế tiếp `AUTH-12B` phân hệ Frontend triển khai giao diện quản trị School SSO, luồng HRD trên `/sign-in` và Playwright E2E.

### Checkpoint `AUTH-11` Adapter Zalo ZNS, SMS Brandname, Twilio & Khóa Ngân sách OTP (`DONE`, `AUTH-11b` giữ hoãn) — 2026-11-20

Nhóm Backend triển khai trọn gói phía Server của `AUTH-11` (Phase 0 không có BLOCKER ngoài phạm vi, không thêm Go dependency mới, giữ nguyên schema `000049` và không đổi OpenAPI/Web UI; nhánh `AUTH-11b` tài khoản thuần SĐT không email tiếp tục hoãn theo `ADR-0039` §4.1); Trưởng nhóm kỹ thuật review diff/bảo mật và kiểm chứng độc lập trên cụm PostgreSQL 17.12 loopback disposable tạo mới:

- **Ba Adapter HTTP chuẩn hóa (`services/core-api/internal/modules/identity/phone_providers.go`)**:
  - **Zalo ZNS (`ZaloZNSSender`, kênh `zalo_zns`, provider `zns`, chỉ `+84`)**: gửi `POST` JSON kèm header `access_token`, số dạng `84...`, `template_id`, `template_data[<otp_param>]` và `tracking_id`; chỉ chấp nhận HTTP `2xx` **kèm** trường JSON `error` kiểu số nguyên bằng `0`, trích `data.msg_id` (mọi lỗi nghiệp vụ như `-118` không có Zalo, thiếu/sai kiểu `error` đều quy về `ErrAuthDeliveryFailed` để kích hoạt fallback).
  - **SMS Brandname (`SMSBrandnameSender`, kênh `sms`, provider `sms_brandname`, `+84`)**: gửi `POST` JSON kèm `Authorization: Bearer <token>`, `from` (`1..11` ký tự ASCII theo Nghị định 91/2020/NĐ-CP), `message` (UTF-8 `<= 320` ký tự, không ký tự điều khiển, đúng 1 placeholder `{{code}}`) và `idempotency_key`; từ chối cả lỗi nghiệp vụ trong `2xx` (`status` là `failed`/`error` hoặc `error_code != 0`, kể cả ký hiệu khoa học).
  - **Twilio Programmable Messaging (`TwilioSMSSender`, kênh `sms`, provider `twilio`, phủ các mã vùng trong `AUTH_PHONE_ALLOWED_COUNTRIES`)**: gửi `POST` form-urlencoded với HTTP Basic Auth (`AC...` + token) tới `/2010-04-01/Accounts/{AccountSID}/Messages.json`, hỗ trợ cả số gửi E.164 lẫn `MessagingServiceSid` (`MG...`).
- **Gia cố HTTP, Chống SSRF sau DNS & Chống rò rỉ dữ liệu**: mỗi adapter dùng `http.Client` riêng với deadline `8s` (nằm trong trần `10s` của dispatcher), `req.GetBody = nil` (cấm tự phát lại POST trả phí), `Proxy = nil` (không đi qua biến môi trường proxy), chặn redirect (`http.ErrUseLastResponse`), giới hạn header/body phản hồi `16 KiB` kèm kiểm tra biên chunked EOF, và tắt keep-alive (`DisableKeepAlives: true`) để ngăn `net/http` ghi byte lạ trên kết nối nhàn rỗi ra logger tiến trình. Ở `staging`/`production` chỉ nhận `https://` công khai; `DialContext` kiểm tra toàn bộ IP sau phân giải DNS qua `config.PublicPhoneProviderIP` (chặn loopback, RFC1918, link-local, CGNAT, NAT64/6to4, multicast) rồi quay số thẳng tới IP literal đã kiểm tra trong khi vẫn giữ hostname cho SNI/xác minh chứng chỉ TLS (`development`/`test` chỉ mở thêm ngoại lệ tường minh `http://127.0.0.1:<port>` và `http://localhost:<port>`). Toàn bộ struct credential/HTTP/message/receipt che `[redacted]` trên `String`/`GoString`/`slog.LogValue`; DB chỉ lưu nhãn cố định và `provider_message_ref` đã băm HMAC `64` ký tự hex (`auth-delivery-ref-v1`).
- **Định tuyến đa quốc gia & Khóa ngân sách trả phí (`config`, `cmd/api`, `scripts/check-auth-delivery-guard.mjs`)**: cả `AUTH_PHONE_SENDER` lẫn `AUTH_PHONE_FALLBACK_SENDER` khi chọn provider trả phí đều bắt buộc `AUTH_DELIVERY_BUDGET_APPROVED=true` (so khớp chuỗi đúng `"true"`) ở mọi môi trường và yêu cầu primary trả phí khác tên. Kiểm tra độ phủ quốc gia ngay lúc khởi động: `VN,SG` với `zns → twilio` định tuyến `+84` ưu tiên ZNS rồi fallback Twilio và `+65` đi thẳng Twilio ngay lần đầu (1 lượt quota), trong khi `VN,SG` với `zns → sms_brandname` bị từ chối khởi động vì thiếu tuyến cho `+65`. `PhoneSenderRouter` bắt buộc giữ chỗ thêm 1 lượt ngân sách ngày trước mỗi lần thử fallback (`budget == nil || !budget.AllowDelivery(...)` → `fallback_quota_denied`).
- **Bằng chứng Reviewer kỹ thuật**: `node --test scripts/check-auth-delivery-guard.test.mjs` **`9/9` PASS**, `go test -count=1 ./services/core-api/...` **PASS (`39/39` package có test)**, `pnpm verify` **PASS (`exit 0`)**, `gofmt` và `git diff --check` sạch. Trên cụm **PostgreSQL 17.12 loopback disposable** tạo mới độc lập dưới `ProvisionAuthFoundationRuntimeACL` (không đọc `.env*.local`, tự xóa DB, role, cluster và binary tạm sau khi chạy), `TestPaidPhonePostgresDelivery` **`3/3` subtest PASS (`0` skip)**: `primary` (`1` ZNS, `1` lượt quota, hàng `zalo_zns/zns/accepted` kèm HMAC ref `64` hex, OTP tạo được phiên), `fallback` (ZNS trả `error=-118` → `1` ZNS + `1` Brandname, `2` lượt quota, hàng `zns/failed/send_failed` + `sms_brandname/accepted`, OTP từ Brandname tạo được phiên) và `fallback_quota_denied` (`quota=1`, ZNS lỗi → Brandname nhận **`0` request**, ghi `fallback_quota_denied`).
- **Lưu ý vận hành**: `AUTH_METHOD_PHONE_ENABLED=false`, `AUTH_PHONE_SENDER="disabled"`, `AUTH_PHONE_FALLBACK_SENDER="disabled"` và `AUTH_DELIVERY_BUDGET_APPROVED=false` giữ mặc định tắt. Bằng chứng hiện tại xác nhận Core API, runtime ACL, quota PostgreSQL và HTTP mock; trước khi mở cờ thực tế cần tài khoản Zalo OA + mẫu ZNS được duyệt, Brandname đăng ký theo Nghị định 91/2020/NĐ-CP và smoke nhận tin trên thiết bị di động thật.

### Checkpoint `AUTH-10B` Giao diện SĐT `+84` OTP, Settings SĐT, Step-up `AAL2` & Playwright E2E (`AUTH-10` `DONE`) — 2026-11-20

Nhóm Frontend triển khai lát cắt Web UI + Playwright của `AUTH-10` (Phase 0 không phát hiện BLOCKER ngoài phạm vi; ghi nhận rõ 2 điều chỉnh hợp lý về query key `["security", "phone"]` và gọi lại `startMyPhone` sau step-up do phiên/`context_version` xoay làm hết hiệu lực giao dịch cũ); Trưởng nhóm kỹ thuật review diff/bảo mật, sửa 1 dòng `reducedMotion: "reduce"` cho ngữ cảnh thiết bị E2E và kiểm chứng độc lập trên Chromium thật + PostgreSQL disposable:

- **Tiện ích định dạng SĐT cục bộ (`apps/web/src/app/phone.ts`)**: giới hạn danh sách mã vùng theo `phone_allowed_countries` (mặc định `VN` `+84`), định dạng nhóm chữ số khi gõ (`0912 345 678` / `+84 912 345 678`), xóa dấu cách/gạch nối trước khi gửi để server (`nyaruka/phonenumbers`) giữ vai trò nguồn chuẩn hóa E.164 duy nhất, che số an toàn và không lưu SĐT/mã OTP vào `localStorage` hay `sessionStorage`.
- **Đăng nhập bằng SĐT trên `/sign-in` & `/account-link` (`SignInPhoneForm.tsx`)**: nút "Đăng nhập bằng số điện thoại" chỉ hiện khi `phone_enabled=true` (ẩn cả tab "Ghi nhớ tôi" khi ở chế độ SĐT để không bao giờ ghi SĐT xuống trình duyệt); hủy sạch Passkey Conditional UI chạy nền khi chuyển sang SĐT hoặc gửi OTP; bước nhập mã hiển thị số đã che, đếm ngược `5` phút, gửi lại sau `60` giây, nút đổi số và xóa mã khỏi state ngay khi submit. Khi server trả `mfa_required`, chuyển sang bước 2 dùng chung (`SignInMfaStep`) cho cả tài khoản TOTP lẫn tài khoản chỉ có passkey; trên `/account-link` ở lại trang để xác nhận liên kết; bao phủ thông báo trung tính song ngữ `vi`/`en` cho `400`/`401`/`403 auth_phone_stale`/`403 auth_phone_second_factor_required`/`429`/`503`.
- **Settings (`/app/settings` — `PhoneSettingsCard.tsx` & `ProfileSettingsPage.tsx`)**: hỗ trợ thêm, đổi, xác minh lại (khi `stale=true` quá `60` ngày) và gỡ SĐT có hộp thoại xác nhận; nối hộp step-up dùng chung chạy lại đúng 1 lần (`requireAal2: false` với `403 auth_recent_authentication_required`, `requireAal2: true` với `403 auth_assurance_required`; nếu chạm step-up ở bước `verify`/`resend` thì tự khởi tạo lại `startMyPhone` vì step-up đã xoay phiên và thay `auth_tx`); xử lý `409 auth_phone_in_use` và `409 auth_last_identity`. Thẻ Bảo mật hiển thị trạng thái SĐT/cảnh báo `stale`, mở nút hủy liên kết identity federated cuối cùng khi tài khoản đã có SĐT `active` không `stale`, và gắn nhãn `phone_otp` ("Mã SĐT" / "Phone code") trong danh sách phiên đăng nhập; SĐT không bao giờ xuất hiện trong `StepUpAuthDialog` hay `SignInMfaStep`.
- **Reviewer kỹ thuật sửa nhỏ cho E2E**: bổ sung `contextOptions.reducedMotion: "reduce"` vào `playwright.auth.config.ts` và `reducedMotion: "reduce"` vào hàm `openDevice` (`browser.newContext` thủ công trong `e2e/auth-04-device-sessions-stepup.spec.ts` và `e2e/auth-10-phone-otp.spec.ts`) để tránh Axe chụp trúng khung chuyển tiếp `opacity` của `@keyframes th-dialog-in` khi kiểm tra `color-contrast` trên `StepUpAuthDialog`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` (`874/874` web unit tests trên `95` file, `@tutorhub/api-client` `122/122`, `e2e:infra:test` `18/18`, `security:test` `86/86`, `security:bundle` `209` file, Storybook build, `39` package Go) và `git diff --check` đều PASS. Trên Chromium thật + PostgreSQL disposable từ xa (migration `49`, xóa sạch DB sau mỗi lần chạy): Phase A native-auth `auth-02..10` **`31/31` PASS** — gồm `auth-10-phone-otp.spec.ts` ×4 (thêm số di động + từ chối số bàn `024` + đăng nhập SMS kèm `keep_signed_in`, tài khoản chỉ có passkey bắt buộc hoàn tất passkey sau OTP SĐT + phiên `AAL1` nâng `AAL2` khi gỡ số, tài khoản TOTP đăng nhập bằng SĐT trên `/sign-in` và `/account-link` + chặn xóa phương thức cuối cùng trước khi gỡ số, kiểm tra a11y Axe `0` serious/critical + phản hồi trung tính chống dò số + Web Storage sạch không lưu SĐT/OTP) và `auth-02..09` `27/27` PASS — cùng Phase B hồi quy OIDC mặc định `p2-08` **`1/1` PASS (`4,2` phút)**.
- **Lưu ý vận hành**: `AUTH_METHOD_PHONE_ENABLED=false` và `AUTH_PHONE_SENDER="disabled"` giữ mặc định tắt trên kho/production. Gói tiếp theo `AUTH-11` triển khai các adapter HTTP gửi thật (Zalo ZNS + SMS Brandname + Twilio) và nối chuỗi fallback `+84` dưới cổng ngân sách `AUTH_DELIVERY_BUDGET_APPROVED`; nhánh tài khoản thuần SĐT không email (`AUTH-11b`) giữ hoãn theo `ADR-0039` §4.1.

### Checkpoint `AUTH-10A` Phone OTP Lõi phía Server, Chuẩn hóa E.164 `+84`, Anti-Pumping Quota/Breaker & SIM Reclaim (`000049`) `DONE` — 2026-11-20

Nhóm Backend triển khai lát cắt Server + Migration + OpenAPI + `@tutorhub/api-client` của `AUTH-10` (Phase 0 dừng đúng quy trình để Trưởng nhóm kỹ thuật chốt 3 quyết định về bắt buộc MFA với tài khoản chỉ có passkey, giữ bất biến `verified_at` trong runtime ACL và đường dẫn `services/core-api/go.mod`); Trưởng nhóm kỹ thuật review diff/bảo mật và kiểm chứng độc lập trên PostgreSQL disposable từ xa:

- **Migration `000049_phone_numbers` & Exact Runtime ACL**: thêm bảng `tutorhub.user_phone_numbers` (tối đa 1 số `active` trên toàn hệ thống theo `e164_lookup_hash` và 1 số `active` mỗi tài khoản, `masked_number` bắt buộc có `*`, xóa `e164_ciphertext = NULL` ngay khi chuyển `released` hoặc `removed`) và cột `auth_challenges.phone_country_code` (phục vụ tính quota/breaker sau khi xóa payload mã hóa). `000049.down` chặn rollback trên đủ 4 nguồn (`user_phone_numbers`, `identities` loại `phone`, `auth_transactions` loại `phone`, `auth_challenges` mục đích `phone_login`/`phone_verify`). `ProvisionAuthFoundationRuntimeACL` chỉ cấp `UPDATE` đúng 7 cột trạng thái (`e164_ciphertext, status, release_reason, last_used_at, released_at, removed_at, updated_at`), giữ bất biến `verified_at`/`user_id`/`identity_id`/`e164_lookup_hash` và cấm `DELETE`.
- **Chuẩn hóa E.164, mã hóa purpose-bound & Router kênh gửi**: dùng `github.com/nyaruka/phonenumbers v1.8.1` (MIT + metadata Apache-2.0), nhận `+84...`, `84...`, `0...`, không tin `country_code` client khi chuỗi có `+`, chỉ cho phép vùng trong `AUTH_PHONE_ALLOWED_COUNTRIES` và loại số `MOBILE`/`FIXED_LINE_OR_MOBILE` (từ chối số bàn `024`/`028`, tổng đài `1800`/`1900`, premium, VoIP). SĐT tra cứu bằng HMAC `phone-lookup-v1`, bọc AES-GCM khóa riêng `phone_number` với AAD `"phone_number:v1:<user_id>:<phone_id>"` và redact toàn diện trong log. `PhoneSenderRouter` định tuyến theo calling code (hỗ trợ chuỗi fallback có kiểm soát ngân sách và ghi nhận từng lần thử trong `auth_challenge_deliveries`); `AUTH_METHOD_PHONE_ENABLED=false` và `AUTH_PHONE_SENDER="disabled"` mặc định, các sender trả phí chưa nối ở `AUTH-10A` fail-fast ngay lúc khởi động.
- **Anti-Pumping đa tầng, Hạn mức ngày & Cầu dao tỷ lệ chuyển đổi**: kết hợp giới hạn gửi/xác minh theo IP (`20/1h`, `50/15m`), theo đích E.164 (`5/1h` — luồng đăng nhập vượt ngưỡng vẫn trả `202` đồng nhất kèm challenge mồi không gửi để chống dò số), theo quốc gia (`AUTH_PHONE_COUNTRY_HOURLY_QUOTA=100` → `503`), hạn mức ngày toàn cục tuần tự hóa đa replica (`AUTH_PHONE_OTP_DAILY_QUOTA=50` → `503`) và cầu dao trượt 1 giờ theo quốc gia (`>= 50` challenge gửi thật mà tỷ lệ tiêu thụ `< 30%` → `503 auth_phone_delivery_unavailable`). Challenge điện thoại giữ TTL `5` phút, tối đa `5` lần thử, gửi lại sau `60` giây.
- **Chính sách `ADR-0039` §4.3 (Passkey/TOTP MFA), SIM Stale (`60` ngày) & SIM Reclaim (`90` ngày)**:
  - Phone OTP chỉ là yếu tố bậc 1 (`AAL1`, không vào `reauth_methods` hay phương thức MFA bậc 2). Tài khoản có TOTP `active` **hoặc** Passkey `active` không bao giờ nhận phiên `AAL1` thẳng từ Phone OTP: nếu bước MFA khả dụng trả `200 { status: "mfa_required", methods }` (kể cả tài khoản chỉ có passkey → `methods: ["passkey"]`, bắt buộc `UV=true`, kiểm lại độ mới và trạng thái số dưới khóa trước khi cấp `AAL2` và cập nhật `last_used_at`); nếu yếu tố đã đăng ký không khả dụng thì tiêu thụ giao dịch, xóa cookie và từ chối `403 auth_phone_second_factor_required`.
  - Số quá `60` ngày (`AUTH_PHONE_STALE_AFTER`) khi tài khoản còn phương thức khác bị từ chối đăng nhập đơn lẻ (`403 auth_phone_stale`); chủ hiện tại xác minh lại cùng số trong Settings cập nhật `last_used_at` (giữ nguyên `verified_at` ban đầu) và xóa cờ `stale`.
  - Số quá `90` ngày (`AUTH_PHONE_RECLAIM_AFTER`) cho phép người mới chứng minh OTP để gắn vào chính tài khoản của họ (khóa tuần tự chống deadlock): bản ghi cũ chuyển `released`/`reassigned` (`e164_ciphertext=NULL`), hủy liên kết identity `phone` cũ, thu hồi các phiên mở từ identity đó và gửi đúng 1 thông báo `phone_released` tới email chủ cũ mà không cấp quyền vào tài khoản cũ. Bộ đếm phương thức đăng nhập cuối cùng (`requireAnotherLoginMethod`) xét đúng khả năng đăng nhập thực tế của SĐT, mật khẩu/mã email và passkey.
- **OpenAPI & `@tutorhub/api-client`**: bổ sung 6 endpoint (`/api/v1/auth/phone/start|verify`, `/api/v1/me/phone`, `/api/v1/me/phone/start|verify`, `DELETE /api/v1/me/phone`) + hỗ trợ gửi lại qua `/api/v1/auth/challenges/resend`, giữ nguyên `GET /api/v1/me` (`User.email` bắt buộc), tự xoay CSRF trên mutation Settings và xóa cache CSRF khi tạo/xoay phiên.
- **Bằng chứng Reviewer kỹ thuật**: PostgreSQL disposable từ xa (`24/24` test cấp cao cho phone + exact runtime ACL, `54/54` kết quả kể cả subtest, cộng với `56/56` test cấp cao / `73/73` kết quả trên cụm PG 16.4 cục bộ của worker, `0` FAIL, `0` SKIP, ledger `49 false`), Go unit không cache toàn kho (`1.024` test cấp cao / `2.256` kết quả), `pnpm api:check`, `pnpm verify` (`@tutorhub/api-client` `122/122`, `@tutorhub/web` `829/829`, `209` file bundle security) và `git diff --check` đều PASS.
- **Lưu ý vận hành**: `AUTH_METHOD_PHONE_ENABLED=false` và `AUTH_PHONE_SENDER="disabled"` mặc định. Trước khi deploy bản API mới lên môi trường dùng chung cần chạy migration `000049` và `ProvisionAuthFoundationRuntimeACL`. Adapter HTTP thật cho Zalo ZNS / SMS Brandname thuộc `AUTH-11`.

### Checkpoint `AUTH-09B` Giao diện TOTP QR nội bộ, Bước xác minh 2 lớp, Step-up `AAL2` & Gỡ kẹt `org_admin` (`AUTH-09` `DONE`) — 2026-11-20

Nhóm Frontend triển khai lát cắt Web UI + Playwright của `AUTH-09` (Phase 0 phát hiện tác động lên test xóa phương thức cuối cùng của `auth-08` khi bật `AUTH_MFA_TOTP_ENABLED=true` và 2 dòng cấu hình Playwright — đều đã được chủ dự án duyệt mở rộng phạm vi tối thiểu); Trưởng nhóm kỹ thuật review diff/bảo mật và kiểm chứng trực tiếp toàn bộ stack trên Chromium thật + PostgreSQL disposable:

- **Encoder QR SVG nội bộ (`apps/web/src/app/totpQr.ts`)**: tự cài đặt chuẩn ISO/IEC 18004 (byte mode, Version `1..20` tới `858` byte, Reed-Solomon GF(256), ECC `M`/`L`, BCH(15,5) & BCH(18,6), chọn mask tối thiểu hóa điểm phạt `N1..N4`, quiet zone 4 module) trực tiếp bằng TypeScript không thêm npm dependency và không gửi `otpauth_uri`/seed ra ngoài; `<svg>` dùng `aria-label` chung không lộ khóa bí mật; chuỗi vượt ngưỡng fallback sang khóa thiết lập chia nhóm 4 ký tự.
- **Bước xác minh hai lớp dùng chung (`SignInMfaStep.tsx`)**: xử lý đồng nhất `mfa_required` trên đăng nhập mật khẩu, mã email, passkey `UV=false` (hủy sạch Conditional UI nền trước khi sang bước 2), `/sign-in?mfa=pending` sau callback OAuth (bảo toàn `return_to`), `/account-link` (ở lại trang để xác nhận liên kết sau bước 2) và hộp thoại khôi phục mật khẩu (nhận `password_reset` thì đóng hộp thoại, báo thành công, không tự đăng nhập); hỗ trợ đổi qua lại TOTP 6 số, mã khôi phục và passkey (khi tài khoản có passkey), đếm ngược hết hạn và tôn trọng `Retry-After` trên `429`.
- **Hộp thoại `StepUpAuthDialog` & chính sách `requireAal2`**: chuyển sang đọc `AccountSecurityResponse`, hoạt động khi bật `device_management_enabled` hoặc `mfa_totp_enabled`, thứ tự ưu tiên `["passkey","totp","password","email_code"]`; khi gặp `403 auth_assurance_required` hoặc `403 auth_admin_mfa_required` tự bật chế độ `requireAal2` (chỉ cho phép `passkey` hoặc `totp`, nếu chưa có yếu tố nào thì hiện hướng dẫn dẫn tới `/app/settings`).
- **Settings (`/app/settings` — `TwoFactorSettingsCard.tsx`) & Gỡ kẹt `org_admin`**: thẻ "Ứng dụng xác thực" hỗ trợ enroll QR + sao chép khóa chia nhóm, xác nhận mã 6 số, hộp thoại 10 mã khôi phục hiển thị đúng một lần (sao chép, tải `.txt` bằng `Blob` cục bộ + `revokeObjectURL`, chặn `Escape`/click ngoài cho tới khi tick xác nhận đã lưu), cảnh báo khi còn `<= 3` hoặc `0` mã, tạo lại mã và tắt TOTP (xử lý êm `409 auth_mfa_conflict`). Khi `active_tenant === null`, route `/app/settings` vẫn mở được để `org_admin` thiết lập 2FA; trang chọn/tạo workspace bổ sung `AdminMfaRequiredNotice` cho phép xác minh `AAL2` ngay tại chỗ rồi tự chạy lại thao tác một lần hoặc sang `/app/settings`. Các luồng thêm/xóa passkey, đặt mật khẩu lần đầu và liên kết danh tính cũng nối `auth_assurance_required` vào step-up `AAL2`.
- **Bằng chứng Reviewer kỹ thuật**: `pnpm verify` (`829/829` web unit tests trên `90` file, `@tutorhub/api-client` `119/119`, `e2e:infra:test` `18/18`, `security:test` `86/86`, `security:bundle` `209` file, Storybook build, `39` package Go) và `git diff --check` đều PASS. Trên Chromium thật + PostgreSQL disposable (migration `48`, xóa sạch DB sau mỗi lần chạy): Phase A native-auth gộp `auth-02..09` **`27/27` PASS (`15,2` phút)** — gồm `auth-08` ×3 đã cập nhật bước step-up `AAL2` và `auth-09-mfa-totp.spec.ts` ×4 (enroll QR + confirm + 10 mã khôi phục một lần, đăng nhập mật khẩu `mfa_required` + chặn replay cùng bước + tiêu thụ mã khôi phục, khôi phục mật khẩu hoãn qua MFA không tự đăng nhập, `org_admin` bị chặn bởi `AUTH_REQUIRE_ADMIN_MFA` tự gỡ kẹt bằng step-up/Settings, tạo lại mã + tắt TOTP, Axe `0` serious/critical, Web Storage không rò secret/code) — và Phase B hồi quy OIDC mặc định `p2-08` **`1/1` PASS (`4,4` phút)**.
- **Lưu ý vận hành**: `AUTH_MFA_TOTP_ENABLED` và `AUTH_REQUIRE_ADMIN_MFA` giữ mặc định `false` trên kho/production cho tới đợt mở cờ có kiểm soát.

### Checkpoint `AUTH-09A` TOTP 2FA, Mã khôi phục, Giao dịch `mfa_required` & Chính sách AAL2 (`000048`) `DONE` — 2026-11-20

Nhóm Backend triển khai lát cắt Server + Migration + OpenAPI của `AUTH-09` (Phase 0 xin ý kiến chủ dự án về khóa thao tác đổi yếu tố khi đã có yếu tố khôi phục và đã được chốt); Trưởng nhóm kỹ thuật review diff/bảo mật, tối ưu bộ giới hạn tốc độ trượt MFA trên PostgreSQL từ xa và kiểm chứng độc lập trên DB disposable:

- **Migration `000048_mfa_totp_recovery` & Exact Runtime ACL**: thêm bảng `mfa_totp_factors` (tối đa 1 `active` và 1 `pending` mỗi tài khoản, `secret_ciphertext >= 29` byte, kẹp đơn điệu mốc thời gian bằng `GREATEST(...)`) và `mfa_recovery_codes` (`code_hash` HMAC-SHA256 `32` byte, 10 mã 80-bit Crockford mỗi lô). `000048.down` chặn rollback khi còn yếu tố TOTP, mã khôi phục hoặc giao dịch `auth_transactions` loại `mfa`. `ProvisionAuthFoundationRuntimeACL` chỉ cấp `UPDATE` các cột trạng thái/bộ đếm (`mfa_totp_factors`: `status, last_used_step, confirmed_at, disabled_at, updated_at`; `mfa_recovery_codes`: `consumed_at, invalidated_at`), giữ bất biến `sessions.assurance_level` và cấm `DELETE` trên toàn bộ bảng xác thực.
- **Bảo vệ seed, chống phát lại & giới hạn tốc độ trượt**: seed TOTP 160-bit (`github.com/pquerna/otp v1.5.0`, Apache-2.0) được bọc AES-GCM bằng khóa dẫn xuất riêng theo mục đích và AAD `"totp_secret:v1:<user_id>:<factor_id>"`. Mọi lần xác minh (`ConfirmTOTP`, `VerifyMFA`, `Reauthenticate` với `totp`) dùng chung khóa `FOR UPDATE` và ràng buộc đơn điệu `step > last_used_step` trong cửa sổ `±1` bước 30 giây, chặn phát lại chéo giao dịch. Giới hạn tốc độ trượt `5` lần/`300s` theo tài khoản và `20` lần/`300s` theo IP (`AUTH_E2E_IP_RATE_LIMIT_MULTIPLIER` chỉ nhân nhánh `.ip` khi `APP_ENV=test`).
- **Luồng `mfa_required` toàn diện & Khôi phục mật khẩu an toàn**: đăng nhập mật khẩu, mã email, passkey `UV=false`, callback OAuth (`google`/`facebook`/`microsoft`) và `/auth/callback` khi tài khoản có TOTP `active` đều dừng trước khi tạo phiên, phát cookie `auth_tx` (`kind='mfa'`, TTL 5 phút, bảo toàn `keep_signed_in`, `return_to`, `identity_id` và làm mới email đã xác minh của provider); passkey `UV=true` cấp thẳng `AAL2`. Khôi phục mật khẩu khi tài khoản có TOTP hoặc passkey `active` hoãn cập nhật hash trong payload mã hóa cho tới khi `VerifyMFA` thành công mới ghi mật khẩu mới, thu hồi mọi phiên, xóa cookie và trả `password_reset` (không tự đăng nhập).
- **Quyết định chủ dự án — Bảo vệ thay đổi yếu tố ở mức `AAL2` & `AUTH_REQUIRE_ADMIN_MFA`**: khi `AUTH_MFA_TOTP_ENABLED=true` và tài khoản đã có TOTP `active` hoặc passkey `active`, phiên `AAL1` bị từ chối (`403 auth_assurance_required`) khi đăng ký thêm/thu hồi passkey (kiểm ở cả bước options lẫn finish), enroll/confirm/disable TOTP, sinh lại mã khôi phục, tạo mật khẩu lần đầu và liên kết/step-up federated; đổi tên passkey giữ recent-auth. `AUTH_REQUIRE_ADMIN_MFA` (mặc định `false`) chặn phiên `AAL1` chọn/tạo/truy cập tenant `org_admin` (`403 auth_admin_mfa_required`), ẩn `active_tenant`/`permissions` của `org_admin` trên `/api/v1/me` nhưng vẫn cho phép gọi `/me`, cài đặt bảo mật, step-up và đăng xuất.
- **Tương thích client & Tối ưu Reviewer kỹ thuật**: `@tutorhub/api-client` bổ sung `AccountSecurityResponse` (giữ `MySecurityResponse` tương thích ngược cho web hiện tại trước `AUTH-09B`) và chỉ xóa cache CSRF sau khi xác minh MFA/TOTP thành công. Reviewer kỹ thuật gộp `pg_advisory_xact_lock` + CTE kiểm tra/ghi cửa sổ trượt bằng `pgx.Batch` trong `mfa_rate_limiter.go` để không giữ khóa tư vấn qua nhiều lượt khứ hồi mạng tuần tự trên kết nối TLS từ xa.
- **Bằng chứng Reviewer kỹ thuật**: PostgreSQL disposable (`identity` `164/164` test cấp cao + `httpapi` `245/245` test cấp cao, `0` FAIL, `0` SKIP, ledger `48 false`) xác nhận round-trip `48↔47↔48`, 3 nhánh rollback preflight, exact runtime ACL, chống replay đồng thời 2 giao dịch TOTP, passkey recovery + chặn race đăng ký passkey song song, sàn `AAL2` cấp tài khoản khi phiên cũ hết hạn, `AUTH_REQUIRE_ADMIN_MFA` và burst giới hạn tốc độ trượt; `pnpm api:check`, `pnpm verify` (`782/782` web, `119/119` api-client, `209` bundle files, toàn bộ package Go) và `git diff --check` đều PASS.
- **Lưu ý vận hành**: cả `AUTH_MFA_TOTP_ENABLED` và `AUTH_REQUIRE_ADMIN_MFA` giữ mặc định `false`. Trước khi deploy bản API này hoặc bật cờ trên môi trường dùng chung cần chạy migration `000048` và `ProvisionAuthFoundationRuntimeACL`. Seed TOTP gắn với khóa dẫn xuất từ `SESSION_SECRET`; khi xoay `SESSION_SECRET` sau này bắt buộc có bước giải mã – mã hóa lại `mfa_totp_factors.secret_ciphertext`.

### Checkpoint `AUTH-08B` Giao diện Passkeys, Conditional UI, Signal API & CDP Virtual Authenticator (`AUTH-08` `DONE`) — 2026-11-19

Nhóm Frontend triển khai lát cắt Web UI + Playwright của `AUTH-08` (Phase 0 không có BLOCKER, không thêm npm dependency); Trưởng nhóm kỹ thuật review diff/bảo mật và kiểm chứng toàn bộ stack trên Chromium thật + PostgreSQL disposable:

- **Module WebAuthn dùng chung (`apps/web/src/app/passkeys.ts`)**: ưu tiên `PublicKeyCredential.parse*FromJSON` / `toJSON()` (có kiểm tra shape chống extension ghi đè), kèm bộ chuyển đổi base64url thuần TypeScript làm fallback; gợi ý tên mặc định thô theo allowlist nền tảng ("Windows · Chrome", sửa được `1..80` ký tự); gọi `PublicKeyCredential.signalUnknownCredential` **chỉ khi** server trả `401 auth_invalid_passkey` kèm `unknown_credential === true` (nuốt lỗi êm, không gọi khi hủy/mạng lỗi/credential đã thu hồi).
- **`/sign-in` & `/account-link`**: ô email gắn `autocomplete="username webauthn"`; Conditional UI chạy nền với một `AbortController` dùng chung (tự hủy sạch trước khi mở modal bấm nút, đổi tab đăng ký/mã email/khôi phục hoặc rời trang); nút "Đăng nhập bằng Passkey" tôn trọng "Duy trì đăng nhập"; trên `/account-link` ở lại trang xác nhận liên kết; đóng hộp thoại hệ điều hành (`NotAllowedError`) xử lý êm không hiện banner đỏ.
- **`StepUpAuthDialog` & `queryClient.ts`**: nâng thứ tự ưu tiên thành `["passkey","password","email_code"]`; thêm `auth_invalid_passkey` vào `credentialRejectionCodes` để step-up thất bại không xóa phiên; chuyển từ passkey sang mã email giữa chừng hoạt động trơn tru; phiên `AAL2` (chỉ còn `["passkey"]`) hiển thị giải thích rõ.
- **Settings (`/app/settings`)**: thẻ Bảo mật & Phương thức đăng nhập hiển thị `passkey_count`; thẻ **Passkeys** mới hỗ trợ danh sách (huy hiệu "Đã đồng bộ" / "Trên thiết bị", ngày tạo, lần dùng gần nhất), thêm/đổi tên/xóa có xác nhận, nối step-up dùng chung khi gặp `403 auth_recent_authentication_required`, xử lý `409 auth_passkey_exists` và `409 auth_last_identity`; mở nút hủy liên kết identity duy nhất khi tài khoản đã có passkey (khớp đếm hai chiều phía server).
- **Cấu hình `localhost` cho E2E `--native-auth`**: chỉ stack `--native-auth` chuyển `PUBLIC_WEB_ORIGIN=http://localhost:5173` và `PUBLIC_API_ORIGIN=http://localhost:8080` kèm `WEBAUTHN_RP_ID=localhost` (do WebAuthn từ chối địa chỉ IP); stack mặc định `pnpm e2e` giữ nguyên `127.0.0.1`.
- **Bằng chứng Reviewer kỹ thuật**: Playwright Chromium trên DB disposable (migration `47`, xóa sạch sau khi chạy): native auth gộp `auth-02..08` **`23/23` PASS (`11,0` phút)** — gồm cả cross-site callback `127.0.0.1:909x → localhost:8080` cho Google/Facebook/Microsoft và `auth-08-passkeys.spec.ts` ×3 bao phủ đủ 7 kịch bản với CDP virtual authenticator (đăng ký + step-up + đổi tên, step-up AAL1 hủy êm → chuyển sang mã email, đăng nhập nút bấm hủy autofill nền + `keep_signed_in`, step-up AAL2 xoay cookie, autofill tự đăng nhập, gỡ Google khi có passkey + chặn xóa phương thức cuối cùng + xóa khi có mật khẩu + từ chối credential đã thu hồi không gọi Signal, xóa credential lạ qua Signal API, Axe `0` serious/critical, Web Storage sạch) — và hồi quy OIDC `p2-08` **`1/1` PASS (`4,9` phút)**; `pnpm verify` (`782/782` web unit tests, `209` file bundle security) PASS.
- **Giới hạn đã ghi nhận**: nếu bật `AUTH_PASSKEYS_ENABLED` mà tắt `AUTH_DEVICE_MANAGEMENT_ENABLED` thì step-up tại chỗ không dùng được passkey (giữ fallback đăng nhập lại vì `/me/security` phụ thuộc cờ device management); nút hủy liên kết identity duy nhất phía client hiện mở theo passkey, chưa mở theo mật khẩu (có thể đồng bộ thêm ở gói tinh chỉnh sau). `AUTH_PASSKEYS_ENABLED` giữ mặc định `false`.

### Checkpoint `AUTH-08A` Passkeys / WebAuthn phía Server (`000047`, `go-webauthn v0.18.2`) `DONE` — 2026-11-19

Nhóm Backend triển khai lát cắt Server + Migration + OpenAPI của `AUTH-08` (Phase 0 không có BLOCKER); Trưởng nhóm kỹ thuật review diff/bảo mật, bổ sung kẹp đơn điệu mốc thời gian chống lệch đồng hồ đa replica và kiểm chứng trên PostgreSQL disposable thật:

- **Migration `000047_webauthn_credentials` & Exact Runtime ACL**: thêm `users.webauthn_user_handle` (`64` byte ngẫu nhiên, gán một lần khi `IS NULL`) và bảng `webauthn_credentials` (nguồn dữ liệu duy nhất cho passkey; không nhân đôi sang `identities`). `ProvisionAuthFoundationRuntimeACL` chỉ cấp `UPDATE` đúng các cột trạng thái/bộ đếm, cấm `DELETE` và cấm sửa khóa công khai/chủ sở hữu. `000047.down` chặn rollback khi còn handle, credential hoặc giao dịch `passkey`.
- **Ceremony & Assertion (`go-webauthn v0.18.2`, BSD-3-Clause)**: `SessionData` lưu mã hóa trong `auth_transactions` (TTL `5` phút, tiêu thụ một lần dưới `FOR UPDATE`, xóa payload khi hoàn thành); đăng ký và step-up ràng buộc đúng `user_id`, `session_id` và `context_version`; chuyển từ passkey sang mã email giữa phiên step-up tự tạo giao dịch email mới. Assertion kiểm challenge/Origin/RP ID/chữ ký: `UV=true` tạo `AAL2`, `UV=false` tạo `AAL1`; counter `0 → 0` hợp lệ với passkey đồng bộ; phát hiện clone lưu bền vững `clone_warning=true` + outbox `passkey_clone_detected` và từ chối phiên; chỉ trả `unknown_credential=true` khi ceremony hợp lệ và DB xác nhận credential ID chưa từng tồn tại.
- **Step-up & Quản lý phương thức cuối cùng**: step-up passkey tạo phiên thay thế `assurance_level=2` (giữ bất biến `sessions.assurance_level` trong runtime ACL), thu hồi phiên cũ, xoay cả session token và CSRF, bảo toàn thời hạn/persistence và áp cap `org_admin` `24` giờ. Gỡ identity và thu hồi passkey kiểm tra hai chiều, không tính passkey đã bị cảnh báo clone hoặc khi cờ `AUTH_PASSKEYS_ENABLED=false`.
- **Reviewer kỹ thuật sửa**: kẹp đơn điệu `GREATEST(...)` cho `last_used_at`, `revoked_at`, `updated_at` trong `postgres_passkeys.go` để tránh vi phạm CHECK thứ tự thời gian của `000047` khi đồng hồ giữa các container lệch vài mili-giây.
- **Bằng chứng Reviewer kỹ thuật**: PostgreSQL disposable (`8/8` test cấp cao, `10/10` bản ghi kể cả subtest, `0` FAIL/SKIP, ledger `47 false`) xác nhận round-trip `46↔47`, 3 nhánh rollback preflight, exact ACL, đăng ký/đăng nhập/step-up dưới runtime role, hai verify đồng thời cùng challenge chỉ tạo một phiên và chặn gỡ phương thức cuối cùng; Go unit không cache, `pnpm api:check`, `pnpm verify` (`736/736` web, `113/113` api-client) và `git diff --check` đều PASS.
- **Lưu ý triển khai & lát cắt kế tiếp**: `AUTH_PASSKEYS_ENABLED=false` mặc định; khi deploy bản API này lên môi trường có DB cần chạy migration `000047` + provision runtime ACL trước vì `/me/security` và `/me/login-methods` truy vấn `passkey_count`. Với E2E `AUTH-08B`, WebAuthn bắt buộc RP ID là tên miền (`localhost`), không nhận địa chỉ IP (`127.0.0.1`).

### Checkpoint `AUTH-07B` Giao diện Microsoft, Đăng ký chờ/Liên kết & Fake Microsoft E2E (`AUTH-07` `DONE`) — 2026-11-19

Nhóm Frontend triển khai lát cắt Web UI + Playwright của `AUTH-07` (Phase 0 không có BLOCKER server/fake; phát hiện BLOCKER ngân sách `SignupIP` khi chạy gộp `auth-02..07`); Trưởng nhóm kỹ thuật review diff, chốt hướng xử lý giới hạn theo IP chỉ dành cho `APP_ENV=test` và kiểm chứng trên Chromium thật + PostgreSQL disposable:

- **`/sign-in`**: nút "Đăng nhập bằng Microsoft" / "Sign in with Microsoft" chỉ hiển thị khi `oauth_providers` có `microsoft` (không fallback OIDC, ẩn khi đang tải), điều hướng toàn trang tới `/api/v1/auth/oauth/microsoft/start`, logo 4 ô vẽ trong mã theo theme sáng, thứ tự Facebook → Google → Microsoft. Chuyển `?registration=pending&provider=microsoft` → `/complete-registration` và `?link=pending&provider=microsoft` → `/account-link`. Khi đang đăng nhập mà callback trả `?error=email_unverified` → chuyển sang `/app/settings?identity=email_unverified` (không dùng Web Storage).
- **`/complete-registration` & `/account-link`**: hỗ trợ đầy đủ provider `microsoft`; `/account-link` chuyển sang `getOAuthLinkIntent()` (hỗ trợ cả `microsoft` mà không đổi api-client).
- **Settings**: nút "Liên kết Microsoft" dùng chung hook `useLinkProviderIdentity` và hộp step-up dùng chung khi gặp `403 auth_recent_authentication_required` (chạy lại đúng 1 lần); hộp hướng dẫn khi gặp `?identity=email_unverified` kèm nút "Đăng xuất" về `/sign-in`; nhãn Microsoft từ `provider_slug`. Microsoft không xuất hiện trong hộp step-up.
- **Fake Microsoft** (`e2e-oidc` flavor `microsoft`, cổng `9094`): discovery theo mode `v2.0`, JWKS cùng origin kèm `issuer` từng khóa, ID token ký RS256 với `iss` canonical theo `tid`, `tid`/`oid`, `email`/`xms_edov` tùy chọn; chỉ `--native-auth` bật `AUTH_PROVIDER_MICROSOFT_ENABLED=true` với secret sinh mới mỗi lần chạy.
- **Quyết định Reviewer kỹ thuật cho ngân sách rate limit E2E**: thêm biến `AUTH_E2E_IP_RATE_LIMIT_MULTIPLIER` (`1..100`, mặc định `1`, **bắt buộc `APP_ENV=test`** — startup lỗi trên `development`/`staging`/`production`), chỉ nhân các bucket `*.ip` (giữ nguyên hạn mức theo đích/user/hạn mức gửi hằng ngày); `--native-auth` đặt `10` để chạy gộp `auth-02..07` và các gói sau trong một lần chạy. Kèm unit test config, policy và `scripts/e2e-local.test.mjs`.
- **Bằng chứng Reviewer kỹ thuật**: Playwright Chromium trên DB disposable (migration `46`, xóa sạch sau khi chạy): native auth **`20/20` PASS (`7,5` phút)** gồm `auth-07-microsoft.spec.ts` ×6 (work `xms_edov=true`, MSA thiếu `xms_edov` → OTP, email trùng → `/account-link`, hai tenant cùng email không tự gộp, liên kết từ Settings sau step-up + hướng dẫn `email_unverified`, Axe + Web Storage sạch) và hồi quy OIDC `p2-08` **`1/1` PASS (`4,8` phút)**; Go `e2eoidc` (`21` test gồm `7` test tương thích `NewMicrosoftProvider`), Go `config`/`httpapi`/`cmd/api`, `scripts/e2e-local.test.mjs` (`18/18`) và toàn kho `pnpm verify` (`736/736` web unit tests, `107/107` api-client, `39` package Go) đều PASS.
- **Còn mở trước rollout Microsoft (cờ vẫn tắt)**: đối chiếu nút với bộ asset "Sign in with Microsoft" chính thức, hoàn tất Entra App Registration + optional claim `xms_edov` + publisher verification và smoke tài khoản công việc/MSA thật.

### Checkpoint `AUTH-07A` Microsoft Sign-in phía Server (Entra ID multi-tenant + MSA) `DONE` — 2026-11-19

Nhóm Backend triển khai (Phase 0 không có BLOCKER, giữ migration `46`); Trưởng nhóm kỹ thuật review diff/bảo mật, sửa một điểm nhỏ và chạy cổng PostgreSQL disposable độc lập:

- **Xác minh token**: RS256 qua key set riêng giữ trường `issuer` của từng khóa JWKS (khóa giới hạn theo tenant chỉ dùng cho tenant đó); `iss` phải đúng `https://login.microsoftonline.com/{tid}/v2.0` với `tid` UUID trong token; callback `iss` (nếu có) phải trùng issuer đã ký; kiểm `aud`, `exp`, `iat`, `nbf`, nonce, PKCE `S256`, state/browser binding; chống mix-up 4 provider kể cả route legacy (issuer Microsoft không được dùng chung với provider khác).
- **Chế độ tenant**: `common` / `organizations` (loại MSA) / `consumers` (chỉ MSA); danh sách chặn ưu tiên trước danh sách cho phép; giao dịch OTP/liên kết đang chờ áp lại chính sách provider/tenant hiện hành.
- **Định danh**: khóa `(issuer theo tenant, sub)`; lưu `tid` → `provider_org_id`, `oid` → `provider_stable_id` qua cả đăng ký trực tiếp, OTP và xác nhận liên kết; hai tenant cùng `sub`/email là hai identity khác nhau; email/`preferred_username` không dùng làm định danh hay phân quyền (chống nOAuth).
- **Email**: chỉ email hợp lệ + `xms_edov=true` mới đăng ký thẳng; thiếu bằng chứng → pending registration + OTP; email trùng → link intent cho đúng chủ. Liên kết từ Settings cần recent-auth, CSRF, đúng phiên và email Microsoft tin cậy. Microsoft không vào `reauth_methods`. `AUTH_PROVIDER_MICROSOFT_ENABLED=false` mặc định.
- **Reviewer kỹ thuật sửa**: cho `nbf` cùng biên sai lệch đồng hồ 1 phút như `iat` (tránh đăng nhập thất bại ngẫu nhiên khi đồng hồ server chậm vài giây).
- **Bằng chứng Reviewer kỹ thuật**: PostgreSQL disposable toàn package identity **`146/146`** test cấp cao (`388` bản ghi) PASS, `0` FAIL/SKIP, ledger `46 false`, gồm `TestMicrosoftPostgresTenantSubjectAndAccountCollision` và `TestMicrosoftRegistrationOTPUsesChosenEmailAndPreservesTenantIdentity` (chặn tenant sau khi phát hành giao dịch); Go unit không cache PASS; `pnpm api:check` + `pnpm verify` PASS; `git diff --check` sạch.
- **Trước rollout Microsoft (chưa đạt, cờ tắt)**: Entra App Registration (multi-tenant + tài khoản cá nhân), Web redirect URI `/api/v1/auth/oauth/microsoft/callback`, optional claim `xms_edov`, publisher verification, smoke với tài khoản công việc/trường học và MSA thật (kiểm tra OTP khi thiếu `xms_edov`).

### Checkpoint `AUTH-06B` Giao diện Facebook, Hoàn tất đăng ký chờ & Biên nhận xóa dữ liệu (`AUTH-06` `DONE`) — 2026-11-19

Nhóm Frontend triển khai lát cắt Web UI + Playwright của `AUTH-06` (Phase 0 không có BLOCKER); Trưởng nhóm kỹ thuật review diff và kiểm chứng trên Chromium thật + PostgreSQL disposable:

- **`/sign-in`**: nút "Tiếp tục với Facebook" (logo "f" vẽ trong mã) điều hướng toàn trang khi server bật `facebook`; `?registration=pending` chuyển sang `/complete-registration`.
- **`/complete-registration`** (công khai): email gợi ý đã che + đếm ngược, người dùng tự nhập email (thông báo trung tính), OTP + điều khoản + "Duy trì đăng nhập"; có phiên thì vào app, email đã có chủ thì sang `/account-link`; đủ trạng thái `401`/`403`/`409`/`429`/`503`, lỗi mạng, hết hiệu lực, Hủy.
- **`/account-link`** hỗ trợ Facebook; đăng xuất khi sai tài khoản quay lại trang liên kết (`signOut({ returnTo })` chỉ nhận đường dẫn cùng origin). **Settings** lấy nhãn từ `provider_slug` (fallback theo issuer); không thêm nút liên kết Facebook vì server chỉ cho `oidc|google`.
- **`/legal/data-deletion`** (công khai): "Đã nhận" / "Đã hoàn tất" / "Không tìm thấy mã", mã sai định dạng không gọi API, hướng dẫn chung vi/en. Văn bản pháp lý chưa sửa; đề xuất nội dung Chính sách quyền riêng tư chờ chủ dự án duyệt.
- **Fake Facebook** (`e2e-oidc` flavor `facebook`, cổng `9093`) phục vụ đúng đường dẫn Meta `v27.0`, ASID dạng số, tài khoản có thể không chia sẻ email; secret sinh mới mỗi lần chạy.
- **Bằng chứng Reviewer kỹ thuật**: Playwright Chromium trên DB disposable (migration `46`, xóa sạch sau khi chạy): native auth **`14/14` PASS (`6,1` phút)** gồm `auth-06-facebook.spec.ts` ×4 (không email → OTP → vào app; email trùng → liên kết sau đăng nhập mật khẩu; data-deletion → biên nhận `completed` → ASID cũ quay lại đăng ký chờ; deauthorize thu hồi phiên; hủy đăng ký chờ; mã biên nhận lạ; Axe; Web Storage sạch) và hồi quy OIDC `p2-08` **`1/1` PASS**; Go `e2eoidc` PASS; `pnpm verify` PASS.
- **Quyết định Reviewer kỹ thuật**: chấp nhận nút Facebook nền trắng + logo "f" xanh (chữ trắng trên `#1877F2` chỉ đạt `4,2:1`, dưới WCAG AA) — rà lại khi Meta App Review; chấp nhận xóa `facebook.svg` không chính thức.

### Checkpoint `AUTH-06A` Facebook Login phía Server, Pending Registration & Xóa dữ liệu Meta (`ADR-0040`) `DONE` — 2026-11-18

Nhóm Backend triển khai sau khi Phase 0 dừng đúng quy trình và `ADR-0040` gỡ BLOCKER; Trưởng nhóm kỹ thuật review diff/bảo mật và chạy cổng PostgreSQL disposable độc lập:

- **Facebook OIDC**: Authorization Code + PKCE `S256` (Graph `v27.0`), kiểm state/nonce/issuer/audience/thời hạn/chữ ký ID token, ASID hợp lệ; email Facebook luôn là gợi ý chưa xác minh; không lưu access token; issuer Facebook không được dùng chung với provider khác. `AUTH_PROVIDER_FACEBOOK_ENABLED=false` mặc định.
- **Pending registration**: kind `federated_registration`, cookie riêng `__Host-tutorhub_registration_tx`, TTL ≤ 15 phút; `/api/v1/auth/pending-registration` (GET, `start`/`resend` trả `202` trung tính, `complete`, `cancel`). Sau OTP: email mới chỉ tạo tài khoản khi signup bật, kèm identity email đã xác minh; email đã có chủ → link intent đúng chủ, không cấp phiên.
- **Migration `000046` + `ADR-0040`**: hàm `erase_provider_identity` `SECURITY DEFINER`, `search_path` cố định, chỉ nhận `facebook`, runtime chỉ có `EXECUTE` (PUBLIC không có); runtime không có `DELETE`/`UPDATE (subject)`; trạng thái `erased`; `provider_subject_digest` cho giao dịch chờ (trigger xóa payload/digest khi giao dịch kết thúc); biên nhận `external_data_deletion_requests` không lưu ASID, idempotency theo HMAC sự kiện, hàm purge owner-only sau 1 năm; down chặn khi còn identity `erased`, biên nhận hoặc giao dịch `federated_registration`.
- **Meta callbacks**: data-deletion xóa và hoàn tất biên nhận trong cùng transaction, ASID không tồn tại vẫn `completed`, callback trùng trả cùng `confirmation_code`; deauthorize chỉ unlink + thu hồi phiên, idempotent; `/me/identities` có `provider_slug`; Facebook không vào `reauth_methods`.
- **Bằng chứng Reviewer kỹ thuật**: PostgreSQL disposable toàn package identity **`138/138`** test cấp cao (`324` bản ghi) PASS, `0` FAIL/SKIP, ledger `46 false`, gồm đủ 17 test chỉ định và subtest xóa dữ liệu/callback/đăng nhập email dưới runtime role; Go unit không cache PASS; `pnpm verify` PASS. Lưu ý vận hành: package integration chạy với DB từ xa cần `go test -timeout 40m` (mặc định 10 phút bị vượt).
- **Trước rollout Facebook (chưa đạt, cờ tắt)**: UI đăng ký chờ/liên kết/biên nhận (`AUTH-06B`); Meta App + Business Verification + Advanced Access `email`; đăng ký 3 URL HTTPS (callback, deauthorize, data-deletion); smoke với app thử nghiệm; lịch owner chạy `purge_expired_deletion_receipts()`; cập nhật Chính sách quyền riêng tư.

### Quyết định ADR-0040 Xóa dữ liệu do provider cấp (gỡ BLOCKER Phase 0 của `AUTH-06A`) — 2026-11-18

Phase 0 của `AUTH-06A` dừng đúng quy trình: Meta yêu cầu xóa cả app-scoped user ID lưu ở `identities.subject` trong khi runtime ACL cấm `DELETE`/`UPDATE (subject)`. Trưởng nhóm kỹ thuật chốt `ADR-0040`: hàm `SECURITY DEFINER` hẹp (chỉ provider `facebook`) thay subject bằng giá trị ngẫu nhiên, xóa dữ liệu provider, đặt trạng thái `erased`, thu hồi phiên và xóa payload giao dịch chờ; runtime chỉ có `EXECUTE`. Biên nhận không lưu ASID; idempotency theo HMAC của `signed_request`; hoàn tất đồng bộ.

### Checkpoint `AUTH-05B` Giao diện Đăng nhập Google, Xác nhận liên kết & Liên kết trong Settings (`AUTH-05` `DONE`) — 2026-11-18

Nhóm Frontend triển khai lát cắt Web UI + Playwright của `AUTH-05` (task đầu tiên áp dụng Phase 0 nghiên cứu bắt buộc, không có BLOCKER); Trưởng nhóm kỹ thuật review diff/bảo mật và kiểm chứng trên Chromium thật + PostgreSQL disposable:

- **`/sign-in`**: Khi `oauth_providers` có `google`, nút "Đăng nhập bằng Google" / "Sign in with Google" điều hướng toàn trang tới `/api/v1/auth/oauth/google/start` (không fetch); logo "G" chuẩn vẽ trong mã theo light theme của Google Branding Guidelines; thiếu Google giữ nguyên fallback OIDC cũ. Dòng đồng ý điều khoản dưới cụm nút social mở `SignInLegalDialog`. 7 mã `?error=` cố định map sang thông báo vi/en trung tính, không phản chiếu query và được xóa khỏi URL; `?link=pending` chuyển sang `/account-link`.
- **Route công khai `/account-link`**: Hiển thị email đã che + đếm ngược, đăng nhập tại chỗ (dùng lại form của `SignInPage`) rồi ở lại trang để xác nhận; xác nhận xoay CSRF trước khi gọi, làm mới cache, về `return_to` đã lọc lại; đủ trạng thái sai tài khoản (giữ intent, nút đăng xuất), assurance, hết hạn, `401`/`409`/`429` (Retry-After)/`503`.
- **Settings**: Nút "Liên kết Google" dùng step-up dùng chung khi gặp `403 auth_recent_authentication_required`; nhãn Google trong danh sách danh tính/phương thức đăng nhập. Không thêm Google vào hộp step-up.
- **Fake Google cho E2E**: instance `e2e-oidc` thứ hai (cổng `9092`) với form tài khoản thử nghiệm tùy chọn (mặc định tắt, chỉ bật cho stack `--native-auth`), secret Google sinh ngẫu nhiên mỗi lần chạy; không gọi Google thật.
- **Bằng chứng Reviewer kỹ thuật**: Playwright Chromium trên DB disposable (migration `45`, xóa sạch sau khi chạy): native auth **`10/10` PASS (`4,6` phút)** gồm `auth-05-google-federation.spec.ts` ×6 (đăng ký Google, liên kết với tài khoản mật khẩu tại `/account-link`, hủy intent, từ chối sai tài khoản, map mã lỗi callback, liên kết từ Settings sau step-up) và hồi quy OIDC `p2-08` **`1/1` PASS (`4,3` phút)**; Go `e2eoidc` PASS; `pnpm verify` PASS.
- **Quyết định Reviewer kỹ thuật**: chấp nhận đổi màu chữ badge/chữ nhấn/subtitle vùng hero `/sign-in` để đạt Axe color-contrast; xóa `apps/web/public/images/auth/icon/google.svg` (bản vẽ lại không chính thức, không còn dùng).
- **Còn mở**: `GET /me/identities` chưa trả `provider_slug` (UI đang suy ra nhãn từ issuer) — bổ sung vào contract ở `AUTH-06A`; khi sai tài khoản, nút đăng xuất đưa người dùng rời `/account-link` (intent vẫn còn đến khi hết hạn).

### Checkpoint `AUTH-05A` Google OAuth2/OIDC phía Server: Provider Registry, Anti-Mix-Up, Link Intent & Federated Re-auth `DONE` — 2026-11-18

Nhóm Backend triển khai lát cắt Server + Migration + OpenAPI của `AUTH-05`; Trưởng nhóm kỹ thuật review diff/bảo mật,
sửa 3 fixture kiểm thử PostgreSQL và kiểm chứng trên PostgreSQL disposable + Chromium thật:

- **Migration `000045_federation_providers`**: `auth_flows.provider` (mặc định `oidc`, CHECK 5 provider), purpose
  `reauth`, dựng lại `auth_flows_identity_link_binding_check` cho `login`/`identity_link`/`reauth`, index
  `identities (provider_slug, user_id)`; down có preflight chặn khi còn flow/identity federation.
- **Exact runtime ACL**: `auth_flows`/`identities` chỉ còn `UPDATE` trên cột trạng thái (`consumed_at`; `status`,
  `unlinked_at`, `email_at_provider`, `email_verified`, `last_authenticated_at`, `updated_at`), không `UPDATE`
  ownership/issuer/subject/provider metadata, không thêm `DELETE`. `ensureNativeEmailIdentity` không còn ghi lại
  `provider_slug` khi relink và đã được kiểm chứng dưới runtime role.
- **Registry & route**: `oidc` + `google`; `GET /api/v1/auth/oauth/{provider}/start|callback` tiêu thụ flow theo đúng
  provider trước khi đổi token (RFC 9700), kiểm `iss` (RFC 9207), lỗi callback redirect `303` với mã cố định. Route
  legacy `/auth/login` + `/auth/callback` giữ `provider=oidc` và hợp đồng lỗi JSON cũ.
- **Google**: `AUTH_PROVIDER_GOOGLE_ENABLED=false` mặc định; thiếu client ID/secret thì startup lỗi; issuer tùy chỉnh chỉ
  ở `development`/`test`; RS256 + PKCE `S256` + state/browser binding + nonce + `aud`/`iss`/`exp`/`iat`.
- **Không tự gộp tài khoản**: email trùng hoặc identity `unlinked` tạo `link_intent` (TTL 15 phút, payload mã hóa,
  cookie riêng `__Host-tutorhub_link_tx`); confirm yêu cầu đúng user + CSRF/Origin + AAL, nguyên tử link/relink,
  thu hồi phiên khác, xoay token/CSRF/`context_version`, ghi outbox `identity_linked`. Unlink đếm mọi identity active
  và password credential active.
- **Bằng chứng Reviewer kỹ thuật**: PostgreSQL disposable toàn package identity `128/128` test cấp cao (`276` bản ghi kể cả
  subtest) PASS, `0` FAIL/SKIP, ledger cuối `45 false`; Go unit không cache cho `config`/`httpapi`/`identity`/`cmd/api`
  PASS; `pnpm verify` PASS; Playwright Chromium trên DB disposable (migration `45`): native auth `4/4` PASS (`2,6`
  phút) và hồi quy OIDC `p2-08` `1/1` PASS (`3,7` phút).
- **Reviewer kỹ thuật sửa fixture (không đổi mã sản phẩm)**: cấp membership role tạm trong transaction rollback-only trước
  `SET LOCAL ROLE` (PostgreSQL 16+ chỉ cấp ADMIN cho người tạo role); dùng ciphertext AEAD thật cho `auth_flows`
  (CHECK `>= 29` byte); nâng timeout fixture `ListIdentities` từ `1s` lên `20s` cho DB từ xa.
- **Cổng rollout Google (chưa đạt, giữ cờ tắt)**: smoke Google thật với client/callback do chủ dự án cấu hình; xác minh
  Google có trả `auth_time` cho luồng `intent=reauth` (`prompt=login` + `max_age=0`) — nếu không, reauth Google
  fail-closed và không được quảng bá như phương thức step-up; gửi email thông báo `identity_linked` thực tế. Trước
  `AUTH-09` (TOTP) phải thay chính sách AAL tài khoản "mức cao nhất của phiên active" bằng chính sách theo factor đã
  đăng ký.

### Checkpoint `AUTH-04B` Hộp thoại Step-up dùng chung, Phương thức đăng nhập & Quản lý thiết bị/phiên (`AUTH-04` `DONE`) — 2026-11-18

Nhóm Frontend triển khai lát cắt Web UI + Playwright E2E của `AUTH-04` và đã qua Trưởng nhóm kỹ thuật kiểm
chứng trực tiếp trên trình duyệt Chromium thật kết nối Go Core API + PostgreSQL disposable:

- **Global `401` Guard & Hook bảo mật (`queryClient.ts`, `security.ts`)**: Bổ sung `auth_invalid_verification_code`
  bên cạnh `auth_invalid_current_password` trong `credentialRejectionCodes` để nhập sai mã OTP step-up không xóa
  cache hay đăng xuất toàn ứng dụng; `401` không code tiếp tục xóa cache như cũ. Module `apps/web/src/app/security.ts`
  cung cấp các query `/me/security`, `/me/login-methods`, `/me/sessions` (không tự retry `4xx`/`503`), các
  mutation step-up/gửi mã/thu hồi phiên (`gcTime: 0`, xoay CSRF trước POST, đồng bộ lại CSRF và làm mới
  `["auth","me"]` + dữ liệu bảo mật sau khi step-up thành công) và `useStepUpRequest()` tự chạy lại đúng một lần
  thao tác bị chặn sau khi xác nhận thành công.
- **Hộp thoại `StepUpAuthDialog` ("Xác nhận đó là bạn") & Nối thao tác nhạy cảm**: Chỉ gọi API khi mở; khi
  `device_management_enabled` thiếu/tắt giữ nguyên fallback OIDC `signIn` / native `signOut`. Khi bật, ưu tiên
  `password` → `email_code` (cooldown `60s`, nhắc hết hạn, gửi lại, xóa ngay mật khẩu/OTP khỏi state sau request,
  trả focus về nút kích hoạt trước khi chạy lại thao tác bị chặn). Đã nối vào đặt/đổi mật khẩu, liên kết/gỡ
  identity (chuyển sang nhận diện chuẩn `403 auth_recent_authentication_required`) và tạo/thu hồi lời mời trong
  `MembershipInvitationPanel`.
- **Thẻ "Bảo mật tài khoản" & "Thiết bị đang đăng nhập" trên `/app/settings`**: Chỉ hiển thị khi
  `providers.device_management_enabled === true` (thiếu cờ không gọi endpoint nào); hiển thị trạng thái xác minh
  email, mật khẩu, MFA, cửa sổ xác thực gần đây kèm nút "Xác nhận ngay", danh sách phương thức đăng nhập song ngữ
  `vi`/`en`, danh sách phiên hoạt động (xếp "Thiết bị này" lên đầu, không cho tự revoke phiên hiện tại, nút đăng
  xuất từng thiết bị khác và hộp xác nhận "Đăng xuất khỏi các thiết bị khác" hiển thị số phiên đã thu hồi).
- **Bằng chứng kiểm chứng Reviewer kỹ thuật**:
  - Toàn kho `pnpm verify` PASS (`574/574` web unit tests trên `76` file, `@tutorhub/api-client` `83/83`,
    security `86/86`, `e2e-local` script `11/11`, bundle security `201` file).
  - Playwright Chromium thật trên DB disposable (`44 false`, xóa sạch DB sau khi chạy):
    - **Phase A (bật cờ native + device management)**: **`4/4` PASS (`3,1` phút)** — gồm `auth-02` ×2, `auth-03`
      ×1 và `auth-04-device-sessions-stepup.spec.ts` ×1 (`Chrome · Windows` + `Firefox · Linux` + `Safari · macOS`,
      thu hồi đơn lẻ `204` làm phiên đích nhận `401`, thu hồi hàng loạt `revoked_count: 1`, step-up mật khẩu từ
      banner — gõ sai mật khẩu nhận `401 auth_invalid_current_password` vẫn giữ phiên, gõ đúng xoay cookie phiên —
      và đổi mật khẩu bị chặn `403 auth_recent_authentication_required` tự hoàn tất sau step-up bằng mã email qua
      `devinbox`, mutation CSRF tiếp theo `PATCH /me/profile` trả `200`, Axe `0` vi phạm serious/critical, cookie
      `HttpOnly`, không lộ secret/token vào Web Storage).
    - **Phase B (tắt toàn bộ cờ native, kiểm tra hồi quy OIDC)**: `e2e/p2-08-core-workflows.spec.ts` **PASS
      (`4,6` phút)**.
- **Giới hạn đã ghi nhận**: Spec E2E tiêm tín hiệu `403 auth_recent_authentication_required` / hết hạn cửa sổ một
  lần qua `page.route` vì phiên E2E mới tạo luôn trẻ hơn cửa sổ cố định `10` phút trên server (toàn bộ bước xác
  thực lại, `devinbox`, xoay cookie, chạy lại thao tác và thu hồi phiên đều chạy với Core API thật); giao diện
  chuyển chủ sở hữu lớp học chưa mở trên web nên chưa nối hộp thoại step-up; `AUTH_DEVICE_MANAGEMENT_ENABLED` tiếp
  tục mặc định `false` trên shared/staging/production.

### Checkpoint `AUTH-04A` Quản lý phiên/thiết bị, Step-up Re-authentication & Tổng quan bảo mật phía Server `DONE` — 2026-11-18

Nhóm Backend triển khai phần Server + OpenAPI Contract của `AUTH-04` trên schema `000044` (không thêm migration mới,
dùng các cột và enum `reauthenticated_at`, `device_label`, `reauth` đã dự phòng tại `000043`) theo `ADR-0039` và
đã qua Trưởng nhóm kỹ thuật rà soát bảo mật, gia cố ACL trên `tutorhub.sessions`, sửa 2 dòng seed fixture
trong test tích hợp và nghiệm thu đầy đủ:

- **Cờ cấu hình & Chuẩn hóa mã lỗi `recent-auth`**: Bổ sung capability `device_management_enabled` (optional,
  mặc định `false`) trên `GET /api/v1/auth/providers`, kiểm tra điều kiện tiên quyết `DATABASE_POOL_URL` +
  `SESSION_SECRET` khi bật `AUTH_DEVICE_MANAGEMENT_ENABLED` mà không ép kích hoạt OIDC discovery. Chuẩn hóa mọi
  nhánh trả `ErrRecentAuthenticationRequired` (`auth.go`, `classroom.go`, `membership_invitation.go` ×2,
  `native_auth.go`) về HTTP `403` kèm `code: "auth_recent_authentication_required"`, và gắn mã
  `auth_invalid_verification_code` cho lỗi OTP `401` để client không nhầm lỗi bằng chứng người dùng nhập với hết
  phiên.
- **Tổng quan bảo mật, Sổ phương thức đăng nhập & Step-up `10` phút**:
  - `GET /api/v1/me/security`: trả `{has_password, email_verified, mfa_enabled: false, reauth_methods, recent_auth_expires_at}`
    giới hạn theo principal (chỉ quảng bá `password`/`email_code` khi `AssuranceLevel <= 1` và sender khả dụng;
    tính hạn theo `GREATEST(auth_time, reauthenticated_at) + 10m`).
  - `GET /api/v1/me/login-methods`: liệt kê trạng thái mật khẩu và toàn bộ identity đang `active` mọi `kind`
    (`email`, `oidc`, `oauth2`, `phone`, `passkey`) của chính người dùng, không lộ hash/token.
  - `POST /api/v1/auth/reauth/email-code/start` & `POST /api/v1/auth/reauth`: gửi mã step-up tới email đã xác
    minh từ server (gắn `user_id`, `session_id`, `context_version`; giữ nguyên cooldown `60s` và trần `5` lần gửi
    kể cả khi xóa cookie `auth_tx`); xác minh mật khẩu Argon2id ngoài khóa DB (kiểm tra lại credential + lockout
    dưới khóa) hoặc consume nguyên tử mã `reauth`; cập nhật `reauthenticated_at`, thêm phương thức vào
    `auth_methods`, xoay session/CSRF token (`context_version + 1`), bảo toàn hạn persistent cho non-admin và áp
    trần `24` giờ cho `org_admin`.
- **Quản lý phiên/thiết bị & Thứ tự khóa thống nhất**: Tính `device_label` server-side từ allowlist thô họ trình
  duyệt + hệ điều hành (≤ `80` ký tự, không lưu User-Agent thô hay geo-IP) trên mọi đường tạo phiên (signup,
  password login, email-code login, OIDC callback). Cung cấp `GET /api/v1/me/sessions` (opaque `sessions.id`,
  ẩn phiên đã revoke/quá hạn kể cả trần admin `24` giờ, sắp xếp `last_seen_at DESC`),
  `POST /api/v1/me/sessions/{session_id}/revoke` (`204`, `user_revoked`; phiên hiện tại trả `400`
  `auth_cannot_revoke_current_session`; phiên khác user/đã revoke trả `404` chung) và
  `POST /api/v1/me/sessions/revoke-others` (`200 {revoked_count}`, `user_revoked_others`, không đòi step-up, có
  rate limit theo user + IP). Thống nhất thứ tự khóa `user -> sessions (ORDER BY id FOR UPDATE) -> identities -> credential`.
- **Gia cố Reviewer kỹ thuật, OpenAPI Client & Bằng chứng kiểm chứng**:
  - Reviewer kỹ thuật mở rộng `ProvisionAuthFoundationRuntimeACL` kiểm tra `relowner` cho `sessions`/`identities` và cấp
    quyền cột chính xác trên `tutorhub.sessions` (`SELECT`/`INSERT` các cột nền tảng auth, `UPDATE` chỉ trên
    `auth_methods, reauthenticated_at, persistent`, cấm `DELETE` và cấm `UPDATE` các cột bất biến), lọc
    `reauth_methods` khi `AssuranceLevel > 1`, và sửa 2 dòng seed SQL trong
    `postgres_security_sessions_integration_test.go`.
  - Xuất 7 typed helpers trong `@tutorhub/api-client` (`getMySecurity`, `listMyLoginMethods`,
    `startReauthEmailCode`, `reauthenticate` tự xóa cache CSRF khi thành công, `listMySessions`,
    `revokeMySession`, `revokeOtherSessions`; `83/83` tests PASS).
  - Toàn bộ `29/29` suite PostgreSQL integration (`0` SKIP, `0` FAIL) trên DB disposable trống tách biệt staging
    PASS (kết thúc sạch tại `44 false` rồi xóa DB tạm); toàn kho `pnpm verify` PASS (`86` security tests, `552`
    web unit tests, Go `core-api` PASS). Giới hạn chưa thực thi: giao diện hộp thoại step-up, thẻ phiên/thiết bị
    và Playwright E2E của `AUTH-04` thuộc `AUTH-04B`; chưa bật `AUTH_DEVICE_MANAGEMENT_ENABLED` trên
    shared/staging/production.

### Checkpoint `AUTH-03B` Giao diện Đăng nhập mã email, Khôi phục mật khẩu & Đặt/đổi mật khẩu (`AUTH-03` `DONE`) — 2026-11-18

Nhóm Frontend triển khai lát cắt Web UI + Playwright E2E của `AUTH-03`; Trưởng nhóm kỹ thuật rà soát, sửa thêm
và kiểm chứng trên Chromium thật kết nối Go Core API + PostgreSQL disposable:

- **Đăng nhập bằng mã email** (`SignInPage.tsx`, chỉ hiện khi `email_code_enabled=true`): lấy mã → OTP 6 số →
  xác thực, cooldown `60s`, nhắc hết hạn, tự mở giao dịch mới khi gửi lại trả `400`, bỏ mã cũ và phản hồi muộn khi
  đổi email, thông báo trung tính chống dò tài khoản, `mfa_required` không bao giờ được coi là đã đăng nhập; thành
  công đi qua `completeNativeSignIn()`. Ref "chủ giao dịch" ngăn luồng đăng nhập bằng mã và luồng khôi phục gửi lại
  nhầm mã của nhau (server chỉ gắn một cookie giao dịch).
- **Khôi phục mật khẩu** (`NativeRecoverPasswordForm`, chỉ khi `password_recovery_enabled === true`, thiếu cờ giữ
  placeholder OIDC): lỗi policy chỉ xóa ô mật khẩu mới; thành công gọi `resetAfterPasswordRecovery()` (xóa cache
  riêng tư, tải lại `/me` → chưa đăng nhập), đóng dialog, hiện banner yêu cầu đăng nhập lại — **không tự đăng nhập**.
- **Thẻ "Mật khẩu" trên `/app/settings`**: đủ trạng thái tải/lỗi/thử lại/không có quyền, đặt mật khẩu lần đầu hoặc
  đổi mật khẩu (kèm `updated_at`), khóa form khi `password_enabled=false`; xử lý riêng `403` cần xác thực lại,
  `auth_verified_email_required`, `auth_invalid_current_password`, `auth_password_unchanged`, `auth_password_policy`,
  `429`/`503` + `Retry-After`; xoay CSRF trước POST và đồng bộ lại sau khi thành công.
- **Reviewer kỹ thuật sửa thêm**:
  - `apps/web/src/app/queryClient.ts`: hook toàn cục coi mọi `401` của mutation là hết phiên (xóa cache, reset
    `/me`, form bị remount và mất thông báo lỗi). Nay bỏ qua `401` mang mã `auth_invalid_current_password` (chỉ từ
    chối mật khẩu người dùng gõ, phiên vẫn hợp lệ); thêm unit test. Lỗi này chỉ lộ ra khi chạy trình duyệt thật.
  - `e2e/auth-03-native-email-code-recovery.spec.ts`: tạo workspace qua UI trước bước đổi mật khẩu (tài khoản mới
    chưa có workspace bị điều hướng `/app` về trang onboarding).
  - `playwright.config.ts` `testIgnore` → `**/auth-0[23]-native-*.spec.ts` (+ assertion `scripts/e2e-local.test.mjs`)
    để `pnpm e2e` mặc định không thu thập spec native.
- **Bằng chứng**: `pnpm verify` PASS (web `552/552`, api-client `71/71`, security `86/86`, bundle `201` file,
  `e2e-local` script `11/11`). Playwright Chromium thật trên DB disposable (`44 false`, xóa DB sau khi chạy):
  `auth-02-native-signup-login.spec.ts` `2/2` + `auth-03-native-email-code-recovery.spec.ts` `1/1` PASS (đăng nhập bằng
  mã email, email lạ trông y hệt email đã đăng ký và không nhận thư, khôi phục không tự đăng nhập, notice
  `password_changed` không chứa mã, mật khẩu cũ bị từ chối, đổi mật khẩu trong settings giữ phiên và mutation CSRF
  tiếp theo vẫn chạy, Axe `0` vi phạm serious/critical, không có mật khẩu/OTP trong Web Storage, cookie `HttpOnly`).
  Hồi quy OIDC `e2e/p2-08-core-workflows.spec.ts` PASS khi tắt cờ native (`4,7` phút do độ trễ Neon US-East; timeout
  mặc định `240s` không đủ cho DB từ xa, CI dùng PostgreSQL loopback).
- **Giới hạn**: nút "Đăng nhập lại" cho tài khoản chỉ có native hiện chỉ đăng xuất (step-up `/auth/reauth` thuộc
  `AUTH-04`); người dùng chưa có workspace chưa vào được `/app/settings` để đổi mật khẩu; chưa bật cờ native trên
  shared/staging.

### Checkpoint `AUTH-03A` Đăng nhập OTP Email, Khôi phục mật khẩu & Đặt/đổi mật khẩu phía Server `DONE` — 2026-11-17

Nhóm Backend triển khai phần Server + OpenAPI Contract của `AUTH-03` trên schema `000044` theo `ADR-0039` và đã qua
Trưởng nhóm kỹ thuật rà soát bảo mật, chuẩn hóa `QueryTimeout` cho `NativeAuthService`, sửa truy vấn
`pg_backend_pid()` cho kiểm thử khóa trên Neon proxy và nghiệm thu đầy đủ:

- **Đăng nhập mã OTP email & Gửi lại mã tổng quát**: Cung cấp `POST /api/v1/auth/email-code/start` và
  `POST /api/v1/auth/email-code/verify` (khi `AUTH_METHOD_EMAIL_CODE_ENABLED=true`) cho tài khoản mật khẩu và
  OIDC đang `active`, tự ghi nhận `users.email_verified_at` và identity `urn:tutorhub:email` (`subject=user_id`,
  không tự gộp tài khoản theo email, không tạo mật khẩu ngoài ý muốn, áp trần `24` giờ cho `org_admin`). Mở rộng
  `POST /api/v1/auth/challenges/resend` xử lý cả `signup_email`, `login` (`login_code`) và `recovery`
  (`password_recovery`) theo đúng cờ tính năng từ transaction gắn cookie.
- **Khôi phục mật khẩu nguyên tử & Chống dò qua Password Policy**: Cung cấp
  `POST /api/v1/auth/password/recovery/start` và `POST /api/v1/auth/password/recovery/complete` (đòi cả
  `AUTH_METHOD_PASSWORD_ENABLED` và `AUTH_METHOD_EMAIL_CODE_ENABLED`; `GET /api/v1/auth/providers` bổ sung
  `password_recovery_enabled`). Snapshot chỉ đọc kiểm tra bằng chứng OTP trước khi đưa `display_name` vào
  password policy (chặn dùng lỗi policy để dò tên người dùng, đồng thời không làm mất lượt OTP khi gõ mật khẩu
  yếu), băm Argon2id ngoài khóa DB rồi verify lại trong `pgx.Tx` nguyên tử: upsert mật khẩu `active`, reset
  lockout/`compromised_at`, thu hồi **toàn bộ** phiên hiện có (`revoked_reason='password_reset'`), xóa cookie
  phiên/CSRF/transaction mà **không tự động đăng nhập**, và đẩy thông báo bảo mật `password_changed` (không chứa
  OTP/mật khẩu) sau commit qua dispatcher có quota.
- **Đặt/đổi mật khẩu đã xác thực (`GET/POST /api/v1/me/password`) & Thứ tự khóa chống Deadlock**: Cho phép tài
  khoản OIDC có email đã xác minh đặt mật khẩu lần đầu hoặc tài khoản đã có mật khẩu đổi mật khẩu mới; bắt buộc
  xác thực gần đây `10` phút trên cả principal lẫn dòng `sessions` đã khóa, kiểm tra `current_password` kèm
  lockout có trần, từ chối mật khẩu trùng sau chuẩn hóa NFKC, thu hồi mọi phiên khác
  (`revoked_reason='password_changed'`), giữ và xoay phiên/CSRF hiện tại (`context_version + 1`, bảo toàn hạn
  persistent cho non-admin và áp trần `24` giờ cho `org_admin`). Mở rộng `ProvisionAuthFoundationRuntimeACL` thêm
  `UPDATE(status, compromised_at)` trên `user_password_credentials` (vẫn cấm `DELETE` và `UPDATE(user_id, created_at)`);
  thống nhất thứ tự khóa `user -> sessions (ORDER BY id) -> identity` tương thích OIDC, hồ sơ, tổ chức và lời mời.
- **OpenAPI, `@tutorhub/api-client` & Bằng chứng kiểm chứng Reviewer kỹ thuật**: Bổ sung 6 typed helpers
  (`startEmailCodeLogin`, `verifyEmailCodeLogin`, `startPasswordRecovery`, `completePasswordRecovery`,
  `getMyPasswordStatus`, `updateMyPassword`). Toàn bộ `21/21` suite PostgreSQL integration (`0` SKIP, `0` FAIL)
  trên DB disposable trống tách biệt hoàn toàn với staging PASS (kết thúc sạch tại `44 false` rồi xóa DB tạm);
  toàn kho `pnpm verify` PASS (`86` security tests, `71` `@tutorhub/api-client` tests). Giới hạn chưa thực thi:
  phần giao diện Web & Playwright E2E của `AUTH-03` sẽ kiểm chứng ở `AUTH-03B`; thông báo `password_changed` hiện
  đi qua hàng đợi bộ nhớ best-effort có quota (chưa phải hàng đợi bền vững); chưa bật cờ mới trên shared/staging.

### Checkpoint `AUTH-02B` Giao diện Đăng ký Email + OTP & Đăng nhập mật khẩu trên `/sign-in` (`AUTH-02` `DONE`) — 2026-11-17

Nhóm Frontend triển khai lát cắt Web UI + Playwright E2E của `AUTH-02` và đã qua Trưởng nhóm kỹ thuật kiểm
chứng trực tiếp trên trình duyệt Chromium thật kết nối Go Core API + PostgreSQL disposable:

- **Nạp năng lực xác thực & Bảo toàn hồi quy OIDC**: `apps/web/src/pages/SignInPage.tsx` nạp `getAuthProviders`
  ngay khi vào trang (giữ nguyên bố cục hai cột và `SignInSlider` khi đang tải, có trạng thái lỗi kèm `Thử lại`).
  Khi `password_enabled=false` và `oidc_default_enabled=true` (mặc định repo), nút `Đăng nhập`, `Google`,
  `Facebook` tiếp tục điều hướng sang luồng BFF OIDC như cũ; khi bật `password_enabled=true` /
  `signup_enabled=true`, form kích hoạt đăng nhập mật khẩu và đăng ký OTP nội tại.
- **Luồng Đăng ký OTP, Điều khoản & Đăng nhập mật khẩu**:
  - `SignUpForm`: `startEmailSignup` → đếm ngược cooldown `60s` & theo dõi hạn `10` phút → `resendAuthChallenge`
    (tự mở lại transaction mới nếu hết hạn `400`, hủy kết quả muộn nếu người dùng đổi email giữa chừng) →
    `completeEmailSignup` kèm `legal_terms_version`. Thông báo sau khi lấy mã luôn trung tính chống dò tài khoản;
    xử lý riêng `auth_terms_version_changed` (tải lại providers, bỏ tích và mời xem điều khoản mới),
    `auth_password_policy` (chỉ xóa ô mật khẩu), và `429`/`503` có đếm ngược `Retry-After`.
  - `LoginForm`: `loginWithPassword` kèm `keep_signed_in` (cập nhật hint tối đa `30` ngày cho non-admin, `24`
    giờ cho `org_admin`), `Remember Me` chỉ lưu email sau khi đăng nhập thành công, thông báo `401` đồng nhất và
    xử lý nhánh dự phòng `mfa_required`. Nâng màu nút chính và nút chuyển form sang `#047857` (`5.48:1`) đạt
    chuẩn tương phản WCAG AA trên Axe.
  - `apps/web/src/app/session.tsx`: bổ sung `completeNativeSignIn()` thực hiện tuần tự
    `clearPrivateSessionCache` → `rotateCSRFToken` → `refresh()` (`/api/v1/me`) trước khi điều hướng tới
    `returnTo` nội bộ đã lọc chống open-redirect (có nút `Thử lại` riêng nếu bước `/me` lỗi mạng).
- **Kiểm chứng Reviewer kỹ thuật**:
  - Toàn kho `pnpm verify` PASS (`522/522` web unit tests, riêng `SignInPage.test.tsx` `55` tests song ngữ
    `vi`/`en` và `session.test.tsx` `10` tests; bundle security `201` file; `security:actions` PASS sau khi bổ
    sung `pnpm e2e:auth` vào `.github/workflows/ci.yml`).
  - Playwright Chromium thật trên PostgreSQL disposable (`44 false`):
    `e2e/auth-02-native-signup-login.spec.ts` **PASS `2/2` (`26,7s`)** — đăng ký tài khoản mới qua OTP
    `devinbox` → vào `/app/home` → kiểm tra cookie `HttpOnly`, không lộ mật khẩu/OTP vào Web Storage, Axe `0`
    vi phạm `serious`/`critical` → đăng xuất → bấm lấy mã lại cho email đã đăng ký xác nhận UI y hệt nhưng
    `devinbox` chỉ nhận `notice_kind="account_exists"` không chứa mã → đăng nhập lại bằng mật khẩu thành công
    và kiểm tra ca sai mật khẩu trả lỗi chung. Đồng thời xác nhận luồng OIDC login/workspace/invitation của
    `e2e/p2-08-core-workflows.spec.ts` hoạt động đúng khi tắt cờ mật khẩu.

### Checkpoint `AUTH-02A` Đăng ký Email + OTP + Argon2id & Đăng nhập mật khẩu phía Server `DONE` — 2026-11-17

Nhóm Backend triển khai phần Server + OpenAPI Contract của `AUTH-02` theo `ADR-0039` và đã qua Trưởng nhóm kỹ thuật
rà soát bảo mật, tinh chỉnh transaction cleanup trong integration test lời mời và nghiệm thu đầy đủ:

- **Schema & Exact Runtime ACL (`000044_password_credentials`)**: Thêm `tutorhub.users.email_verified_at` (backfill
  từ thời điểm sớm nhất của identity `active` đã xác minh khớp email), tạo `tutorhub.user_password_credentials`
  (CHECK định dạng PHC `$argon2id$v=19$%`) và `tutorhub.user_legal_acceptances` (`user_agreement`,
  `privacy_policy`), kèm rollback preflight chặn hạ cấp khi đã có dữ liệu xác thực/pháp lý. Mở rộng
  `ProvisionAuthFoundationRuntimeACL` đảm bảo `user_legal_acceptances` append-only (không `UPDATE`/`DELETE`),
  `user_password_credentials` chỉ `UPDATE` đúng 6 cột trạng thái (không `DELETE`), và giữ nguyên ACL `users`
  hiện có kèm quyền đọc/ghi `email_verified_at`.
- **Argon2id, Semaphore, Blocklist & HIBP**: Chuẩn hóa Unicode NFKC (`8..128` rune, ≤ `512` byte), băm Argon2id
  (`m=19456 KiB, t=2, p=1`), parse PHC an toàn trước khi cấp phát RAM, rehash-on-login, semaphore toàn cục
  `PASSWORD_HASH_MAX_CONCURRENCY` (mặc định `2`, chờ tối đa `2s` trả `503` + `Retry-After`), danh sách cấm
  offline + kiểm tra lộ mật khẩu HIBP range API k-anonymity có `Add-Padding: true` (mặc định `offline`, fail-open
  có bộ đếm và log sạch PII).
- **Tách khởi động Native-Only, Atomic Signup & Session Persistence**: Cho phép khởi động chế độ xác thực nội tại
  với `SESSION_SECRET` + `DATABASE_POOL_URL` mà không bắt buộc cấu hình/discovery OIDC khi tắt OIDC mặc định, đồng
  thời bảo toàn 100% hồi quy OIDC. `POST /api/v1/auth/signup/email/complete` thực thi trong **một `pgx.Tx` nguyên
  tử duy nhất** (verify OTP + consume `auth_transactions` + ghi `users`, `identities` `urn:tutorhub:email`,
  `user_password_credentials`, 2 dòng `user_legal_acceptances` và `sessions`). Phiên `persistent=true` giữ `30`
  ngày cho học sinh/giáo viên qua cả các bước xoay phiên/chuyển tổ chức, và tự động khóa trần `24` giờ ngay cả
  khi người dùng được nâng quyền hoặc tạo tổ chức thành `org_admin` sau khi đăng nhập.
- **OpenAPI, Rate Limit & Anti-Enumeration**: Cung cấp `POST /api/v1/auth/signup/email/start`,
  `POST /api/v1/auth/challenges/resend`, `POST /api/v1/auth/signup/email/complete`,
  `POST /api/v1/auth/password/login`, mở rộng `GET /api/v1/auth/providers` thêm `legal_terms_version` và xuất
  typed helpers trong `@tutorhub/api-client`. Nối đầy đủ rate limit IP/đích, phản hồi `202` đồng nhất kèm thông
  báo `account_exists` không chứa mã OTP và `DummyVerify` chống dò tài khoản.
- **Bằng chứng & Giới hạn kiểm chứng**: Toàn bộ `14/14` suite PostgreSQL integration (`0` SKIP) trên DB disposable
  trống mới tạo PASS (`43 -> 44 -> 43 -> 44`, kết thúc sạch tại `44 false` rồi xóa DB tạm), toàn kho `pnpm verify`
  PASS, benchmark Argon2id local PASS. Giới hạn chưa thực thi: chưa benchmark Argon2id trực tiếp trên container
  Render `512 MB`, chưa gọi mạng thật tới HIBP (đã kiểm chứng qua mock HTTP server), chưa chạy migration `000044`
  lên shared/staging và hai cờ `AUTH_SIGNUP_ENABLED` / `AUTH_METHOD_PASSWORD_ENABLED` tiếp tục mặc định `false`.

### Checkpoint `AUTH-01` Nền tảng xác thực đa phương thức `DONE` — 2026-11-17

Nhóm Backend triển khai theo `ADR-0039` và đã qua Trưởng nhóm kỹ thuật rà soát diff, sửa tinh chỉnh test kiểu thời gian
PostgreSQL và nghiệm thu đầy đủ:

- **Schema & Exact Runtime ACL (`000043_auth_foundation`)**: Mở rộng `tutorhub.identities` (`kind`,
  `provider_slug`, `provider_org_id`, `provider_stable_id`, backfill `oidc`, lọc `GET /api/v1/me/identities`
  chỉ trả `oidc`/`oauth2`) và `tutorhub.sessions` (`auth_methods`, `assurance_level`, `reauthenticated_at`,
  `device_label`, `persistent`, đọc `GREATEST(auth_time, COALESCE(reauthenticated_at, auth_time))` không làm
  đổi JSON `/api/v1/me`). Tạo `tutorhub.auth_transactions`, `tutorhub.auth_challenges`,
  `tutorhub.auth_challenge_deliveries` kèm CHECK độ dài hash 32 byte, giới hạn TTL 15p/10p/5p và down
  preflight chặn rollback khi có dữ liệu xác thực cần bảo toàn. Bổ sung `ProvisionAuthFoundationRuntimeACL`
  chỉ chạy bằng kết nối owner riêng, cấp `SELECT, INSERT` và `UPDATE` đúng cột trạng thái, cấm `DELETE` và
  chặn lách quyền qua `NOINHERIT` role membership.
- **Transaction, OTP Challenge & Ephemeral Delivery**: Cookie `__Host-tutorhub_auth_tx` (`SameSite=Strict`,
  `HttpOnly`, chỉ lưu HMAC `auth-tx-binding`); OTP 6 chữ số `crypto/rand` lưu HMAC `auth-otp-v1`, cooldown
  60s, tối đa 5 lần gửi/transaction và 5 lần thử/challenge, khóa hàng cha–con chống race verify đồng thời,
  challenge mồi đi cùng đường ghi DB; hàng đợi gửi bất đồng bộ sau commit kèm biên nhận đã redact, hộp thư
  `devinbox` + SMTP loopback cho `development`/`test` và chốt ngân sách `scripts/check-auth-delivery-guard.mjs`.
- **Pre-Auth Guard, Rate Limit & Contract**: Bảo vệ `Origin`, `Sec-Fetch-Site`, `Content-Type: application/json`
  strict decoder; mở rộng `tutorhub.rate_limit_windows` phân tách miền `tutorhub.auth-rate-limit.bucket.v1`;
  cung cấp `GET /api/v1/auth/providers`, `POST /api/v1/auth/identifier/discover` (OpenAPI + `@tutorhub/api-client`)
  và `GET /api/v1/dev/auth-inbox` khóa chặt theo direct TCP peer loopback (`directPeerContextKey`). Toàn bộ
  cờ `AUTH_*` mới mặc định `false`; OIDC mặc định vẫn `true`.
- **Bằng chứng nghiệm thu Reviewer kỹ thuật**: Toàn bộ 4 suite PostgreSQL disposable (`TestAuthFoundation*`) cùng
  toàn bộ integration suite của `identity` (OIDC session, profile/identity linking, membership invitation)
  PASS trên database trống mới tạo tách biệt hoàn toàn với staging (`0 -> 43 -> 42 -> 43`, kết thúc `43 false`
  rồi dọn sạch DB tạm); toàn kho `pnpm verify` PASS, `0` dependency mới, `0` secret rò rỉ. Shared staging
  chưa chạy migration `000043`.

### Checkpoint `ADR-0039` Chốt kiến trúc & chính sách xác thực đa phương thức `DONE` — 2026-11-16

Chủ dự án đã chốt toàn bộ chính sách xác thực cốt lõi; Trưởng nhóm kỹ thuật ban hành
[ADR-0039](adr/0039-native-multi-method-authentication-and-federation.md) (`Accepted`) và đồng bộ
`docs/SECURITY_BASELINE.md`, `docs/adr/0005-oidc-bff-session.md`,
`docs/adr/0008-zitadel-oidc-provider.md`, `docs/AUTH_MULTI_METHOD_RESEARCH_AND_PLAN.md`, `README.md`:

- **Kiến trúc**: Chốt **Hướng 1** — triển khai xác thực nội tại và OAuth2/OIDC federation trực tiếp
  (`google`, `facebook`, `microsoft`, `oidc`) ngay trong `services/core-api/internal/modules/identity`,
  giữ nguyên BFF cookie `__Host-tutorhub_session` / `__Host-tutorhub_csrf`, `GET /api/v1/me` và fake
  issuer `e2e-oidc`; cấp ngoại lệ có kiểm soát với `ADR-0018` cho phép gửi mã OTP ngắn hạn trực tiếp sau
  commit DB mà không ghi mã bí mật vào durable outbox.
- **Thứ tự triển khai đã khóa**: `AUTH-01..03` (Email + Mật khẩu + OTP + Khôi phục) → `AUTH-04` (Quản lý
  thiết bị/phiên & Step-up 10 phút) → `AUTH-05..06` (Google & Facebook + Meta deletion/deauthorize
  callbacks) → `AUTH-07..11` (Microsoft, Passkey/WebAuthn, TOTP 2FA, Số điện thoại Zalo ZNS → SMS).
- **Chính sách mật khẩu, phiên & SĐT**: `PASSWORD_MIN_LENGTH=8` (khớp UI `/sign-in`) + chặn mật khẩu lộ
  qua HIBP + Argon2id có semaphore giới hạn đồng thời; tích _"Duy trì đăng nhập"_ giữ phiên `30 ngày` cho
  học sinh/giáo viên (`org_admin` giữ tối đa `24 giờ`); mọi tài khoản giai đoạn đầu giữ Email chuẩn
  (`users.email NOT NULL`), SĐT là phương thức đăng nhập/xác thực bổ sung ưu tiên Zalo ZNS trước SMS.

### Checkpoint `AUTH-V2-00` Nghiên cứu & Kế hoạch tổng thể xác thực đa phương thức `DONE` — 2026-11-16

Nhóm Frontend hoàn thành nghiên cứu chuyên sâu và lập kế hoạch triển khai tại
`docs/AUTH_MULTI_METHOD_RESEARCH_AND_PLAN.md` (1.526 dòng, 10 sơ đồ Mermaid), đã qua Trưởng nhóm kỹ thuật thẩm định kiến trúc và bảo mật:

- **Kiến trúc đề xuất (Hướng 1 — điểm trọng số `4.15` so với SaaS `3.40`, ZITADEL Session API `3.30`,
  Self-host OSS `3.25`)**: Mở rộng trực tiếp module `services/core-api/internal/modules/identity` trong
  Go modular monolith kết hợp OAuth2/OIDC federation trực tiếp tới Google, Facebook, Microsoft (và Apple
  tùy chọn); giữ nguyên BFF cookie `__Host-tutorhub_session` / `__Host-tutorhub_csrf`, `GET /api/v1/me`
  và fake issuer `e2e-oidc` (ZITADEL trở thành provider `oidc` tùy chọn). Giữ trọn giao diện `/sign-in`,
  không chạm trần 100 DAU của ZITADEL Free và không phát sinh container phụ trên Render.
- **Thiết kế bảo mật trọng tâm**:
  - Mở rộng `tutorhub.identities` làm sổ đăng ký phương thức đăng nhập (`oidc`, `oauth2`, `email`,
    `phone`, `passkey`) kèm `urn:tutorhub:email` để tương thích liền mạch với luồng chấp nhận lời mời
    vào tổ chức/lớp học hiện có.
  - **Cấm tự động gộp tài khoản (auto-merge) theo email/SĐT**: khi trùng định danh sẽ tạo `link_intent`
    trong `tutorhub.auth_transactions` (`__Host-tutorhub_auth_tx`), bắt buộc xác thực vào tài khoản hiện
    có ở đúng mức bảo đảm (`AAL1`/`AAL2`) rồi xác nhận liên kết — chặn cả 5 lớp tấn công Pre-Account
    Takeover (USENIX Security 2022).
  - **Mật khẩu & OTP**: Argon2id (`m=19 MiB, t=2, p=1`) có semaphore giới hạn đồng thời chống tràn RAM
    `512 MB` trên Render + kiểm tra lộ mật khẩu qua HIBP k-anonymity; mã OTP 6 số CSPRNG chỉ lưu HMAC
    trong PostgreSQL, phản hồi `202` đồng nhất chống dò tài khoản, gửi qua ephemeral post-commit
    dispatcher (`devinbox` loopback cho local/E2E, Mailpit/SES/Zalo ZNS/SMS có khóa ngân sách).
  - **Facebook & Số điện thoại**: Facebook dùng OIDC Code + PKCE, coi email từ Facebook là chưa xác minh
    (xác thực OTP 1 lần), bổ sung 2 callback bắt buộc của Meta (`data-deletion`, `deauthorize`); số điện
    thoại chuẩn hóa E.164 (`nyaruka/phonenumbers`), ưu tiên Zalo ZNS trước SMS Brandname cho `+84`, chống
    SMS pumping đa tầng và tách quyền "nhận lại số" khỏi "khôi phục tài khoản" để chống chiếm đoạt SIM
    tái chế.
  - **Passkeys, 2FA & Quản trị phiên**: WebAuthn Conditional UI autofill ngay trên ô nhập định danh,
    TOTP + mã khôi phục, step-up thật 10 phút (`GREATEST(auth_time, reauthenticated_at)`), trang quản lý
    thiết bị đang đăng nhập và School SSO xác minh domain qua DNS.
- **Lộ trình thực thi**: Phân rã thành 13 gói công việc độc lập `AUTH-01` → `AUTH-13` (migrations
  `000043` → `000051`), tách rõ ranh giới Contract/Web/E2E (Nhóm Frontend) và Go Core/SQL/ACL (Backend),
  toàn bộ nằm sau cờ `AUTH_*` mặc định `false`. Chưa thay đổi runtime, schema database hay cấu hình.

### Checkpoint `UI-AUTH-03` Slider trượt ngang liền mạch & Progress Pill trên `/sign-in` `DONE` — 2026-11-16

Nhóm Frontend triển khai theo prompt điều phối của Trưởng nhóm kỹ thuật và đã qua nghiệm thu Reviewer kỹ thuật đầy đủ:

- Tách riêng `apps/web/src/pages/SignInSlider.tsx`, dựng track ngang `[clone cuối, 1, 2, 3, clone đầu]`
  di chuyển bằng `translate3d` (`560ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) và tự nhảy lặng lẽ về slide thật
  qua `onTransitionEnd` + fallback `600ms` (không bị tua ngược khi quay vòng `3 -> 1` hoặc `1 -> 3`; hai slide
  clone giữ `aria-hidden="true"` để screen reader chỉ đọc đúng `1/3..3/3`).
- Bật tự động chuyển cảnh ngay khi tải trang (`rotationEnabled = true` kể cả khi OS Windows bật
  `prefers-reduced-motion: reduce` do tắt hiệu ứng cửa sổ), đồng thời tuân thủ WCAG 2.2.2 bằng nút `⏸`/`▷`,
  tự dừng khi hover, focus bàn phím, đang kéo vuốt hoặc tab trình duyệt ẩn (`visibilitychange`), và bảo toàn
  thời gian còn lại để khớp đồng bộ với thanh tiến trình CSS.
- Nâng cấp cụm chỉ báo thành **Progress Pill** (`30×8px`, thanh `#10B981` chạy đầy trong `4000ms`), hỗ trợ
  kéo/vuốt (`pointer` swipe ngưỡng `40px`, `touch-action: pan-y`) và phím `ArrowLeft`/`ArrowRight`.
- Kiểm chứng Reviewer kỹ thuật: toàn kho `pnpm verify` PASS (`489/489` web unit tests trong `75` file, `24/24` test
  tại `SignInPage.test.tsx`, bundle security `201` file, toàn bộ Go `test`/`vet`) và kiểm thử trực tiếp trên
  Chrome cấu hình Windows hiện tại xác nhận tự trượt đủ chu kỳ `1 -> 2 -> 3 -> 1`, mobile `375×812` không tràn
  ngang, `0` lỗi console.

### Checkpoint `UI-AUTH-02` Hộp thoại Thỏa thuận người dùng & Chính sách quyền riêng tư `DONE` — 2026-11-16

Nhóm Frontend triển khai theo prompt điều phối của Trưởng nhóm kỹ thuật và đã qua nghiệm thu Reviewer kỹ thuật đầy đủ:

- Bổ sung `apps/web/src/pages/signInLegalContent.ts` với nội dung song ngữ `vi`/`en` gồm hộp **Tóm tắt
  điểm chính** và **7 điều khoản** cho từng văn bản (_Thỏa thuận người dùng_ và _Chính sách quyền riêng tư_),
  đối chiếu chuẩn xác với kiến trúc bảo mật/phân quyền TutorHub V2.
- Xây dựng `apps/web/src/pages/SignInLegalDialog.tsx` tái sử dụng `Dialog` & `Tabs` từ `@tutorhub/ui`:
  header cố định kèm pill phiên bản, chuyển đổi mượt giữa 2 tab trong một vùng cuộn chung (tự reset
  `scrollTop = 0` khi đổi tab), footer cố định có nút `Đóng` và nút `Tôi đồng ý & Tiếp tục` (màu `#047857`
  đạt tương phản WCAG AA 5.48:1, tự tích checkbox và xóa lỗi thiếu tick).
- Cập nhật `apps/web/src/pages/SignInPage.tsx` & `SignInPage.css`: tách hai nút mở hộp thoại ra khỏi
  `<label>` để không bấm nhầm checkbox, bảo toàn dữ liệu đang nhập trong form đăng ký và trả focus chính xác
  khi đóng dialog; bổ sung 6 test case mới (3 `en`, 3 `vi`) vào `apps/web/src/pages/SignInPage.test.tsx`.
- Kiểm chứng Reviewer kỹ thuật: toàn kho `pnpm verify` PASS (`482/482` web unit tests, bundle security `201` file,
  toàn bộ Go `test`/`vet`) và kiểm thử trình duyệt trực tiếp tại `http://localhost:5173/sign-in` xác nhận hiển
  thị, cuộn, đổi tab và focus hoạt động sạch.

### Checkpoint `UI-AUTH-01` Giao diện đăng nhập Web theo thiết kế V1 `DONE` — 2026-11-16

Nhóm Frontend triển khai theo prompt điều phối của Trưởng nhóm kỹ thuật và đã qua nghiệm thu Reviewer kỹ thuật đầy đủ:

- Sao chép nguyên vẹn tài nguyên gốc từ V1 (`logomoi.png`, `slide_login/login1..3.png`, `facebook.svg`,
  `google.svg`) vào `apps/web/public/images/auth/` và gắn favicon tại `apps/web/index.html`.
- Dựng mới `apps/web/src/pages/SignInPage.tsx` + `SignInPage.css` (lazy-load tại `apps/web/src/app/routes.tsx`),
  tái hiện bố cục hai cột `65% / 35%`, slider 3 ảnh tự chuyển `4000ms` kèm điều khiển tạm dừng/chuyển ảnh
  đạt WCAG 2.2.2, chế độ chuyển đổi `Sign Up` và hộp thoại `Forgot Password` dùng `Dialog` của `@tutorhub/ui`
  (focus trap, `Escape`, trả focus), hỗ trợ song ngữ `vi`/`en`.
- Nút `Log In`, `Facebook` và `Google` kết nối trực tiếp vào BFF OIDC (`useSession().signIn(returnTo)`);
  `Remember Me` chỉ lưu email gợi ý (`tutorhub.remembered_email`), không lưu mật khẩu hay token.
- Kiểm chứng Reviewer kỹ thuật: `pnpm verify` toàn kho PASS (`476/476` web unit test, client bundle security `201`
  file, toàn bộ Go test/vet), ngân sách bundle `pnpm test:collaboration:p514` PASS (`entryRawBytes=491331`),
  và kiểm thử trình duyệt thực tế tại `http://localhost:5173/sign-in` xác nhận hiển thị ảnh, chuyển slide,
  Sign Up, Forgot Password cùng luồng đăng nhập OIDC đầu–cuối vào `/app/home` đều PASS.
- Hạng mục có thể tinh chỉnh ở bước sau nếu chủ dự án cần: nén bộ ảnh `slide_login` sang WebP/AVIF để giảm
  dung lượng tải mạng yếu, gom chuỗi bản địa hóa vào `apps/web/src/app/i18n.tsx`, và thêm nút chuyển nhanh
  `VI / EN` ngay trên màn hình `/sign-in`.

### Cập nhật quản trị điều phối `DONE` — 2026-11-16

Chủ dự án chuyển giao vai trò quản lý dự án và chốt chặn chất lượng (PM / Architect / Reviewer kỹ thuật) cho
**Trưởng nhóm kỹ thuật**, phối hợp cùng **Nhóm Backend** và **Nhóm Frontend** làm worker thực thi theo
(bổ sung cho
[ADR-0012](adr/0012-single-maintainer-direct-main-governance.md)). Trưởng nhóm kỹ thuật chịu trách nhiệm lập kế
hoạch, xuất Đặc tả nhiệm vụ kỹ thuật theo phạm vi file đóng (phạm vi module) để chủ dự án dán vào Nhóm Backend
hoặc Nhóm Frontend, sau đó trực tiếp review `git diff`/bảo mật, chạy `pnpm verify`, cập nhật
`docs/PROJECT_STATE.md` và thực hiện `git commit` / `git push origin main`. Đã bổ sung `docs/DEVELOPMENT.md` tại
gốc repository và đồng bộ `README.md`, `docs/DEVELOPMENT.md`, `README.md`. Không thay đổi runtime,
schema database hoặc cấu hình triển khai.

### Closure P5-COLLAB-20 `DONE` — 2026-09-18

Owner đã authorize completion retry duy nhất cho exact candidate
`e6cf0277258e944947fabec129b73937a4f14137` trên inherited disposable target và existing exact-two
tenant manifest. Packet v2 mới được materialize ở trạng thái `authorized-pending-live-validation`.
Direct deploy command trả generic failure sau provider handoff; fail-closed `adopt-live` sau đó chỉ
PASS khi cả hai Render disposable service cùng khớp exact candidate, áp initial `off` và giữ đúng
target đã phê duyệt. `provision-base` tái tạo đúng hai synthetic tenant ở ledger `42 false`; exact-two
provider preflight và negative cross-tenant isolation đều PASS.

Provider-observed hold chạy đủ 3.600 giây với `12.000` operation tổng (`6.000` mỗi document), `120`
metric sample, `12` semantic check và `50` reconnect event. P95
join/reconnect/convergence/ack/artifact là `3072/1632/575/446/1502 ms`; đúng 20 artifact
create/read-back và 20 restore/reuse sample. Cả tám drill reconnect/Control/Neon/B2/credential/
force-off/export-restore/revoke cùng soak cleanup đều PASS, không phát sinh chi phí.

Same-process finalizer materialize đủ sáu review PASS sau `18.001s` kể từ report end, nằm trong
freshness `300s`; completed packet chuyển sang `authorized`. Mandatory rollback PASS
`read_only -> off`. Final cleanup PASS: ledger `42 false`, whiteboard `off`, runtime not ready,
synthetic tenant/document/edit connection đều `0`, `identifiersLogged=false`. Không production,
shared staging, migration rollback, paid capacity hoặc log UUID/secret. P5-COLLAB-20 chuyển
`VERIFY -> DONE` và Phase 5 collaboration đóng. Supported profile vẫn là `FREE_PRIVATE_ALPHA` một
instance, không HA/autoscaling; whiteboard cuối cùng force-off. Bất kỳ enablement/ramp sau này cần
authorization mới và không được suy diễn từ closure này.

### Checkpoint P5-COLLAB-20 `VERIFY` — 2026-09-18

Exact candidate `4412bbdad87e425b5cdba00a05abcd8cf6b30008` đã được bind với inherited
disposable target và exact-two private manifest theo authorization hai giai đoạn. Exact Control/
Runtime candidate, initial `off`, evaluator mode, negative cross-tenant preflight và provider
readiness đều PASS; production/shared staging không bị chạm và không phát sinh paid capacity.

Hai provider-observed hold đều chạy đủ 3.600 giây cùng full reconnect/Control/Neon/B2/credential/
force-off/export/restore/revoke drill matrix. Lượt 1 có P95 join/reconnect/convergence/ack/artifact
`1229/1474/664/441/2926 ms`; lượt retry cuối là `1349/1793/587/444/6480 ms`. Cả hai chỉ FAIL
`artifactP95Ms <= 2500`; evaluator lượt cuối có đúng một error category và soak cleanup xác nhận
zero database/runtime/B2 residue. Ngưỡng không bị nới và six-review completion packet không được tạo.

Rollback cuối PASS theo `read_only -> off`; runtime not ready, document/edit connection `0/0`.
Cleanup cuối PASS với ledger `42 false`, whiteboard `off`, synthetic tenant/document `0/0`.
P5-COLLAB-20 giữ `VERIFY`; retry authorization hiện tại đã hết. Chẩn đoán local và measurement
correction đã hoàn tất; cần exact candidate cùng authorization mới trước live completion attempt khác.

Local diagnosis xác nhận harness cũ chỉ thu 4 artifact sample, vì vậy nearest-rank P95 luôn là
giá trị lớn nhất; mỗi sample còn bao trùm immutable existence check, upload và verified read-back.
Forward-only P5-COLLAB-20 contract v2 nay yêu cầu đúng 20 artifact sample và 20 restore/reuse sample,
giữ nguyên ngưỡng artifact P95 `2500 ms`. Restore RTO nay dùng riêng restore/reuse latency; finalizer
fail closed nếu thiếu sample. Mặc định lịch sử P5-COLLAB-19 vẫn là 4 sample và không bị viết lại.

Không có provider call trong checkpoint sửa này. Aggregate `pnpm test:collaboration:p520` đạt
`57/57`; P5-COLLAB-19 local regression, runtime `152 passed / 2 skipped`, lint, typecheck và build
đều PASS. Kết quả live vẫn cần một exact candidate mới và authorization mới. Review:
[P5_COLLAB_20_RAMP_EXIT_REVIEW.md](P5_COLLAB_20_RAMP_EXIT_REVIEW.md).

### Checkpoint P5-COLLAB-20 live v2 `VERIFY` — 2026-09-18

Owner đã authorize exact candidate `15cbef5f410833cf6299747bcdac3eaad6df0a64`. Packet
`p5-collab-20-ramp-exit-v2` được bind với inherited disposable fingerprint và existing exact-two
manifest. Exact candidate được deploy/adopt trên đúng hai Render disposable service; adapter áp
`off` trước evaluator mode. Preflight đầu fail closed vì base fixture đã bị cleanup ở lượt trước;
runner rollback an toàn, `provision-base` tái tạo đúng 2 synthetic tenant ở ledger `42 false`, sau đó
exact-two cross-tenant/provider preflight PASS với 2 document, 10 connection và 500 shape/document.

Provider hold chạy đủ 3.600 giây: `6.000/6.000` operation, `120` metrics sample, `12` semantic check,
`50` reconnect event. P95 join/reconnect/convergence/ack/artifact là
`1247/1697/653/450/2117 ms`; artifact gate `<=2500 ms` PASS với đúng 20 create/read-back và 20
restore/reuse sample. Full reconnect/Control 600s/Neon/B2/credential/force-off/export/restore/revoke
matrix, cost `0 USD` và soak cleanup `1257 ms` đều PASS.

Soak validator đã PASS report trong freshness window. Tuy nhiên task bị gián đoạn trước bước review;
khi tiếp tục, finalizer chạy lúc report age `4008s`, vượt contract `300s`, và từ chối chỉ với
`endedAt must be within five minutes of the trusted clock`. Exact binding, preflight, repository,
dependency/accessibility scope, sample counts, cost và publication đều PASS; six-review packet không
được materialize và freshness rule không bị nới.

Mandatory rollback retry PASS `read_only -> off`; runtime not ready, document/edit connection `0/0`.
Final cleanup PASS ledger `42 false`, whiteboard `off`, synthetic tenant/document `0/0`. Không
production/shared staging, không rollback migration, không paid capacity và không log UUID/secret.
P5-COLLAB-20 vẫn `VERIFY`.

Sau postmortem freshness, `p5-collab-20:soak-live` được harden để gọi live-review finalizer ngay
trong cùng tiến trình sau khi soak PASS và trước khi command trả về. Nếu soak fail, finalizer không
được gọi; nếu finalizer fail, command cũng fail closed. Regression xác minh đúng ordering này.
P5-COLLAB-20 local aggregate đạt `59/59`, P5-COLLAB-19 regression và ESLint PASS. Safeguard này
không gọi provider; cần authorization riêng cho exact candidate mới trước một completion attempt.

### Checkpoint P5-COLLAB-19 `DONE` — 2026-09-17

Render Control deploy `dep-dal159ek1f9s73db1bcg` và Runtime deploy `dep-dal15k6k1f9s73db2730` đã
được đồng bộ/redeploy trên exact disposable binding của commit
`22ebfe1bfecc95d782ee35f4a8049c32f25fdc50`; preflight PASS ở ledger `42 false`.

Provider run `p519-private-alpha-20260916T035303778Z` chạy đúng 3.600 giây trong cửa sổ
`2026-09-16T17:08:38.126Z..2026-09-16T18:08:38.126Z`, đạt `6.000/6.000` operation, `120` metrics
sample, `12` semantic check và `50` reconnect event. P95 join/reconnect/convergence/ack/artifact lần
lượt `867/1083/1134/445/1503 ms`; reconnect, Control outage đúng 600 giây, Neon, B2, credential,
force-off, incident/export/restore/revoke, publication và current-run owner sign-off đều PASS.

Lượt wrapper đầu xác minh report trong freshness window và chạy drill PASS nhưng cleanup `finally`
gặp `artifact_queue_unavailable`. Recovery và standalone cleanup sau đó PASS zero-residue; ledger cuối
`42 false`, whiteboard `off`, readiness false, document/edit connection `0/0`. Lượt wrapper thứ hai
bị freshness gate từ chối; validator không bị nới lỏng. Owner chấp nhận ngày 2026-09-17 dùng lần PASS
đúng hạn cùng cleanup PASS sau recovery làm closure. Local aggregate P5-19 và direct P5-16 matrix đã
PASS lại. Không rollback, production hoặc shared staging. P5-COLLAB-19 chuyển `VERIFY -> DONE`;
P5-COLLAB-20 mở ở `TODO` và cần authorization riêng. Acceptance:
[`P5_COLLAB_19_PRIVATE_ALPHA_ACCEPTANCE.md`](P5_COLLAB_19_PRIVATE_ALPHA_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-18 `DONE` — 2026-08-24

Workspace `P5-COLLAB-18 Internal Canary` có Organization Admin/Teacher/Student active membership,
synthetic fixture và exact-one allowlist. Quota 2 documents, 10 connections, 64 MiB, 600 operations/
phút được server/data plane enforce. Shared P5-09/P5-10 PostgreSQL integration gates và exact canary
audit xác nhận capability/tenant isolation, đúng roles/quota/fixture và whiteboard residue zero.

`pnpm test:collaboration:p518`, full `pnpm verify`, candidate `8d65898` và packaging fix `ccc1f13`
đều PASS; GitHub Verify `32712385493` và Security `32712385386` xanh cho packaging runtime. Render
Core API, control plane và collaboration runtime healthy/ready. Authenticated live metrics có đủ bốn
dependency signal; connections/documents/dirty/drain đều zero và không chứa board body/credential.
Disposable Neon/B2 giữ final `41 false`, `RPO=last_verified_artifact`, `RTO_MS=2042`. P5-COLLAB-15
physical Chrome/Edge + NVDA và P5-COLLAB-16/P5-COLLAB-17 force-off/outage/export/restore evidence
được kế thừa có kiểm soát vì P5-COLLAB-18 không đổi browser semantics, provider topology hoặc
snapshot format; P5-18 regression tương ứng PASS. Exact-one canary tenant enabled, tenant khác vẫn
fail closed/force-off. Final cleanup zero-residue PASS. P5-COLLAB-19 đã được mở. Acceptance:
[`P5_COLLAB_18_STAGING_ACCEPTANCE.md`](P5_COLLAB_18_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-17 `DONE` — 2026-08-24

Local force-off candidate đã khóa `.env.example`, Core API config/catalog/deployment guard và web
fallback ở `FEATURE_CONTROL_ENABLE_CLASSROOM_WHITEBOARDS=false`. Tenant override không thể vượt
deployment guardrail; toàn bộ 14 route whiteboard xác thực trước rồi fail closed `503
whiteboard_unavailable`, có privacy headers và không lộ tenant/document. Local aggregate PASS Core
API force-off packages, web `6/6`, P5-COLLAB-16 runtime `20/20`, outage `8/8`, collaboration client
`9/9` và Core API authority. Disposable environment validator PASS `3/3` và chỉ chấp nhận bốn exact
same-branch PostgreSQL roles cùng scoped B2 disposable. Full repository verify PASS; Go test/vet
được chạy lại bằng writable temporary `GOCACHE` vì Windows sandbox chặn default cache, không phải lỗi
source.

Exact candidate `637e8b5` đã push và GitHub Verify `32649917938`/Security `32649917980` đều PASS.
Disposable Neon/B2 PASS tại final `41 false`, idempotent, exact ACL/database gates, B2
`RTO_MS=1853` và `RPO=last_verified_artifact`. Sau disposable report, shared staging forward
`37 false -> 41 false -> 41 false`, worker ACL và read-only audit đều PASS. Render deploy
`dep-da5igfgu01pc73fca160` chạy đúng SHA, health/readiness/status trực tiếp và qua Pages proxy đều
PASS, log xác nhận deployment force-off.

Authenticated Teacher không thấy whiteboard entry point; không có provider/retry activity. Privacy
headers và authentication boundary PASS; exact Core API tests giữ private 503 contract cho 14 route.
Physical Chrome/Edge + NVDA regression của P5-COLLAB-15 được giữ làm bằng chứng a11y. Final cleanup
snapshot có zero document/relation/binding/B2 object và ledger vẫn `41 false`. P5-COLLAB-17 chuyển
`VERIFY -> DONE`; whiteboard chưa bật và P5-COLLAB-18 cần authorization riêng. Acceptance:
[`P5_COLLAB_17_STAGING_ACCEPTANCE.md`](P5_COLLAB_17_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-16 `DONE` — 2026-08-23

Candidate đã thêm exact production-module validation cho control-authority timeout/new-room
fail-closed, existing-room `enabled -> read_only -> off`, artifact binding-key overlap/revoke và
provider-independent next-generation restore giữ nguyên semantic hash. Root aggregate runner PASS
whiteboard runtime `20/20`, control/Neon/B2 outage guards `8/8`, collaboration-client portable/
reconnect `9/9` và Core API collaboration authority. Provider-backed disposable evidence 600 giây,
B2 rotation, immutable recovery và `RTO_MS=3096` từ P5-COLLAB-01/07/08/09 được reuse và ghi rõ
là historical evidence, không phải live drill mới.

Full `pnpm verify` PASS trong 35,9 giây, gồm format/OpenAPI drift/security/lint/typecheck/test/build,
Storybook, client bundle scan, toàn bộ Go test và `go vet`.

Failure contract công bố room mới fail closed; room hiện tại chỉ giữ read/export trong
`read_only`, sau đó `off` nếu không còn an toàn. RPO là last verified durable artifact; RTO
private-alpha do operator thực hiện tối đa 5 phút. Exit trigger, owner, provider-independent
generation swap, read-only fallback và rollback không dual-write đã khóa trong acceptance/runbook.
Không migration, provider mutation, shared-staging write hoặc deploy; production whiteboard tiếp tục
force-off. Exact candidate `1c1111c` đã push lên `origin/main`; GitHub Verify `32643119744` và
Security `32643119716` đều PASS. P5-COLLAB-16 chuyển `VERIFY -> DONE`; P5-COLLAB-17 là task runnable
tiếp theo. Acceptance:
[`P5_COLLAB_16_STAGING_ACCEPTANCE.md`](P5_COLLAB_16_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-15 `DONE` — 2026-08-23

Production semantic fallback đã được giới hạn 50 phần tử/trang, có focus handoff rõ giữa canvas và
danh sách văn bản. Adapter pinned Excalidraw `0.18.1` sửa accessible name của menu và landmark footer
lồng sai; portal có visible focus, forced-colors và reduced-motion riêng. Web unit `457/457`, typecheck,
lint và installed headful matrix đều PASS. Chrome `152.0.7977.54` và Edge `151.0.4129.101` đều Axe
`0/0`, PASS keyboard/tool/focus/reconnect/reflow. Firefox/Safari/mobile được ghi `UNAVAILABLE` đúng
phạm vi pilot. Owner physical Chrome/Edge + NVDA ở browser zoom 200% đã PASS dialog, named toolbar,
semantic fallback, reconnect/failure/restore announcement, forced-colors/reduced-motion và focus
recovery; Axe chỉ là bằng chứng hỗ trợ. Không Neon/B2/Render/shared-staging/deploy; production
whiteboard tiếp tục force-off.
Full repository `pnpm verify` trên final local candidate tree cũng PASS, gồm format, contract/client,
security, lint, typecheck, build, Storybook, Go test và `go vet`. Exact candidate `09449fc` đã push
lên `origin/main`; GitHub Verify `32638928557` và Security `32638928501` đều PASS. P5-COLLAB-15
chuyển `VERIFY -> DONE`; P5-COLLAB-16 là task runnable tiếp theo. Acceptance:
[`P5_COLLAB_15_STAGING_ACCEPTANCE.md`](P5_COLLAB_15_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-14 `DONE` — 2026-08-23

Candidate local đã bổ sung exact real-WebSocket benchmark cho `2 x 500`, `10 x 500` và `50 x 2.000`,
production runtime compaction/backpressure/cleanup soak, cùng production bundle lazy-load guard có raw/
gzip budgets. Ba profile đều PASS. Profile `50 x 2.000` quan sát join p95 `1.074,8 ms`, convergence p95
`897,5 ms`, input p95 `77,9 ms`, reconnect/recovery `123,8 ms`, snapshot encode `8,7 ms` với
`1.579.667 B`, CPU `28.687 ms`, heap delta `255.498.024 B`, received `62.197.063 B` và cleanup
`25,0 ms` về đúng zero.

Production runtime PASS 10 compaction cycles ở p95 `16,0 ms`, giữ semantic hash của 2.000 shapes;
50 reservations được release về zero. Noisy tenant/socket bị quota/backpressure chặn mà quiet tenant/
socket vẫn hoạt động. Production build PASS `4.466` modules; initial entry `485.826 B` không statically
import lazy whiteboard closure `2.253.775 B` raw/`660.631 B` gzip. Focused profile `3/3`, runtime `1/1`,
bundle regression `2/2`, TypeScript, ESLint và Prettier đều PASS. Cap private alpha giữ nguyên
`50 connections / 2.000 shapes`; không cần hạ thấp. Task không cần migration, Neon/B2/Render,
shared-staging write hoặc deploy; production tiếp tục force-off. Full repository `pnpm verify` và final
diff/no-secret review PASS. Exact candidate `e1b1201` đã push lên `origin/main`; GitHub Verify
`32621951917` và Security `32621951910` đều PASS. P5-COLLAB-14 chuyển `VERIFY -> DONE`;
P5-COLLAB-15 là task runnable tiếp theo.
Acceptance: [`P5_COLLAB_14_STAGING_ACCEPTANCE.md`](P5_COLLAB_14_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-13 `DONE` — 2026-08-23

Candidate local đã bổ sung exact artifact round-trip giữ SHA-256/semantic hash, quarantine không stage
restore cho corrupt/incompatible/oversize/malicious artifact, bounded B2 retry/last-good recovery và
stale-generation fence. Focused matrix PASS `7/7`; production envelope/object-store/worker regression
PASS `8/8`; secret-safe runner validation PASS `3/3`; full repository `pnpm verify` PASS với
whiteboard-runtime aggregate `136 passed`, `2 skipped`. Owner-authorized disposable replay PASS
`37 false -> 41 false -> 41 false`; exact collaboration-worker ACL và PostgreSQL control-plane PASS.
Hai Neon/B2 aggregate liên tiếp PASS tại final ledger `41 false`, gồm immutable binding, quarantine,
generation swap/stale fence, purge/retry và last-good recovery `RPO=last_verified_artifact`, RTO quan sát
`2654 ms`/`2472 ms`. Gate đã phát hiện và sửa cleanup fixture không idempotent; rerun cuối xanh và cleanup
zero. Final full `pnpm verify` PASS. Task không thêm migration mới, không log credential, không rollback,
shared-staging write hoặc deploy; production whiteboard tiếp tục force-off. Final diff/no-secret review
PASS. Exact candidate `e27b205` đã push lên `origin/main`; GitHub Verify `32617970222` và Security
`32617970234` đều PASS. P5-COLLAB-13 chuyển `VERIFY -> DONE`; P5-COLLAB-14 là task runnable tiếp theo.
Acceptance:
[`P5_COLLAB_13_STAGING_ACCEPTANCE.md`](P5_COLLAB_13_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-12 `DONE` — 2026-08-23

Production canonical authority đã PASS 25 deterministic offline cycles với ba actor, concurrent edits,
duplicate/out-of-order delivery và actor-local undo/redo sau remote edits. Mọi peer cùng restored provider
state hội tụ về exact semantic hash và causal watermark. Hai Hocuspocus WebSocket client với actor độc lập
cũng PASS 10 chu kỳ disconnect/edit/reconnect luân phiên.

Focused aggregate bao gồm authority guard, incompatible-session race và checkpoint compaction PASS `26/26`;
full repository `pnpm verify` PASS khi đặt `GOCACHE` trong workspace để phù hợp sandbox. Task này không cần
migration, Neon/B2 disposable, shared-staging write hoặc deploy; production whiteboard tiếp tục force-off.
Final diff/no-secret review PASS. Exact candidate `0b4ee83` đã push lên `origin/main`; GitHub Verify
`32607940566` và Security `32607940492` đều PASS. P5-COLLAB-12 chuyển `VERIFY -> DONE` và
P5-COLLAB-13 là task runnable tiếp theo. Acceptance:
[`P5_COLLAB_12_STAGING_ACCEPTANCE.md`](P5_COLLAB_12_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-11 `DONE` — 2026-08-23

Local candidate đã đóng khe TOCTOU giữa one-time grant exchange và session reservation bằng exact lease
revalidation lần hai. Revoke trong handshake hoặc control-plane validation outage nay fail closed trước
`connection_ok`; reader direct mutation không tới observer hoặc durable checkpoint. Broker có test TTL tối
đa 60 giây, malformed credential, consume/revoke race và replay denial. Runtime aggregate bao phủ raw frame,
unauthenticated queue, awareness, update/document, connection/reconnect/rate cap, deterministic malformed
fuzz và cumulative CRDT amplification với bounded error vocabulary.

`pnpm test:collaboration:p511` PASS focused Go và runtime `62/62`; full repository `pnpm verify` cũng PASS.
P5-COLLAB-11 không cần migration, Neon/B2 disposable, shared-staging write hay deploy; production whiteboard
tiếp tục force-off. Final diff/no-secret review PASS. Exact candidate `f9d1381` đã push lên `origin/main`;
GitHub Verify `32605702341` và Security `32605702349` đều PASS. P5-COLLAB-11 chuyển `VERIFY -> DONE`;
P5-COLLAB-12 là task runnable tiếp theo. Acceptance:
[`P5_COLLAB_11_STAGING_ACCEPTANCE.md`](P5_COLLAB_11_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-10 `DONE` — 2026-08-23

Local candidate đã hoàn tất authorization matrix cho organization admin/owner/teacher/TA/student/guest/
removed/inactive, kiểm chứng cả `view/edit/present` projection và lifecycle allow/conceal. Unknown hoặc
mixed forged organization role nay fail closed trước repository. Snapshot list có bounded opaque cursor
scope theo tenant, actor, document, current generation và limit; PostgreSQL dùng deterministic
`(created_at, id)` keyset cùng exact tenant/document predicate. HTTP/OpenAPI/generated client đã cập nhật;
malformed hoặc cross-scope cursor bị từ chối.

Focused Go tests, integration-tag compile, runner environment tests và full `pnpm verify` PASS; diff check
và local no-secret review cũng PASS. Task không thêm migration;
exact disposable gate yêu cầu owner direct + runtime pooled trên cùng branch đã ở clean ledger `41 false`.
Lần preflight disposable đầu tiên đã nạp file local theo allowlist, xác nhận exact role/cùng branch PASS rồi
dừng an toàn vì ledger thực tế là `37 false`; không migration/rollback/fixture write. Chưa write shared
staging và chưa deploy. Sau khi được phép, retained forward-only migration PASS
`37 false -> 41 false -> 41 false`; exact PostgreSQL IDOR/cursor/idempotency, cross-tenant
document/snapshot/export/restore concealment, forged/inactive authority, runtime authorization và cleanup
đều PASS tại `41 false`. Gate đã phát hiện typed snapshot seed parameter `42P08`; fixture được explicit
cast `timestamptz` trước aggregate rerun xanh. Exact candidate `383f6c7` đã push lên `origin/main`;
GitHub Verify `32596587875` và Security `32596587867` đều PASS. P5-COLLAB-10 chuyển `VERIFY -> DONE`;
P5-COLLAB-11 là task runnable tiếp theo. Acceptance:
[`P5_COLLAB_10_STAGING_ACCEPTANCE.md`](P5_COLLAB_10_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-09 `DONE` — 2026-08-22

ADR-0037 và local candidate đã triển khai feature `classroom_whiteboards` default false/deployment
force-off, bốn per-tenant quota clamp cho document/connection/storage/operation và emergency runtime
mode `enabled/read_only/off`. Core API, artifact workflow, grant broker và Hocuspocus runtime cùng
fail closed; `read_only` giữ projection/list/export nhưng khóa mutation/snapshot/restore và ép grant về
`view`, còn `off` conceal public surface. Noisy tenant operation/connection budget tách biệt; metrics
chỉ có bounded label vocabulary và không nhận raw tenant/document/user/provider ID hoặc content.
Migration forward `000041` chỉ mở rộng typed feature/quota constraint và retained integration tests đã
nâng latest ledger lên `41 false`. ADR/runbook, focused kill-switch/quota/cardinality tests và full
`pnpm verify` PASS. Exact Neon disposable đã forward-only `37 false -> 41 false -> 41 false`; exact role
preflight, default/force-off, concurrent document/storage quota, tenant isolation và runtime focused `30/30`
đều PASS, final ledger giữ `41 false`. Gate đầu đã phát hiện và sửa truy vấn dung lượng dùng cột snapshot
không tồn tại; gate database và full verify PASS sau sửa. Complete diff/no-secret review PASS; candidate
`983ada6` đã push lên `origin/main`, GitHub Verify `32586930775` và Security `32586930710` PASS. Một retained
media ACL expectation ở ledger `40` được CI phát hiện, căn chỉnh về latest ledger `41`, focused Go test và
commit hooks PASS trước lần chạy xanh cuối. P5-COLLAB-09 chuyển `VERIFY -> DONE`; P5-COLLAB-10 runnable.
Không rollback/shared-staging write/deploy; production tiếp tục force-off và disposable branch được giữ lại.
Acceptance: [`P5_COLLAB_09_STAGING_ACCEPTANCE.md`](P5_COLLAB_09_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-08 `DONE` — 2026-08-22

ADR-0036 và local candidate đã hoàn tất: Yjs state-vector reconnect giữ in-memory unsent update;
copy-on-write compaction kiểm tra exact state vector/full encoded state, giữ delete tombstone và không
đụng live actor-local undo. Browser có one-shot deterministic terminal classification; authority change
buộc refetch Core API projection/grant mới, còn runtime outage không tạo retry loop. Real Hocuspocus
reconnect test, corrupt/oversize/tombstone/semantic/undo tests và generation/revoke fence tests đều xanh.
Runtime `120` PASS, collaboration client `9/9`, web `456/456`, Go collaboration, lint/typecheck và
P5-08 secret-safe runner `2/2` PASS. Exact Neon/B2 disposable recovery PASS tại ledger `40 false`:
`RPO=last_verified_artifact`, `RTO_MS=3096`, corrupt quarantine, generation/revoke fence và cleanup đều
PASS; full `pnpm verify` cũng PASS. Exact candidate `4f05ae6`, GitHub Verify `32571244058` và Security
`32571244052` PASS. Không migration/shared-staging write/deploy; production tiếp tục force-off.
P5-COLLAB-09 runnable. Acceptance:
[`P5_COLLAB_08_STAGING_ACCEPTANCE.md`](P5_COLLAB_08_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-07 `DONE` — 2026-08-22

Local candidate đã có ADR-0035, forward migrations `000038`-`000040`, durable artifact
command/checkpoint/purge
queue, Core API async snapshot/export và restore-after-worker flow. Runtime tạo signed bounded
envelope, bind exact immutable B2 object version, verify checksum/scope/engine/schema trước publish
hoặc restore, quarantine portable scene không an toàn và stage target checkpoint trước atomic
generation swap. Maintenance dùng dedicated entrypoint, exact version deletion, bounded lease/batch
và PostgreSQL `SKIP LOCKED` functions.

Runtime PASS `115` local test và full `pnpm verify` PASS. Portable scene, Core API,
OpenAPI/generated client, integration-tag ACL compile, OCI/SBOM/security, lint, typecheck, build,
Storybook, bundle security và Go test/vet đều xanh. Runner
`run-p507-disposable.mjs` chỉ allowlist bốn Neon URL và scoped B2 variables, kiểm tra same-branch/four
roles/direct-vs-pooled và không in credential. Neon/B2 disposable đã PASS final aggregate ở ledger
`40 false`: exact four-role ACL/PUBLIC deny, immutable B2 version binding/checksum/tamper rejection,
snapshot/export, corrupt quarantine, valid one-generation restore, hai claimant `SKIP LOCKED`, bounded
retry và exact cleanup đều xanh. Migration `000040` giữ active restore bắt buộc exact source nhưng cho
terminal restore redaction source sau retention purge. Review/no-secret và exact candidate `060fcc7`
đã PASS GitHub Verify `32566880308` cùng Security `32566880332`. Không shared-staging write/deploy;
production whiteboard giữ force-off. P5-COLLAB-08 runnable. Acceptance:
[`P5_COLLAB_07_STAGING_ACCEPTANCE.md`](P5_COLLAB_07_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-06 `DONE` — 2026-08-22

Classroom media shell đã có typed tool registry, lazy whiteboard drawer, focus handoff và lifecycle
prepare/open/suspend/resume/close theo exact capability do Core API chiếu. Student `view` được ép
read-only ở browser adapter lẫn data plane; client không suy quyền từ role. Excalidraw/canonical
session chỉ mount khi document đang open và grant được phép exchange, rồi cleanup provider/Y.Doc khi
drawer đóng.

Vite production build tách Excalidraw khỏi initial entry; automated gate xác nhận media tile và
LiveKit room không remount. Targeted UI/page `59/59`, collaboration-client `2/2`, Core API, typecheck,
build và full repository verify đều PASS. Không có migration, live Neon/shared-staging write, Render
deploy hoặc secret rotation; production whiteboard giữ force-off tới P5-COLLAB-17. Acceptance:
[`P5_COLLAB_06_ACCEPTANCE.md`](P5_COLLAB_06_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-05 `DONE` — 2026-08-22

Whiteboard runtime Hocuspocus/Yjs riêng đã dùng authenticated WebSocket và exchange exact one-time
grant/authority lease từ P5-COLLAB-04; Core API REST/LiveKit DataChannel không làm document transport.
Server bind Origin/document/tenant/actor/capability/generation/writer fence, ép `view` read-only và
đóng connection khi runtime mode/revoke authority thay đổi. Awareness chỉ là ephemeral state, được
giới hạn size/rate/depth, ép một state mỗi connection, thay identity client bằng actor đã xác thực và
không ghi checkpoint.

Runtime fail closed với frame/update/document cap, rolling message/byte budget, reconnect storm và
quota global/tenant/document/actor. Profile `FREE_PRIVATE_ALPHA` giữ đúng một authority bằng dedicated
PostgreSQL session advisory lock; duplicate process bị chặn trước listen, mất session/lock làm readiness
đỏ và đóng active authority. `/livez`, `/readyz`, bearer `/metrics`, checkpoint-failure latch và bounded
SIGTERM drain đều được harden; authentication hoàn tất sau khi drain bắt đầu vẫn bị deny.

Runtime package PASS `100/100` test trên 12 file; typecheck, ESLint, build, OCI dependency boundary và
full repository verify đều xanh. Advisory-lock gate dùng hai PostgreSQL session giả lập độc lập;
P5-COLLAB-05 không chạy live Neon disposable mới, migration, shared Neon write, Render deploy hoặc
external secret rotation.
`public.collaboration_document_checkpoints` vẫn chỉ là disposable Gate F fixture; durable
snapshot/import/export/restore worker thuộc P5-COLLAB-07. Production whiteboard giữ force-off tới
P5-COLLAB-17. Acceptance:
[`P5_COLLAB_05_STAGING_ACCEPTANCE.md`](P5_COLLAB_05_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-04 `DONE` — 2026-08-21

Core API đã có one-time collaboration grant broker với credential ngẫu nhiên chỉ lưu digest, TTL
hard-cap 60 giây, rate/capacity bounds và atomic single-winner exchange. Grant cùng authority lease
bind exact tenant/actor/session/document/capability/Origin/provider/generation/writer fence. Exchange
và refresh đều revalidate current membership, source, capability, generation và revoke state từ
PostgreSQL; suspend/close/restore purge pending grant cùng active lease.

Internal exchange/validate API dùng bearer token digest constant-time, strict bounded body, no-store
và privacy-safe errors. Whiteboard runtime revalidate lease mỗi 750 ms, enforce `view` read-only và
đóng exact connection code `4403` khi authority mất. Replay, expiry, forged binding, 32-way concurrent
single winner, abuse limit, revoke, privacy/no-secret-log và bounded disconnect đều PASS. Runtime
5 files/17 tests, PostgreSQL integration-tag compile, `git diff --check` và full `pnpm verify` PASS.

Task không thêm migration, không kết nối/write Neon mới, không forward shared staging và không deploy.
Accepted private-alpha broker là process-local cho một Core API instance; restart invalidates mọi
grant/lease fail closed. Shared atomic broker trước multi-instance và transport quota/backpressure
được giữ cho P5-COLLAB-05/P5-COLLAB-09. Production whiteboard tiếp tục force-off tới P5-COLLAB-17.
Acceptance: [`P5_COLLAB_04_STAGING_ACCEPTANCE.md`](P5_COLLAB_04_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-03 `DONE` — 2026-08-21

Đã thêm strict OpenAPI và generated TypeScript client cho create/get/open/suspend/resume/close,
capability, grant exchange, snapshot list/create, export, portable import validation và restore.
Core API đã có module service/PostgreSQL repository/HTTP handlers với exact media-space authority,
session + CSRF + expected-tenant guard, opaque provider document name, uniform concealed `404`,
bounded JSON và no-store/privacy headers. Lifecycle/restore dùng optimistic version, expected
generation và idempotency receipt; replay trả đúng historical receipt projection thay vì current
document đã đổi tiếp.

Grant broker thật được giữ cho P5-COLLAB-04 và snapshot/export worker cho P5-COLLAB-07; endpoint hiện
tại fail-closed `503` khi dependency chưa được inject. Local service/HTTP/package tests, OpenAPI
generation/check, integration-tag compile và full `pnpm verify` PASS ngày 2026-08-21. Deployment guard
`COLLABORATION_CONTROL_PLANE_ENABLED` mặc định `false`, nên Core API không khởi tạo control plane và
tenant override không thể bypass production force-off. Runner disposable tự nạp đúng ba biến allowlist,
kiểm tra owner direct/runtime pooled cùng branch và không in credential. Neon P5-COLLAB-03 disposable
repository gate đã PASS ở ledger `37 false`: runtime create/read/capability exact ACL, lifecycle
CAS/idempotency receipt, snapshot projection, restore generation swap, tenant concealment và cleanup đều
xanh. Review/no-secret PASS; exact candidate `647ffe4` đã PASS GitHub Verify `32461523646` và Security
`32461523627`. P5-COLLAB-03 chuyển `DONE`; P5-COLLAB-04 là task runnable tiếp theo. Không có
migration/shared-staging forward hoặc deploy mới; production whiteboard vẫn force-off tới P5-COLLAB-17.
Acceptance: [`P5_COLLAB_03_STAGING_ACCEPTANCE.md`](P5_COLLAB_03_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-02 `DONE` — 2026-08-21

Shared acceptance candidate `ef2b277` đã PASS GitHub Verify `32436740864` và Security
`32436740906`. Neon shared owner preflight read-only xác nhận `36 dirty=false`; forward migration và
idempotency đạt `36 false -> 37 false -> 37 false`. Exact runtime column ACL, maintenance/PUBLIC deny,
schema/ownership boundary và final repeatable-read snapshot đều PASS.

Final snapshot xác nhận đúng năm relation P5-COLLAB-02, tất cả `0` row, không có scene/Yjs operation/
history/awareness/undo authority trong PostgreSQL. Không rollback, không production migration, không
UI/runtime deploy và whiteboard production tiếp tục force-off tới P5-COLLAB-17. P5-COLLAB-02 chuyển
`DONE`; P5-COLLAB-03 là task runnable tiếp theo. Acceptance:
[`P5_COLLAB_02_STAGING_ACCEPTANCE.md`](P5_COLLAB_02_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-02 local candidate — 2026-08-20

Đã thêm forward migration `000037_whiteboard_control_plane` cho tenant/source/document binding,
lifecycle/version, current/revoke generation, capability policy, immutable snapshot catalog và
bounded command idempotency receipt. Migration pin Excalidraw `0.18.1`, Yjs `13.6.27`, Hocuspocus
`4.6.0`, retention private-alpha 14 ngày và không lưu scene/Yjs operation/history/awareness/undo.

Exact ACL harness cấp runtime table-level `SELECT` nhưng chỉ column-level `INSERT/UPDATE`; không
`DELETE`, DDL hoặc ownership. Generation/snapshot/receipt immutable; maintenance và `PUBLIC` không có
DML P5-COLLAB-02. PostgreSQL integration gate kiểm tra lifecycle CAS/idempotency, atomic restore
generation swap, foreign-tenant deny và information-schema authority boundary. Local unit/static,
retained media regression, integration-tag compile và full `pnpm verify` PASS; CI PostgreSQL 17 đã
được nối gate.

Neon disposable đã PASS forward/idempotent `36 false -> 37 false -> 37 false`, exact ACL, lifecycle
CAS, restore generation swap, foreign-tenant denial và no-second-authority proof; branch được giữ
lại. Candidate schema `0374249` và shared acceptance harness `ef2b277` đều PASS GitHub
Verify/Security. Shared staging đã forward/idempotent tới `37 false`, exact ACL/final snapshot PASS;
không rollback/production migrate/deploy và whiteboard production tiếp tục force-off. Acceptance:
[`P5_COLLAB_02_STAGING_ACCEPTANCE.md`](P5_COLLAB_02_STAGING_ACCEPTANCE.md).

### Checkpoint P5-COLLAB-01 `DONE` — 2026-08-20

Owner đã chấp thuận `FREE_PRIVATE_ALPHA`: một Render runtime instance Singapore, không HA/Redis/
multi-region, chấp nhận spin-down/cold-start và gián đoạn ngắn, hard cap `0 USD`; chạm quota thì
whiteboard giữ force-off. RPO/RTO candidate, `SEV-1/SEV-2` và B2 Object Lock disabled cho private
alpha cũng được chấp thuận.

Quota evidence chỉ giữ aggregate redacted: Render `35.12/750` free instance hours, `454 MB/5 GB`
bandwidth, `15/25` services, `42/500` pipeline minutes và current/projected `0.00 USD`; Neon
`9.55/100` CU-hours, `0.12/0.5 GB` storage, `0.02/5 GB` transfer, `8/10` branches; B2 `1.0 GB` average
stored, `0 GB` downloaded, `709` transactions và current cost `0.00`. Không lưu ảnh/account ID/email/
credential vào repository.

Primary on-call `Bá Sáng`, backup `Duy Mạnh`, security incident owner `Bá Sáng`, cost owner `Bá Sáng`.
Gate A-F đều đóng; ADR-0034 chuyển `Accepted`, P5-COLLAB-01 và P5-COLLAB-02 đều `DONE`.
P5-COLLAB-03 là task runnable tiếp theo. Collaboration plane production chưa deploy và whiteboard
production tiếp tục force-off tới P5-COLLAB-17 exact staging.

### Checkpoint P5-COLLAB-01 Gate F.3 provider drill PASS — 2026-08-20

Ba sustained outage disposable đã giữ đủ `600` giây với 10 probe mỗi 60 giây: Control authority và
Neon làm Runtime `/readyz=503` nhưng giữ `/livez=200`, B2 giữ runtime/checkpoint available trong khi
credential bị revoke. Cả ba đều tự/được khôi phục và final readiness/provider probe PASS.

Neon chỉ đổi exact role disposable `tutorhub_collab_f3` sang `NOLOGIN` rồi tự `LOGIN` trong `finally`;
không suspend compute hoặc chạm branch `staging`. B2 r1 negative `401` trong toàn bộ cửa sổ, r2
positive read/write/checksum và post-redeploy PASS. Control current/next overlap, Runtime cutover và
retirement PASS; cả hai token trước trả `401`, replacement trả `200`. Một token test xuất hiện trong
tool output đã được coi là compromised và rotate ngay, không còn được chấp nhận.

Final provider result PASS `hocuspocus_sync`, `checkpoint_recovery`, `b2_read_after_write`,
`snapshot_dependency_up`, portable Excalidraw semantic restore round-trip và `cleanup_zero`. Provider
sub-gate F.3 đã đóng; Gate F/P5-COLLAB-01 vẫn `VERIFY/IN PROGRESS` vì quota dashboard, named
primary/backup/security/cost owner và explicit no-HA/cold-start/RPO/RTO/retention approval còn thiếu.
ADR-0034 giữ `Proposed`; shared staging và production tiếp tục force-off.

### Checkpoint P5-COLLAB-01 Gate F.3 SIGTERM/drain + post-redeploy recovery — 2026-08-20

Render đã manual deploy lại exact candidate `7febbce` bằng deploy `dep-da39i0ibkg8c7381o8i0`. Instance
cũ `[tnmnl]` nhận SIGTERM và ghi đúng bounded evidence `drain_started`, sau đó `drain_complete` với
`outcome=ok`, `duration_bucket=lt_100ms`; không có `drain_failed`. Instance mới `[kz697]` lên `live`,
`/readyz=200`.

Post-redeploy provider drill PASS `hocuspocus_sync=true`, `checkpoint_recovery=true`,
`b2_read_after_write=true`, `cleanup_zero=true`, `cold_start_bucket=lt_5s`. Checkpoint này đóng sub-gate
SIGTERM/drain + post-redeploy recovery theo disposable runbook. Gate F vẫn `3/4 VERIFY`; còn sustained
control/Neon/B2 outage, credential rotation/restore và owner/provider checklist. Shared staging và
production tiếp tục force-off.

### Checkpoint P5-COLLAB-01 Gate F.3 baseline provider drill — 2026-08-20

Disposable-only preflight PASS với region `singapore`, hard cap `0 USD` và toàn bộ secret bắt buộc
được phát hiện mà không in giá trị. Neon provision PASS `schema_ready=true`, `acl_exact=true`. Runtime
Render Free đã deploy exact commit `7febbce`; GitHub Verify `32335427818` và Security `32335427799`
PASS, gồm Browser E2E `28 passed / 1 skipped`, secret scan và whiteboard OCI/SBOM/vulnerability scan.

Provider baseline trên Render/Neon/B2 thật PASS bounded evidence:
`hocuspocus_sync=true`, `checkpoint_recovery=true`, `b2_read_after_write=true`,
`cleanup_zero=true`, `cold_start_bucket=lt_5s`. Candidate sửa B2 immutable/content-addressed write theo
GET/checksum/PUT/read-after-write vì B2 S3 trả `501` cho conditional `If-None-Match` trên `PutObject`;
runtime đồng thời cập nhật document gauge sau Hocuspocus unload. Runtime unit `14/14`, lint,
typecheck và build PASS.

Baseline không tự đóng toàn bộ F.3. Còn real SIGTERM/drain + post-redeploy recovery, sustained
control/Neon/B2 outage, credential rotation/restore và owner/provider checklist. Gate F giữ
`3/4 VERIFY`, P5-COLLAB-01 giữ `IN PROGRESS`, ADR-0034 giữ `Proposed`; shared staging/production vẫn
force-off. Exact runbook: `docs/P5_COLLAB_01_GATE_F3_DISPOSABLE.md`.

### Checkpoint P5-COLLAB-01 Gate F.3 automation prepared — 2026-08-19

Đã thêm disposable-only control fixture, strict secret-safe preflight, Render Free Singapore
Blueprint, Neon checkpoint schema/exact-ACL provision, real Hocuspocus/Neon/B2 provider round-trip và
600-second control-outage runner. Local control/preflight tests PASS `4/4`; whiteboard runtime tiếp tục
PASS lint, typecheck, build và unit/integration `9/9`.

Exact candidate tree `def10c0` đã PASS GitHub Verify `32255600426` và Security `32255600491`;
Secret scan xác nhận không có leak. Đây là CI acceptance của automation, chưa phải provider evidence.

Chưa có provider evidence: chưa tạo/kết nối Render/Neon/B2 disposable, chưa chạy cold-start,
SIGTERM/redeploy, sustained Neon/B2 outage hoặc credential rotation. Gate F giữ `3/4 VERIFY`,
P5-COLLAB-01 giữ `IN PROGRESS`, ADR-0034 giữ `Proposed`, shared staging/production vẫn force-off. Runbook:
`docs/P5_COLLAB_01_GATE_F3_DISPOSABLE.md`.

### Checkpoint P5-COLLAB-01 Gate F.2 exact OCI/SBOM — 2026-08-19

GitHub exact builder đã build production Dockerfile của candidate `2731387`. Security run
`32245999597` PASS toàn bộ secret/repository/Core API container/CodeQL và whiteboard runtime OCI
gates; riêng job whiteboard `96046520294` PASS build, production dependency boundary, Trivy
HIGH/CRITICAL, CycloneDX SBOM validation và artifact retention. Artifact `whiteboard-runtime-sbom`
ID `9362612946` chứa SBOM cùng exact built OCI image ID; archive digest là
`sha256:6016ae0c30ead0b837868b1884e1d66cb042262d1179caf66999a04ca3e7bef7`. Verify run
`32245999557` PASS quality/integration, local environment smoke và Browser E2E (`28 passed,
1 skipped`).

Gate F đạt `3/4 VERIFY`. Còn bắt buộc: chạy exact candidate trên disposable Render Free Singapore với
Neon/B2 để đo cold-start/restart/reconnect/cleanup-zero, sustained outage, SIGTERM/drain,
credential rotation và restore; sau đó owner/ops xác nhận single-instance/no-HA/cold-start/free quota,
on-call, retention, RPO/RTO và chuyển ADR-0034 khi đủ evidence. Không deploy provider, không database
write, không đọc `.env*.local`; production whiteboard tiếp tục force-off.

### Checkpoint P5-COLLAB-01 Gate F.1 OCI source candidate — 2026-08-19

Đã tách runtime production candidate vào `services/whiteboard-runtime`: Hocuspocus/Yjs server thật,
exact control-plane/grant exchange, Neon binary checkpoint, B2 immutable portable snapshot,
readiness/liveness/authorized metrics, bounded abuse controls và SIGTERM drain fail-closed.
Dockerfile multi-stage pin Node `24.15.0` bằng public manifest digest, chạy user `node` và chỉ đóng gói
bốn dependency production exact-pin. Security workflow đã có image build, Trivy HIGH/CRITICAL,
CycloneDX SBOM validator và SARIF/artifact upload pin SHA.

Runtime unit/integration `9/9`, lint, typecheck, build, OCI static guard, GitHub Actions security guard,
production dependency audit không có known vulnerability và isolated production package
(`runtime_dependencies=4`, không có test provider) đều PASS. Không đọc `.env*.local`, không kết nối
provider, không database write, không deploy và không push. Máy hiện tại
không có Docker/Trivy/Syft nên actual image digest/SBOM/vulnerability scan vẫn mở; P5-COLLAB-02 phải
tạo schema/ACL và P5-COLLAB-04 phải cung cấp control endpoints trước khi service có thể ready thật.
Gate F giữ `2/4 VERIFY`, P5-COLLAB-01 giữ `IN PROGRESS`, ADR-0034 giữ `Proposed`.

### Checkpoint P5-COLLAB-01 Gate F isolated runtime/operations — 2026-08-19

Đã khóa exact candidate Node `24.15.0`, Hocuspocus `4.6.0`, Yjs `13.6.27`, Excalidraw `0.18.1`.
Ngày 2026-08-19 owner chọn `FREE_PRIVATE_ALPHA`: một Render Free instance Singapore, không Redis,
Neon binary checkpoint và B2 immutable portable snapshot trong free allowance; hard cap `0 USD` và
không automatic upgrade. Render Standard x2 + Redis Cloud paid Multi-AZ chỉ là production HA path đã
hoãn. Chưa provision hoặc deploy collaboration topology.

Executable Gate F contract PASS `18/18`: two-node atomic one-time grant/global quota, opaque keyed
document name, single-writer lease/fencing/takeover, watermark/checkpoint/drain, sustained 10 phút
control/coordination/persistence outage fail closed, snapshot-storage degradation, server kill switch,
rotation 4 credential kind, snapshot binding-key recovery qua retention rồi old-key denial, provider exit,
bounded log/metric labels và cost/quota threshold. Full unit/integration `53/53`, lint, typecheck, build,
dependency/license và bundle structure/security regression tiếp tục PASS.

Gate F hiện `2/4 PASS` và giữ `VERIFY`: isolated outage/operations cùng observability/runbook đã xanh;
disposable Render Free/Neon/B2 cold-start/restart/outage/rotation/restore drill, exact OCI/SBOM,
free-quota evidence, no-HA/on-call/retention/RPO/RTO owner approval và ADR-0034 `Accepted` còn bắt
buộc. Paid two-node/Redis drill chỉ bắt buộc trước public beta/production. P5-COLLAB-01 giữ
`IN PROGRESS`, production force-off; không shared staging, không database write và không đọc
`.env*.local`. Chi tiết:
[P5_COLLAB_01_RUNTIME_OPERATIONS.md](P5_COLLAB_01_RUNTIME_OPERATIONS.md).

### Checkpoint P5-COLLAB-01 Gate E installed browsers — 2026-08-19

Physical harness headed đã chạy trên browser Windows cài thật: Chrome `151.0.7922.140` và Edge
`151.0.4129.86`. Cả hai PASS 11 toolbar tool accessible role/name, semantic pagination page 2/10,
200%-equivalent reflow không horizontal overflow, forced colors/reduced motion, Axe default/forced
colors `0/0` và deterministic cleanup focus về "Mở bảng Excalidraw". Bằng chứng bounded được lưu ở
ignored path `test-results/p5-collab-01-gate-e-physical/evidence.json`; không chứa secret hoặc nội
dung bảng riêng tư.

Harness đã phát hiện nested Excalidraw footer tạo landmark `contentinfo` không top-level. Adapter sửa
bounded thành named group và thêm regression assertion, song song với mobile main-menu repair trước
đó. Full run còn phát hiện projection programmatic có thể bị browser khác echo thành local mutation,
làm actor-local undo không lùi đúng semantic contribution. Adapter nay suppress projection echo cho
tới trusted pointer/keyboard input; canonical undo/redo bỏ qua projection-only revision. Sau fix,
Playwright A–E PASS `6/6`, targeted undo regression PASS, full unit/integration `39/39`, lint,
typecheck và build đều PASS.

UI automation đã kiểm tra accessibility tree thật nhưng không tự suy thành âm thanh PASS. Owner sau
đó xác nhận NVDA `2026.1.1.55980` đã đọc đúng toolbar/mode/semantic fallback và
reconnect/error/focus recovery trên Chrome/Edge. Gate E đạt `4/4 PASS`. P5-COLLAB-01 vẫn
`IN PROGRESS` vì Gate F owner/provider closure còn mở; ADR-0034 vẫn `Proposed` và production vẫn
force-off. Không có database/shared staging/deploy hoặc `.env*.local` access trong checkpoint này.

### Checkpoint P5-COLLAB-01 Gate E automated — 2026-08-19

Exact Excalidraw/Y.Doc/Hocuspocus candidate đã PASS local profile 2 × 500, 10 × 500 và 50 × 2.000.
Đã đo join/convergence p95, aggregate CPU, heap delta, client receive bytes, encoded state và
cleanup; 50-client profile chạm đúng connection ceiling 50, hội tụ cùng semantic hash rồi cleanup
`activeConnections=0`. Số đo/budget cụ thể nằm tại
[P5_COLLAB_01_LOAD_ACCESSIBILITY.md](P5_COLLAB_01_LOAD_ACCESSIBILITY.md), không tự suy thành
production SLO/multi-node approval.

Candidate có semantic companion từ cùng canonical scene: type/text/binding/image warning,
position/size, 50 mục mỗi trang và focus handoff hai chiều; companion vẫn đọc được khi engine đóng
và không trở thành writer thứ hai. Automated Axe/keyboard/open-close/focus/200%-equivalent reflow/
forced-colors/reduced-motion PASS; upstream Excalidraw 0.18.1 mobile main-menu thiếu accessible name
được sửa bounded tại adapter, không allowlist violation. Playwright A–E PASS `6/6`; Gate E load
`3/3`, semantic unit `1/1` và full unit/integration `39/39` PASS. Lint, typecheck, build,
dependency/license cùng bundle structure/security đều xanh.

Gate E automated `3/3` đã đóng nhưng physical NVDA speech vẫn bắt buộc, nên Gate E
giữ `3/4`, P5-COLLAB-01 vẫn `IN PROGRESS`, ADR-0034 vẫn `Proposed` và production vẫn force-off.
Không có database/shared staging/deploy hoặc `.env*.local` access trong checkpoint này.

### Checkpoint P5-COLLAB-01 Gate D snapshot/recovery — 2026-08-19

Đã triển khai durable snapshot fixture cô lập cho exact Excalidraw/Y.Doc authority. Immutable artifact
khóa Excalidraw `0.18.1`, canonical schema v1, Yjs `13.6.27`, causal watermark, semantic hash,
byte/object cap, SHA-256 và HMAC tenant/document/generation binding; object key ngẫu nhiên không chứa
raw scope. Catalog chỉ publish sau temporary write, read-back verification và atomic rename.

Restart lấy đúng last-good provider state; artifact bị gián đoạn trước catalog publication không thể
được restore. Corrupt/checksum/binding/provider mismatch bị quarantine với bounded reason và không đổi
current generation. Restore hợp lệ dựng authority mới trước rồi atomic generation `1 -> 2`; lock chặn
hai restore worker cùng sở hữu next generation và Gate C từ chối stale grant. Portable canonical JSON
không chứa Yjs/provider state nhưng round-trip sang authority mới giữ nguyên semantic hash; external
fetch, active SVG/script, path traversal, tamper và version không hỗ trợ đều fail closed.

Gate D `4/4 DONE`; portable tests `2/2`; full unit/integration `34/34`, lint, TypeScript, Excalidraw-only
build, exact dependency/license và bundle structure/security đều PASS. Expected large-chunk warning
vẫn thuộc Gate E. Đây chưa phải PostgreSQL/B2/durable-worker hoặc runtime production approval;
P5-COLLAB-01 vẫn `IN PROGRESS`, ADR-0034 vẫn `Proposed`, production force-off. Chi tiết tại
[P5_COLLAB_01_SNAPSHOT_RECOVERY.md](P5_COLLAB_01_SNAPSHOT_RECOVERY.md).

### Checkpoint P5-COLLAB-01 Gate C authorization — 2026-08-19

Đã triển khai authorization fixture cô lập cho exact Excalidraw/Y.Doc/Hocuspocus candidate. Control
plane phát opaque one-time grant mặc định 30 giây/tối đa 60 giây từ server-resolved membership và bind
exact Origin/session/tenant/document/generation/actor/capability; chỉ lưu hash trong memory và response
dùng `no-store`/`no-referrer`. Browser không lưu grant vào URL, DOM, cookie, localStorage hoặc
sessionStorage; provider document là opaque name do server chọn.

Data plane enforce `view` receive-only kể cả direct protocol mutation; forged capability, cross-tenant/
document, replay, stale generation và authority outage bị deny. `revoke`, `close`, `restore` tăng
generation và đóng socket trong budget 1.000 ms. HTTP/frame/update/awareness/depth/rate, connection
actor/document/tenant, grant issue và reconnect-storm budget đều fail closed.

Authorization integration PASS `7/7`; full unit/integration PASS `28/28`; Playwright Excalidraw A/B/C
PASS `3/3`; concurrency/undo stress riêng PASS `5/5`. Lint, TypeScript, build, dependency/license và
bundle security guard đều PASS. Full suite đã phát hiện và sửa projection race bằng actor-delta merge
cùng local-mutation barrier, không đổi test sang tuần tự. Gate C `4/4 DONE`; P5-COLLAB-01 vẫn
`IN PROGRESS` vì Gate E-F còn mở sau Gate D, ADR-0034 vẫn `Proposed`, production vẫn force-off. Chi tiết tại
[P5_COLLAB_01_AUTHORIZATION.md](P5_COLLAB_01_AUTHORIZATION.md).

### Checkpoint P5-COLLAB-01 Gate B adapter — 2026-08-19

Đã triển khai `CanonicalExcalidrawAuthority` cô lập: `Y.Doc` `13.6.27` là authority duy nhất theo
exact tenant/document/generation; Hocuspocus `4.6.0` là transport/provider candidate và Excalidraw
chỉ là projection. Canonical scene v1 giữ actor/element revision register, CRDT z-order, page/file,
deterministic semantic hash và actor-scoped `Y.UndoManager`; không dùng Excalidraw local history làm
writer thứ hai. Same-element conflict/undo không còn xóa remote value.

Lint, TypeScript và unit/provider suite `20/20` PASS. Evidence bao phủ lossless
shape/text/binding/image/page round-trip, concurrent/same-element convergence, actor-local undo/redo,
two-way offline, duplicate/out-of-order update, reconnect, compact restore và bounded fail-closed
scene/update errors. Browser E2E `2/2` PASS với hai Excalidraw instance, concurrent add, equal
hash/render count, Teacher undo giữ Student change và redo hội tụ. Projection feedback-loop bị
suppress, internal history bị clear/Ctrl+Z route qua canonical undo; exact upstream fonts được
self-host. Structure/security PASS 182 asset/180 text asset. Gate B `5/5` `DONE`; P5-COLLAB-01 vẫn
`IN PROGRESS` vì Gate E-F còn mở sau checkpoint Gate D, ADR-0034 vẫn `Proposed`, production vẫn
force-off. Chi tiết tại
[P5_COLLAB_01_CANONICAL_AUTHORITY.md](P5_COLLAB_01_CANONICAL_AUTHORITY.md).

### Checkpoint P5-COLLAB-01 Gate A — 2026-08-19

Đã tạo Excalidraw-only candidate build cô lập trong `apps/whiteboard-spike`, không nối `apps/web`,
Core API, database, shared staging hoặc deploy. Exact manifest/installed pin `0.18.1`, engine MIT
metadata, build 2.313 module, lint, TypeScript, unit `14/14`, structural bundle guard và Playwright
lazy-load/render fixture 500 đều PASS. Structural scan kiểm tra 180 asset, không có tldraw code và
initial entry không static-import engine; browser gate PASS `1/1`, gồm Radix-backed sidebar/tablist.
Production dependency audit
`pnpm audit --prod --audit-level high` cũng PASS, không có known vulnerability tại checkpoint.

Gate A đã DONE. Exact upstream `v0.18.1` được xác minh tại commit
`a2ec2889babf7d2295469c6d90ebe77fae57df84`. Candidate dùng exact Radix Tabs `1.1.21` có React 19 peer
support, ship notice cho Excalidraw/dependency/9 font family và nhận packaged `LICENSE-MIT` của
`fuzzy@0.1.3`. Build-only sanitizer fail closed theo exact finding count; strict final scanner PASS
178 text asset, không còn Google API-key pattern, demo Firebase host/config hoặc demo collaboration
config. Không dùng peer override hoặc bundle allowlist, không log giá trị finding.

Checklist chính xác và lệnh tái lập nằm tại
[P5_COLLAB_01_EXCALIDRAW_ACCEPTANCE.md](P5_COLLAB_01_EXCALIDRAW_ACCEPTANCE.md). Toàn bộ Gate A đã PASS;
Gate B/C/D đã đóng ở các checkpoint phía trên, Gate E-F vẫn mở. ADR-0034 giữ `Proposed`,
P5-COLLAB-01 giữ `IN PROGRESS`, production whiteboard giữ
force-off.

### Final engine checkpoint P5-COLLAB-01 — owner chọn Excalidraw ngày 2026-08-18

Owner đã chốt **Excalidraw + self-managed collaboration** làm hướng whiteboard chính thức. Excalidraw
là editor/projection; collaboration plane phải có đúng một canonical document/history/undo authority.
Yjs/Hocuspocus là leading candidate nhờ generic network evidence đã có, nhưng chưa được chấp nhận
cho tới khi scene adapter, actor-local undo, durable recovery, authorization, load và operations đạt.

Quyết định này thay thế target tldraw trước đó nhưng **chưa phải production approval**. ADR-0034 vẫn
`Proposed`; P5-COLLAB-01 được mở lại thành `IN PROGRESS`, P5-COLLAB-02..20 vẫn bị chặn và production
whiteboard tiếp tục force-off. Không thêm dependency vào `apps/web`, không tạo runtime/migration,
không ghi shared staging và không deploy trong checkpoint này. Exit gate forward-only nằm tại
[P5_COLLAB_01_EXCALIDRAW_ACCEPTANCE.md](P5_COLLAB_01_EXCALIDRAW_ACCEPTANCE.md).

### Retained evidence P5-COLLAB-01 — superseded tldraw candidate ngày 2026-08-18

Isolated tldraw official-sync candidate đã PASS lint/typecheck, 13 unit tests và 15 Playwright tests.
Evidence bao phủ two-browser convergence, actor-local undo/redo, offline merge, SQLite restart,
one-time 30-second grant, exact Origin/document binding, tenant/read-only isolation, replay/revoke,
connection/rate/frame caps, checksum snapshot, corrupt denial, generation swap và stale-writer denial.
Profile 2/10/50 client với fixture 500/500/2.000 shape đều hội tụ và cleanup session về 0; automated
Axe/keyboard/200%/forced-colors/reduced-motion PASS.

Tldraw-only build tách riêng đã PASS client bundle secret/config guard và không kéo Excalidraw/Yjs/
Hocuspocus; `pnpm audit --prod --audit-level high` không có known vulnerability, còn tldraw `5.3.1`
công bố peer range bao phủ React/ReactDOM `19.2.7`. Đây vẫn là local evidence, không phải production
Core API/runtime. [P5_COLLAB_01_AUTOMATED_ACCEPTANCE.md](P5_COLLAB_01_AUTOMATED_ACCEPTANCE.md) ghi exact
commands, số đo và giới hạn.

Các kết quả này chỉ còn là historical comparison/provider-exit evidence. Không mục nào được chuyển
sang PASS cho Excalidraw chỉ vì tldraw đã đạt. Không có thay đổi ở `apps/web`, migration, shared
staging, deploy hoặc feature flag.

### Superseded selection checkpoint P5-COLLAB-01 — tldraw ngày 2026-08-18

Owner từng chọn **tldraw SDK + official self-hosted sync** làm target tiếp theo sau research. Tldraw
store cùng đúng một authoritative sync room cho mỗi document generation là topology đã được kiểm thử;
không ghép Yjs/Hocuspocus hoặc operation log thứ hai vào cùng bảng.

Checkpoint đó chưa bao giờ là production approval và hiện đã được final Excalidraw checkpoint phía
trên thay thế. Trial/commercial license tldraw không được kích hoạt; tldraw chưa được thêm vào
`apps/web`, chưa tạo production service/migration và chưa deploy. Prototype được giữ để đối chiếu,
không phải writer lane hiện hành.

### Checkpoint P5-COLLAB-00 `DONE` ngày 2026-08-18

P5-COLLAB-00 đã bắt đầu bằng source/license audit bốn candidate và prototype cô lập tại
`apps/whiteboard-spike`. tldraw `5.3.1` và Excalidraw `0.18.1` cùng chạy fixture 500/2.000 object,
snapshot envelope/restore-callback smoke, JSON-corruption denial, lazy production build,
control-shell keyboard/Axe, CSS 200%/forced-colors/reduced-motion và ba cold-context load/heap
observations. tldraw 2.000 object biến thiên 2.937–7.806 ms; scene đã thay đổi cùng semantic
object-count/hash recovery chưa đạt. Các engine dependency chỉ nằm
trong research workspace; security resolution dùng bounded workspace overrides và chưa nối
`apps/web`, Core API, migration, shared staging hoặc deploy.

Nhánh Excalidraw có thêm generic Yjs `13.6.27` + Hocuspocus `4.6.0` network evidence: hai client
concurrent convergence, offline/reconnect hai chiều, binary snapshot restore, viewer receive-only,
invalid/cross-tenant credential denial và raw Hocuspocus/WebSocket frame caps đều PASS. Raw frame cap
có thể chặn legitimate full-state resync lớn nên chưa phải semantic complexity budget. Đây chưa phải
scene adapter hoặc TutorHub auth topology; persistence/restart, multi-node và profile 10/50 vẫn mở.

[P5_COLLAB_00_RESEARCH_RESULTS.md](P5_COLLAB_00_RESEARCH_RESULTS.md) ghi evidence/limitation và ma trận
tạm thời; [ADR-0034](adr/0034-whiteboard-engine-document-authority-and-collaboration-topology.md) giữ
`Proposed`, không chọn production engine. [PHASE_5_BACKLOG.md](PHASE_5_BACKLOG.md) đã tách task
P5-COLLAB-01..20. P5-COLLAB-00 kết thúc đúng phạm vi research với hai finalist và không có production
winner; engine-native two-browser convergence/actor-local undo, durable recovery, exact
grant/revoke/origin/rate/quota, 10/50 profile, manual NVDA và owner approval license/cost/runtime là
hard gate của P5-COLLAB-01.
Bundle guard còn chặn upstream Excalidraw do public Google API key cùng Firebase/collaboration config
được nhúng trong package build. Các Radix dependency được Excalidraw pin cũng chỉ công bố peer range
đến React 18, chưa bao phủ React 19.2.7 của TutorHub. Production audit riêng đã sạch nhưng full
workspace dev audit còn baseline ngoài spike.

### Checkpoint P4-12 `DONE` và Phase 4 closure ngày 2026-08-16

P4-12 đã đóng source-resolver/product-launch gap cho ClassSession/StudyMeeting, fail closed
missing/foreign/non-member và loại P1 route khi P4 feature bật. Candidate đầu `fb2df3e` không được
dùng vì Verify fail; safety candidate `3cd6448` PASS Verify `31932897680`, Security
`31932897725`, còn final admission-race fix `cca93c5` PASS Verify `31946763549`, Security
`31946763545`, Browser E2E và Cloudflare Pages `95164026803`.

P4-12 không có migration mới; disposable/shared giữ `36 false`, không rollback. Disposable exact
ACL và resolver/authority/concurrency/privacy PASS; final disposable snapshot `dirty=false` và
retention violation `0`. Teacher Chrome + Student Edge PASS official lobby/admit, hai participant,
controlled end và terminal cleanup. Organization Admin đã tắt cả hai media capability; final shared
read-only snapshot PASS với `ledger=36`, `dirty=false`, diagnostics `52`, expired/retention violation
`0`, enabled media override `0`. Safari/VoiceOver, physical Firefox và low-end vẫn `UNAVAILABLE`.

Phase 4 đã `DONE`; biên bản tại [PHASE_4_COMPLETION.md](PHASE_4_COMPLETION.md). Phase 3 deferred
carry-over tiếp tục giữ nguyên và task kế tiếp là P5-COLLAB-00 research spike, chưa cho phép thêm
production whiteboard/collaboration dependency trước evidence và ADR.

### Checkpoint P4-11 `DONE` ngày 2026-08-16

Acceptance contract đã được khóa tại
[P4_11_STAGING_ACCEPTANCE.md](P4_11_STAGING_ACCEPTANCE.md): physical Chrome/Edge/Firefox Windows,
Safari macOS, standard/low-end 360p/540p/720p, NVDA/VoiceOver, profile 25 trước 50, Core API health,
provider outage/recovery/temporary-key rotation và optional-effect `None` fallback đều có exact
PASS/FAIL boundary. Playwright supplement chạy full deterministic matrix trên Chromium/Firefox và
P4-03 prejoin trên WebKit; LiveKit fake-room helper cần `canvas.captureStream` nên không được dùng để
suy Safari room PASS. Source evidence không thay physical Safari/Edge hoặc support statement.

Candidate ban đầu bổ sung config browser supplement, deterministic local unreachable-provider gate
và isolated LiveKit load harness. Provider harness chỉ nhận profile 25/50, giữ tải 120 giây, synthetic
opaque identities, exact quota confirmation và từ chối database/shared-stage variables; output chỉ có
bounded metrics cùng cleanup boolean. P4-11 không có migration, không cần Neon disposable, không bật
media feature và chưa deploy. Các gate chưa chạy vẫn là `PENDING/UNVERIFIED`, không ghi PASS sớm.

Scoped local evidence đã PASS: browser supplement `54/54` gồm Chromium `24/24`, Firefox `24/24` và
WebKit prejoin `6/6`; deterministic unreachable-provider; Prettier, lint, E2E typecheck, Go media
unit/integration compile và integration vet. Windows sandbox ban đầu chặn Firefox tab subprocess;
exact rerun ngoài sandbox PASS. Full `pnpm verify` trước provider refinement PASS trong 218,1 giây,
gồm API client `53/53`, web `69/69` files và `437/437` tests, build/security cùng toàn bộ Go test/vet.
Exact implementation candidate `50c256eb29bb0438016690a91803c302ac6e0a02` PASS GitHub Verify
`31891519968` và Security `31891520024`. Windows 11 Chrome/Edge physical devices/accessibility sau
đó PASS 10/10 ở local evidence. Sustained active-room outage/existing-room recovery cũng PASS ngày
2026-08-16; final candidate local verify và exact GitHub Verify/Security đều PASS, nên P4-11 đã
chuyển `IN PROGRESS -> VERIFY -> DONE`.

Windows installed-browser automated supplement sau đó PASS `48/48` trong `84.1 s`: Chrome
`151.0.7922.138` đạt `24/24`, Edge `151.0.4129.78` đạt `24/24`, gồm deterministic permission/prejoin,
layout 2/5/25/50, pagination/focus, 320px/200%, Axe, forced-colors, reduced-motion và
roster/signals/moderation. Host là Windows 11 build `26200`, i5-13450HX, RAM `15.7 GiB`, Intel UHD +
RTX 3050 6GB; NVDA `2026.1.1` có cài. Đây không thay physical webcam/headset/NVDA speech; macOS/Safari,
Firefox cài thật và máy low-end không có trong lượt này nên giữ `UNAVAILABLE/UNVERIFIED`.

Isolated LiveKit profile 25 đã PASS sau khi health warm-up tách cold start khỏi load window, synthetic
publisher phát ngay khi kết nối và các load client dùng relay-only managed TURN: `25/25` join,
connect p95 `4331 ms`, TTM p95 `6021 ms`, `24/24` delivery, sustain `120 s`; Core API `126` probe,
`0` failure, p95 `426 ms`; provider room cleanup về `0`. Active heap/goroutine delta là
`70593368/1175`, sau cleanup + GC là `26133368/1`; cần profile 50 để so slope trước khi khóa cap.
Post-refinement format, E2E typecheck, deterministic outage, integration-tag test/vet, security
`24/24`, diff-check và candidate secret scan đều PASS.

Isolated LiveKit profile 50 cũng PASS: `50/50` join, connect p95 `6761 ms`, TTM p95 `8190 ms`,
`49/49` delivery, sustain `120 s`; Core API `128` probe, `0` failure, p95 `658 ms`; cleanup về `0`.
Active heap/goroutine delta là `93658344/2350`, sau cleanup + GC là `53639968/1`. Maximum tested cap
hiện là `50`; load 25/50 đã PASS, nhưng CPU/network/provider dashboard và physical/outage gates chưa
được suy PASS.

Isolated provider resilience cũng PASS với logger privacy đã khóa trước Room construction: 10/10
join/leave cycle đều room/participant cleanup về `0`, post-cleanup heap/goroutine delta là
`634632/1`; credential cố ý sai fail closed thành typed unavailable mà không làm gián đoạn room hiện
hữu, provider hợp lệ tạo/cleanup successor smoke thành công. Rate-limit/credential HTTP mapping và
issuer/provider normalization scoped tests PASS, TTL vẫn 5 phút.

Actual isolated credential rotation sau đó PASS trên project `tutorhub-v2-p411-load`, evidence ghi
lúc `2026-08-15T22:34:12+07:00`: key mới pre-revoke tạo/cleanup room về `0`; sau khi owner revoke key
cũ, credential cũ fail closed thành typed unavailable và không tạo room; credential mới tiếp tục
tạo/cleanup room về `0`. Probe nạp hai file local Git-ignored trong process riêng, không in URL/key/
secret. Owner đã xóa file credential cũ sau khi evidence được chốt; physical A/V/accessibility đã
được đóng ở physical matrix 10/10.

Profile 50 được chạy lại cùng host sampler `61` mẫu và tiếp tục PASS: `50/50` join, connect/TTM p95
`7711/8679 ms`, `49/49` delivery, `132` health probe không lỗi, cleanup `0`; CPU tổng peak `48%`,
network tổng peak `2263941 B/s`, free RAM tối thiểu `6201416 KiB`. Các số host-wide này không thay
LiveKit dashboard. Final pre-commit candidate `pnpm verify` PASS trong `173.3 s`;
format/generated drift, local infra, security `24/24`, lint/typecheck/test/build/Storybook/bundle
security và toàn bộ Go test/vet đều xanh.

LiveKit Cloud Overview evidence sau đó PASS trên đúng project test với filter `Past 7 days`:
connection success `99.7%`, Windows `100%`, TURN/UDP `71.1%/28.9%`, `428` WebRTC participant-minutes;
bucket `20:00-21:00` ngày 2026-08-15 có project-level max active participants `150`, downstream/
upstream `55.18/2.8 MB`. Dashboard ghi `14` room session, average room size `19`, duration `1` phút.
Đây là aggregate nhiều session test, không đổi maximum tested classroom cap `50`. Privacy review ba
ảnh PASS: không có key/secret/token, participant identity hay session detail.

Physical Chrome/Edge + NVDA harness local-only hiện đã được triển khai: Go boundary bind đúng
`127.0.0.1:4179`, chỉ nhận Origin Vite loopback, tự nạp file LiveKit ignored mà không log giá trị,
cấp token 10 phút vào memory và từ chối cleanup khi participant còn hoạt động. Vite có entry riêng
chỉ cho development, explicit permission/preview, camera/mic/speaker selection, speaker test và
publish profile thật 720p/540p/360p; classroom shell dùng LiveKit thật, còn hand/reaction/moderation
được gắn nhãn projection mô phỏng chỉ để kiểm tra NVDA. Go boundary test, web typecheck và lint PASS.
Web regression `437/437` và production build PASS; exact exclusion probe xác nhận physical entry
không xuất hiện trong production output. Read-only LiveKit test smoke cũng PASS với trạng thái sạch
`room_exists=false`, `participant_count=0`, `cleanup_zero=true`, không tạo room. Exact launcher smoke
trả page `200`, preflight `204`, exact CORS PASS và không để port listener sau khi dừng.

Bốn physical paired round ở profile 720p được owner xác nhận PASS ngày 2026-08-16. Vòng 1 gồm typed
`media_device_busy_or_unreadable` đúng lúc Chrome giữ webcam, retry thành công sau khi giải phóng
camera, speaker test và cleanup `room_exists=false`, `participant_count=0`, `cleanup_zero=true`;
không đưa ảnh nguồn có device label thật vào repository. Vòng 2 + NVDA PASS heading navigation,
keyboard controls, hand/reaction/moderation state và live-region announcements, rồi cleanup zero.
Vòng 3 share/layout PASS picker cancel, start/stop, remote visibility, Grid/Speaker/Presentation,
pin/unpin, roster và cleanup zero. Vòng 4 reconnect PASS sau network loss 10-15 giây: UI/NVDA
`reconnecting`, A/V tự khôi phục, không duplicate participant/phòng, Leave và cleanup zero PASS.
Physical paired 540p round 5/10 media controls sau đó được owner xác nhận PASS: mute/unmute, camera
off/on, remote audio duy trì 30 giây khi video tắt, video phục hồi, không duplicate participant và
cleanup zero. Round 6/10 device recovery ở 540p cũng được owner xác nhận PASS: device-change/recovery,
trạng thái UI, media recovery không duplicate participant và cleanup zero đều đạt. Round 7/10 540p
reflow/keyboard tiếp tục PASS ở 200% zoom/narrow viewport, focus-visible, keyboard traversal không
trap, media/Leave còn dùng được và cleanup zero. Round 8/10 degraded audio-only ở 360p cũng được
owner xác nhận PASS: remote audio/controls duy trì khi camera tắt 60 giây, video phục hồi không
duplicate participant và cleanup zero. Round 9/10 360p forced-colors/reduced-motion tiếp tục PASS
cho contrast, text/focus/control/state visibility, keyboard/media operation và cleanup zero. Evidence
physical Windows 11 Chrome/Edge hoàn tất ở round 10/10 360p lifecycle cleanup: teacher-first Leave
không auto-rejoin, remaining participant/media tiếp tục hoạt động, final Leave tắt camera/mic/share
indicator và bounded cleanup trả zero. Physical distribution đạt `10/10` (`4×720p`, `3×540p`,
`3×360p`). Firefox Windows, Safari/VoiceOver macOS và low-end vẫn `UNAVAILABLE`.

Sustained active-room outage/recovery PASS ngày 2026-08-16: hai participant cùng ở exact room trước
khi temporary key bị revoke; boundary và old-key probe fail closed thành typed unavailable, không tạo
room mới. Wi-Fi loss 120 giây đưa UI vào `reconnecting`, sau đó terminal/prejoin và không auto-rejoin;
manual retry bằng revoked key bị `401/503` từ chối. Recovery credential cleanup exact opaque room về
`room_exists=false`, `participant_count=0`, `cleanup_zero=true`; successor/post-rotation probe và
recovery/concurrency/idempotency regressions PASS. Không lưu screenshot DevTools/token fragment.
Final candidate local verify sau đó PASS trong `171 s`: web `70/70` files, `438/438` tests,
format/API/lint/typecheck/build/Storybook/security và toàn bộ Go test/vet xanh; candidate secret scan
không có `.env`, ảnh, cache hoặc high-risk pattern. Candidate `abf4eb7a1bb3bd5ba280ed07a5132583844021e7`
PASS Verify `31928773967`; Security `31928773979` chỉ phát hiện hai synthetic participant UUID là
`generic-api-key` false positive. Fix `edecf84ecc45ae4c290e5b76df6ffc5b0a6bcfa9` loại literal khỏi
harness, dùng participant key do boundary trả về và chỉ ignore hai historical fingerprint chính xác.
Exact fix candidate PASS Verify `31929104866` và Security `31929104924`; secret scan báo
`No leaks detected`. P4-11 chuyển
`IN PROGRESS -> VERIFY -> DONE`; không migration, shared database write, deploy hoặc feature enable.

### Checkpoint P4-10 `DONE` ngày 2026-08-15

ADR-0033 đã khóa telemetry schema hữu hạn, no-raw-data privacy boundary, retention đúng 30 ngày,
role-separated maintenance purge và Organization Admin-only audited export. Forward migration
`000036_media_join_diagnostics` thêm exact tenant/space/room/participant FK, idempotent event,
PUBLIC zero privilege và bounded `SECURITY DEFINER ... SKIP LOCKED` purge. Core API re-resolve actor
thay vì nhận identity từ client; export chỉ trả tenant-scoped pseudonym, enum/duration/timestamp và
aggregate join success, p95 time-to-media, reconnect outcome.

Web phát diagnostics best-effort ở join/credential/media/reconnect/disconnect/leave, không chặn
LiveKit flow, URL hoặc storage. Organization Admin có panel 24 giờ với loading/error/retry và redacted
JSON download. Full `pnpm verify` và integration-tag compile PASS; API client `53/53`, web
`437/437` tests, all package build/security và Go test/vet đều xanh. Neon disposable sau đó PASS
owner boundary, forward-only/idempotent `35 false -> 36 false -> 36 false`, exact runtime/PUBLIC/
maintenance ACL, retention/metrics/tenant isolation và `SKIP LOCKED`. Focused P4-10 đạt `4/4`;
retained media đạt đủ `11/11` nhóm sau khi harness được nâng latest ledger 36 và rate-window fixture
được cô lập. Final read-only snapshot giữ `36 dirty=false`, diagnostics/expired/retention violation
đều `0`, media deployment guard force-off; không rollback và branch được giữ lại.

Exact candidate `c960f77753fa14475b84e7f0e0242bfcc458dacc` PASS Verify `31881117029`,
Security `31881116916`, Browser E2E và Cloudflare Pages check. Shared owner preflight PASS ở
`35 dirty=false`; forward-only/idempotent đạt `35 false -> 36 false -> 36 false`, exact
runtime/PUBLIC/maintenance/dependency ACL và read-only snapshot đều xanh. Render deployment
`dep-da04pjegekts7395k1h0` đạt `Live`; Cloudflare deployment
`b8a42033-ce9a-486b-aa1b-f9d0302452c7` chạy đúng exact SHA.

Live HTTP/privacy đạt `10/10`; Admin xác nhận hai media feature vẫn tắt, synthetic MediaSpace bị
conceal, workspace/concealment accessibility lần lượt `52/52` và `11/11`, không duplicate ID,
media resource hoặc console warning/error. Post-live shared snapshot giữ `36 dirty=false`, media
force-off và diagnostics/expired/retention violation đều `0`. Không rollback, không temporary-enable
capability và disposable branch tiếp tục được giữ lại. P4-10 chuyển `VERIFY -> DONE`; physical
browser/device, 25/50 load, provider-outage và optional-effect gates thuộc P4-11. Runbook:
[P4_10_STAGING_ACCEPTANCE.md](P4_10_STAGING_ACCEPTANCE.md).

### Checkpoint P4-09 `DONE` ngày 2026-08-15

ADR-0032 đã chốt ba luồng riêng: LiveKit transient reconnect không gọi lại TutorHub API; terminal
disconnect xóa credential rồi tải lại server authority; provider room failure tạo successor
RoomInstance bằng recovery command thay vì nhân đôi MediaSpace. Forward migration
`000035_media_room_recovery` chỉ mở rộng exact receipt allowlist/result invariant, không thêm runtime
privilege. Core API khóa exact latest failed attempt, space/source/feature/current actor authority và
one-active-instance barrier; provider call vẫn chạy sau transaction. Signed `room_finished` chuyển
active/provisioning instance cùng participant còn hoạt động sang failed bounded để host có thể recovery.

Web đã phân loại terminal disconnect theo LiveKit reason, không auto-rejoin khi bị remove, room bị
đóng/xóa, duplicate identity hoặc người dùng tự rời. Network/unknown chỉ quay lại prejoin sau khi GET
MediaSpace còn xác nhận open + active room. Audio-only là one-way camera shutdown: microphone, remote
audio và leave vẫn hoạt động, camera không tự bật lại khi chất lượng phục hồi.

Local candidate PASS `pnpm verify`: web `67/67` files, `431/431` tests; API client `7/7` files,
`52/52` tests; format, OpenAPI generated drift, lint, typecheck, build, Storybook, security bundle và
Go test/vet đều xanh. Focused P4-09 integration-tag compile/vet và `git diff --check` cũng PASS.

Neon disposable owner preflight PASS ở `34 dirty=false` với ba principal tách biệt trên cùng exact
branch/database. Migration chạy forward-only/idempotent `34 false -> 35 false -> 35 false`; không
rollback. Recovery concurrency tạo đúng một successor, replay hội tụ, foreign tenant bị conceal và
lock thắng. Exact runtime/PUBLIC/maintenance/dependency ACL cùng toàn bộ `9/9` media PostgreSQL
regression programs PASS. Regression P4-02 đã được cập nhật theo semantics mới: signed
`room_finished` chuyển active RoomInstance và active participant sang `failed`, còn participant đã
`left` giữ nguyên. Final read-only snapshot PASS tại `35 dirty=false`, effective media feature
force-off, recovery receipt/event cân bằng `1/1`; retained override/active intent được báo cáo bounded
thay vì xóa. Disposable branch vẫn được giữ lại.

Exact final candidate `fe33ffaba19d8f82f2034ddeb4b16d4e919e5014` PASS Verify
`31868991020`, Security `31868991007`, Browser E2E và Cloudflare Pages. Shared staging PASS owner
preflight `34 dirty=false`, forward-only/idempotent `34 false -> 35 false -> 35 false`, exact ACL và
zero-side-effect snapshot. Render `dep-da00d7dbedkc739jgt60` đạt `Live`; Cloudflare preview
`https://2a8eed45.tutorhub-web.pages.dev` success cùng SHA. Live public/anonymous HTTP đạt `10/10`;
Admin xác nhận hai media feature vẫn off và synthetic space được conceal. Workspace accessibility
đạt `53/53`, concealment `12/12`, không duplicate ID/media resource/console issue. Post-live DB vẫn
`35 dirty=false`, media force-off, `recovery_side_effects=0`. Không rollback hoặc temporary-enable;
P4-09 chuyển `IN PROGRESS -> VERIFY -> DONE`. Evidence:
[P4_09_STAGING_ACCEPTANCE.md](P4_09_STAGING_ACCEPTANCE.md).

### Checkpoint P4-07 `DONE` ngày 2026-08-14

ADR-0030 và OpenAPI chốt PostgreSQL/Core API là authority; browser chỉ gửi opaque participant key và
chỉ render server-projected operations. Forward migration `000033_media_moderation_commands` thêm
assignment co-host đúng tenant/space/RoomInstance, durable provider-effect receipt, PUBLIC zero
privilege và fail-closed down guard khi còn co-host động hoặc effect bắt buộc chưa hội tụ.

Core API đã có exact matrix cho host/co-host/TA/attendee/safety-admin, expected space/room/projection
version, stable idempotency và cùng effective-role resolver cho moderation/signal/lobby/credential.
Lock/unlock, promote/demote, remote mute, remove và end đều tái xác thực tenant/source/room/target;
không có remote unmute. Safety-admin chỉ được remove với bounded reason/audit, không được tự nhận
quyền tham gia. PostgreSQL actor/room/operation-family rate limit dùng database clock, trả exact
`429`/`Retry-After` và fail closed.

Provider call chạy sau transaction. Durable reconciler dùng `FOR UPDATE SKIP LOCKED`, lease/CAS,
bounded retry và giữ nguyên actor chỉ làm audit metadata; actor bị vô hiệu hóa không làm stranded
effect. End-room provider failure có typed `503` nói rõ business đã commit mà không tuyên bố provider
success; UI chỉ nhận trạng thái này khi exact status/space/payload khớp, còn generic `503` vẫn fail.
UI có confirmation, one-way mute language, focus return, keyboard/zoom/reduced-motion/forced-colors
và loading/forbidden/stale/provider-pending/reconcile/terminal states.

Full `pnpm verify` PASS: web `66/66` files, `424/424` tests; API client `7/7` files, `52/52` tests;
toàn bộ lint/typecheck/build/Storybook/security và Go test/vet đều xanh. Focused Go, integration-tag
compile/vet, OpenAPI generation, format và diff check PASS; deterministic P4-07 Playwright/Axe fixture
PASS `4/4`. Opt-in harness cho mute/remove/delete thật và NotFound replay PASS trên isolated LiveKit
test resource. Neon disposable owner preflight, forward-only `32 false -> 33 false -> 33 false`, exact
runtime/PUBLIC/maintenance/dependency ACL, P4-07 authority/concurrency và toàn bộ `9/9` media
PostgreSQL regression programs đều PASS. Final disposable snapshot giữ `33 false`, feature effective
force-off và `unsafe_unresolved_effects=0`; retained audit fixtures được báo cáo thay vì xóa.

Exact runtime candidate `2c309eabed9a4b8425f12895df071ee5f06edfb0` đã commit/push trực tiếp
`main`. GitHub Verify `31814509810` và Security `31814509808` đều PASS trên đúng SHA. Shared owner
preflight PASS tại `ledger=32 dirty=false three_principals=true url_boundary=true media_features=false`;
migration chạy forward-only `32 false -> 33 false -> 33 false`, lần chạy lại idempotent, exact ACL
PASS. Read-only snapshot trước deploy giữ
`ledger=33 dirty=false media_features=false moderation_side_effects=0`.

Render deployment `dep-d9vjhvp5efls73ea5l3g` đạt `Live` trên exact runtime candidate; Cloudflare
Pages deployment `1b935dc9-7498-4a3c-81c6-2571ca080c53` cũng thành công trên cùng SHA. Public
health/readiness/status đạt `6/6`, anonymous moderation privacy đạt `10/10`, tổng cộng `16/16` live
HTTP probes. Authenticated Organization Admin xác nhận cả hai media capability vẫn off và synthetic
prejoin được conceal. Browser acceptance đạt `main=1`, `h1=1`, `nav=1`, `12/12` exposed controls có
accessible name; duplicate ID, media/provider reference, device control, console warning và console
error đều bằng `0`.

Post-live read-only snapshot tiếp tục giữ
`ledger=33 dirty=false media_features=false moderation_side_effects=0`; toàn bộ bounded P4-07 count và
side effect đều bằng `0`. Không temporary-enable capability, không rollback; disposable branch được
giữ lại, `CanPublishData=false` và cả hai media capability tiếp tục deployment-force-off. P4-07 chuyển
`IN PROGRESS -> VERIFY -> DONE`; physical/manual browser-device, 25/50 provider load, sustained outage
và optional-effect gates vẫn `UNVERIFIED — P4-11`, không được suy PASS từ slice này. Evidence:
[P4_07_STAGING_ACCEPTANCE.md](P4_07_STAGING_ACCEPTANCE.md).

### Checkpoint P4-08 `DONE` ngày 2026-08-15

ADR-0013/0025 đã được review/amend: room chat là kind thứ ba của canonical conversation aggregate,
liên kết một-một với MediaSpace và tiếp tục dùng messages/message_receipts của P3-07A. Forward
migration `000034_persistent_room_conversations` thêm tenant-composite FK, partial unique index và
shape constraint; không tạo bảng chat song song, không lưu LiveKit DataChannel/provider content.

Core API đã có endpoint ensure room conversation, tenant/source concealment và write barrier khóa
MediaSpace -> source -> active RoomInstance -> ParticipantSession trước conversation mutation.
Official room đọc theo current `class.view`; StudyMeeting đọc theo owner/active explicit member.
Write chỉ mở khi source cho phép, MediaSpace `open` và participant còn
`admitted|joining|connected|reconnecting`; room end hoặc participant `left|removed|failed` chuyển ngay
sang read-only. Exact idempotent replay vẫn đọc lại committed row nên reconnect không nhân đôi message.

Classroom shell đã có labelled chat drawer dùng lại ConversationMessages, unread/read, pagination,
sanitization và composer; loading/empty/error/forbidden/retry, focus return và long-content wrapping đã
có automated coverage. Full local verify gates, OpenAPI/generated client, integration-tag compile/vet
và toàn bộ web test `67/67` files, `430/430` tests đã PASS. Neon disposable PASS owner preflight
`33 dirty=false`, forward-only/idempotent `33 false -> 34 false -> 34 false`, exact runtime/PUBLIC và
dependency column ACL, canonical concurrency, tenant/source/member authority, removal-vs-send barrier,
ended-room replay cùng privacy. Final snapshot giữ `ledger=34 dirty=false`,
`room_conversations=2`, `retained_enabled_media_overrides=2`; không rollback và disposable branch vẫn
được giữ. Exact candidate `fd2c3fc70f7e32c252523367e8aa56e8b466b810` PASS GitHub Verify
`31858451744` và Security `31858451822`. Shared owner preflight PASS trước forward-only
`33 false -> 34 false -> 34 false`; exact runtime/PUBLIC ACL, final và post-live zero-side-effect
snapshots đều PASS tại `ledger=34 dirty=false`, `room_conversations=0` và
`enabled_media_overrides=0`.

Render deployment `dep-d9vsqjojo6nc73d6f6n0` đạt `Live` đúng SHA; Cloudflare Pages deployment
`d64338e9-8116-4021-8f5e-90e261868ecb` success trên cùng candidate. Live HTTP acceptance đạt
`10/10`. Organization Admin xác nhận hai media capability vẫn off; synthetic MediaSpace được
conceal mà không render chat/device/LiveKit resource. Workspace có `53/53` và concealment có
`11/11` exposed controls mang accessible name; mỗi trang có đúng một `main`, `h1`, `nav`, không
duplicate ID và không console warning/error. Không temporary-enable capability, không rollback;
disposable branch vẫn được giữ. P4-08 chuyển `IN PROGRESS -> VERIFY -> DONE`; P4-09 hiện đang
`VERIFY`. Evidence/runbook: [P4_08_STAGING_ACCEPTANCE.md](P4_08_STAGING_ACCEPTANCE.md).

### Checkpoint P4-06 `DONE` ngày 2026-08-13

Local candidate đã thay roster fallback của P4-05 bằng projection có version do Core API/PostgreSQL
sở hữu. Forward migration `000032_media_participant_signals` bổ sung opaque participant key,
monotonic roster/signal sequence, hand state, reaction event TTL 10 giây và idempotency receipt giữ
24 giờ với composite same-tenant FK/PUBLIC zero privilege. Hai bounded maintenance function dùng
`SECURITY DEFINER`, static search path và `FOR UPDATE SKIP LOCKED`; Core API runtime không có direct
table `DELETE`. Neon disposable và shared staging đều đã chạy forward-only
`31 false -> 32 false -> 32 false`; không rollback.

Contract/API mới cung cấp bounded snapshot tối đa 50 participant và typed hand/reaction mutation.
Mọi mutation reauthorize current tenant/source/active ParticipantSession, dùng expected versions,
stable idempotency, shared-read/exclusive-write tenant lock, PostgreSQL-authoritative timestamp,
server FIFO, moderator lower-one/lower-all và PostgreSQL cross-instance rate limit. Projection không
trả email, user/session/join/provider ID; LiveKit chỉ nhận signed opaque
`tutorhub.participant_key`, giữ `CanPublishData=false` và cấm client tự sửa metadata.

Classroom shell đã dùng canonical roster sequence/key cho grid, roster drawer, hand queue, six-reaction
allowlist, tối đa 3 visual cluster nhưng vẫn giữ bounded summary, 2 giây polling/resync và các trạng
thái loading/error/retry/rate-limit. Reduced-motion, forced-colors, keyboard và polite live-region
đã có automated coverage. Exact full `pnpm verify` PASS trong `92.4 s`: web `64/64` files và `400/400` tests,
API client `50/50`, toàn bộ Go test/vet, lint/typecheck/build/Storybook/security đều xanh;
PostgreSQL integration-tag compile/vet cũng PASS. Vite-only Playwright/Axe production-shell fixture
đạt P4-06 `7/7`; combined P4-05/P4-06 đạt `14 passed`, `1` isolated provider test được skip đúng cấu
hình.

Neon disposable đã PASS read-only owner preflight với ba principal riêng biệt: direct owner và
maintenance, pooled runtime trên cùng endpoint/database, bắt đầu ở ledger `31 false`. Exact runtime,
PUBLIC, maintenance và dependency ACL đều PASS. PostgreSQL gates xác nhận tenant/source/participant
authorization, privacy/opaque key, roster/FIFO/idempotency/lower/terminal cleanup, receipt replay
24 giờ, reaction TTL/grouping/allowlist, cross-instance limits actor `3/5 s` + `20/60 s` và room
`100/5 s`, shared/exclusive locks, invalid purge batch, future preservation và two-transaction
`SKIP LOCKED`. Harness được harden bằng explicit timestamp cast, dependency-ordered cleanup,
deterministic rate windows và confirmation/pre-postflight riêng P4-06. Final disposable snapshot giữ
`32 false`, hai media feature force-off, P4-06 side-effect count `0`; disposable branch được giữ lại.

Exact candidate `d773641f796076b90f31a876ee840a427db43372` đã commit/push trực tiếp `main` và
PASS GitHub Verify/Security. Shared owner preflight sau đó PASS; migration forward-only giữ chuỗi
`31 false -> 32 false -> 32 false`, exact runtime/PUBLIC/maintenance ACL và final read-only snapshot
đều PASS. Hai media feature tiếp tục force-off, toàn bộ bounded P4-06 business count giữ `0` và không
có rollback.

Render deployment `dep-d9ul9q6417fc738gfa3g` đã `Live` đúng candidate; Cloudflare Pages cũng chạy
exact `d773641f`. Public health/readiness/status, anonymous privacy/concealment, authenticated
feature-off, automated browser accessibility/privacy/network và no-side-effect acceptance đều PASS;
không temporary-enable capability hoặc chạy positive signal canary trên shared. Post-live snapshot
giữ ledger/ACL/feature/count như trước live.

P4-06 chuyển `IN PROGRESS -> VERIFY -> DONE`; P4-07 là task `TODO` runnable tiếp theo. Physical/
manual browser-device, 25/50 provider load, outage và optional-effect gates tiếp tục
`UNVERIFIED — P4-11`, không được suy PASS từ P4-06. Evidence:
[P4_06_STAGING_ACCEPTANCE.md](P4_06_STAGING_ACCEPTANCE.md).

### Checkpoint P4-05 `DONE` ngày 2026-08-12

Canonical room đã được tách khỏi prejoin thành lazy route riêng và dùng custom LiveKit shell thay
cho prebuilt conference UI. Local slice hiện có stage/toolbar/participant rail và responsive drawer;
Grid/Active speaker/Presentation; grid cap `12/6/4`, rail tối đa `6`, local pin, hysteresis
`800/2500/1500 ms` và deterministic screen-share restore. Publish controls chiếu đúng credential
grants; `autoSubscribe=false`, remote audio/video được subscribe thủ công theo bounded projection,
hidden presenter camera/off-page video bị gỡ subscription và listen-only không gọi publish API.
Trong khi feature còn deployment-force-off, participant dùng opaque local-first session-local append-stable
fallback không đọc provider identity/join time; canonical server roster sequence/key thuộc P4-06
và bắt buộc trước feature enable.
Deterministic degradation đã có đủ chuỗi normal -> reduced video -> lower quality -> stage-only ->
audio-only với cửa sổ xuống cấp `5 s`, phục hồi `15 s`, ưu tiên presentation và giữ audio/control.

Device selector chỉ mount sau explicit mở panel và không enumerate input device khi grant publish
false. LiveKit/component logger bị tắt ở canonical room, provider identity không render vào DOM,
terminal leave/disconnect/error là first-wins và pending camera/mic/share/device promise bị invalidate
khi leave/unmount. TutorHub sở hữu trực tiếp `RoomContext`/connect/publish/disconnect; Room chỉ được tạo
sau StrictMode commit, synthetic cleanup không disconnect, terminal callback cũ không thể đổi scope mới
và wrapper/session cleanup dùng chung một idempotent disconnect lifecycle. Production baseline tiếp tục
chỉ có `effect=None`; không thêm processor/model/WASM, không migration/OpenAPI/schema/ACL delta và
không bật media capability.

Focused P4-05/P4-03 regression tests đạt `76/76`; full web đạt `62` files/`376` tests. Targeted/full
web lint, TypeScript web/E2E typecheck, production build, Vite-only Chromium regression P4-03/P4-04/
P4-05 `16/16`, Playwright P4-05 `7/7`, Prettier/diff check, client bundle security `20` files, exact
local security suite `24/24` và diff/secret-marker audit trên `29-file` pre-hotfix candidate cùng
`2-file` hotfix đều PASS. Rolldown tách LiveKit
thành vendor chunk chỉ được
static-import bởi room routes; app entry và canonical prejoin không static-import SDK. Application
room chunk hiện `38.02 kB` raw/`11.93 kB` gzip dưới budget `45/15 kB`; tổng room application +
LiveKit vendor + CSS là `642.90/173.66 kB`, dưới budget `700/190 kB`.

Neon disposable read-only đã PASS với endpoint boundary riêng, ledger `31 false`, `dirty=false`, hai
media feature effective false và exact runtime ACL; `53` historic enabled override rows được giữ
nguyên vì deployment guard vẫn force-off. Không có migration, rollback, ACL provision, seed hoặc
mutation. Isolated LiveKit Go two-participant grant matrix đạt `2/2`; Chromium actual-media gate đạt
`1/1` khi publisher và subscribe-only subscriber đều mount real `ClassroomLiveKitRoom`: subscriber
nhận remote camera/audio và chỉ nhận screen share sau explicit action; signed grant matrix chặn data,
privacy check PASS, mọi captured track `ended`, remote media detach khi Leave và exact room cleanup về `0`.

Exact runtime candidate `dcbdfef3c209a7c6d17197ccbcf737b58cd9e315` sửa fail-closed response
contract để auth failure chỉ ghi một Problem Details, sau khi live probe phát hiện response cũ nối
`401` và `403`. Focused MediaSpace regression, toàn bộ Go packages và `pnpm verify` PASS. GitHub
Verify `31598671906`, Security `31598671939` và Cloudflare deployment
`e2e72ca9-0173-4f2c-8221-f14203551c42` đều PASS; Render deployment
`dep-d9u6sdbm8hqs73em447g` Live đúng SHA. Public/anonymous matrix đạt `13/13`; authenticated
Organization Admin xác nhận hai media feature vẫn off, synthetic route fail closed và production
resource audit không tải LiveKit/effect/model. Shared before/after read-only snapshot giống nhau:
ledger `31 false`, exact ACL, mọi media aggregate/outbox/audit count không đổi.

P4-05 chuyển `IN PROGRESS -> VERIFY -> DONE`. P4-06 là task runnable tiếp theo. Physical device
indicator, browser/hardware/load, provider-outage và optional-effect matrix tiếp tục
`UNVERIFIED — P4-11`. Evidence ledger:
[P4_05_STAGING_ACCEPTANCE.md](P4_05_STAGING_ACCEPTANCE.md).

### Checkpoint P4-04 `DONE` ngày 2026-08-10

P4-04 local candidate đã thêm contract/API cho self join-attempt poll/cancel, moderator admission
queue cùng admit/deny/restore và explicit same-tenant StudyMeeting member list/invite/revoke/restore.
Core API reauthorize current tenant/source/membership, bind exact MediaSpace/RoomInstance/actor,
dùng expected version + idempotency receipt + CAS và giữ lock order cho race admit/deny/end/cancel/
timeout. Denied/removed member chỉ có thể rejoin sau explicit restore; waiting participant không có
provider credential/connection và device/effect state không đổi admission hoặc capacity.

Forward migration `000031_media_lobby_admission_restore` mở rộng exact receipt-operation allowlist
và thêm participant rejoin-restore marker cùng same-tenant FK/check/partial index. Migration không
revive terminal session hoặc mở public/anonymous authority. Raw email
chỉ là exact lookup input cho invite; projection, audit/outbox và log không lưu email, token,
provider/device identifier hoặc media content.

Web có waiting timeout/cancel/retry cùng denied/cancelled/meeting-ended/provider-unavailable states,
moderator lobby và invite panel fail-closed, bounded focus/error/empty/forbidden handling và không
enumerate tenant roster. Local evidence hiện có: OpenAPI generation/check PASS; API client `7` files/
`49` tests; web typecheck và `59` files/`305` tests PASS; focused P4-04 web `23/23`, targeted lint/build/
E2E typecheck/format/diff PASS; Go test/vet cùng integration-tag compile PASS. Isolated P4-04
Playwright đạt `3/3`; security/static sign-off cho deployment guard, audit, exact ACL columns,
lock/TTL/privacy/restore PASS. Full exact `pnpm verify` PASS với workspace-local Go cache;
integration compile không phải bằng chứng PostgreSQL runtime.

Neon disposable đã PASS owner preflight, forward-only `30 false -> 31 false -> 31 false`, exact
runtime/default/future-table ACL, lobby/admission/invite race/restore, lifecycle và RoomInstance
integration gates; final ledger `31 false`, không rollback. Full post-disposable `pnpm verify` cũng
PASS. Exact runtime candidate `735a5e5579d6e5efe7c4efca2b8a48c3de1b1f23` sau đó PASS GitHub
Verify `31356295542` và Security `31356295518`. Shared owner preflight, forward-only
`30 false -> 31 false -> 31 false`, exact ACL và read-only snapshot đều PASS; không chạy shared
mutation/provider fixture.

Cloudflare Pages check `93356654021`/deployment `7f180bf1-3736-4e40-a6f3-7ced6df2be27` và Render
deployment `dep-d9sli7740ujc73dfic70` chạy exact runtime SHA. Live đạt `6/6` health/readiness/status,
`22/22` anonymous privacy checks và authenticated Admin feature-off/prejoin fail-closed acceptance.
Shared snapshot trước/sau giống hệt ở ledger `31 false`; tất cả P4 media aggregate vẫn `0`, trừ
`livekit_webhook_events=16` có sẵn, và không có media feature override bật. Không rollback, không xóa
disposable branch; `classroom_media_rooms`/`instant_study_rooms` tiếp tục force-off, `effect=None`,
`CanPublishData=false`. P4-04 chuyển `VERIFY -> DONE`; P4-05 là task runnable tiếp theo.
Runbook/evidence: [P4_04_STAGING_ACCEPTANCE.md](P4_04_STAGING_ACCEPTANCE.md).

### Checkpoint P4-03 `DONE` ngày 2026-08-10

P4-03 đã thêm canonical join-attempt API trước credential, current-role/lobby reauthorization,
same-tenant concealment và exact runtime ACL không cho `joining_at` ở participant `INSERT`. Prejoin
không capture ban đầu, chỉ probe sau explicit action; có device/speaker/audio-profile/network states,
bounded errors, listen-only, memory-only credential handoff và purge khi route/principal/workspace/
disconnect thay đổi.

Fresh `pnpm verify` PASS trên exact candidate tree: web `57` files/`289` tests, API client `47` tests, format,
generated contract, lint/typecheck/build/Storybook/security và toàn bộ Go test/vet đều xanh. Isolated
Chromium Playwright đạt `6/6`; focused prejoin/room Vitest đạt `27` tests và stress test xác nhận 20
device-switch cycles để lại zero owned resource.

Neon disposable đạt exact ACL provision/ledger-role, runtime ACL, lifecycle/concurrency/quota/privacy
và join-attempt/credential/webhook gates. LiveKit test-provider smoke PASS; final read-only ledger giữ
`30 false`, không migration mới và không rollback. Lần fail đầu chỉ ra
fixture timestamp rơi đúng ranh giới Unix second; fixture được lệch `125ms`, unit + disposable rerun
đều PASS. Evidence: [P4_03_STAGING_ACCEPTANCE.md](P4_03_STAGING_ACCEPTANCE.md).

Exact candidate `e49a8cc38f464e3ec56655823bcbb1ee77cbc651` PASS GitHub Verify
`31330663644` và Security `31330663663`. Shared exact ACL reprovision + focused read-only probe
PASS, ledger giữ `30 false`; không migration, rollback hoặc shared fixture. Cloudflare Pages check
`93288377456` và Render deployment `dep-d9sd4ne7bikc739bf7l0` đều chạy exact SHA.

Live đạt 6/6 health/ready/status `200 + no-store`, 4/4 anonymous MediaSpace/join-attempt privacy
`401`, Organization Admin xác nhận hai media feature off và prejoin inaccessible route fail-closed
với Retry, zero video/audio element, URL sạch credential và console sạch. Transaction read-only
trước/sau giữ bảy media relation ở `0 -> 0`; không có join/provider/database side effect. Disposable
branch tiếp tục được giữ; `.env*.local` và `.tmp-gocache/` không thuộc candidate. P4-03 chuyển
`VERIFY -> DONE`; P4-04 sau đó đã triển khai local candidate và chuyển `VERIFY`.

### Checkpoint P4-MEDIA-UX-00 `DONE` ngày 2026-08-09

P4-MEDIA-UX-00 đã benchmark nguồn chính thức hiện hành của Google Meet, Zoom, LiveKit, W3C,
Mozilla/WebKit/Chrome và MediaPipe; audit V1 read-only; pin ba checkout LiveKit tham khảo; lưu
[báo cáo evidence](P4_MEDIA_UX_00_RESEARCH_REPORT.md) và chấp nhận
[ADR-0031](adr/0031-classroom-media-ux-devices-layout-effects-and-signals.md). Không sao chép UI/
asset đối thủ, không port V1 client-owned admission/DataChannel authority và không dùng bốn ảnh
nền V1 thiếu license/provenance đủ mạnh.

Prototype `apps/media-ux-spike` không nối production route, media device, Core API hoặc LiveKit.
Nó khóa fixture Grid/Active speaker/Presentation 2/5/25/50, cap 12/6/4, local pin, server-sequence
hand queue và reaction allowlist/TTL/grouping/rate-limit; unit/component 22/22, lint, typecheck,
build và Playwright/Axe browser/a11y 5/5 PASS. Processor harness Git-ignore chạy video tổng hợp
360p/540p/720p: Chrome/Edge đạt 30 frame/case và observable cleanup giới hạn nhưng có long task tới
172 ms;
Firefox fallback fail cả 9 case, Safari/macOS/máy yếu chưa test vật lý.

Repository gate tương đương `pnpm verify` đã PASS: format/API generation/local-infra/security,
8 workspace lint/typecheck/test/build, Storybook và client bundle đều xanh. Bước Go ban đầu chỉ bị
sandbox từ chối cache mặc định; exact `go test ./services/core-api/...` và
`go vet ./services/core-api/...` chạy lại với workspace `GOCACHE` đều PASS.

Vì vậy P4 production baseline là `effect=None`. `@livekit/track-processors@0.7.2` chỉ là optional
candidate force-off đến khi self-host immutable model/WASM/background, privacy/MediaPipe metrics,
CSP/network, exact Firefox/Safari/low-end performance và cleanup gates đạt ở P4-11. WebRTC
speech + explicit original-sound là audio baseline; Krisp/direct MediaPipe không vào MVP. Hand/
reaction vẫn qua Core API với `CanPublishData=false`. Không migration, shared staging write,
provider config, deploy hoặc feature activation trong research. P4-03, P4-04 và P4-05 sau đó đã đạt
`DONE` theo toàn bộ decision của ADR-0031; P4-06 là task runnable tiếp theo.

### Checkpoint P4-02 `DONE` ngày 2026-08-09

P4-02 đã có forward migration `000030_room_instance_livekit_binding`, exact runtime ACL/runbook,
official LiveKit server SDK adapter và canonical RoomInstance credential endpoint. Credential chỉ
nhận `join_attempt_id`, reauthorize active tenant/session/source, bind exact active RoomInstance,
tạo opaque ParticipantSession identity độc lập, áp dụng shared `30/10m` rate limit và mint JWT mặc
định 5 phút với camera/mic, screen-share và subscribe grant tách riêng; `CanPublishData=false`.
Response không trả provider room/participant identity và luôn `private, no-store`.

Provider lifecycle commit intent trước khi gọi LiveKit, create/reuse room idempotent rồi activation
CAS; provider outage trả typed/redacted `503`. Signed webhook dùng official verifier trước database,
lookup exact persisted room/SID và participant identity, receipt `(provider_kind,event_id)` chống
replay, xử lý mismatch/stale/out-of-order/terminal và không lưu raw payload/provider identifiers.
Legacy P1 class-wide route được gate mutual exclusion; runtime P4 có zero grant trên receipt legacy.
Review cuối còn siết activation phải reauthorize `session.start`, chuẩn hóa lỗi database tại webhook
boundary và map provider lifecycle outage thành `media_provider_unavailable`. `room_finished` giải
phóng toàn bộ active participant capacity; provisioning intent chuyển `failed` có thể được owner kết
thúc/cleanup an toàn; timestamp LiveKit độ chính xác một giây được clamp vào state PostgreSQL có
microsecond mà không hồi sinh hoặc đảo lifecycle.

Official verifier HTTP test chứng minh valid signature mới tới processor; unsigned, wrong-key và body
tamper đều dừng trước mutation. PostgreSQL harness có explicit disposable opt-in trước khi đọc URL,
chặn owner/runtime trùng role và khóa same-key credential, signed duplicate, connect/leave cùng
provider reconciliation concurrency; failed/unknown/composite-FK/retention/privacy branches cũng có
assertion thật khi chạy trên disposable. Raw driver cause không còn được render ra service error/test
failure.

Disposable owner/runtime preflight PASS; migration forward-only và idempotent đạt
`29 false -> 30 false -> 30 false`. Exact runtime ACL provision/probe PASS, không broad/PUBLIC/legacy
grant; gate thực tế phát hiện và sửa thiếu `SELECT attempt_number` cho truy vấn latest RoomInstance.
Focused RoomInstance/credential/webhook PostgreSQL gate PASS trong 223.7 giây; lifecycle exact ACL,
authority, quota, concurrency và privacy suite PASS trong 200.2 giây. Final ledger giữ `30 false` và
không rollback, không chạm shared staging.

LiveKit test-provider smoke tạo/reuse một opaque room, mint token 5 phút least-privilege,
connect/disconnect và exact cleanup PASS trong 29.8 giây. Official verifier valid/wrong-key/tamper
PASS với signed synthetic webhook. Full `pnpm verify` sau các sửa lock-order, tenant concealment, lobby/
Unix-second fixture và ACL PASS trong 182.5 giây; rerun sau khi bỏ log endpoint LiveKit tiếp tục
PASS trong 26.2 giây với cache. File `.env.p4-02-disposable.local` chỉ được nạp
trong cùng command, không in/log giá trị. Exact candidate
`f622e5f4b4c5efd6b877914e35aff16d765fba53` đã push `main`; GitHub Verify `31303424310` PASS
trong 3 phút 13 giây và Security `31303424335` PASS trong 2 phút 55 giây. Shared safety candidate
`d223daf0f2d504e6a0088071239aa9daeb36372c` PASS Verify `31304103932` trong 4 phút 28 giây và
Security `31304103916` trong 2 phút 40 giây. Shared owner/runtime preflight, forward-only
`29 false -> 30 false -> 30 false`, exact ACL provisioning và read-only ACL integration đều PASS;
final ledger giữ `30 false`, không rollback.

Render deployment `dep-d9s3vh0n74is73ftetr0` chạy exact safety candidate và đạt `live`.
Direct Render/Pages health, ready và status đạt 6/6 HTTP `200` + `no-store`; anonymous canonical
credential/unsigned webhook fail closed `401` qua cả hai đường; authenticated Organization Admin
UI xác nhận hai media feature tiếp tục off. LiveKit test-provider smoke rerun PASS và Render nhận,
xác minh rồi ignore đúng ba provider-emitted webhook của unknown test room; exact provider cleanup
PASS. Read-only shared probe giữ năm bảng MediaSpace/RoomInstance/session/mutation receipt/provider
receipt ở `0`; bảng receipt legacy có `16` dòng lịch sử nhưng không có dòng mới kể từ deployment.
Không log secret/URL/token, không xóa disposable branch. P4-02 đã chuyển
`IN PROGRESS -> VERIFY -> DONE`; task runnable tiếp theo là P4-03. Chi tiết nằm tại
[P4_02_STAGING_ACCEPTANCE.md](P4_02_STAGING_ACCEPTANCE.md).

### Checkpoint P4-01 `DONE` ngày 2026-08-09

P4-01 đã có implementation candidate local cho forward migration
`000029_classroom_media_spaces`, MediaSpace/RoomInstance lifecycle, source binding,
idempotency/concurrency barrier, shared policy actions, audit allowlist, REST
create/get/start/end/cancel, OpenAPI/generated client và feature/quota controls. Hai feature
`classroom_media_rooms`/`instant_study_rooms` giữ compiled/deployment default off; child phụ
thuộc parent và thiếu LiveKit prerequisite phải fail closed. Slice không mint token, gọi
LiveKit, xử lý webhook hoặc mở room end-user; provider binding thật thuộc P4-02.

Focused local feature-control/config/HTTP, API client, web, generated-contract và full
`pnpm verify` đã xanh; integration-tag PostgreSQL compile/skip sạch khi chủ động bỏ DB env.
Review còn sửa concealment mutation cùng actor-scoped receipt để loại hai existence oracle.
Typed `room.create.instant` đã nối đúng ADR-0021 cho mọi active member, nhưng instant command
vẫn reauthorize tenant, membership và StudyMeeting ownership; focused policy/media/HTTP cùng
full local verify sau policy đều PASS.

Neon disposable `p4-01-disposable-20260809` đã PASS owner/runtime preflight, forward-only
`28 false -> 29 false -> 29 false`, exact runtime ACL và full media PostgreSQL integration bằng
pooled runtime login; final ledger giữ `29 false`, không rollback. Integration suite xác nhận
authority/tenant concealment, same-key concurrency, source lifecycle barrier, feature/quota,
privacy/audit và không có provider side effect. Fresh `pnpm verify` sau hai sửa lỗi harness
(khởi chạy đủ hai concurrent operation và giữ append-only audit fixture) PASS trong 195.8 giây.
Exact candidate `183ca338557fafd6e8fe502d67763bb2a73d9aa0` đã PASS GitHub Verify
`31291917865`, Security `31291917871` và Cloudflare Pages check `93190579210`. Shared owner/
runtime preflight, forward-only `28 false -> 29 false -> 29 false`, exact ACL provisioning và
focused ACL integration đều PASS; final shared ledger giữ `29 false`, không rollback. Render
deployment `dep-d9rv61ajobas73e9pq90` chạy exact candidate và đạt `live`.

Live acceptance đạt 6/6 health/ready/status qua direct Render và Pages proxy; Organization Admin
UI xác nhận hai media feature off; anonymous media route đạt 4/4 `401` với privacy/cache headers.
Read-only shared probe sau live giữ bốn relation lifecycle ở `0`, nên không có MediaSpace,
RoomInstance, participant session, token/webhook/provider room hoặc provider side effect. P4-01
đã chuyển `IN PROGRESS -> VERIFY -> DONE`. Runbook và evidence đầy đủ nằm tại
[P4_01_STAGING_ACCEPTANCE.md](P4_01_STAGING_ACCEPTANCE.md). Task runnable tiếp theo là P4-02;
`P4-MEDIA-UX-00` sau đó đã `DONE`; quyết định áp dụng từ P4-03 theo ADR-0031.

### Checkpoint P4-00 `DONE` ngày 2026-08-08

P4-00 đã tạo `docs/PHASE_4_BACKLOG.md` với P4-00 đến P4-12, dependency graph, reuse
matrix, risk/test matrix và exit gate. ADR-0030 `Accepted` chốt ba cấp authority
`MediaSpace -> RoomInstance -> ParticipantSession`; official ClassSession/occurrence và
member-owned StudyMeeting giữ source/ownership riêng, còn instant command tạo/bind một
StudyMeeting thay vì tạo authority thứ ba. Không quyền nào được suy từ client, JWT hoặc
provider state.

P1-07 được kiểm kê và tái sử dụng token issuer, signed webhook verifier, bounded telemetry,
prejoin/LiveKit room UI, camera/mic/screen share và reconnect. Deterministic class-wide room,
participant identity chứa user/session và webhook parse tenant/class từ room name chỉ còn là
compatibility spike, không phải Phase 4 lifecycle authority. P4-01 là vertical slice kế tiếp:
schema/domain/OpenAPI/ACL/concurrency cùng feature `classroom_media_rooms` và
`instant_study_rooms` mặc định/deployment-force-off; chưa mint provider token trong slice này.

Baseline cũng chốt lobby/moderation server-authorized, không remote-unmute,
`CanPublishData=false`, persistent chat không dùng DataChannel, recording/egress off,
provider/participant identifiers opaque, identifiable diagnostics retention tối đa 30 ngày và
legacy/P4 authority mutual exclusion. P4-00 không thêm dependency, migration, credential,
provider config, shared staging write hoặc deploy. Full P3-14/Phase 3 carry-over vẫn giữ nguyên.

### Lịch sử khởi tạo P4-MEDIA-UX-00 ngày 2026-08-09

[P4-MEDIA-UX-00](P4_MEDIA_UX_00_RESEARCH_SPIKE.md) đã được thêm làm decision spike cho
prejoin/lobby, layout lớp học 2-50 người, hand raise/reaction và media effects. Task benchmark
current official Zoom/Google Meet/LiveKit, audit V1 read-only và so sánh native browser capability,
LiveKit layout primitives/track-processors, MediaPipe fallback, WebRTC audio processing cùng
Krisp go/no-go trên một ma trận performance/privacy/license/accessibility có thể tái lập.

Task đã chuyển `TODO -> DONE`; kết quả chốt grid/active-speaker/presentation 2/5/25/50, server
FIFO/resync/rate-limit với `CanPublishData=false` và ship baseline không effect. Physical browser/
device/load/manual accessibility còn lại là rollout gate P4-11, không phải PASS ngầm từ source;
các gate tự động thuộc P4-05 đã được nghiệm thu riêng.

Research setup ngày 2026-08-09 đã shallow-clone LiveKit Meet revision
`665e1cb7841ab872de0d8e5c310744009a763b08` vào `.tmp/research/livekit-meet`. Checkout Apache-2.0
được Git ignore và chỉ dùng audit read-only; chưa cài dependency, tạo `.env` hoặc kết nối provider.

Cùng research setup đã shallow-clone LiveKit Track Processors revision
`9ef5191da7fb6d82e55876fa04d0e6048d49859b` vào `.tmp/research/track-processors-js`. Revision
Apache-2.0/NOTICE khai báo `@livekit/track-processors@0.7.2` và
`@mediapipe/tasks-vision@0.10.14`; dependency/model chỉ được dùng trong checkout Git-ignore để
build và benchmark synthetic, không được thêm vào production app.

### Forward plan P5-COLLAB-00 đăng ký ngày 2026-08-09

[P5-COLLAB-00](P5_COLLAB_00_RESEARCH_SPIKE.md) đã được thêm làm decision spike đầu tiên cho
Phase 5. Task sẽ so sánh tldraw + official sync, Excalidraw + self-managed sync và
Yjs/provider cho shared notes/custom CRDT trên cùng ma trận license/cost, convergence,
snapshot/restore, tenant/role security, scale và accessibility. ADR phải chọn đúng một
document/history/undo authority trước khi thêm production dependency hoặc runtime mới.

Đây chỉ là forward plan ở trạng thái `TODO`: không đổi phase/task hiện tại, không chặn P4-01,
không cài dependency, tạo service, migration, shared-staging write hoặc deploy.

### Checkpoint P3-14-CORE `DONE` ngày 2026-08-08

Core Exit review xác nhận toàn bộ runnable lane P3-02A/B/C, P3-02D-A, P3-06/07A,
P3-08/09, P3-11A/12/13 vẫn ở `DONE`. Review tìm và sửa ba regression/harness gap:
Calendar toolbar wrap để không clip action sau khi thêm Messages/Poll; Classroom integration
giữ business mutation ở exact runtime pool nhưng đọc audit/outbox bằng owner assertion pool;
ClassSession create lấy shared owner-time advisory lock trước class row lock để loại deadlock
với StudyMeeting insert.

Full `pnpm verify` PASS với 55 web file/262 test, generated contract, lint/typecheck,
build/Storybook/security, toàn bộ Go test và vet. Calendar production-route Playwright PASS
15/15 gồm Axe, keyboard, 200% zoom, forced colors, performance và ba visual baseline. Neon
disposable chạy tuần tự Classroom/Calendar/Conversation/Content/Discovery/Feature Control/
Security đều PASS; focused owner-time race PASS 3/3 và ledger giữ `28 false`, không migration
hay rollback. Baseline live 6/6 public + 2/2 anonymous privacy PASS; Admin xác nhận file upload
và in-app notification đều effective-off. Carry-over register đã được tạo tại
`docs/P3_14_CORE_ACCEPTANCE.md`.

Exact candidate `f5f1eb32d1ed59dbf8f5848103bb6bc9f38fbafd` PASS Verify `31265719929`,
Security `31265719927`, Browser E2E và Cloudflare Pages. Render deployment
`dep-d9rl6bp42hec738p7ed0` Live đúng SHA; 6/6 public và 2/2 anonymous privacy probe PASS.
Authenticated Admin xác nhận file upload/in-app notification effective-off; live Calendar có
năm action đều nằm trong main region, wrap đúng và không horizontal overflow, console sạch.
P3-14-CORE chuyển `VERIFY -> DONE`, cho phép bắt đầu Phase 4. Full P3-14/Phase 3 vẫn `TODO`;
worker/provider/delivery/processing carry-over tiếp tục theo register và không side effect nào
được bật sớm.

### Checkpoint P3-13 `DONE` ngày 2026-08-08

ADR-0029 chốt vertical slice không migration: chỉ admin feature/quota draft không nhạy cảm được
lưu trong `sessionStorage` với TTL/size/scope actor-tenant; logout, 401 và workspace switch purge
đúng prefix. Mutation chỉ opt-in auto-retry một lần cho network/5xx khi request đã có stable
idempotency key; 4xx/quota/conflict và B2 transfer tiếp tục không auto-retry.

Web catalog bao phủ exact 9 feature/17 quota. Go quota-rejection metrics lấy label từ compiled
catalog và bỏ qua runtime label không xác định. Full `pnpm verify` PASS với 55 web file/262 test,
toàn bộ Go test/vet, build/Storybook/security. Neon disposable feature-control integration PASS
với exact runtime ACL và ledger giữ `28 false`; không migration, rollback hay shared staging write.
Exact candidate `25a323ad` đã PASS Verify `31260418987`, Security `31260418985`, Browser E2E và
Cloudflare Pages. Render deployment `dep-d9rjdnf10e5c7387mh60` Live đúng full SHA; 6/6 public
probe và 2/2 anonymous privacy probe PASS. Live Admin same-tab recovery, workspace-switch purge,
logout purge và console check PASS; server value giữ nguyên vì không bấm lưu hay tạo quota fixture.
P3-13 chuyển `VERIFY -> DONE`; bằng chứng chi tiết ở `docs/P3_13_STAGING_ACCEPTANCE.md`.

### Checkpoint P3-12 `DONE` ngày 2026-08-08

P3-12 đã có ADR-0028 và vertical slice không migration. Home tái dùng các API Calendar,
Notification và Conversation cho các card độc lập; discovery module mới cung cấp recent ready
files và PostgreSQL search metadata-only cho session, conversation và file mà actor còn quyền
truy cập. Query được bound theo tenant/user, có giới hạn cứng, xử lý `%`/`_` như ký tự thường và
không trả message content, file content, private snippet hoặc provider selector.

Web Home có loading/empty/error, retry từng card, partial degradation và search keyboard-first;
workspace/principal change purge cache cũ. OpenAPI/generated client, Go/API-client/web tests,
Playwright keyboard/Axe và full exact-tree `pnpm verify` đều PASS; web đạt 53 file/255 test.
Neon disposable discovery integration PASS cho Teacher/Student, direct/class authorization,
inactive membership, foreign-tenant concealment và ready-file visibility. Không thêm migration;
disposable giữ `28 false`, không rollback và không forward shared staging.

Exact candidate `1c73c52782ca8b4139af0802bbace8e82b0c288b` đạt Verify `31256747702`
và Security `31256747681`; Cloudflare Pages check PASS, Render deployment
`dep-d9rhu4ugekts739t6ssg` Live đúng SHA. Sáu health/readiness/status probe đạt HTTP 200
`no-store`; bốn discovery privacy probe đạt 401 với `no-store/no-referrer/nosniff`.

Live Teacher/Student authorized session và class-conversation search PASS; notification failure
chỉ degrade card riêng. Teacher switch P2-08 -> P2-12 loại ngay kết quả cũ; Student foreign
workspace term không xuất hiện. Live workspace không có ready file nên giữ empty-state evidence,
không tạo shared fixture; ready/pending/file isolation dùng Neon integration PASS. Viewport 375 px
không overflow, semantic accessibility tree/console sạch và exact-build keyboard/Axe PASS.
P3-12 chuyển `VERIFY -> DONE`; bằng chứng chi tiết ở `docs/P3_12_STAGING_ACCEPTANCE.md`.

### Checkpoint P3-11A `DONE` ngày 2026-08-08

P3-11A đã có vertical slice contract-first mà không bật upload cho end user. Core API bổ sung
class-scoped list có keyset cursor bind tenant/class, reauthorize từ PostgreSQL và projection
`can_upload`/`can_download`/`can_retry_upload`. Student chỉ thấy file `ready`; creator/upload
manager mới thấy transfer chưa sẵn sàng, foreign tenant và quyền bị thu hồi tiếp tục conceal.

Web class detail có Class Files loading/empty/error/forbidden/off state, attachment-only
download, background SHA-256, single PUT progress/retry và multipart progress/resume trong
phiên. Cache key chứa tenant/class và được purge/invalidate khi switch workspace, class archive/
restore hoặc roster/role thay đổi. Active content không được preview, signed URL/provider proof
không lưu vào query cache hay storage.

OpenAPI/generated client, API-client/web/Go unit gate và Neon disposable content integration
đã PASS; integration xác nhận exact runtime ACL, owner/student visibility, ready download,
foreign-tenant conceal và archived-class không còn retry capability. Không có migration mới,
không rollback, không forward shared staging. `file_uploads` vẫn fail-closed cho tới P3-10/P3-11B.
Full exact-tree `pnpm verify` đã PASS. Exact candidate CI/security và live Teacher/Student
feature-off acceptance được ghi tại `docs/P3_11A_STAGING_ACCEPTANCE.md`.

Candidate `73467ae665c5aa26a901585f59d41fa32eeff585` đã đạt Verify `31247921859` và
Security `31247921851`; Cloudflare Pages PASS và Render deployment
`dep-d9rechlbedkc73bj80v0` Live đúng SHA. Sáu public health/readiness/status probe trực tiếp
Render và qua Pages đều HTTP 200 với `no-store`. Live Teacher/Student feature-off, workspace
switch, role `student -> teaching_assistant -> student` và archived fixture restore/archive
đều PASS; fixture đã được trả về trạng thái ban đầu, không tạo intent/object, không lộ file
picker/provider URL. Owner đã phê duyệt rõ automated Axe/keyboard/accessibility-tree evidence
thay manual NVDA riêng cho P3-11A sau khi quick-navigation không phản hồi trong embedded
browser. Ngoại lệ không áp dụng cho P3-11B, activation, pilot/public release hoặc UI tương lai.
P3-11A chuyển `VERIFY -> DONE`; `file_uploads` tiếp tục fail-closed tới P3-10/P3-11B.

### Checkpoint P3-09 hoàn tất ngày 2026-08-08

P3-09 đã chuyển `VERIFY -> DONE`. Final candidate `d6365b5` đạt Verify `31245311233` và
Security `31245311235`; Browser E2E, local smoke, quality/integration, CodeQL, Trivy và secret
scan đều xanh. Cloudflare Pages deployed successfully; Render deploy
`dep-d9rdbnajobas73d6an40` Live đúng commit. Direct Render và same-origin Pages health/readiness
đều HTTP 200.

Shared Neon owner preflight xác nhận `25 false`, role migration/runtime tách biệt và runtime
không đặc quyền; forward-only tới `28 false`, exact ACL re-provision idempotent và ba content
PostgreSQL integration tests đều PASS. Final ledger giữ `28 false`, không rollback. B2
single/multipart smoke, CORS và lifecycle read-back/idempotency đã PASS trước khi mở shared gate.

Live acceptance phát hiện `file_uploads` từng effective-on vì thiếu deployment ceiling. Không có
intent/object nào được tạo. Render đã thêm `FEATURE_CONTROL_DISABLE_FILE_UPLOADS=true` và redeploy;
Teacher projection xác nhận “Tải tệp lên — Đang tắt”. Code config cùng `.env.example` cũng đổi sang
fail-closed mặc định. Capability không credential trả 401 với `no-store/no-referrer`, Problem Details
và không rò provider data. Feature phải giữ off tới P3-10 exact-version hash/scan authority.

### Checkpoint P3-09 forward design `000027` ngày 2026-08-08

ADR-0027 và `docs/P3_09_STAGING_ACCEPTANCE.md` đã khóa provider-first contract. Local
presigner unit gate PASS, nhưng disposable B2 Gate 0 đã chứng minh S3-compatible presigned
PUT không cung cấp SHA-256 authority đã yêu cầu bởi P3-08:

- exact PUT và Head size/MIME/ETag/version PASS, nhưng Head không trả SHA-256;
- B2 vẫn nhận same-length wrong bytes với signed `x-amz-checksum-sha256` và cả
  `x-amz-content-sha256` trong signed headers;
- actual SHA-256 làm presigned SigV4 payload hash bị B2 trả 403 cả payload đúng;
- test object được cleanup theo exact version; không log secret/URL/query/object key.

Owner đã duyệt forward path: migration `000027` cho phép finalize ghi exact-version
size/MIME/ETag nhưng không ghi checksum giả; P3-10 stream-hash + scan exact version trước
`ready`/download. Core API hiện có upload capability tối đa 5 phút, finalize nhận
`storage_version_id` làm selector và download capability tối đa 2 phút chỉ cho file `ready`.

Disposable Neon đã forward-only `26 false -> 27 false -> 27 false`. Lần chạy đầu bị dirty
marker do row P3-08 còn checksum chưa được provider chứng minh; exact-schema preflight xác nhận
transaction không commit, ledger được sửa về `26 false`, rồi migration forward xóa riêng proof
không đáng tin ở `uploaded/processing`. Exact runtime ACL thu hồi quyền update checksum và full
PostgreSQL content integration PASS. B2 smoke mới PASS exact PUT, HEAD exact version, versioned
GET byte-match và exact-version cleanup. Full local `pnpm verify` cũng PASS. Không rollback,
không shared staging, không deploy.

### Checkpoint P3-09 multipart `000028` ngày 2026-08-08

ADR-0027 đã chốt durable multipart ownership và migration `000028` đã triển khai session/part
tables, exact ACL cùng initiate/part/complete/abort API. Local `pnpm verify` PASS. Neon
disposable owner/runtime preflight PASS, forward-only `27 false -> 28 false`; full content
integration PASS cho ownership, tenant isolation, single-PUT barrier, part retry/length
conflict, complete/abort và expiry. Final disposable giữ `28 false`, không rollback.

B2 bucket-admin preflight xác nhận cấu hình cũ rỗng. Một CORS rule allow đúng origin staging,
`PUT`/`GET`/`HEAD`, expose `ETag`/`x-amz-version-id` và hai lifecycle rule abort incomplete sau
một ngày cho `tenants/`/`smoke/` đã được provision, read-back và kiểm tra idempotent. Runtime app
key không được nâng quyền. Single/multipart smoke PASS part PUT/CORS, complete immutable version,
exact-version GET, explicit abort và cleanup. P3-09 chuyển `IN PROGRESS -> VERIFY`; exact candidate
`04e30649` đã push và Security PASS. Verify phát hiện race thật ở feedback/focus sau gửi tin nhắn:
hook chờ cache refresh trước khi báo success và focus có thể chạy lúc composer còn disabled. Bản sửa
tách cache refresh thành background, chỉ focus sau khi mutation hết pending và có regression test với
refresh cố ý không hoàn tất. Full local `pnpm verify` PASS; host không có Docker nên exact Playwright
được giao cho CI. Shared staging vẫn `25 false`, chưa deploy.

### Checkpoint P3-08 hoàn tất ngày 2026-08-08

P3-08 đã chuyển `VERIFY -> DONE`: ADR-0026, vertical slice local, Neon disposable và exact
candidate CI/security đều đạt; shared staging chưa migrate và ứng dụng chưa deploy theo đúng
ranh giới task:

- forward migration `000026` tạo `content_files`, `tenant_file_usage`, feature
  `file_uploads` và bốn quota file; `PUBLIC` bị revoke và runtime provisioning dùng exact
  column-level `INSERT/UPDATE`;
- Go module `content` tạo/replay intent, reserve/reclaim quota, reauthorize class trong
  transaction, conceal foreign/inaccessible ID và finalize qua hai transaction tách khỏi
  lệnh `HeadObject` tới B2;
- finalize chỉ commit `pending -> uploaded` khi size, normalized MIME, SHA-256, ETag và
  immutable version đều đúng; object key/provider proof không xuất hiện trong public API,
  audit, outbox hoặc log;
- OpenAPI/generated client, capability projection, deployment guardrails và admin feature/
  quota controls đã cập nhật; chưa có presigned transfer, download/share, processing worker
  hoặc Class Files UI;
- `pnpm verify`, Go unit/vet, OpenAPI generated-contract, API client `37/37`, web `247/247`,
  lint/typecheck/build/Storybook và local security gates đều PASS;
- disposable owner preflight PASS với admin residual được ghi nhận; forward-only
  `25 false -> 26 false -> 26 false`, exact column ACL/runtime-role safety và `PUBLIC`
  zero-grant đều PASS, không rollback;
- PostgreSQL content integration package PASS, zero `SKIP`: concurrent intent/finalize,
  idempotency conflict, expiry/quota accounting, archived-class và tenant isolation đều đạt.

- CI đã phát hiện dependency ACL thật của `SELECT ... FOR SHARE`: runtime cần `UPDATE` trên ít
  nhất một cột của `classes` và `class_enrollments`. Isolated CI role hiện chỉ nhận
  `UPDATE(updated_at)`, exact-login probe fail closed nếu grant này bị mất; disposable rerun và
  stress concurrency `count=5` đều PASS.
- Exact candidate `6a50c3e4` đạt Verify #185: Quality/integration, local smoke và Browser E2E
  attempt 2 PASS. Browser attempt đầu chỉ flake focus ở conversation P3-07A; rerun riêng PASS.
  Security #183 PASS toàn bộ; final diff/secret review không phát hiện credential.

Acceptance và exact ACL được ghi tại `docs/P3_08_STAGING_ACCEPTANCE.md`. Real B2 proof cho
exact presigned PUT thuộc P3-09; nếu provider không trả checksum/version thì giữ feature off,
không nới điều kiện finalize.

### Checkpoint P3-07A hoàn tất ngày 2026-08-05

P3-07A đã chuyển `VERIFY -> DONE`: ADR-0025 được chấp nhận; migration forward
`000025`, REST API, OpenAPI/generated client và web message history/composer đã hoàn tất
local gate và disposable database acceptance.

- PostgreSQL giữ message/tombstone, server sequence, global author/client idempotency,
  monotonic self-read marker và O(1) `tenant_message_usage` counter dưới tenant advisory
  lock; runtime ACL chỉ cấp exact table/column allowlist qua provisioning riêng.
- Direct/class permission được reauthorize trong transaction; class archive và inactive
  direct peer giữ history read-only. Message content không đi vào audit, outbox, log,
  metric, cursor hay error detail; P3-07A không tạo notification/delivery side effect.
- API có keyset pagination, CAS edit/delete, tombstone projection, expected-tenant + CSRF,
  body `1..4000` Unicode code point/`16 KiB`, tenant storage/hourly quota, actor `60/phút`
  và typed `409/429` với `Retry-After` đã validate.
- Web `/app/messages` có persistent history, unread/read, memory-only retry ID, focus/keyboard,
  fail-closed khi quyền bị thu hồi và hàng đợi CSRF chung cho conversation mutations. Mark-read
  refetch message/detail/list để không bỏ sót message đến đồng thời.
- Local `go test -count=1 ./...`, `go vet ./...`, API client `34/34`, web `247/247`, lint,
  typecheck, build, format, generated-contract, security/bundle và Storybook gates đều PASS;
  integration-tag PostgreSQL code compile PASS bằng `-run '^$'`.
- Neon disposable owner preflight PASS ở `24 false`; direct/pool endpoint và runtime/
  migration role boundary đạt. Migration owner có admin residual được ghi tổng hợp nhưng
  runtime không nhận superuser/role/database/replication/bypass-RLS hoặc migration membership.
- Forward-only `24 false -> 25 false -> 25 false` PASS, không rollback. Exact runtime
  table/column ACL, `PUBLIC` zero-grant và role safety PASS; final ledger giữ `25 false`.
- Full PostgreSQL conversation suite 5/5, zero `SKIP`: P3-07A idempotency/lifecycle/read/
  quota/privacy, counter constraint/cascade/4.096-row query plan và P3-06 concurrency
  regression đều PASS. Riêng fixture query-plan 4.096 row được rollback và statistics
  được re-ANALYZE; các mutation fixture khác được giữ trên disposable để điều tra nếu cần.

- Exact candidate `a21ec385272d6f6da4200b1d76a6c438e45ba727` đã qua toàn bộ PR #33 và
  push-event CI/security; Cloudflare production xác nhận đúng candidate.
- Shared Neon owner preflight PASS, forward-only `24 false -> 25 false -> 25 false`, exact
  runtime ACL, `PUBLIC` zero-grant và role safety PASS. Không rollback và không chạy
  mutation/concurrency fixture suite trên shared.
- Render deployment `dep-d9pjeg8ae00c73f651t0` của exact candidate đã Live; direct Render
  và Pages proxy health/readiness/status `6/6` PASS, health/ready giữ `no-store`.
- Authenticated live acceptance PASS: Teacher gửi/reload không duplicate; Student nhận
  unread, đọc, trả lời và reload bền vững; archived class chỉ đọc; Admin ngoài direct bị
  conceal ở list và URL trực tiếp. Exact-candidate Browser E2E đóng retry/keyboard/focus/Axe;
  hai controlled canary zero-match trong Render logs.
- UI chưa cung cấp edit/delete nên CAS/stale `409`/tombstone/non-author được chứng minh bằng
  HTTP/PostgreSQL suite, không can thiệp SQL live. Unread query còn residual hiệu năng ở
  conversation cực dài; chỉ tối ưu sau load evidence bằng forward migration riêng.

Disposable branch tiếp tục được giữ theo quyết định của owner. P3-07B delivery vẫn
`DEFERRED/TODO`; runnable lane tiếp theo là P3-08 file metadata/upload intent/finalize.

### Checkpoint P3-06 ngày 2026-08-04

P3-06 đã khóa phạm vi REST-only cho conversation container; message persistence,
unread/read, realtime và notification vẫn thuộc P3-07A/P3-07B. ADR-0013 được amend:

- direct conversation đúng hai active member cùng tenant; request chỉ nhận exact target
  email, server tự resolve/canonicalize participant set và create lặp/concurrent phải trả
  cùng một conversation;
- mỗi class có tối đa một conversation, không copy roster; quyền đọc luôn lấy từ implicit
  owner, organization policy và enrollment authoritative;
- archived class giữ lịch sử read-only, chặn create/write mới; restore vẫn phải reauthorize;
- feature `conversations` có server-side emergency-off; quota tổng thể được giữ cho P3-13.

Vertical slice đã hoàn tất migration `000024`, Go module/API, OpenAPI/generated client và
web `/app/messages`; không bật worker, realtime hoặc delivery side effect. Toàn bộ exit gate
đã xanh:

- disposable rồi shared Neon được forward-only `23 false -> 24 false`; migrate lặp
  idempotent vẫn giữ `24 false`, exact runtime ACL cùng PostgreSQL canonical-create,
  authoritative-membership, archive, tenant/privacy/audit và concurrency gates đều PASS;
- candidate `756ca60aee579e60ae386c50020ecaf166d1a034` có Quality/integration,
  Browser E2E, Local environment smoke, Secret scan, CodeQL Go/JavaScript, repository và
  container scan cùng Cloudflare Pages đều PASS; dependency review skip đúng policy push;
- `pnpm verify` PASS với API-client `32/32`, web `237/237`, toàn bộ Go test/vet, lint,
  typecheck, build, Storybook, format và client-bundle/security checks;
- Render deployment `dep-d9ov689t0dsc73bu99a0` của exact candidate đã Live. Direct Render
  và Pages-proxied health/readiness đều trả `200 + Cache-Control: no-store`;
- authenticated live acceptance chứng minh Teacher/Student reverse-create trả cùng direct,
  projection đúng hai display name và không lộ email; Admin ngoài participant bị conceal
  `404`; class conversation bị conceal trước enrollment, trả cùng ID sau enrollment, bind
  sau archive trả `409` nhưng history cũ vẫn đọc `200` với trạng thái read-only;
- Browser E2E chạy UI thật với ba role đã PASS canonical direct/class, tenant concealment,
  privacy projection, Enter/Escape focus và Axe không violation trên direct/class page.
  Live acceptance cũng PASS heading focus, dialog autofocus, Escape trả focus, không
  overflow ngang; selector màu heading-action được thu hẹp sau khi Axe phát hiện contrast
  `1.55:1`, và exact candidate hiển thị chữ trắng trên nền primary đúng policy.

Acceptance class riêng được giữ ở trạng thái archived. Không có message persistence,
unread/read, realtime hoặc notification side effect được bật; các phần đó tiếp tục ở
P3-07A/P3-07B. P3-06 chuyển `VERIFY -> DONE` ngày 2026-08-04; runnable lane tiếp theo là
P3-07A.

### Cập nhật P3-02D-A ngày 2026-08-03

Automated database/deployment acceptance đã hoàn tất trên candidate
`8585864198ae0d9539c480e21e7b5efbbab0d389`:

- shared Neon forward-only từ `21 false` tới `23 false`; migrate lặp idempotent vẫn
  `23 false`, không rollback;
- owner preflight, exact runtime ACL, dedicated maintenance ACL/login, purge cascade/
  `SKIP LOCKED`, poll ownership/quota/tenant isolation/capability privacy/rate,
  StudyMeeting/ClassSession two-writer barrier và feature-control concurrency đều PASS;
- `corepack pnpm verify`, integration-tag compile và focused Playwright/axe desktop,
  public, mobile, keyboard, forced-colors `3/3` PASS;
- candidate Live trên Render deployment `dep-d9nvul5aeets73cpc330`; Cloudflare Pages,
  Browser E2E, Secret scan, Local environment smoke và CodeQL success. Direct Render và
  Pages-proxied health/readiness trả `200 + no-store`; public Pages/resolve giữ concealment
  và các header no-store/no-referrer/noindex/CSP đúng policy;
- notification/canary side-effect flags vẫn false; P3-02D-B auto-close/fan-out/delivery
  và LiveKit lifecycle chưa được bật. Disposable branch tiếp tục được giữ.

Authenticated live browser checkpoint đã chạy trên exact candidate:

- Teacher owner lifecycle, privacy projection, StudyMeeting và ClassSession business flow PASS;
- Student own-response/coarse projection, capability-negative finalize chỉ ra StudyMeeting và
  StudyMeeting cancellation PASS;
- non-owner class scheduler có authoritative `session.schedule` thấy individual projection/
  exact aggregate nhưng không có owner controls; ordinary class member không có capability chỉ
  thấy own/coarse projection;
- Admin negative response/owner-control matrix, cross-workspace concealment, inaccessible-class
  bind `404` không mutation, public fragment scrub/privacy và revoke cascade đều PASS;
- fixture poll đã hủy, ClassSession/StudyMeeting đã hủy và class fixture đã lưu trữ lại.

API-only safety-admin recovery checkpoint cũng PASS:

- exact Teacher/Admin role và P2-08 tenant preflight PASS;
- whitespace-only, 257-byte ASCII và 258-byte multibyte recovery reason đều bị từ chối mà
  không đổi version;
- Admin cross-owner capability revoke, poll cancel và StudyMeeting cancel PASS; revoked public
  token trở về uniform `404`, response không chứa raw token/share URL;
- audit actor/action/resource và exact metadata allowlist PASS; không có token/secret/email/
  title/description/answer/roster/session field;
- fixture poll và StudyMeeting đều terminal; cleanup PASS. Hai storage state app-origin-only và
  harness tạm nằm trong Git-ignored path đã bị xóa ngay sau test, không log credential.

Manual NVDA checkpoint trên exact organizer/public production route cũng PASS với NVDA
`2026.1.1.55980`:

- organizer heading/landmark, slot radio label/checked state, keyboard operation, save
  announcement và focus recovery PASS;
- stale two-tab `409` alert giữ draft và phục hồi focus PASS;
- public heading/deadline/timezone, slot label, low-cohort suppression, save announcement và
  focus recovery PASS;
- sau cancel/revoke, tab public đang giữ chỉ hiện trạng thái không khả dụng chung, không còn
  answer control và không lộ reason/identity/token; cleanup PASS.

Không lưu screenshot, trace, account identifier, capability token, cookie hoặc response payload.
Toàn bộ exit gate đã đạt và P3-02D-A chuyển `VERIFY -> DONE` ngày 2026-08-03. Hồ sơ chi tiết
nằm tại [`P3_02D_A_STAGING_ACCEPTANCE.md`](P3_02D_A_STAGING_ACCEPTANCE.md).

### Cập nhật P3-02D-A ngày 2026-08-01

P3-02D-A đã có vertical slice local ở trạng thái `VERIFY`: migration `000022`, normalized
poll/slot/participant/capability/response/answer/receipt và Study Meeting schema; Go API,
OpenAPI/generated TypeScript client; organizer/public React flow; manual lifecycle,
response/ranking/finalize; secure fragment exchange; owner-time conflict; audit/outbox;
feature kill switch, tenant quota và hard cap. Individual response dùng projection phân
trang riêng và chỉ mở cho owner, safety admin hoặc class member có authoritative
`session.schedule`; poll/public projection không nhúng dữ liệu này.

`VERIFY` không phải `DONE`: disposable đã xác nhận migration `000022` qua chuỗi up/down/up
`21 false -> 22 false -> 21 false -> 22 false`, sau đó forward `000023` và migrate lặp
idempotent đều ở `23 false`. Exact runtime/maintenance ACL, maintenance cascade/`SKIP LOCKED`,
poll ownership/quota/isolation/capability, StudyMeeting/ClassSession barrier, feature quota/rate
concurrency và full Calendar PostgreSQL package đã PASS. Shared staging, deploy Render/Cloudflare
và staging authorization/privacy/concurrency/accessibility smoke chưa có sign-off. Hồ sơ thực thi nằm tại
[`P3_02D_A_STAGING_ACCEPTANCE.md`](P3_02D_A_STAGING_ACCEPTANCE.md).

Security/architecture review ngày 2026-08-02 đã chấp nhận ADR-0024 và áp dụng migration
forward-only `000023`: purge function chuyển sang `SECURITY DEFINER`, fixed
`search_path = pg_catalog, pg_temp`, schema-qualified body, không dynamic SQL và revoke
`PUBLIC`. Maintenance contract sau provisioning chỉ còn schema `USAGE` + function
`EXECUTE`; không cấp direct table/column privilege. Disposable đã ở `23 false`; không có
rollback `000022` thêm.

P3-02D-B tiếp tục `DEFERRED/TODO`. Deadline worker auto-close, roster fan-out, email/ICS,
notification/reminder delivery và LiveKit room lifecycle đều chưa được bật; các feature/
worker/delivery/LiveKit consumer gate liên quan vẫn `false`.

Cross-writer code gate đã được harden local: Study Meeting và mọi writer tạo busy edge từ
one-time/recurring ClassSession, internal audience addition hoặc organizer transfer dùng
chung legacy-compatible advisory key theo tenant/user, khóa UUID theo thứ tự ổn định và
reverse-check scheduled StudyMeeting trong cùng transaction. HTTP trả conflict generic,
không lộ meeting riêng tư. Full `go test -count=1 ./...`, `go vet ./...`,
`corepack pnpm verify`, focused test và integration-tag compile đã đạt. Barrier hai writer
thật, exact runtime ACL probe, poll ownership/capability test, maintenance cascade và
feature-control concurrency đều PASS trên disposable; P3-02D-A tiếp tục giữ `VERIFY` cho
tới staging/browser/manual sign-off.

Gap kề cạnh được phát hiện khi harden recurring split: child series giờ giữ đúng organizer
đã transfer thay vì mặc định thành mutation actor, nhưng audience/participation settings
của parent vẫn chưa được copy/re-seal sang child. Owner-time reverse check chỉ dùng
occupancy thực sự được persist (organizer) để không false-positive. Audience continuity
cho following split phải được xử lý như regression riêng trước khi tuyên bố flow đó hoàn
chỉnh; task này không copy ciphertext invitation hoặc mở rộng delivery scope.

### Disposable database checkpoint — 2026-08-02

- Các URL database cần cho probe được nạp trong cùng command kiểm thử có credential; không
  ghi URL, password, role name, token hoặc fixture payload vào log/artifact.
- Owner preflight trước forward: `ENV_LOAD=PASS`, `OWNER_PREFLIGHT=PASS`; chỉ ghi nhận
  `OWNER_ADMIN_RESIDUAL=true` ở migration owner, không truyền sang runtime/maintenance.
- Disposable đã forward `22 false -> 23 false`; migrate lặp idempotent vẫn `23 false`. Không
  rollback thêm, không migrate/deploy shared staging và giữ nguyên disposable branch.
- Maintenance role đã đồng bộ password từ `DATABASE_POLL_MAINTENANCE_URL`; login và
  re-provision exact ACL đều PASS. Function metadata, direct-DML denial, cascade/detach và
  `SKIP LOCKED` đều PASS dưới maintenance credential.
- Exact Core API runtime ACL/role safety, poll ownership/quota/tenant isolation/capability
  lifecycle/privacy/rate, StudyMeeting/ClassSession barrier và feature-control quota/rate
  concurrency đều PASS trên PostgreSQL thật. Full Calendar integration package PASS.
- Full Classroom/feature-control package còn test debt ngoài gate: một số assertion dùng
  runtime login để `SELECT outbox_events` trái exact insert-only ACL và ba fixture/lifecycle
  Classroom không thuộc P3-02D-A còn đỏ. Không nới ACL; targeted barrier nêu trên đã PASS.
- Shared staging vẫn giữ nguyên `21 false`; Render/Cloudflare/browser/manual accessibility
  gates chưa chạy cho P3-02D-A.

### Mô hình thoát Phase 3 (re-baseline 2026-07-31)

Phase 3 được theo dõi theo hai lane, không còn coi toàn bộ phase là một chuỗi tuần tự:

- **Core Exit (runnable lane):** hoàn thiện các slice có thể chạy và nghiệm thu trên
  Render/Neon/B2 hiện tại: P3-02D-A poll/Study Meeting core, conversation/message core,
  file transfer core và các phần dashboard/quality không cần worker hoặc provider live.
  Khi checklist Core Exit xanh, owner có thể bắt đầu Phase 4.
- **Deferred carry-over:** P3-03B durable worker, P3-04 activation, P3-CAL-02 live
  SES/domain/interoperability, P3-05A/B delivery, P3-10/P3-11B processing phụ thuộc
  worker. Các lane này vẫn mở, tiếp tục được thực hiện sau khi Phase 4 bắt đầu và không
  được ghi `PASS` chỉ vì chưa có môi trường chạy.

Core Exit là một mốc chuyển tiếp, **không** phải `Phase 3 DONE` và không thay thế biên
bản P3-14. Full Phase 3 chỉ đóng khi carry-over gates, side-effect safety, staging
acceptance và `PHASE_3_COMPLETION.md` đều được sign-off. Trong thời gian chờ, các cờ
notification và Class Files activation vẫn `false`; không phát email/ICS/reminder hoặc
worker-driven file processing/sharing tới end user.

## Kiến trúc đang chạy

- Web: React + TypeScript + Vite trên `https://tutorhub-web.pages.dev`.
- Edge/BFF origin: Cloudflare Pages Function proxy `/api/*` tới Core API.
- Core API: Go modular monolith, OCI container trên `https://tutorhub-core-api.onrender.com`.
- Identity: ZITADEL OIDC Authorization Code + PKCE, session cookie phía BFF.
- Database: Neon PostgreSQL; staging tách branch và role runtime/migration.
- Object storage: Backblaze B2, application key tối thiểu quyền.
- Media: LiveKit Cloud; token do backend cấp, webhook được xác minh và lưu idempotent.
- Hugging Face không còn chạy Core API; chỉ là lựa chọn cho dịch vụ AI độc lập sau này.

## Đã hoàn thành

- P1-01 toolchain, monorepo, CI foundation.
- P1-02 React web shell, routing, TanStack Query, i18n và responsive states.
- P1-03 design tokens, UI primitives, Storybook và accessibility baseline.
- P1-04 Go API foundation: config fail-fast, graceful shutdown, structured log,
  request ID, Problem Details, metrics, health/live/ready.
- P1-05 OpenAPI source of truth, generated TypeScript client, PostgreSQL
  migrations, tenant context, outbox và integration tests.
- P1-06 OIDC/BFF authentication, session/CSRF/logout và workspace onboarding.
- P1-06B class vertical slice list/create/detail với authorization và tenant isolation.
- P1-07 LiveKit token service, prejoin, room UI, media controls, reconnect,
  telemetry và webhook receipt idempotent.
- P1-08A Verify/Security pipeline, Gitleaks, Dependency Review, CodeQL, Trivy,
  Dependabot, CODEOWNERS và bundle secret guard.
- P1-08B Cloudflare Pages production deployment, same-origin API proxy, Render
  Core API deployment, provider auto-deploy, health/readiness và rollback smoke.
- P1-09 PostgreSQL/Redis local bằng Compose, migration + seed idempotent,
  `local:setup` và `dev:local` một lệnh cho Windows/Linux.
- P1-10 staging resources: Neon, B2, Cloudflare Pages, Render, ZITADEL và LiveKit.
- Chấp nhận ADR-0011 để thay Hugging Face bằng Render cho Core API staging/private alpha.
- Rà exit gate Phase 1 trên commit `ee597af`: Verify/Security CI, HTTPS staging,
  OIDC, Neon, B2, LiveKit, telemetry và rollback đều đạt.
- Chấp nhận ADR-0012 cho direct-main có kiểm soát trong giai đoạn một người duy trì.
- P2-00: policy engine deny-by-default dùng chung cho identity/classroom/media;
  organization/class role matrix, effective permission, 403/404 concealment,
  OpenAPI enums/error conventions, policy test helpers và static boundary test.
- Chấp nhận ADR-0013 cho mô hình role tổ chức/lớp và authorization policy dùng chung.
- P2-01: profile GET/PATCH, identity list/link/unlink, recent-auth + state/nonce,
  collision protection, last-identity guard, audit/outbox, migration `000006`,
  OpenAPI/generated client và React settings UI có i18n vi/en.
- P2-02: tenant list/detail/create/update/archive, permission `tenant.view`/`tenant.manage`,
  optimistic version, session-context CAS, session/CSRF rotation và migration `000007`;
  success event `tenant.created/updated/archived/switched` được ghi durable qua outbox.
- Workspace UI áp dụng principal mới ngay sau create/switch/archive, hủy và xóa cache
  tenant-scoped để không flash dữ liệu workspace cũ; list/detail/update/archive có query,
  mutation và trạng thái lỗi phù hợp với contract typed.
- P2-03: permission `tenant.manage_members`, migration `000008`, invitation CSPRNG chỉ
  lưu purpose-bound HMAC, TTL/state machine, list/create/revoke và preview/accept bằng
  verified linked identity trong transaction idempotent; accept không tự đổi active tenant.
- Invitation URL giữ token trong fragment, web xóa fragment ngay và chỉ gửi token trong
  JSON POST body; admin UI có list/create/copy-once/revoke, public UI có đủ loading,
  offline, unavailable, mismatch, retry và success states bằng tiếng Việt/Anh.
- P2-04: migration `000009` bổ sung class `timezone`, optimistic `version` và
  `archived_at`; list có status filter cùng opaque keyset cursor, update/archive/restore/
  transfer ownership dùng `expected_version` CAS và transactional outbox.
- Class đi từ draft sang active; archive draft/active và restore đúng trạng thái trước.
  `owner_user_id` là owner implicit cho đến P2-05/P2-06, không tạo enrollment sớm.
  Chỉ `org_admin` hoặc owner có `class.archive`/`class.transfer_ownership`; target
  transfer phải là active member cùng tenant đủ điều kiện tạo lớp và actor phải có
  recent authentication trong 10 phút.
- Classroom UI đã có create/edit/activate/archive/restore, conflict recovery, status
  filter và pagination. LiveKit token/telemetry chỉ chấp nhận class active.
- P2-05: migration `000010` thêm enrollment lifecycle
  `invited -> active -> suspended/left/removed`, class invite code có TTL/usage limit
  và index/constraint tenant-scoped; owner tiếp tục là implicit ở `classes.owner_user_id`.
- Invite code dùng CSPRNG 256-bit và purpose-bound HMAC; raw token chỉ trả một lần
  trong create response, nằm trong URL fragment rồi được web xóa ngay. Join truyền
  token trong JSON body, khóa/cập nhật usage atomically và không tiêu thêm lượt khi
  active member, owner hoặc organization manager gọi lại.
- Direct enrollment, suspend, remove, revoke, join/rejoin và self-leave đều đi qua
  shared policy cùng repository tenant-scoped; outbox payload dùng allowlist và không
  chứa token, hash hoặc email.
- Class detail/list và LiveKit token/event dùng `viewer_access` do server resolve từ
  owner, organization manager hoặc enrollment active. Web có management panel,
  copy-once invite, public join và self-leave với đầy đủ loading/empty/error/
  forbidden/retry states bằng tiếng Việt/Anh.
- P2-06: manager-only roster API có owner implicit ghim riêng, normalized search theo
  display name/email, status filter và opaque keyset pagination bind đúng tenant/class/
  filter. Shared policy áp dụng hierarchy `org_admin > owner > teacher/co_teacher >
teaching_assistant > student/guest`, chặn self/peer/owner mutation và chỉ ownership
  transfer mới đổi owner.
- Single role update và bulk `update_role/suspend/remove` tối đa 50 user ID có ordered
  updated/unchanged/failed outcomes. Bulk commit từng item độc lập; web refetch cả khi
  mutation thành công hoặc lỗi hạ tầng. Role-changed outbox payload dùng allowlist và
  không chứa email/display name/token.
- Roster UI có search/status, infinite pagination, row/bulk confirmation, selection
  bằng keyboard, partial-failure summary và loading/empty/error/forbidden/archived
  states. Class management dùng class-scoped lifecycle capabilities từ server.
- LiveKit grant mới lấy class role authoritative và ghi effective/organization/class
  role attributes; token cấp sau mutation phản ánh role mới. JWT/participant đã tồn tại
  không được sửa hoặc thu hồi retroactively.
- P2-07 chấp nhận ADR-0014 và migration `000011`: `audit_events` tenant-owned,
  append-only bằng trigger `ALWAYS`, actor user/system, action/resource/outcome,
  request correlation, privacy-reduced source hints và flat metadata allowlist.
- Success audit của mutation P2-02 đến P2-06 được ghi cùng business transaction và
  outbox; authenticated no-op/denied/failed attempt dùng fallback transaction có
  server-generated request-instance ID để không ghi sai sau post-commit failure. Panic
  ở sensitive handler vẫn được audit rồi chuyển tiếp tới recovery middleware. Accept
  invitation bind tenant đích do server resolve; bulk roster dedupe từng target và ghi
  cả item lỗi hạ tầng/chưa được thực hiện.
- Permission `audit.view` chỉ cấp cho active `org_admin`. API
  `GET /api/v1/tenants/{tenant_id}/audit-events` reload membership authoritative,
  khóa path theo active tenant, hỗ trợ time/action/resource/outcome filter cùng opaque
  filter-bound keyset cursor và trả `no-store` projection không có IP/UA hash.
- Web có route `/app/workspace/audit`, permission gate, tenant-scoped infinite query,
  cache isolation khi switch/archive, filter validation, pagination và đầy đủ loading/
  empty/filtered-empty/error/forbidden/stale-refresh states bằng tiếng Việt/Anh.

## Kết quả acceptance staging ngày 2026-07-16

- Web và API HTTPS hoạt động; `/health` và `/ready` đạt trực tiếp và qua proxy.
- Readiness báo `database=ready` và `object_storage=ready`.
- OIDC login/callback, `/me`, reload giữ session, logout và đăng nhập lại đạt.
- Neon migrate -> rollback -> migrate đạt, version `5`, `dirty=false`; nhánh smoke
  tạm đã được kiểm tra không còn dữ liệu webhook thử nghiệm.
- B2 PUT/GET/checksum/DELETE đạt với key staging đã rotate.
- LiveKit 2-5 người đạt camera, micro, screen share và reconnect.
- LiveKit webhook HTTPS, xác minh chữ ký và idempotency đạt.
- Secret chỉ nằm trong file local bị Git-ignore hoặc secret store của provider;
  không xuất hiện trong repository, frontend bundle hoặc log kiểm thử.

## Kết luận Phase 1

Phase 1 hoàn thành ngày 2026-07-16. Biên bản và ma trận bằng chứng nằm tại
`docs/PHASE_1_COMPLETION.md`. Repository chưa có ruleset công khai; đây là ngoại lệ
được ghi nhận trong ADR-0012, không phải kiểm soát đã bật. Ngoại lệ phải hết hiệu lực
trước pilot/public beta hoặc khi có người duy trì thứ hai.

## Phase 2 đã hoàn thành ngày 2026-07-22

Backlog có thẩm quyền: `docs/PHASE_2_BACKLOG.md`.

1. P2-00 đến P2-12 đã hoàn thành; biên bản staging và đóng phase đã đạt exit gate,
   product/engineering owner sign-off ngày 2026-07-22.
2. P2-08 nối các contract workspace/invitation/class/roster/audit thành luồng UI
   org admin, teacher và student; capability guard, cache tenant/class, trạng thái
   forbidden/retry và navigation đã được chuẩn hóa.
3. [Verify #59](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29716888239)
   (`836ae7e`) xanh ngày 2026-07-20: Quality/integration, Browser E2E
   PostgreSQL 17 + Chromium và Local environment smoke đều đạt. Web 130/130, API
   client 15/15, UI 6/6 và E2E infrastructure 8/8 tiếp tục xanh.
4. Scenario Playwright ba role với fake OIDC loopback/PKCE đã chạy xuyên suốt
   workspace/invitation/class/roster/archive/audit trên CI. Visual QA thủ công đạt tại
   1440x900, 1024x768 và 390x844.
   [Security #54](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29716888233)
   cùng commit cũng xanh.
5. Acceptance UI staging P2-08 được chạy lại ngày 2026-07-20 trên fixture dùng một
   lần với ba identity ZITADEL đã xác minh riêng biệt cho org admin, teacher và
   student. Luồng tạo/chỉnh/chuyển workspace; tạo/thu hồi/chấp nhận invitation;
   teacher tạo/chỉnh/kích hoạt lớp và tạo join link; student join; teacher đổi role,
   suspend, remove, thu hồi link và archive lớp đều đạt.
6. Org admin xem được audit đúng actor, action, resource, outcome và request ID cho
   toàn bộ chuỗi thao tác. Lượt nghiệm thu không dùng SQL/manual API và không lưu
   storage state, token hay secret vào repository hoặc artifact. Deployment/contract
   drift ghi nhận ở lượt kiểm tra trước đã được đồng bộ; P2-08 chuyển `DONE`.
7. P2-09 chấp nhận ADR-0015, migration `000012`, typed catalog với global safety
   ceiling và tenant override có optimistic version. Quota member/active class/
   invitation được enforce transactionally ở server; capability API/UI fail-closed,
   thay đổi override có audit và quota rejection có metric.
8. Anonymous invitation preview/accept và class join dùng signed edge context cùng
   shared PostgreSQL limiter. Web 139/139, API client 16/16, root format/lint/
   typecheck/build/test/security bundle cùng full Go non-integration suite và `go vet`
   đều xanh cục bộ.
9. Acceptance P2-09 ngày 2026-07-21 đạt trên commit `096620a`: Render và Cloudflare
   cùng chạy head này; health/readiness/status trực tiếp và qua Pages đều trả 200.
   Neon staging ở migration `12 false`, runtime grants đúng ma trận tối thiểu và role
   không sở hữu bảng/không có quyền nguy hiểm. Signed edge/public limiter trả 404 cho
   token giả và ghi window active với `used_count=1`.
10. Hai integration test feature-control chạy bằng runtime role trên Neon staging đã
    đạt: feature disabled, tenant isolation, audit/outbox và concurrent member/class/
    invitation quota đều giữ invariant. HTTP regression xác nhận
    `403 feature_disabled`, `404 tenant_not_found`, `429 quota_exceeded`; metric quota
    rejection dùng label bounded. Bounded cleanup xóa `0` rate-limit window và `0`
    tenant-quota window; P2-09 chuyển `DONE`.
11. P2-10 ngày 2026-07-22 đã bổ sung actor/resource matrix, PostgreSQL
    security fixture có rollback, exact foreign class/user/invite ID invariants, stale
    membership và workspace-switch token rotation. HTTP mutation dùng strict JSON object,
    từ chối unknown/duplicate/trailing/oversized payload; resource UUID ở path/query chỉ
    nhận dạng canonical. Class cursor v2 bind tenant/filter và class/roster cursor dùng
    strict decoder. Chín fuzz function cho JSON, UUID, invitation token, cursor, roster
    search và media identifier đều đạt. Commit `c4205b9` đã xanh trên
    [Verify](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29884539891), gồm
    PostgreSQL 17 matrix, và
    [Security](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29884539912),
    gồm CodeQL, Trivy repository/container cùng secret scan. Không có finding
    High/Critical chưa xử lý; P2-10 chuyển `DONE`.
12. P2-11 đã chấp nhận ADR-0016 và bổ sung migration `000013`, fixture JSON ẩn danh,
    CLI `v1-fixture-import`, external-ID mapping, per-record checkpoint/resume và
    reconciliation report. Importer chặn production, từ chối payload không strict hoặc
    email ngoài `.invalid`, không đọc dữ liệu/configuration V1 thật. PostgreSQL 17 local
    tạm xác nhận full integration; commit `f07d05d` đạt
    [Verify](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29891333712) và
    [Security](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29891333728).
    Migration `13 -> 12 -> 13`, dry-run, apply/rerun, checkpoint/resume, reconciliation
    và cleanup/reset database tạm đều đạt; P2-11 chuyển `DONE`.
13. P2-12 đã mở rộng scenario Playwright ba role để kiểm tra class invite link đi từ
    `0/2` sang `1/2` lượt dùng, roster vẫn được giữ sau archive, invite link còn active
    không thể dùng để join lớp đã archive, và audit create-class có actor, resource ID
    cùng request ID. Implementation nằm ở commit `bf30605`; các commit `7563ed1` và
    `6fb4f84` thu hẹp locator audit để tránh match nhầm action có tiền tố giống nhau.
    Candidate `6fb4f84` đã đạt
    [Verify](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29910962433), gồm
    Browser E2E PostgreSQL 17 + Chromium, và
    [Security](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29910962424).
    Checkpoint `3c48964e3900b2a262c4026abf0174b3c39c5d93` tiếp tục đạt
    [Verify](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29912093175)
    và [Security](https://github.com/basangnguyen/TUTORHUB_WEB/actions/runs/29912093166);
    Cloudflare Pages check suite cùng full SHA cũng success.
14. Neon P2-12 ngày 2026-07-22 đã chạy trên branch dùng một lần từ staging:
    `12 false -> 13 false -> 12 false -> 13 false`. Importer dry-run lập kế hoạch 12
    record; apply nhập 10, skip 2, fail 0; rerun giữ 10 unchanged, không duplicate;
    reconciliation có 2 run, 10 mapping và 24 item, sau đó branch được xóa. Neon staging
    thật được forward `12 false -> 13 false`.
15. Lượt provider audit phát hiện default ACL cũ của Neon owner tự cấp CRUD cho runtime
    trên bảng mới. Provisioning đã thu hồi default table ACL global/schema-scoped và
    grant materialized trên ba ledger. Kết quả cuối: default ACL leak `0`,
    effective/direct ledger privilege `0`, runtime không owner/superuser/bypass RLS,
    schema `USAGE=true`, `CREATE=false`, audit chỉ `SELECT/INSERT`, future-table probe
    không có quyền. Không sửa migration lịch sử `000013` hoặc re-grant khi rollback.
16. Sau staging migration, Render đã live release candidate full SHA
    `3c48964e3900b2a262c4026abf0174b3c39c5d93` qua deploy
    `dep-d9gaiturnols73c75qp0`. Public health/readiness/status trực tiếp Render và qua
    Pages proxy đều HTTP 200 (6/6), readiness báo database/object storage ready.
17. Lượt UI staging S01-S07 chạy khoảng 19:06-19:36 ngày 2026-07-22 trên workspace
    `P2-12 Acceptance 202607221900`, class
    `f61e3344-251f-42eb-b3bc-90fd9f9cff5d`, đã đạt. Admin tạo workspace/mời hai role;
    teacher/student accept, login và switch; teacher tạo class active cùng link 1 ngày,
    2 lượt (`0/2 -> 1/2`); student join; roster đổi Trợ giảng, suspend, remove và refresh
    vẫn giữ `Đã xóa`. Cross-tenant UI conceal exact class và exact audit filter ở `KMA`
    trả 0; exact foreign roster/media-token tiếp tục dùng P2-10 automated baseline,
    không có direct staging POST room-token trong lượt này. Archive chặn identity chưa
    enroll join qua link còn `1/2` và vẫn giữ roster history. Audit workspace có 22 event,
    exact class có 5 event create/update/roster/archive, actor/resource/request ID đầy đủ
    và denied join cũng được audit.
18. S09 provider closure đạt khoảng 19:39-19:43 ngày 2026-07-22. Render live latest
    `0be98bb`, application rollback bằng `Deploy a specific commit` về `3c48964`, rồi
    forward lại `0be98bb`; mỗi bước đều đạt 6/6 probe direct Render và qua Pages. Native
    Rollback được cancel an toàn vì cảnh báo không tải được cấu hình live; không có thay
    đổi cấu hình được tuyên bố. Phiên Admin/audit vẫn hoạt động sau forward deploy.
19. Owner đã sign-off P2-12. Closure-record docs-only phải được hậu kiểm Verify/Security
    sau push; nếu một workflow thất bại thì mở lại P2-12 và khắc phục regression.

## Phase 3 bắt đầu ngày 2026-07-22

Backlog có thẩm quyền: `docs/PHASE_3_BACKLOG.md`.

1. P3-00 đã tạo task ID/dependency/acceptance/exit gate cho daily learning workspace.
2. ADR-0017 chốt P3-01 session một lần: instant UTC + IANA timezone, DST gap/overlap,
   optimistic version, tenant/class policy và boundary với recurrence/Phase 4 media.
3. ADR-0018 chốt worker process riêng trong cùng Go modular monolith: PostgreSQL lease
   có fencing token, at-least-once, retry/backoff, idempotency và dead-letter; chưa thêm
   Redis/NATS/Kafka hoặc provider mới.
4. P3-01 đã hoàn tất vertical slice local: migration `000014_class_sessions`,
   permission/feature control, OpenAPI/generated client, Go repository/service/HTTP,
   timezone/DST validation và UI tối thiểu trên class detail. Scope không gồm
   recurrence, reminder, calendar tổng hợp, worker runtime hoặc media lifecycle.
5. P3-CAL-00 đã audit Google Calendar, Microsoft Teams, Zoom, ClassIn, các lựa chọn
   mã nguồn mở và TutorHub V1; kết quả nằm tại
   `docs/CALENDAR_PRODUCT_TECHNICAL_DESIGN.md`.
6. Đề xuất calendar-first dùng FullCalendar Standard chỉ làm renderer sau spike; domain,
   quyền, recurrence, conflict, reminder và LiveKit vẫn do TutorHub sở hữu. Chưa thêm
   dependency hoặc runtime code trong P3-CAL-00.
7. V1 chỉ được giữ làm nguồn nghiệp vụ: event/task/availability poll, quick create và
   panel agenda. Không port CalendarFX/DAO/model vì V1 hard-code user, JDBC trực tiếp,
   thiếu tenant/timezone/DST/version/audit và nhiều control chỉ là vỏ UI.
8. P3-CAL-01 đã chốt ADR-0019 về series/exception/occurrence, recurrence DST,
   conflict policy và exact dependency pin sau performance, accessibility automated,
   license và security spike. Manual NVDA được giữ làm explicit production-route gate.
9. P3-CAL-00B đã nghiên cứu lại Teams/Google và CSS live Vauliys; chốt Teams-inspired
   IA/editor, Warm Academic cream palette và professional everyday parity. Không sao
   chép asset/font/trade dress và chưa đổi runtime token.
10. Invitation/update/cancellation/reminder email, ICS và RSVP đã được đưa vào Phase 3
    exit gate. Owner đã chọn AWS SES làm provider target; P3-CAL-02/ADR-0020 vẫn phải
    xác minh account/region/sandbox/quota, adapter, provider-event ingress, iTIP/iMIP và
    deliverability.
    Trước khi có domain chỉ thử bằng owner-controlled verified identities trong SES
    sandbox; production vẫn cần domain/DNS cùng SPF/DKIM/DMARC. Mọi effect runtime chỉ
    chạy sau commit qua P3-03 worker. Đây là re-baseline tài liệu, chưa phải chức năng
    đã chạy.
11. ADR-0021 đã `Accepted` và chốt P3-02D Native Availability Poll: mọi active
    authenticated tenant member, gồm student, được tạo/quản lý poll và Study Meeting của
    mình theo feature/quota. Poll có class-only, invited-only và explicit anyone-link;
    public capability chỉ lưu hash, có expiry/revoke/scope/rate limit và không lộ roster/
    email/individual availability. Chỉ actor có `session.schedule` mới finalize thành
    ClassSession; actor khác chỉ tạo Study Meeting. When2meet chỉ là comparator, không
    phải runtime/API/iframe/fork/code dependency.
12. P3-CAL-00C đã rà soát readiness lần cuối bằng nguồn chính thức và upstream: tách
    P3-02A/B/C cùng P3-05A/B, kéo P3-03 lên trước consumer side effect, bổ sung
    WorkingSchedule/suggested-time contract, audience diff, reminder lifecycle,
    split-exception preview, direct StudyMeeting API, poll close/reopen và hardening
    capability link. SES không có caller idempotency token; timeout mơ hồ dùng app effect
    ledger + trạng thái `outcome_unknown`; canonical delivery state không gọi
    mail-server acceptance là inbox. Kế hoạch đã khóa required VCALENDAR/MIME một calendar
    part, full durable provider-event path tới inbox/consumer, iterator recurrence có
    cancellation/cap, DST suggested-time total order và giới hạn đúng mức của public-poll
    cohort/dedupe. Vòng hậu kiểm đã tách `CalendarDisplayPreference` về P3-02A,
    `WorkingSchedule` về P3-02C; tách P3-02D thành P3-02D-A core (có thể triển khai
    không cần durable worker) và P3-02D-B lifecycle delivery/auto-close/fan-out
    (`DEFERRED/TODO`, chờ P3-03B/P3-04 activation). P3-05B là delivery adapter downstream
    ở carry-over. P3-02D-A đã `DONE` sau exact staging/browser/API/NVDA acceptance; mọi
    delivery thuộc P3-02D-B vẫn chưa được triển khai hoặc bật.
13. P3-CAL-01 đã `DONE` ở cấp decision spike. FullCalendar Standard `7.0.1`,
    Temporal `1.0.1`, Warm Academic theme và adapter boundary nằm trong
    `apps/calendar-spike`; comparator v6.1.21 nằm riêng ở `apps/calendar-spike-v6`.
    Typecheck/lint, 8 unit/DOM test, build, dependency/license guard 3/3 và grouped
    Playwright interaction/a11y/performance đều đạt. Full rerun v7 hậu fix đạt
    `9 passed (23.6s)`, exit 0; Axe critical/serious bằng 0, waiver upstream
    `empty-table-header` bị khóa exact một node/target/HTML/scope.
    V7 render p95 `152/164/201 ms`, navigation p95 `204/327/548 ms`, long-task max
    `79/198/315 ms` ở 500/1.000/2.000 item, heap delta 2.000 item `26,34 MiB`,
    JS/CSS gzip `155.15/5.37 KiB`. Comparator parity-config v6 full run đạt
    `4 passed (17.5s)` và heap nhỏ hơn `7,44 MiB`, nhưng fail render 500
    `1.492 > 500 ms` cùng long-task 2.000 `404 > 400 ms`, nên bị loại. Agenda
    progressive `24 -> 48 -> 51` đạt keyboard/mobile automated evidence. ADR-0019 được
    `Accepted; manual NVDA gate PASS`; FullCalendar vẫn chưa nối route production vì
    còn route-level authorization/range/bundle/a11y gate.
14. P3-01 local verification ngày 2026-07-24 đạt web typecheck/test/build, API-client
    typecheck/test và các Go package liên quan. Contract chỉ hỗ trợ session một lần,
    lifecycle public `scheduled -> cancelled`, bounded list/range/duration, optimistic
    version, audit/outbox và feature kill switch.
15. Neon staging đã migrate `13 -> 14` và trả `14 false`; runtime role có
    `SELECT/INSERT/UPDATE` nhưng không có `DELETE/TRUNCATE`. Feature commit `b58666c`
    cùng security patch `a5741a1` đã được deploy; Render direct và Cloudflare same-origin
    health/readiness/status public probes đều xanh.
16. Web acceptance fix `e7dc161` sửa regression dialog edit không hydrate dữ liệu và thêm
    regression test. Browser staging xác nhận Teacher create/update/cancel, Student xem
    session nhưng không có create/edit/cancel, và exact foreign class ID trả trạng thái
    `404` không lộ tên lớp/session. P3-01 chuyển `VERIFY -> DONE`; biên bản tại
    `docs/P3_01_STAGING_ACCEPTANCE.md`. Lượt browser này không được mô tả là Playwright.
17. Go recurrence spike đã khóa query window `366 ngày`, series horizon `730 ngày`,
    `512 occurrence/series`, `2.000 occurrence/request` và deadline `250 ms`.
    COUNT compile validate occurrence cuối trong horizon, boundary test bao phủ
    DAILY/WEEKLY/MONTHLY/YEARLY và YEARLY golden đã đạt. Lượt post-fix unit PASS; hai
    fuzz target 10 giây đạt `238.755`/`199.088` executions. Benchmark 366 occurrence
    count=5 đạt `706.580 ns/op` UTC, `674.220 ns/op` Ho Chi Minh và `984.380 ns/op`
    New York. P3-02B đã đưa adapter typed vào production boundary, nhưng vẫn phải đạt
    integration/load/staging gate khi nối persistence và occurrence API.
18. P3-03A repository/runtime foundation đã đạt `VERIFY`: migration `000015` bổ sung lease,
    fencing token và retained dead-letter; `cmd/worker` dùng credential riêng, exact
    typed registry, bounded claim concurrency, retry/backoff, graceful shutdown và
    structured heartbeat/metric. Startup ACL probe fail-closed nếu worker role không có
    đúng direct-LOGIN exact ACL, có membership/ownership/DDL/quyền bảng nghiệp vụ khác,
    hoặc có INSERT/DELETE/TRUNCATE/REFERENCES/TRIGGER dư thừa.
    Unit test, integration compile gate, duplicate/poison/shutdown PostgreSQL fixtures,
    CI PostgreSQL step, OCI image chung và `docs/P3_03_OUTBOX_WORKER_RUNBOOK.md` đã có.
    Registry production gate-off rỗng có chủ ý và vẫn phát heartbeat định kỳ. Máy local
    không có Docker/psql hoặc migration URL nên PostgreSQL runtime suite phải chạy ở CI;
    worker role/worker grants, durable host và staging crash/reclaim vẫn là gate bên
    ngoài trước `DONE`.
19. P3-04 implementation đạt local `VERIFY` theo ADR-0022. Migration `000016` tạo
    notification projection và preference tenant/user-scoped. Worker chỉ đăng ký exact
    `notification.in_app_canary.requested.v1` khi
    `OUTBOX_ENABLE_IN_APP_NOTIFICATION_CANARY=true`; gate mặc định false, sink idempotent
    và `system.worker_canary` luôn bị API feed loại. API có list keyset, unread bounded,
    mark one/all read và preference GET/PUT CAS; scope authoritative lấy từ session,
    `X-TutorHub-Expected-Tenant-ID` chỉ là assertion chống workspace/cache race.
    Web có bell, center, preference và bounded polling 30 giây, không polling nền.
    `FEATURE_CONTROL_ENABLE_IN_APP_NOTIFICATIONS=false` ép visibility tắt mặc định.
    Tests/module/HTTP/config/worker/API-client/web liên quan đạt local; không gọi email
    provider. Neon staging đã ở `17 false` sau khi áp `000015 -> 000016 -> 000017`;
    API runtime exact grants đã được probe xanh, nhưng `tutorhub_worker` chưa provision nên
    durable host/canary/crash-reclaim acceptance chưa có. Vì vậy P3-03B vẫn
    `DEFERRED/VERIFY`, P3-04 vẫn `VERIFY` và chưa có end-user activation.
20. P3-02A read foundation đạt local `VERIFY` ngày 2026-07-26. Migration `000017` thêm
    bounded-read index cho ClassSession và `calendar_display_preferences` theo
    tenant/user. Go API có projection ổn định, overlap half-open, range tối đa 366 ngày,
    filter/search/keyset cursor bind tenant/actor/range/filter/timezone, source-policy
    capability và preference full-replacement CAS. HTTP yêu cầu expected-tenant assertion,
    PUT yêu cầu CSRF; OpenAPI/generated client đã đồng bộ.
21. Web có top-level `/app/calendar`, năm URL view Day/Work week/Week/Month/Agenda,
    mobile mặc định Agenda, mini month, filter/search, preference drawer, secondary
    timezone badge và semantic Agenda progressive. Cache key gồm tenant/user/timezone/
    range/filter; workspace switch/logout hủy/xóa calendar cache. Loading, empty,
    filtered-empty, error, forbidden, offline/degraded, retry và pagination đã có.
    Mutation preference dùng principal generation để chặn response cũ ghi lại cache sau
    switch/logout; drawer remount theo tenant/user và Agenda giữ đúng local date ở UTC+14.
    Warm Academic calendar tokens cùng production guard fail-closed chỉ cho exact
    FullCalendar Standard v7.0.1 đã duyệt; Premium, telemetry và CSS/assets ngoài allowlist
    vẫn bị chặn.
22. Local verification P3-02A đạt toàn bộ Go test + vet và integration-tag compile;
    API client 22/22; web 176/176 + lint/typecheck/build; format, security 19/19,
    production Calendar guard và 20 cặp contrast đều xanh. PostgreSQL integration thật
    không chạy vì process không có hai biến database và agent không đọc `.env*.local`.
    Quick create/full editor timed one-time ClassSession, production renderer và
    drag/resize/undo đã nối; manual NVDA đã PASS.
23. P3-02A staging rollout ngày 2026-07-26: tạo backup branch Neon
    `p3-calendar-pre-migration-20260726` (auto-delete 7 ngày, parent `staging`), rồi migrate
    direct staging `14 false -> 17 false`. Exact runtime ACL probe đạt: schema
    `USAGE=true/CREATE=false`; outbox chỉ column INSERT; notifications chỉ SELECT +
    UPDATE(read_at); notification preferences SELECT + allowlist INSERT/UPDATE; calendar
    display preferences SELECT/INSERT/UPDATE; mọi quyền DELETE/TRUNCATE ngoài allowlist đều
    `false`. `tutorhub_worker` chưa tồn tại nên worker ACL và durable-worker gate vẫn để
    P3-03B; public health/ready Render và Cloudflare đều HTTP 200.

24. Manual NVDA review P3-CAL-01 đã PASS ngày 2026-07-26 với NVDA 2026.1.1 trên môi
    trường cài đặt. Người dùng xác nhận PASS cho heading/landmark, event label/time/
    category, view switch/Agenda, keyboard alternative, focus restore sau 409 và live
    announcement. Đây là bằng chứng đóng NVDA gate; không thay thế route-level
    authorization/range/a11y/bundle, visual hoặc browser acceptance của P3-02A.
25. P3-02A renderer/editor integration ngày 2026-07-26: exact pin
    `@fullcalendar/react@7.0.1` đã được nối vào `/app/calendar` cho Day/Work week/Week/Month;
    Agenda semantic được giữ làm mobile view và keyboard alternative. Drag/resize one-time
    gọi lại command ClassSession với expected version, optimistic revert, undo và thông báo
    live-region khi server trả `409`. Route unit integration, web lint/typecheck/test/build,
    production Calendar guard và rerun spike 9/9 đều đạt. Calendar lazy chunk khoảng
    298,64 kB (82,29 kB gzip).
26. P3-02A chuyển `VERIFY -> DONE` ngày 2026-07-26. Production-route Playwright đạt 8/8
    với authorization/range/pagination, Axe, semantic Agenda, zoom/forced-colors/
    reduced-motion và visual snapshots desktop/tablet/mobile. Render/navigation/long-task
    p95 cho 500/1.000/2.000 item là `177/266/102`, `310/481/180`,
    `570/716/326 ms`, đều trong budget ADR-0019. Commit `0606813` đã manual deploy lên
    Render vì Auto-Deploy đang tắt; bốn public health/ready probe đều HTTP 200. Browser
    staging Admin xác nhận empty-state, Agenda URL state, Preference drawer và Quick Create
    no-class state, không tạo mutation. Biên bản:
    `docs/P3_02A_STAGING_ACCEPTANCE.md`.
27. P3-CAL-02 đạt local `VERIFY` ngày 2026-07-26. ADR-0020 khóa audience/organizer/RSVP,
    stable UID + monotonic sequence, RFC 5545/5546/6047 outbound subset, CTA-only
    `RSVP=FALSE`, one-recipient privacy, deterministic canonical payload, SES ambiguous
    outcome và đường provider event
    `Configuration Set -> EventBridge -> SQS/DLQ -> worker -> PostgreSQL inbox`.
    Package cô lập `internal/spikes/calendarinvitation` có audience diff, bounded
    iCalendar/VTIMEZONE/MIME renderer, trusted CTA origin/tzdata policy, opaque effect
    identity, deterministic sink và SES v2 `Content.Raw` adapter pin sender/configuration
    set với SDK retry tắt. Bảy golden lineage create/update/reschedule/role/override/
    split/cancel, focused coverage `85,4%/81,0%`, fuzz 10 giây hơn 1,28 triệu lượt,
    focused/full Core API test và vet đều đạt. Spike không được import vào runtime,
    không consume outbox và không gửi business email. ADR giữ `Proposed` vì SES sandbox,
    EventBridge/SQS/DLQ/inbox, bounce/complaint/suppression, sending domain/DNS và
    Gmail/Outlook/Apple interoperability chưa có live evidence.
28. P3-02B chuyển `IN PROGRESS -> VERIFY` ngày 2026-07-27: typed recurrence boundary,
    migration `000018/000019`, series/exception repository/service/HTTP, scope preview,
    split/cancel/idempotency/audit/outbox, override capability, recurring UI và
    recurrence metrics đã có. Local package tests, HTTP/classroom tests, `go vet`,
    migration-fragment checks, integration-tag compile, API client 22/22, web
    typecheck/lint/176 tests và format check đạt. Neon migration/grants, tenant canary
    và focused Teacher staging smoke đã đạt ngày 2026-07-28; query-plan/concurrency,
    authorization và cross-tenant acceptance vẫn mở nên chưa mô tả P3-02B là `DONE`.
    Runbook nghiệm thu nằm tại
    `docs/P3_02B_STAGING_ACCEPTANCE.md`.
29. Feature key `class_session_recurrence` đã nhất quán từ migration/catalog/config/
    guardrail tới tenant capability OpenAPI/generated client và UI.
    `FEATURE_CONTROL_ENABLE_CLASS_SESSION_RECURRENCE=false` mặc định fail-closed;
    Go package/config/HTTP tests, API check, web typecheck và 176 web tests đều xanh.
    Domain read-overlay đã có bounded expansion + cancel/override và DST/civil-time
    test; series repository/mutation/HTTP nối vào SQL Calendar projection. Deployment
    guardrail toàn cục vẫn fail-closed; staging chỉ mở bằng tenant override cho canary.
30. P3-02B staging checkpoint ngày 2026-07-28 đã đạt migration `19 false`, exact runtime
    ACL và Teacher UI mutation. Receipt append-only giữ `SELECT/INSERT`; commit `c622244`
    bỏ `FOR UPDATE` thừa khỏi receipt lookup thay vì cấp thêm `UPDATE`, toàn bộ Go test
    đạt và Render health `200`. Drag occurrence 2026-07-30 sang `11:30–12:30` theo
    `this_occurrence` giữ nguyên sau reload; hai tuần sau vẫn `13:00–14:00`. Bốn
    recurrence metrics hiện diện và có số liệu. P3-02B tiếp tục `VERIFY` cho concurrent/
    idempotency, split/exception retention, Student/Admin authorization, cross-tenant và
    bounded query-plan evidence; biên bản tại `docs/P3_02B_STAGING_ACCEPTANCE.md`.
31. P3-02B chuyển `VERIFY -> DONE` ngày 2026-07-28 tại acceptance commit `734d2b6`.
    Neon disposable branch `p3-calendar-pre-migration-20260726`
    (`br-silent-math-aozfo2ci`) đạt literal `19 false` và automated PostgreSQL test
    trong `25,75s`: concurrent identical replay 1/1, competing edit success/conflict
    1/1, Student read-only, Teacher override bị từ chối, Organization Admin override
    có reason, cross-tenant concealment, split giữ exception trước boundary và carry
    đủ exception tương lai. Query class-scoped bị chặn `LIMIT 129` và dùng được index
    `class_session_series_class_start_idx`. Full Core API test và vet đều xanh; không
    tạo/xóa Neon branch mới. P3-02C là bước nghiệp vụ Calendar tiếp theo.
32. P3-02C chuyển `TODO -> IN PROGRESS` ngày 2026-07-28 với lát cắt working schedule
    và privacy-safe availability đầu tiên. Migration `000020` thêm lịch làm việc theo
    tenant/user (nhiều interval/ngày, holiday/OOO/special hours, IANA timezone, CAS),
    attendee/audience persistence foundation và RSVP-capability foundation. Core API có
    `GET/PUT /api/v1/calendar/working-schedule` cùng
    `POST /api/v1/calendar/availability/query`; PostgreSQL repository fail-closed theo
    feature `class_session_scheduling`, tenant/class authorization và participant scope
    server-side (class owner/active roster hoặc external audience đã gắn class); ID không
    đủ scope bị conceal 404 và không project title/description/email/roster. Availability
    bị chặn ở 31 ngày lịch theo scheduling timezone/50 người/2.000 start/250 ms;
    external/no-sync là `unknown`; grid civil-time xử lý DST gap/overlap. Web
    có drawer Working hours với CAS/conflict recovery và accessibility cơ bản. Chưa đánh
    dấu task `DONE`: audience command, RSVP domain/API/UI, Scheduling Assistant gắn vào
    session editor và PostgreSQL staging acceptance vẫn còn lại.
33. P3-02C đạt internal one-time participation checkpoint ngày 2026-07-29. Core
    API/OpenAPI/client có privacy-filtered audience replacement và authenticated self RSVP
    với CAS/idempotency; PostgreSQL giữ current RSVP authority cùng encrypted neutral
    invitation/recipient snapshot, audit và outbox domain fact. Web có attendee/organizer
    summary, self RSVP và Scheduling Assistant manager-only với working interval, canonical
    free/busy status, conflict reason, dual timezone và semantic table; 192 web tests cùng
    lint/typecheck/build đều xanh. Task vẫn `IN PROGRESS` vì còn manager roster editor,
    external guest/capability, typed series/occurrence, organizer/archive lifecycle,
    concurrency/IDOR/E2E và Neon migration `000020/000021` + ACL/staging smoke.
34. P3-02C đạt recurring participation checkpoint ngày 2026-07-29. Manager roster editor
    có active-roster search/cursor, required/optional role, cap 128, 403 conceal/retry và
    409 focus recovery. Typed OpenAPI/client/HTTP hỗ trợ session/series/occurrence; occurrence
    đọc inherited audience revision `0` và copy-on-write thành revision `1` khi thay đổi hoặc
    RSVP đầu tiên, không làm đổi series hay occurrence khác. `go test ./... -count=1`,
    integration-tag compile, 10 web tests, 25 API-client tests, lint/typecheck và Vite build
    đều xanh. P3-02C vẫn `IN PROGRESS` vì external guest/capability, diff/lifecycle policy,
    full concurrency/IDOR/E2E và Neon migration `000020/000021` + ACL/staging acceptance còn lại.
35. P3-02C đạt local implementation gate và chuyển `IN PROGRESS -> VERIFY` ngày
    2026-07-29. OpenAPI/generated client, Core API và web đã nối external audience,
    purpose-bound RSVP capability hash/expiry/revoke/rate limit, public RSVP chỉ nhận
    capability trong POST body và privacy-safe projection. Audience replacement có
    deterministic added/removed/unchanged/role-change cùng RSVP retain/reset; organizer
    transfer giữ source authority; cancel session/series/occurrence đóng response,
    revoke capability và giữ immutable cancellation invitation snapshot. Focused HTTP,
    domain, PostgreSQL integration-tag compile và web/API-client coverage đã có ở local.
    Trạng thái chỉ là `VERIFY`: migration `000020/000021` đã đạt `21 false`, exact runtime
    ACL và role isolation đã đạt; browser staging mới xác nhận audience PUT và Student
    self-RSVP sau reload. Concurrent/IDOR, public capability và lifecycle live vẫn mở.
36. P3-02C đạt staging participation checkpoint ngày 2026-07-30 trên commit `32a770ac`.
    Teacher audience PUT và Student self-RSVP đều trả HTTP 200, reload giữ trạng thái và
    ordinary participant không thấy external roster/email. Public capability fixture sau
    đó được chạy trên disposable Codespace; task tiếp tục ở `VERIFY` cho đến khi full
    concurrency/IDOR, organizer/cancel/archive và accessibility live được nghiệm thu.
37. P3-02C regression local được chạy lại ngày 2026-07-30: focused Go
    calendar/classroom/http API suites, API client `27/27` và Calendar E2E `11/11` đều
    đạt. Evidence này không thay thế live fixture public RSVP, Teacher lifecycle,
    cross-tenant/IDOR và NVDA/observability acceptance; task vẫn `VERIFY`.
38. P3-02C Teacher lifecycle staging checkpoint ngày 2026-07-30: reload giữ working
    schedule gồm hai interval, timezone IANA và exception; Scheduling Assistant trả 10
    gợi ý bounded, privacy-safe. Fixture staging có audience nội bộ/yêu cầu RSVP được
    tạo rồi hủy, reload giữ `Đã hủy` và lịch sử. Public capability, organizer
    transfer/archive/capability revocation, concurrency/IDOR, NVDA và observability
    vẫn mở; P3-02C giữ `VERIFY`.
39. P3-02C public RSVP staging checkpoint ngày 2026-07-30: server-issued fixture trên
    disposable Codespace đạt fragment scrub, minimal resolve, respond/replay,
    collision/stale `409`, origin/malformed guard, secure headers và bounded resolve
    rate. Teacher remove/re-add external fixture qua business flow làm link cũ generic
    unavailable. Focused Go regression cho fixture, Calendar repository/service và API
    đều đạt. Full rate/expiry/hash-at-rest, organizer transfer/archive, PostgreSQL
    concurrency/IDOR vẫn mở; task giữ `VERIFY`.
40. P3-02C manual accessibility/privacy checkpoint ngày 2026-07-30: operator xác nhận
    PASS cho Teacher working-hours/audience, Student privacy/self-RSVP, keyboard flow,
    focus recovery sau `409`, NVDA trên Calendar/public RSVP và cancel/revocation
    fixture. Không lưu credential, capability URL/token hoặc dữ liệu người học. Manual
    gate đã đóng; full rate/expiry/hash-at-rest, organizer transfer/archive,
    PostgreSQL concurrency/IDOR và observability live vẫn mở nên task giữ `VERIFY`.
41. P3-02C chuyển `VERIFY -> DONE` ngày 2026-07-30. Neon staging ở `21 false`, exact
    ACL/runtime-role isolation đạt; `corepack pnpm verify`, focused Go
    Calendar/Classroom/HTTP/API/fixture và Calendar E2E `11/11` đều PASS. Operator xác
    nhận toàn bộ ma trận staging/disposable PostgreSQL và manual accessibility/privacy
    còn lại PASS, gồm concurrency/IDOR, capability digest/expiry/rate/revocation,
    organizer transfer/cancel/archive và log privacy. Exact runtime acceptance commit
    `7859c233` đã Live trên Render và Cloudflare; Render health trả HTTP `200`.
42. Quyết định vận hành được tái xác nhận ngày 2026-07-31: giữ **Render Web Service**
    cho Core API staging/private alpha; không chuyển sang OCI/Cloud Run/Oracle hay
    provider khác trong cập nhật này. Render Free có cold start/spin-down và không phải
    durable worker. Vì vậy các kiểm tra chạy được ở local/CI/disposable staging vẫn là
    bắt buộc; các gate phụ thuộc host không spin-down hoặc provider production được ghi
    `DEFERRED/VERIFY`, không được suy diễn thành PASS hay bỏ qua. P3-03B (worker role/
    grants, crash/reclaim, duplicate canary) và các gate live SES/domain/event
    topology tiếp tục mở; hai feature gate notification và Class Files activation vẫn
    `false`, không có asynchronous email/notification/reminder hoặc worker-driven file
    processing/sharing tới end user.

## Rủi ro đã biết

- P3-01 đã `DONE` cho phạm vi one-time ClassSession trên staging/private alpha. Kết quả
  này không mở rộng phạm vi sang recurrence, reminder, calendar tổng hợp, email/ICS,
  durable worker hoặc Phase 4 media lifecycle.
- ADR-0019 đã chấp nhận decision dùng FullCalendar v7 và recurrence bounded; manual NVDA
  đã PASS. P3-02A shell/read projection và P3-02B recurrence/class conflict đã `DONE`.
  P3-02C cũng đã `DONE` cho working-hours/free-busy, internal/external audience, typed
  series/occurrence copy-on-write, organizer transfer, cancellation lifecycle và
  internal/public RSVP. Email/ICS delivery vẫn thuộc P3-05A/P3-CAL-02; Availability
  Poll/Study Meeting vẫn thuộc P3-02D/P3-05B.
- AWS SES đã được chọn làm provider target; local SES v2 Raw adapter, deterministic
  renderer/sink và error semantics đã đạt trong spike cô lập, nhưng provider account/
  region/sandbox/quota chưa được live-verify và sending domain chưa có. Pre-domain chỉ
  cho phép owner-controlled verified identities trong SES sandbox; không được coi là
  production readiness. SPF/DKIM/DMARC, provider-event topology ADR-0020,
  bounce/complaint/suppression và cross-client ICS chưa được nghiệm thu. Không gửi
  business email tới end user trước khi các live gate của ADR-0020, P3-03B và P3-05A đạt.
- Warm Academic calendar shell, semantic Agenda, FullCalendar renderer và visual
  desktop/tablet/mobile đã được nghiệm thu trong P3-02A; recurrence/conflict và
  participant/RSVP đã được nghiệm thu trong P3-02B/P3-02C. Email/ICS và Availability
  Poll vẫn thuộc P3-CAL-02, P3-02D và P3-05A/B; Calendar chưa phải toàn bộ sản phẩm cuối
  cùng cho đến khi các phạm vi đó đạt gate.
- P3-02D-A đã `DONE` sau migration `000023`, exact ACL, PostgreSQL concurrency/cascade,
  schema/API/UI/capability exchange, automated authorization/privacy, authenticated staging
  browser/API matrix và manual NVDA organizer/public production-route acceptance đều PASS.
- External poll link có rủi ro token/PII leak và abuse. Local implementation dùng token
  entropy cao, hash-at-rest, fragment exchange, expiry/revoke/rate limit, log redaction
  và privacy-safe aggregate theo ADR-0021; exact staging đã xác nhận các boundary này.
  Minimum cohort/coarse bucket chỉ giảm rủi ro differencing/Sybil; anonymous link không
  thể hứa one-human-one-response.
- Quyền tạo instant study room đã được chốt làm authorization target, nhưng LiveKit
  token, lobby, moderation và media lifecycle vẫn thuộc Phase 4.
- P3-03A/P3-04 mới ở `VERIFY`: lease/fencing/dead-letter, worker binary, notification
  projection/API/UI, ACL probe và test đã
  có trong repository nhưng chưa chạy như durable service trên staging. Render Free web
  service không được xem là durable worker. Quyết định hiện tại là giữ Render Web Service
  cho Core API staging/private alpha; Render Background Worker trả phí chỉ là candidate
  tương lai, chưa được provision/phê duyệt và không có provider migration trong task này.
  Không bật notification delivery, email/ICS, reminder hoặc worker-driven file processing/
  sharing tới end user trước khi worker role/grants, non-spin-down host và crash/reclaim
  acceptance đạt. Migration `000015/000016` và exact API runtime grants đã áp dụng/probe
  xanh. Hai P3-04 gate phải giữ false; grant worker notification và worker gate
  phải chuyển cùng nhau khi process đã dừng, nếu không startup probe sẽ fail closed.
  P3-CAL-02 chỉ
  được chạy renderer/provider sandbox cô lập trong lúc gate này còn mở.

### Phân loại gate vận hành hiện tại (2026-07-31)

| Nhóm               | Quy tắc                                                                                                                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bắt buộc chạy ngay | Unit/integration/CI, static ACL/config checks, local/disposable PostgreSQL, API/browser/accessibility và sandbox/sink tests trong phạm vi hiện có.                                                         |
| `DEFERRED/VERIFY`  | Durable worker host không spin-down, live worker role/grants, crash/reclaim/duplicate canary, SES production access/quota/event ingress, domain/DNS và Gmail/Outlook/Apple interoperability.               |
| Không được bật     | `OUTBOX_ENABLE_IN_APP_NOTIFICATION_CANARY`, `FEATURE_CONTROL_ENABLE_IN_APP_NOTIFICATIONS`, Class Files sharing/processing và mọi asynchronous email/ICS/reminder side effect trước khi gate phụ thuộc đạt. |

- Render Free spin down khi không hoạt động và có thể cold start trên 50 giây;
  chỉ chấp nhận cho staging/private alpha.
- Direct-main chưa có pre-merge protection; `pnpm verify` và CI hậu kiểm là kiểm soát
  bù tạm thời theo ADR-0012.
- Chưa chọn managed Redis và observability provider cho quy mô lớn hơn.
- P2-09 thay limiter theo process bằng fixed-window PostgreSQL và chỉ tin client prefix
  do Cloudflare Pages ký. Staging đã đồng bộ `EDGE_CONTEXT_SECRET` ở edge/Core API và
  public limiter smoke đã đạt; assertion không hợp lệ vẫn fallback về direct peer
  prefix. Redis tiếp tục hoãn cho tới khi có số liệu tải.
- Migration `000012` không hardcode runtime role theo môi trường. Staging đã cấp grants
  tối thiểu và chạy bounded cleanup cho `tenant_quota_windows` cùng
  `rate_limit_windows`; maintenance định kỳ vẫn phải theo `docs/DATABASE.md`.
- Class projection chưa lộ `archived_from_status`, nên web chỉ dùng feature gate khi
  hiển thị restore; quota active-class vẫn được server enforce transactionally. Khi
  quota đã hết, restore lớp từng active có thể nhận 409 sau submit; bổ sung projection
  class-specific nếu UX này trở thành vấn đề thực tế.
- Verify #59 đã xác nhận PostgreSQL runtime, migration/integration và Browser E2E
  trên CI. Acceptance UI staging P2-08 ngày 2026-07-20 đã xanh sau khi web/Core API
  được đồng bộ; các lần nghiệm thu sau vẫn phải đối chiếu commit/image, migration và
  configuration trước khi kết luận lỗi contract.
- Host hiện tại thiếu Docker/PostgreSQL nên không thể lặp lại full browser scenario
  ngoài CI; nếu CI không sẵn có thì đây vẫn là hạn chế chẩn đoán cục bộ.
- P2-12 đã đóng sau khi CI/Cloudflare/Render/Neon/importer/public probe, UI staging
  S01-S07 và S09 application rollback/redeploy đều đạt. Native Rollback không được dùng
  vì Render cảnh báo không tải được cấu hình live; application rollback giữ config hiện
  tại là bằng chứng phục hồi đã chấp nhận. Closure-record CI sau push là hậu kiểm bắt buộc.
- Class/roster/audit cursor vẫn là payload client đọc được; scope hash ngăn replay sai
  tenant/filter nhưng không phải chữ ký bí mật. SQL luôn giữ tenant/class predicate nên
  finding hiện được xếp Low; quyết định HMAC toàn bộ cursor được hoãn sang backlog/ADR
  riêng sau P2-10 nếu threat model yêu cầu cursor chống giả mạo.
- Production retention/export, privacy erasure, partitioning và dedicated maintenance
  role cho audit được hoãn tới Phase 8. Audit của tenant archived được giữ nhưng chưa có
  recovery/export UI ngoài active-tenant API.
- Roster role update hiện dùng last-write-wins, chưa có enrollment version/CAS. Client
  refetch sau mutation; nếu concurrent editing trở thành rủi ro thực tế thì cần ADR và
  migration riêng.
- Ownership transfer tái dùng `auth_time` của session theo semantics P2-01; chưa ép
  OIDC `max_age`/`prompt`, nên recent-auth 10 phút chưa phải step-up tuyệt đối.
- Archive hoặc roster role mutation ngăn/đổi credential LiveKit cấp mới nhưng không
  thu hồi JWT đã phát hoặc kick/cập nhật participant đang ở trong room.
- Dữ liệu V1 chưa được migrate.
- LiveKit chunk phía web còn lớn và cần performance budget ở phase sau.

## Quy tắc Git hiện tại

- Làm việc và commit trực tiếp trên `main` để ưu tiên tốc độ phát triển.
- Không bắt buộc Issue, branch hoặc Pull Request cho mỗi task.
- Trước khi push: xem `git diff`, chạy kiểm tra phù hợp và quét secret.
- Không force-push `main`; branch tạm chỉ dùng cho thử nghiệm rủi ro cao.

## Tài liệu liên quan

- `docs/MASTER_PLAN.md`
- `docs/PHASE_1_BACKLOG.md`
- `docs/PHASE_1_COMPLETION.md`
- `docs/PHASE_2_BACKLOG.md`
- `docs/P2_12_STAGING_ACCEPTANCE.md`
- `docs/PHASE_2_COMPLETION.md`
- `docs/PHASE_3_BACKLOG.md`
- `docs/P3_03_OUTBOX_WORKER_RUNBOOK.md`
- `docs/CALENDAR_PRODUCT_TECHNICAL_DESIGN.md`
- `docs/calendar/P3_CAL_01_SPIKE_EVIDENCE.md`
- `docs/DEPLOYMENT_BASELINE.md`
- `docs/DATABASE.md`
- `docs/AUTHENTICATION.md`
- `docs/E2E_TESTING.md`
- `docs/LIVEKIT_SPIKE_RUNBOOK.md`
- `docs/CI_SECURITY.md`
- `docs/adr/0011-render-core-api-staging.md`
- `docs/adr/0012-single-maintainer-direct-main-governance.md`
- `docs/adr/0013-shared-organization-class-authorization-policy.md`
- `docs/adr/0014-append-only-tenant-audit-log.md`
- `docs/adr/0015-server-evaluated-feature-controls-and-quotas.md`
- `docs/adr/0016-idempotent-v1-fixture-import.md`
- `docs/adr/0017-class-session-scheduling-and-civil-time.md`
- `docs/adr/0018-postgresql-leased-outbox-worker.md`
- `docs/adr/0019-calendar-renderer-recurrence-and-conflict.md`
- `docs/adr/0020-calendar-invitation-rsvp-icalendar-and-ses.md`
- `docs/adr/0021-native-availability-polls-and-member-owned-study-meetings.md`
- `docs/adr/0022-tenant-scoped-in-app-notification-projection.md`
- `docs/adr/0023-calendar-working-schedule-free-busy-and-rsvp-authority.md`
- `docs/adr/0024-forward-maintenance-purge-security.md`
