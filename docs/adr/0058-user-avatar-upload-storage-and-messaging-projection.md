# ADR-0058: Tải Lên, Lưu Trữ Và Chiếu Ảnh Đại Diện Người Dùng (`MSG-USER-AVATAR-01`)

- **Status**: Accepted
- **Date**: 2026-12-28
- **Related**: `000006_user_profiles_and_identity_linking`, `ADR-0040`, `ADR-0042`, `ADR-0053`, `ADR-0054`

## 1. Bối Cảnh

Bảng `tutorhub.users` đã có sẵn cột `avatar_object_key` từ migration `000006`, và tầng giao diện (`UserAvatar`, `PersonAvatar`, `ConversationAvatar`, `ContactCardFace`) đã hỗ trợ thuộc tính `src` có cơ chế tự lui về hình bóng mặc định khi thiếu ảnh hoặc tải lỗi. Tuy nhiên:

1. Chưa có endpoint tải ảnh đại diện thật lên Backblaze B2 hoặc xóa ảnh đại diện trên hồ sơ cá nhân.
2. Chưa có endpoint đọc ảnh đại diện có kiểm soát phiên đăng nhập và giới hạn theo `tenant_id`.
3. Các mô hình `UserProfile`, `Conversation`, `Participant`, `MessageAuthor` và `MessageEmbed` chưa chiếu đường dẫn `avatar_url` / `peer_avatar_url`, khiến danh sách hội thoại trực tiếp, luồng tin nhắn, thẻ danh thiếp, thanh bên và trang Thiết lập chỉ hiển thị biểu tượng mặc định.

## 2. Quyết Định

### D1. Lưu Trữ Trên Backblaze B2 Không Cần Migration SQL Mới

- Tái sử dụng cột `tutorhub.users.avatar_object_key` với tiền tố bất biến theo chủ sở hữu `avatars/{user_id}/{avatar_uuid}.{png|jpg|webp}` (khớp quy tắc kiểm tra sẵn có trong `identity.normalizeProfilePatch`).
- Giới hạn kích thước tệp tối đa **2 MiB** (`2,097,152` byte).
- Chỉ chấp nhận ảnh điểm ảnh thật (`image/png`, `image/jpeg`, `image/webp`) được xác thực bằng chữ ký byte đầu (magic bytes) và giải mã kích thước khung ảnh (`1 <= width, height <= 4096`). Tuyệt đối từ chối `image/svg+xml`, HTML và tệp nhị phân giả danh để loại bỏ vector XSS qua tài nguyên hình ảnh.
- Mỗi lần tải ảnh mới sinh khóa đối tượng mới có UUID ngẫu nhiên và dọn đối tượng cũ trên Backblaze B2 theo cơ chế best-effort sau khi cập nhật DB thành công. Trong môi trường `test` / `development` không cấu hình B2, cho phép kho lưu trữ bộ nhớ có giới hạn để phục vụ kiểm thử cục bộ.

### D2. Hợp Đồng API Tải Lên, Xóa Và Đọc Ảnh Đại Diện Có Cô Lập `tenant_id`

1. **`PUT /api/v1/me/avatar`** _(yêu cầu phiên hợp lệ + `X-CSRF-Token`)_:
   - Nhận `multipart/form-data` chứa đúng một trường tệp `file`.
   - Ghi đối tượng lên Backblaze B2, cập nhật `users.avatar_object_key`, trả `200 OK` với `ProfileResponse` (`{ "user": UserProfile }` có kèm `avatar_url`).
2. **`DELETE /api/v1/me/avatar`** _(yêu cầu phiên hợp lệ + `X-CSRF-Token`)_:
   - Đặt `users.avatar_object_key = NULL`, dọn đối tượng cũ trên B2 và trả `200 OK` với `ProfileResponse`.
3. **`GET /api/v1/users/{user_id}/avatar`** _(yêu cầu phiên hợp lệ)_:
   - **Chính chủ (`user_id == principal.User.ID`)**: cho phép đọc ngay cả khi phiên chưa chọn workspace (`active_tenant_id IS NULL`) để trang `/app/settings` luôn hiển thị đúng ảnh của chính người dùng.
   - **Thành viên khác (`user_id != principal.User.ID`)**: bắt buộc phiên có `active_tenant_id` và **cả người xem lẫn người đích** đều có `tutorhub.memberships.status = 'active'` trong cùng `tenant_id` và `tutorhub.users.status = 'active'`. Mọi trường hợp không thỏa hoặc người dùng chưa đặt ảnh đều trả `404 Not Found` đồng nhất để không lộ sự tồn tại của tài khoản chéo tổ chức.
   - Trả nội dung ảnh với các header cứng:
     - `Content-Type`: cố định theo định dạng đã xác thực (`image/png`, `image/jpeg`, `image/webp`)
     - `X-Content-Type-Options: nosniff`
     - `Content-Security-Policy: default-src 'none'; img-src 'self'`
     - `Cache-Control: private, max-age=3600` và `Vary: Cookie`

### D3. Chiếu `avatar_url` Và `peer_avatar_url` Không Rò Rỉ Khóa Lưu Trữ

- Đường dẫn công khai trong phạm vi phiên có dạng `/api/v1/users/{user_id}/avatar?v={hash8}`, trong đó `hash8` là 8 ký tự hex đầu của `SHA-256(avatar_object_key)`. Khóa B2 nội bộ không bao giờ được chiếu cho người dùng khác.
- Bổ sung trường tùy chọn:
  - `UserProfile.avatar_url`
  - `Conversation.peer_avatar_url` _(chỉ có trên hội thoại `direct` khi thành viên đối diện còn `active` trong `tenant_id`)_
  - `ConversationParticipant.avatar_url`, `MessageAuthor.avatar_url`, `PollVoter.avatar_url` và `MessageEmbed.avatar_url` _(chỉ với `contact_card` còn `available = true`)_
- Truy vấn ánh xạ ảnh đại diện trong module `conversation` thực hiện gom lô một lần (`ANY($2::uuid[])`) giới hạn chặt theo `tenant_id` và `memberships.status = 'active'`.

## 3. Hệ Quả

- Mọi bề mặt hội thoại (danh sách chat riêng, header, panel thông tin, bong bóng tin nhắn đến trong lớp/phòng/chat riêng, thẻ danh thiếp, hộp gửi danh thiếp, danh sách người thả cảm xúc/bình chọn, hộp chưa đọc ở Tổng quan), thanh bên `AppSidebar` và trang `Thiết lập` hiển thị ảnh đại diện thật đồng bộ tức thì.
- Không cần chạy migration DB, tương thích ngược 100% với các client và fixture kiểm thử hiện có nhờ toàn bộ trường mới đều là tùy chọn (`omitempty`) và `UserAvatar` tự lui về hình mặc định khi thiếu ảnh.
