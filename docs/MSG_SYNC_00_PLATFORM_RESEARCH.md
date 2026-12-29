# MSG-SYNC-00-RESEARCH — Đối sánh Zalo, Telegram, Messenger, Teams cho toàn bộ thao tác tin nhắn

- Trạng thái: Báo cáo nghiên cứu (đầu vào để Trưởng nhóm kỹ thuật viết ADR-0048 v2). Không sửa mã, OpenAPI hay migration.
- Ngày: 2026-11-29
- Base: `main@2c8d83b`
- Người thực hiện: Nhóm phát triển
- Phạm vi: Reactions, Polls, Pins & Bảng tin, Reply/Thu hồi/Gỡ kiểm duyệt/Xóa phía tôi, Multi-select & Forward, đồng bộ thời gian thực, ràng buộc DB `tutorhub_runtime`, phân lát triển khai.

## 0. Cách đọc báo cáo và độ tin cậy nguồn

Mỗi khẳng định về nền tảng bên ngoài được gắn nhãn:

| Nhãn   | Ý nghĩa                                                                                                                                |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `[CT]` | Tài liệu chính thức: `help.zalo.me`, `core.telegram.org`, `telegram.org/faq`, Microsoft Learn/Support                                  |
| `[TC]` | Nguồn thứ cấp (blog công nghệ, báo) — có thể lỗi thời                                                                                  |
| `[QS]` | Quan sát/ảnh tham chiếu Zalo nội bộ đã dùng khi làm `MSG-ACTIONS-ZALO-01` và `MSG-REACT-ZALO-02` (ref `bd99ad5b`, `f87873d3`, ...)     |
| `[SL]` | Suy luận kỹ thuật từ API/tài liệu (không phải mô tả trực tiếp)                                                                         |
| `[?]`  | Chưa xác minh được từ nguồn đáng tin — **cần QA/chủ dự án bấm thử trên Zalo PC/Mobile bản mới nhất** trước khi coi là yêu cầu bắt buộc |

Nguyên tắc rút ra: chỗ nào Zalo và Telegram khác nhau, TutorHub chọn theo **bối cảnh lớp học có học sinh vị thành niên** (quyền giáo viên, riêng tư lựa chọn cá nhân, chống xóa bằng chứng bắt nạt), không chọn theo "nền tảng nào phổ biến hơn".

## 1. Tóm tắt điều hành — những chỗ ADR-0048 v1 sẽ ngược thói quen hoặc hở logic

1. **Reply Quote đang rò rỉ nội dung đã thu hồi (lỗi bảo mật/riêng tư thật, đã có trên `main`)**: `buildQuotedReply` (`apps/web/src/components/ConversationQuote.ts`) chép cứng `> Tên: trích đoạn` vào `content` của tin trả lời; `ReplyTarget.messageID` không được gửi lên server. Khi tin gốc bị thu hồi, server xóa `content` tin gốc nhưng trích đoạn vẫn nằm vĩnh viễn trong tin trả lời. Zalo/Telegram tham chiếu tin gốc bằng ID nên khung trích tự chuyển thành "đã thu hồi"/"Deleted message". ADR-0048 v1 không nhắc tới. **Phải đưa `reply_to_message_id` vào đợt đồng bộ này, ngay lát đầu tiên.**
2. **Nút "Thu hồi" của người kiểm duyệt đang gọi một API không hỗ trợ**: UI hiển thị `Thu hồi` khi `(own && canPostMessages) || canModerate` (`ConversationMessages.tsx:1712`), nhưng `DeleteMessage` trả `ErrNotFound` cho mọi người không phải tác giả (`postgres_message_repository.go:474`). Server **không có** đường gỡ tin của giáo viên; `can_moderate_chat` chỉ bật cho `room`, còn hội thoại `class` thì giáo viên hoàn toàn không gỡ được tin vi phạm của học sinh. Thu hồi của người gửi cũng **không giới hạn thời gian** (Zalo: 24 giờ `[CT]`).
3. **`PUT .../reactions/mine` (thay thế toàn phần) làm mất lượt bấm khi dùng 2 thiết bị**: máy A gửi `{like: 5}`, máy B (đang giữ ảnh chụp cũ `{like: 2}`) bấm thêm 1 rồi gửi `{like: 3}` → server ghi đè, mất 2 lượt của máy A. Mô hình "cộng dồn lượt bấm" của Zalo bắt buộc phải là **delta + `client_mutation_id`** (giống `client_message_id` của gửi tin). `PUT` toàn phần chỉ đúng cho phiếu bầu (giá trị đơn, ghi sau thắng là đúng nghĩa).
4. **Bình chọn v1 thiếu gần hết tùy chọn mà Zalo đã có** `[CT]`: Ghim lên đầu, Đặt thời hạn (tự khóa), Ẩn người bình chọn, Ẩn kết quả khi chưa bình chọn, Chọn nhiều phương án, Có thể thêm phương án, Khóa bình chọn (chỉ người tạo). Lược đồ v1 nhét `poll_question/poll_options/poll_multiple` vào `message_embeds` (insert-only, `0` quyền `UPDATE`) nên **không thể** biểu diễn khóa/hết hạn/thêm phương án — và runtime cũng không thể `SELECT ... FOR UPDATE` bảng này (PostgreSQL yêu cầu quyền `UPDATE` trên ít nhất một cột để khóa hàng). Cần bảng `message_polls` + `message_poll_options` riêng.
5. **Quyền riêng tư người bình chọn bị đặt sai trục**: v1 chỉ chiếu số đếm, không ai (kể cả giáo viên) xem được ai đã chọn gì. Zalo mặc định **công khai** tên người bình chọn (công tắc "Ẩn người bình chọn" là tùy chọn bật thêm `[CT]`); giáo viên cần biết ai đã chọn lịch học bù. Đề xuất mức `voter_visibility = moderators` ("Chỉ giáo viên thấy tên") làm mặc định cho lớp — vừa bảo vệ học sinh khỏi áp lực bạn bè, vừa giữ công cụ quản lý lớp.
6. **Chia lát v1 tạo đúng tình trạng "nửa server nửa local"**: `01A` đưa Bình chọn lên server nhưng Ghim để `01B` → công tắc "Ghim lên đầu trò chuyện" trong hộp thoại Tạo bình chọn sẽ ghim **cục bộ** một bình chọn **dùng chung**; tab `Tin ghim` và `Bình chọn` của Bảng tin trộn dữ liệu hai nguồn. Polls và Pins phải ra cùng một lát (hoặc cùng cờ tính năng).
7. **Polling 4 giây của v1 vẫn chạy lại toàn bộ truy vấn nặng**: `refetchInterval` trên `useInfiniteQuery` làm React Query tải lại **mọi trang đã nạp** (mỗi trang: authz + 51 tin + attachments + embeds + read state + đếm unread). Đề xuất watermark `conversations.activity_seq` + `messages.change_seq` và endpoint delta `GET .../changes?after_seq=` — tick rảnh chỉ còn ~3 truy vấn có chỉ mục, payload vài chục byte.
8. **Thả cảm xúc khi chat bị khóa đăng**: v1 bắt `authorizeMessageWrite` cho reaction nên khi giáo viên tạm khóa chat phòng học, học sinh không thả được cảm xúc. Zalo nói rõ nhóm "chỉ trưởng/phó được nhắn tin" thì thành viên **vẫn xem, thả emoji, tải và chia sẻ** `[CT]`. Cần một kiểm tra quyền riêng `authorizeMessageReact`.
9. **Chuyển tiếp thẻ Bình chọn thành bình chọn mới 0 phiếu dễ gây hiểu nhầm** (người nhận tưởng là cùng một cuộc bầu). Telegram coi bản chuyển tiếp là cùng một poll `[SL]` — điều không chấp nhận được trong TutorHub vì làm rò kết quả sang khán giả khác. Đề xuất **chặn chuyển tiếp bình chọn** và (lát sau) thêm hành động "Tạo lại bình chọn này".
10. **Preview danh sách hội thoại hiện chỉ lấy từ cache phía client** (`ConversationsPage.tsx:399`, API `Conversation` không có `last_message`): hội thoại chưa mở trong phiên không có preview; "Xóa chỉ ở phía tôi" chỉ ẩn preview trên thiết bị hiện tại. Cần projection `last_message` phía server.

## 2. Hiện trạng TutorHub đã kiểm tra (mã nguồn tại `main@2c8d83b`)

| Khu vực             | Hiện trạng                                                                                                                                                                                                                                                                             | Hệ quả                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Reply               | `ConversationQuote.ts` chèn `> Name: excerpt\n\n` vào `content`; `messageID` chỉ sống trong state composer                                                                                                                                                                             | Rò nội dung sau thu hồi; tên tác giả bị đóng băng; không nhảy tới tin gốc nếu chưa nạp                           |
| Thu hồi             | `DeleteMessage`: chỉ tác giả, không giới hạn thời gian, `content = NULL`, tombstone attachments; **không** tăng `conversations.updated_at`, không có `deleted_by`                                                                                                                      | Giáo viên lớp không gỡ được tin; UI moderator nhận 404; không phân biệt "thu hồi" với "bị gỡ"                    |
| Quyền               | `ViewerAccess = { can_post_messages, can_moderate_chat (chỉ room), can_upload_attachments }`                                                                                                                                                                                           | Chưa có `can_pin_messages`, `can_moderate_messages` cho `class`                                                  |
| Danh sách hội thoại | Sắp xếp `updated_at DESC`; unread = subquery đếm giới hạn `101` mỗi hội thoại; không có `last_message`                                                                                                                                                                                 | Preview phụ thuộc cache; poll 12 giây danh sách sẽ tốn subquery unread cho mỗi hàng                              |
| Nạp tin             | `ListMessages` = 1 transaction: `requireActiveScope` + `loadConversationRow` + policy + `SELECT ... LIMIT 51` + `loadMessageAttachments` + `loadMessageEmbeds` + read state + đếm unread                                                                                               | Mỗi tick poll ≈ 7–8 truy vấn × số trang đã nạp                                                                   |
| Tìm kiếm / nhảy     | `matchingIDs` chỉ lọc các hàng đã nạp; `jumpToMessage` báo `jumpUnavailable` nếu tin chưa có trong DOM                                                                                                                                                                                 | Ghim/trích/kết quả tìm kiếm ở lịch sử sâu không nhảy được                                                        |
| Local store         | `tutorhub:chat-thread-state:v1:<tenant>:<user>:<conversation>` giữ `reactions`, `pinned`, `starred`, `hidden`, `pollVotes`                                                                                                                                                             | Mọi thứ chỉ đúng trên 1 thiết bị; người khác không thấy                                                          |
| Bình chọn           | `::: poll` trong `content`; `ChatPollDialog` có 2 công tắc (`multiple`, `pin`), `ChatPollCard` mô hình "Bình chọn → tick → Xác nhận"                                                                                                                                                   | Không có hết hạn/khóa/ẩn danh/thêm phương án                                                                     |
| Bảng tin            | `ChatBoardPanel` 4 tab `Tất cả / Tin ghim / Đánh dấu / Bình chọn`                                                                                                                                                                                                                      | Trộn tài sản chung (ghim, bình chọn) với dấu riêng tư (đánh dấu)                                                 |
| Multi-select        | `ChatMultiSelectBar`: `Sao chép`, `Đánh dấu`, `Thu hồi` (bật khi **mọi** tin đều thu hồi được), `Xóa`, `Hủy`; không có `Chuyển tiếp`                                                                                                                                                   | Logic bật/tắt `Thu hồi` đã đúng hướng Telegram; thiếu chuyển tiếp nhiều tin                                      |
| DB ACL              | `messages: UPDATE(content, state, version, edited_at, deleted_at, updated_at)`; `conversations: UPDATE(updated_at)`; `message_embeds: SELECT, INSERT`; test `postgres_repository_integration_test.go` khẳng định chính xác danh sách cột và `0` quyền `DELETE`/`TRUNCATE`/`REFERENCES` | Mọi cột mới cần đổi đồng thời migration, `DATABASE.md`, CI role provisioning và danh sách kỳ vọng trong test ACL |

## 3. Mảng 1 — Thả cảm xúc (Reactions)

### 3.1 Bảng đối sánh

| Tính năng / Tình huống                   | Zalo thực tế                                                                                           | Telegram thực tế                                                                                                                                                                      | ADR-0048 v1 hiện tại                                       | Đề xuất chuẩn cho TutorHub (lý do)                                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nút mặc định                             | Nút cảm xúc góc bong bóng, bấm nhanh gửi cảm xúc mặc định; sau khi đã thả thì hiện cảm xúc cuối `[QS]` | Double-tap gửi cảm xúc mặc định (cấu hình được); chọn từ thanh khi nhấn giữ `[SL]`                                                                                                    | Giữ hành vi `MSG-REACT-ZALO-02` (👍 → cảm xúc cuối)        | **GIỮ**: 👍 viền trước khi thả, sau đó hiện `last`. Người dùng đã quen sau `MSG-REACT-ZALO-02`                                                                             |
| Cộng dồn lượt bấm                        | Mỗi lần bấm cộng thêm lượt, số trên huy hiệu là tổng lượt bấm `[QS]`; trần mỗi người `[?]`             | Không cộng dồn: mỗi người tối đa **1** cảm xúc (`reactions_user_max_default = 1`), Premium **3** (`reactions_user_max_premium = 3`) `[CT]`; chỉ "paid reactions" (Stars) mới cộng dồn | `tap_count 0..99`                                          | **GIỮ** cộng dồn kiểu Zalo, trần `99` lượt/người/tin (chống giữ phím). Đây là thói quen người Việt mục tiêu                                                                |
| Nhiều loại emoji trên 1 tin của 1 người  | Có `[QS]`                                                                                              | Tối đa 1 (thường) / 3 (Premium) `[CT]`; tối đa `11` loại khác nhau trên một tin (`reactions_uniq_max`) `[CT]`                                                                         | `1..6` khóa                                                | **GIỮ** 6 khóa Zalo; tổng lượt của người đó trên mọi khóa `<= 99`                                                                                                          |
| Thứ tự emoji trên huy hiệu               | Hiển thị vài emoji nổi bật + tổng `[QS]`; tiêu chí sắp xếp `[?]`                                       | Có `count` và `chosen_order` (lớn hơn = thả gần hơn) `[CT]`                                                                                                                           | Không nêu                                                  | **Theo tổng lượt giảm dần, hòa thì theo thứ tự Zalo** (`like, love, haha, wow, sad, angry`) — xác định, không "nhảy" khi làm mới. Huy hiệu hiện tối đa 3 emoji + tổng lượt |
| Hộp thoại "Biểu cảm" (ai đã thả)         | Tab `Tất cả` + mỗi emoji một tab có số; mỗi dòng: avatar, tên, emoji và số lượt `[QS]`                 | `messages.getMessageReactionsList` có bộ lọc theo `reaction`, phân trang `offset`, dùng trong nhóm `[CT]`                                                                             | Endpoint phân trang, `active_member`, không email/SĐT      | **GIỮ** + quy định thứ tự: **bản thân ghim đầu** (để nút gỡ ở đúng chỗ), sau đó tổng lượt giảm dần, rồi `last_tapped_at` mới nhất, rồi `user_id`                           |
| Gỡ cảm xúc                               | Một thao tác gỡ toàn bộ cảm xúc của mình trên tin `[TC]`; nút ✕ cuối thanh cảm xúc `[QS]`              | Bấm lại cảm xúc đã chọn để bỏ `[SL]`                                                                                                                                                  | `counts: {}` qua `PUT`                                     | **Gỡ toàn bộ** (`operation: "clear"`) ở 2 chỗ: ✕ cuối thanh cảm xúc và dòng "Bạn" trong hộp thoại Biểu cảm                                                                 |
| Loại tin được thả                        | Văn bản, ảnh/file, sticker `[QS]`; thẻ bình chọn, danh thiếp `[?]`; tin đã thu hồi: không              | Mọi tin thường; tin dịch vụ chỉ khi cờ `reactions_are_possible` `[CT]`                                                                                                                | Mọi tin `active`; tombstone → `409 message_deleted`        | **Mọi tin `active`** (văn bản, đính kèm, sticker, danh thiếp, lớp tạm thời, bình chọn). Tombstone: `409 message_deleted`, chiếu ẩn toàn bộ                                 |
| Khi nhóm khóa đăng tin                   | Thành viên **vẫn được thả emoji**, xem, tải, chia sẻ tin của trưởng/phó `[CT]`                         | Quyền gửi cảm xúc cấu hình riêng theo nhóm `[SL]`                                                                                                                                     | Bắt `authorizeMessageWrite` → bị chặn                      | **SỬA**: `authorizeMessageReact` = quyền đọc + hội thoại chưa lưu trữ/chưa kết thúc + feature bật; **không** phụ thuộc công tắc `participant_chat_enabled`                 |
| Đa thiết bị (PC + điện thoại)            | Đồng bộ qua server `[SL]`                                                                              | Danh sách cảm xúc của người dùng là tập giá trị, gửi lại toàn bộ (`messages.sendReaction` với vector) `[CT]` — đúng vì không cộng dồn                                                 | `PUT` toàn phần + debounce 300 ms                          | **SỬA**: `POST` **delta** `{operation: "add", reaction_key, taps}` kèm `client_mutation_id` + sổ cái idempotency (§9.3). Retry không nhân đôi; hai máy không ghi đè nhau   |
| Preview/badge/thứ tự danh sách hội thoại | `[?]` (cần kiểm tra Zalo 1-1 và nhóm)                                                                  | Có bộ đếm "unread reactions" riêng và `messages.readReactions` `[CT]`; reaction không phải tin nên không đổi tin đầu hội thoại `[SL]`                                                 | Không tăng unread, không đổi `updated_at`, không thông báo | **GIỮ**: không tăng `unread_count`, không đẩy hội thoại, không đổi preview. Chỉ báo "có người thả cảm xúc vào tin của bạn" (kiểu Telegram) để lát sau                      |

Đối chiếu thêm:

- **Messenger**: mỗi người 1 cảm xúc/tin, đổi được sang emoji khác `[?]`; preview hộp thư hiện "X đã bày tỏ cảm xúc về tin nhắn của bạn" `[?]`.
- **Teams**: không thấy giới hạn số cảm xúc mỗi người trong tài liệu; cảm xúc tính vào giới hạn kích thước tin ~100 KB `[CT]`.

### 3.2 Đề xuất UX chi tiết

- **Bấm nhanh** nút góc bong bóng: `+1` cho `last` (mặc định `like`), hiệu ứng pop (tắt khi `prefers-reduced-motion`), cập nhật cache **0 ms**.
- **Giữ 250 ms / long-press 450 ms / `ArrowUp`**: mở thanh 6 emoji + chấm dưới emoji đã thả + ✕ `Gỡ cảm xúc`.
- **Trần 99**: khi đạt trần, nút vẫn phản hồi nhưng không tăng số; `aria-live` báo "Đã đạt tối đa 99 lượt".
- **Gom lượt bấm**: mỗi `(conversationID, messageID)` giữ một delta chờ theo khóa; flush sau `300 ms` kể từ lượt cuối hoặc tối đa `1 s` khi bấm liên tục; **tối đa 1 request đang bay mỗi tin mỗi thiết bị**; retry với cùng `client_mutation_id` (backoff 0.5/1/2 s) rồi mới rollback + thông báo lỗi có `Thử lại`.
- **Hộp thoại Biểu cảm**: giữ cấu trúc `ChatReactionDetailsDialog` hiện tại; trang đầu trả thêm `viewer` (dòng của bản thân) để ghim lên đầu; trạng thái `loading / empty / error + Thử lại / forbidden (404 → đóng hộp thoại, báo tin không còn)`.

## 4. Mảng 2 — Bình chọn (Polls)

### 4.1 Bảng đối sánh

| Tính năng / Tình huống        | Zalo thực tế                                                                                                         | Telegram thực tế                                                                                                              | ADR-0048 v1 hiện tại                            | Đề xuất chuẩn cho TutorHub (lý do)                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nơi tạo                       | Trong **trò chuyện nhóm** (thanh gõ → `...` → Bình chọn) `[CT]`; 1-1 `[?]`                                           | Nhóm và kênh `[SL]`                                                                                                           | `direct` và `class`                             | **SỬA**: mặc định chỉ `class` (quyết định D4). Lịch hẹn 1-1 đã có tính năng `availability_poll` riêng                                                             |
| Chọn nhiều phương án          | Công tắc "Chọn nhiều phương án"; tắt thì chỉ 1 `[CT]`                                                                | Cờ `multiple_choice` `[CT]`                                                                                                   | `poll_multiple`                                 | **GIỮ** (`allow_multiple`), mặc định bật như dialog hiện tại                                                                                                      |
| Ẩn người bình chọn            | Tùy chọn; **khi bật** không hiện tên và avatar người đã bình chọn → mặc định là **công khai** `[CT]`                 | Mặc định ẩn danh; `public_voters` để công khai; danh sách người bầu qua `messages.getPollVotes` chỉ cho poll công khai `[CT]` | Chỉ số đếm, không ai xem được tên               | **SỬA**: `voter_visibility ∈ {public, moderators, anonymous}`; mặc định lớp = `moderators` (quyết định D2). `anonymous` không thể đổi sau khi tạo                 |
| Ẩn kết quả khi chưa bình chọn | Bật thì phải bình chọn xong mới xem được người khác chọn phương án nào `[CT]`                                        | Cờ `hide_results_until_close` (ẩn đến khi đóng) `[CT]`                                                                        | Không có                                        | **BỔ SUNG** `hide_results_until_voted`; server **không chiếu** `counts` cho người chưa bầu (trừ người tạo, giáo viên, hoặc khi đã khóa)                           |
| Thêm phương án                | "Có thể thêm phương án" `[CT]`                                                                                       | Cờ `open_answers` `[CT]`                                                                                                      | Không có (`poll_options` bất biến)              | **BỔ SUNG** `allow_member_options` (mặc định tắt trong lớp, D8); phương án là hàng insert-only trong `message_poll_options`, trần 10                              |
| Thời hạn                      | "Đặt thời hạn": quá hạn thì **tự động khóa** `[CT]`                                                                  | `close_period` / `close_date`; tối đa `poll_close_period_max = 2628000` s (~30 ngày) `[CT]`                                   | Không có                                        | **BỔ SUNG** `closes_at` (5 phút … 30 ngày). Đóng do hết hạn **tính lúc đọc** (`closes_at <= now`), không cần worker                                               |
| Khóa bình chọn                | **Chỉ người tạo** khóa được; khóa rồi không mở lại `[CT]` `[TC]`                                                     | `messages.editMessage` đặt `poll.closed = true` `[CT]`                                                                        | Không có                                        | **BỔ SUNG**: người tạo **hoặc** giáo viên/chủ lớp/quản trị tổ chức (giáo viên cần đóng bình chọn của học sinh). Không mở lại                                      |
| Ghim khi tạo                  | "Ghim lên đầu trò chuyện nhóm" ngay trong trang tạo `[CT]`                                                           | Ghim riêng sau khi gửi `[SL]`                                                                                                 | Ghim để lát `01B` (local trong lúc chờ)         | **SỬA**: ghim **nguyên tử** trong cùng transaction gửi tin (`embed.pin_on_create`); công tắc chỉ hiện khi `can_pin_messages`                                      |
| Đổi ý / rút phiếu             | Nút "Bình chọn"/"Đổi lựa chọn", chọn rồi xác nhận `[QS]`; người tạo có thể cấu hình cho phép đổi/xóa lựa chọn `[TC]` | `messages.sendVote` với danh sách phương án; có cờ `revoting_disabled` `[CT]`                                                 | `PUT poll-vote`, `[]` = rút phiếu               | **GIỮ** `PUT` toàn phần (ghi sau thắng là đúng nghĩa cho 1 phiếu). UI giữ nháp checkbox → `Xác nhận`; bỏ hết tick + `Xác nhận` = rút phiếu (có câu xác nhận ngắn) |
| Xem lại bình chọn cũ          | Bảng tin nhóm → Bình chọn `[CT]`; thành viên mới bị chặn xem tin cũ vẫn thấy bình chọn, ghim, ghi chú `[CT]`         | Không có kho riêng `[SL]`                                                                                                     | Tab `Bình chọn` local                           | **BỔ SUNG** `GET /conversations/{id}/polls` (server, kể cả đã khóa)                                                                                               |
| Giới hạn                      | `[?]`                                                                                                                | `poll_answers_max = 12` `[CT]`                                                                                                | 2..10 phương án, câu hỏi ≤ 200, phương án ≤ 120 | **GIỮ** 2..10 (tổng sau khi thêm vẫn ≤ 10), ≤ 200 / ≤ 120 ký tự, chống trùng không phân biệt dấu/hoa                                                              |
| Chuyển tiếp thẻ bình chọn     | `[?]`                                                                                                                | Bản chuyển tiếp vẫn là cùng poll (kiểm tra `subscribers_only` theo `messageFwdHeader`) `[SL]`                                 | Tạo poll mới 0 phiếu ở hội thoại đích           | **SỬA**: chặn chuyển tiếp bình chọn (D6); lát sau thêm "Tạo lại bình chọn này" mở dialog điền sẵn                                                                 |
| Thông báo hệ thống khi bầu    | `[?]`                                                                                                                | Không tạo tin khi bầu `[SL]`                                                                                                  | Không tăng unread khi bầu                       | **GIỮ**: tạo bình chọn = tin mới (tăng unread, đẩy hội thoại); bầu/khóa/thêm phương án **không** tạo tin, không tăng unread. Preview: `[Bình chọn] <câu hỏi>`     |

Đối chiếu giáo dục:

- **Microsoft Teams (Forms quick poll)**: có tùy chọn chia sẻ kết quả sau khi bầu và giữ phản hồi ẩn danh `[?]` — tương ứng `hide_results_until_voted` và `anonymous`.
- **Google Classroom (Câu hỏi trắc nghiệm)**: giáo viên luôn thấy câu trả lời từng học sinh; học sinh chỉ thấy tổng hợp lớp nếu giáo viên bật `[?]` — chính là mô hình `moderators`.

### 4.2 Quyền và riêng tư (đề xuất)

| Vai trò trong `class`                    | Tạo                   | Bầu                                  | Xem số đếm                                         | Xem tên người bầu (`public`) | Xem tên (`moderators`) | Xem tên (`anonymous`) | Thêm phương án             | Khóa                    |
| ---------------------------------------- | --------------------- | ------------------------------------ | -------------------------------------------------- | ---------------------------- | ---------------------- | --------------------- | -------------------------- | ----------------------- |
| Học sinh (enrollment `active`)           | Theo D3 (mặc định có) | Có (kể cả khi chat bị khóa đăng, D7) | Có, trừ khi `hide_results_until_voted` và chưa bầu | Có                           | Không                  | Không                 | Nếu `allow_member_options` | Chỉ bình chọn mình tạo  |
| Giáo viên / chủ lớp / TA / admin tổ chức | Có                    | Có                                   | Luôn                                               | Có                           | Có                     | Không                 | Có                         | Mọi bình chọn trong lớp |
| Lớp đã lưu trữ                           | Không                 | Không                                | Có (chỉ đọc)                                       | Theo mức                     | Theo mức               | Không                 | Không                      | Không                   |

- Server vẫn lưu `voter_user_id` cho cả `anonymous` (bắt buộc để 1 người 1 phiếu và đổi phiếu); API không bao giờ chiếu; tài liệu hóa rõ trong `DATABASE.md`.
- `logsafe`: không log `question`, `label`, `option_indexes`, `reaction_key`, `taps` (GIỮ v1).

### 4.3 Hộp thoại "Tạo bình chọn" và menu ⚙️

```
Tạo bình chọn                                           ✕
Câu hỏi [______________________________]   0/200
Phương án 1 [____________]  (–)
Phương án 2 [____________]  (–)
+ Thêm phương án                                (≤ 10)
─────────────────────────────────────────────
⚙️ Thiết lập
  [x] Chọn nhiều phương án
  [ ] Có thể thêm phương án            (ẩn nếu không có quyền cấu hình)
  Hiển thị người bình chọn  ( ) Mọi người  (•) Chỉ giáo viên  ( ) Ẩn danh
  [ ] Ẩn kết quả khi chưa bình chọn
  [ ] Đặt thời hạn  → [ngày] [giờ]     (5 phút … 30 ngày, múi giờ tổ chức)
  [ ] Ghim lên đầu trò chuyện          (chỉ hiện khi can_pin_messages)
─────────────────────────────────────────────
                                  [Hủy]  [Tạo bình chọn]
```

- `Ẩn danh` khi chọn hiện ghi chú "Không ai, kể cả giáo viên, xem được ai đã chọn gì. Không thể đổi sau khi tạo."
- Trong hội thoại `direct` (nếu D4 cho phép): ẩn nhóm "Hiển thị người bình chọn" (2 người thì ẩn danh vô nghĩa) và cố định `public`.
- Lỗi server (`409 conversation_pin_limit_reached` khi bật ghim) giữ nguyên form, báo "Đã đủ 10 tin ghim — bỏ ghim một tin rồi thử lại, hoặc tắt Ghim".

### 4.4 Thẻ bình chọn và "N người bình chọn ▸"

- Dòng trạng thái: `Chọn nhiều phương án · Chỉ giáo viên xem người bình chọn · Kết thúc 18:00 30/11` / `Đã khóa`.
- Nút: chưa bầu → `Bình chọn`; đã bầu → `Đổi lựa chọn`; đã khóa/hết hạn → ẩn nút, hiện `Đã khóa`; chưa bầu và `hide_results_until_voted` → thanh tiến trình rỗng + "Bình chọn để xem kết quả".
- `N người bình chọn ▸` mở sheet chi tiết:
  - `public` (hoặc giáo viên với `moderators`): tab theo phương án (`Đà Lạt · 12`), danh sách tên phân trang, dòng "Bạn" ghim đầu.
  - Học sinh với `moderators`: chỉ số đếm theo phương án + ghi chú "Chỉ giáo viên xem được tên người bình chọn".
  - `anonymous`: chỉ số đếm + "Bình chọn ẩn danh".
- Menu `...` của thẻ: `Khóa bình chọn` (người tạo/giáo viên), `Ghim`/`Bỏ ghim` (nếu `can_pin_messages`), `Thêm phương án` (nếu được phép).
- Tin `::: poll` cũ (trước đồng bộ): hiển thị thẻ chỉ đọc "Bình chọn cũ — không còn nhận phiếu" (GIỮ v1), server không phân tích `content`.

## 5. Mảng 3 — Ghim tin nhắn & Bảng tin

### 5.1 Bảng đối sánh

| Tính năng / Tình huống             | Zalo thực tế                                                                                                                                                                 | Telegram thực tế                                                                                                           | ADR-0048 v1 hiện tại                          | Đề xuất chuẩn cho TutorHub (lý do)                                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Số tin ghim                        | Nhiều tin; danh sách ghim mở bằng mũi tên ▾, `Chỉnh sửa` để bỏ ghim `[CT]`. Trần: nguồn cũ ghi 1 `[CT, lỗi thời]`, phổ biến 3 `[TC]`, một bài 2025 ghi 10 từ v25.07.01 `[?]` | Nhiều tin ghim mỗi chat; bấm thanh trên cùng để chuyển giữa các tin, nút mở trang "tất cả tin ghim" `[CT]`; không nêu trần | Trần 10, `409 conversation_pin_limit_reached` | **GIỮ** trần 10. Khi đủ: báo "Bỏ ghim một tin để ghim tin mới" + mở danh sách ghim (không tự thay tin cũ — tránh mất ghim quan trọng của giáo viên)                            |
| Thanh ghim hiển thị gì             | Tin ghim mới nhất + `+N` mở danh sách `[QS]`                                                                                                                                 | Tin ghim gần vị trí cuộn, bấm để chuyển vòng `[CT]` `[SL]`                                                                 | Không quy định                                | **Tin được ghim gần nhất** (`pinned_at DESC`); `+N ghim ▾` mở danh sách cùng thứ tự. Không dùng kiểu "chuyển vòng theo cuộn" — khó hiểu với học sinh nhỏ                       |
| Bấm tin ghim nằm sâu trong lịch sử | `[?]`                                                                                                                                                                        | Nhảy thẳng tới ngữ cảnh quanh tin (`messages.getHistory` với `offset_id`/`add_offset`) `[SL]`                              | Không nêu (UI hiện báo không nhảy được)       | **BỔ SUNG** `GET .../messages/{id}/context?before=20&after=20` — nạp "cửa sổ tách rời" quanh tin, có nút `↓ Về tin mới nhất`; dùng chung cho ghim, trích dẫn, kết quả tìm kiếm |
| Quyền ghim 1-1                     | Có ghim trong chat 2 người `[TC]`                                                                                                                                            | Cả hai bên; tùy chọn "chỉ ghim cho tôi" `[TC]`                                                                             | Cả hai bên                                    | **GIỮ** cả hai bên, ghim là chung cho cả hai (không có "ghim cho riêng tôi" — dùng `Đánh dấu`)                                                                                 |
| Quyền ghim nhóm/lớp                | Mặc định thành viên được ghim; trưởng/phó có thể giới hạn quyền "Ghim tin nhắn", "Tạo bình chọn", "Tạo ghi chú, nhắc hẹn" `[CT]`                                             | Admin có quyền ghim; thành viên chỉ khi nhóm cho phép `[CT]` `[SL]`                                                        | `class`/`room`: chỉ moderator                 | **GIỮ** chỉ giáo viên/chủ lớp/TA/admin (D5); lát sau có thể thêm cài đặt lớp "Cho phép học sinh ghim" giống Zalo                                                               |
| Ghim lúc tạo bình chọn             | Có, ngay trong form `[CT]`                                                                                                                                                   | Không `[SL]`                                                                                                               | Không đồng bộ (local)                         | **SỬA**: nguyên tử trong `SendMessage`; người không có quyền ghim không thấy công tắc                                                                                          |
| Tin ghim bị thu hồi                | `[?]`                                                                                                                                                                        | Tin xóa không để lại dấu → không còn ghim `[CT]` `[SL]`                                                                    | Lọc khi đọc (`state = 'active'`)              | **SỬA**: trong transaction thu hồi đặt `message_pins.state = 'unpinned'`, `unpin_reason = 'message_recalled'` — để tin chết không chiếm suất trong trần 10                     |
| Bảng tin nhóm                      | Nhắc hẹn, ghi chú, tin ghim, bình chọn — tài sản chung của nhóm `[CT]` `[TC]`                                                                                                | Không có `[SL]`                                                                                                            | 4 tab gồm cả `Đánh dấu`                       | **SỬA** bố cục (dưới đây)                                                                                                                                                      |

Đối chiếu: **Teams** chỉ cho ghim **1** tin mỗi chat; mọi người (trừ khách) có thể bỏ ghim hoặc thay `[CT]`.

### 5.2 Bố cục `ChatBoardPanel` đề xuất

```
Bảng tin                                                     ✕
┌ Của lớp · Mọi thành viên đều thấy ──────────────────────────┐
│  [Tất cả]  [Tin ghim 3]  [Bình chọn 2]          [+ Bình chọn] │
│  ...thẻ ghim / thẻ bình chọn (server)...                      │
└──────────────────────────────────────────────────────────────┘
┌ 🔒 Của tôi · Chỉ mình bạn thấy ──────────────────────────────┐
│  [Đã đánh dấu 5]                                              │
└──────────────────────────────────────────────────────────────┘
```

- Tách hai vùng bằng tiêu đề có ngữ nghĩa (`<section aria-labelledby>`), biểu tượng 🔒 cho vùng riêng tư; tab `Tất cả` **chỉ** gộp tài sản chung (ghim + bình chọn), không chứa dấu cá nhân.
- "Ghi chú" (Zalo) chưa có trong TutorHub — để ngoài phạm vi, giữ chỗ trong thiết kế.
- Dữ liệu: `GET /pins`, `GET /polls`, `GET /viewer-marks?starred=true` (§10), mỗi tab có `loading / empty / error + Thử lại`; `forbidden` khi mất quyền đọc → đóng drawer và về danh sách hội thoại.
- Câu `boardDeviceNote` ("chỉ lưu trên thiết bị này") bỏ dần theo từng lát; trong lát chuyển tiếp chỉ hiển thị ở mục còn local.

## 6. Mảng 4 — Trả lời, Thu hồi, Gỡ bởi giáo viên, Xóa chỉ ở phía tôi

### 6.1 Bảng đối sánh

| Tính năng / Tình huống            | Zalo thực tế                                                                               | Telegram thực tế                                                                                         | ADR-0048 v1 hiện tại                    | Đề xuất chuẩn cho TutorHub (lý do)                                                                                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lưu trả lời                       | Tham chiếu tin gốc; vuốt để trả lời `[CT]`; khung trích phản ánh trạng thái tin gốc `[QS]` | `reply_to` theo ID; tin gốc bị xóa → "Deleted message"; bấm để nhảy `[SL]`                               | Không nhắc (giữ chép cứng văn bản)      | **BỔ SUNG** `messages.reply_to_message_id` (bất biến, FK cùng hội thoại). Server chiếu `reply_to` lúc đọc                                                                                         |
| Tin gốc bị thu hồi/gỡ             | "Tin nhắn đã được thu hồi" `[CT]`                                                          | Xóa không để lại dấu `[CT]`; khung trả lời "Deleted message" `[SL]`                                      | Lộ nguyên văn (lỗi)                     | Khung trích hiện **"Tin nhắn đã được thu hồi"** hoặc **"Tin nhắn đã bị giáo viên gỡ"**, không bấm được, **0 ký tự nội dung cũ**                                                                   |
| Ai được thu hồi / thời hạn        | Người gửi, **trong 24 giờ** `[CT]` (bài cũ ghi 1 giờ `[TC]`)                               | Xóa cho cả hai bên **bất kỳ lúc nào** trong chat 1-1, kể cả tin nhận được; nhóm: chỉ tin của mình `[CT]` | Không giới hạn, chỉ tác giả             | **SỬA** (D1): thành viên thường 24 giờ; giáo viên/moderator thu hồi tin của chính mình không giới hạn. Trong 1-1 **không** cho xóa tin của người kia (bảo toàn bằng chứng)                        |
| Gỡ tin của người khác             | Trưởng nhóm xóa được tin thành viên `[TC]`; phó nhóm `[?]`                                 | Admin nhóm có công cụ kiểm duyệt, xóa hàng loạt `[CT]`                                                   | Không có (UI gọi nhầm → 404)            | **BỔ SUNG** `deletion_kind = 'moderated'` cho giáo viên/chủ lớp/TA/admin tổ chức trong `class`, moderator trong `room`; `direct`: không ai. Có audit `message.moderated.v1` (không chứa nội dung) |
| Hệ quả lên cảm xúc/ghim/bình chọn | `[?]`                                                                                      | Tin biến mất cùng mọi thứ gắn kèm `[SL]`                                                                 | Chiếu lọc `state = 'active'`            | Cùng transaction: attachments tombstone (đã có), ghim → `unpinned`, bình chọn → `closed (message_recalled)`, cảm xúc giữ hàng nhưng ẩn khi chiếu; tăng `change_seq` để máy khác đồng bộ           |
| Xóa chỉ ở phía tôi                | Có tùy chọn "Xóa chỉ ở phía tôi" `[QS]`; mức đồng bộ đa thiết bị `[?]`                     | "Delete for me" là thao tác cloud, đồng bộ mọi thiết bị `[SL]`                                           | `message_user_marks.hidden` (lát `01C`) | **GIỮ** server-sync; Undo ngay sau thao tác (hidden=false); preview danh sách và tìm kiếm của **chính người đó** bỏ qua tin đã ẩn                                                                 |
| Preview danh sách hội thoại       | `[?]`                                                                                      | Tin đầu hội thoại là tin mới nhất còn hiển thị với người đó `[SL]`                                       | Không đề cập                            | **BỔ SUNG** `Conversation.last_message` phía server: tin mới nhất **không bị người xem ẩn**; tombstone hiện "Tin nhắn đã được thu hồi"                                                            |

Đối chiếu:

- **Messenger**: "Gỡ với mọi người" khi ra mắt (2019) giới hạn **10 phút** và để lại dòng báo đã gỡ `[TC]`; giới hạn hiện tại `[?]`.
- **Teams**: người dùng xóa tin của mình theo chính sách; chính sách riêng cho phép **chủ nhóm xóa tin của người khác**, và "người có toàn quyền chat" xóa mọi tin trong chat nhóm/họp `[CT]`.

### 6.2 Chiếu `reply_to` (đề xuất)

```yaml
MessageReplyReference:
  type: object
  required: [message_id, state]
  properties:
    message_id: { type: string, format: uuid }
    state: { enum: [active, recalled, moderated] }
    author: { $ref: MessageAuthor } # tên hiện tại, không đóng băng
    kind:
      { enum: [text, attachment, sticker, contact_card, instant_class, poll] }
    excerpt: { type: string, maxLength: 240 } # chỉ khi state = active; markup thô, client tự lược
    attachment_count: { type: integer, minimum: 0, maximum: 4 }
```

- `excerpt` là 240 rune đầu của `content` hiện tại; người đọc đã có quyền đọc tin gốc nên không mở rộng phạm vi lộ dữ liệu. Client giữ `chatMarkupToPlainText` + cắt 90 ký tự.
- Tin gốc bị **chính người xem** ẩn: client hiện "Bạn đã xóa tin này ở phía bạn" (không bấm được).
- Tin cũ dạng `> Tên: ...`: vẫn render bằng `parseQuotedMessage` (chỉ đọc). Client mới **không** tạo tiền tố `> ` nữa.
- `sendRequestFingerprint`: thêm domain `\x00reply\x00` + 16 byte UUID, giữ nguyên fingerprint lịch sử khi `reply_to_message_id = null`.

## 7. Mảng 5 — Chọn nhiều & Chuyển tiếp

| Tính năng / Tình huống             | Zalo thực tế                                                       | Telegram thực tế                                                         | ADR-0048 v1 hiện tại               | Đề xuất chuẩn cho TutorHub (lý do)                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thanh hành động                    | Chọn nhiều → thanh hành động `[QS]`; danh sách nút chính xác `[?]` | Chuyển tiếp, Xóa (hộp thoại có ô "xóa cho cả X" khi đủ điều kiện) `[SL]` | Giữ thanh hiện tại                 | `Sao chép · Chuyển tiếp · Đánh dấu · Xóa ở phía tôi · Thu hồi · Hủy`                                                                                                       |
| Chọn lẫn tin mình + tin người khác | `[?]`                                                              | Chỉ cho "xóa cho mọi người" khi **mọi** tin đủ quyền `[SL]`              | `Thu hồi` bật khi mọi tin đủ quyền | **GIỮ**: `Thu hồi` hiện khi có ≥ 1 tin thu hồi được, **mờ** (có `aria-disabled` + tooltip "Một số tin không thể thu hồi") nếu không phải tất cả; `Xóa ở phía tôi` luôn bật |
| Thu hồi hàng loạt                  | `[?]`                                                              | Xóa hàng loạt `[SL]`                                                     | Lặp `DELETE`                       | Giữ lặp `DELETE` (≤ 50 tin, đồng thời 4) + tổng kết "Đã thu hồi 8/10, 2 tin quá 24 giờ"; batch endpoint chỉ cho `viewer-marks` (ẩn/đánh dấu nhiều tin)                     |
| Chuyển tiếp nhiều tin              | Có (chọn một/nhiều người nhận) `[CT]`                              | Có, giữ thứ tự `[SL]`                                                    | Chỉ 1 tin                          | Lát 5 (không chặn đồng bộ)                                                                                                                                                 |
| Chuyển tiếp bình chọn              | `[?]`                                                              | Cùng poll `[SL]`                                                         | Poll mới 0 phiếu                   | **Chặn** (D6); `instant_class` vẫn chặn (GIỮ ADR-0042)                                                                                                                     |

## 8. Mảng 6 — Đồng bộ thời gian thực tiết kiệm tài nguyên

### 8.1 Vì sao không dùng `refetchInterval` thẳng trên `useInfiniteQuery`

- TanStack Query v5 `refetch` một infinite query sẽ tải lại **tuần tự mọi trang đã nạp**; một cảm xúc ở trang 3 bắt mọi client đang mở tab tải lại 3 trang.
- 100 học sinh mở tab đứng yên, 4 s/tick → 25 request/s, mỗi request ~7–8 truy vấn và JSON 50 tin → ~200 truy vấn/s cho một lớp im lặng.
- `ETag`/`304` trên trang đầu chỉ tiết kiệm băng thông nếu ETag được tính **sau** khi chạy truy vấn; tính trước thì phải có watermark rẻ — chính là đề xuất dưới đây.

### 8.2 Watermark hai cấp + endpoint delta

- `conversations.activity_seq bigint` tăng 1 cho **mọi** thay đổi hiển thị chung: gửi tin, thu hồi/gỡ, cảm xúc, bầu, thêm phương án, khóa bình chọn, ghim/bỏ ghim. **Không** đụng `conversations.updated_at` (thứ tự danh sách giữ nguyên quy tắc "chỉ tin mới đẩy hội thoại").
- `messages.change_seq bigint` = giá trị `activity_seq` của lần thay đổi gần nhất của tin đó (tin mới nhận luôn giá trị khi `INSERT`).
- Mọi mutation đều đã khóa hàng `conversations ... FOR UPDATE` trong `authorizeMessageWrite`, nên tăng `activity_seq` không tạo khóa mới. `authorizeMessageReact` (mới) cũng phải khóa hàng này để cấp số tuần tự.
- Dấu riêng tư (`starred`, `hidden`) **không** tăng `activity_seq` chung (tránh kênh phụ để lộ "ai đó vừa ẩn tin X"); đồng bộ bằng con trỏ riêng `marks_after` trên chỉ mục `(tenant_id, user_id, conversation_id, updated_at)`.

```
GET /api/v1/conversations/{conversation_id}/changes?after_seq=123&marks_after=<opaque>&limit=100

200 {
  "activity_seq": 130,
  "items": [Message, ...],        // change_seq trong (123, 130], tăng dần, ≤ 100
  "has_more": false,
  "reset_required": false,        // after_seq > activity_seq, hoặc > 500 thay đổi → client tải lại trang đầu
  "viewer_marks": [{ "message_id": "...", "starred": true, "hidden": false }],
  "marks_cursor": "<opaque>",
  "unread_count": 3, "unread_count_capped": false,   // chỉ tính khi activity_seq đổi
  "read_state": {...},
  "poll_after_ms": 4000           // server điều tiết từ xa
}
```

- **Tick rảnh** (`after_seq == activity_seq`, không có dấu mới): `requireActiveScope` + `loadConversationRow` (thêm cột `activity_seq` vào chính truy vấn này) + 1 truy vấn chỉ mục `message_user_marks` → **~3 truy vấn nhỏ, không JOIN tin/attachments/embeds, payload < 100 byte**. Vẫn bắt buộc kiểm tra quyền mỗi tick (học sinh bị rút khỏi lớp phải nhận `404` ngay).
- **Client merge**: upsert `items` vào các trang đã nạp theo `id`; tin mới hơn tin mới nhất → chèn trang đầu; tin cũ hơn cửa sổ đã nạp → bỏ qua nhưng `invalidate` query `pins`/`polls` nếu tin đó đang ghim hoặc là bình chọn.
- **Nhịp poll thích ứng**: `4 s` khi tab hiển thị và có thay đổi/tương tác trong 2 phút gần nhất; giãn `8 s → 15 s` khi im lặng; dừng khi `hidden`; gọi ngay một lần khi `hidden → visible`. Sidebar: `15 s` khi hiển thị (giữ truy vấn hiện có, cân nhắc ETag sau khi có `last_message`).
- **Projection phụ thuộc thời gian**: `instant_class.remaining_seconds` và `poll.closes_at` được client đếm ngược bằng đồng hồ đơn điệu từ lần nạp cuối; server luôn là bên thực thi (bầu sau hạn → `409 poll_closed`). Thay đổi membership (tên người thả cảm xúc, danh thiếp) không tăng `activity_seq` → client làm `reset` trang đầu mỗi 5 phút hoặc khi tab lấy lại focus.
- **Tương lai**: SSE/WebSocket cần pub/sub đa instance (Redis chưa chọn) và Neon pooler chế độ transaction không hỗ trợ `LISTEN/NOTIFY` → giữ polling delta cho tới khi có ADR realtime.

## 9. Mảng 7 — Lược đồ PostgreSQL đề xuất (zero-`DELETE`, column-level `UPDATE`)

Quy ước chung cho mọi bảng mới: tenant-composite FK, `REVOKE ALL ... FROM PUBLIC`, `GRANT SELECT, INSERT` + đúng danh sách cột `UPDATE`, `0` `DELETE`/`TRUNCATE`/`REFERENCES`/`TRIGGER`. Down migration từ chối rollback (`restrict_violation`) nếu đã có dữ liệu (theo mẫu `000060`). Mỗi migration phải cập nhật cùng lúc: `docs/DATABASE.md` (khối `GRANT`), `provisionConversationACLTestRole` và bảng kỳ vọng trong `postgres_repository_integration_test.go`.

Lưu ý kỹ thuật quan trọng: PostgreSQL yêu cầu quyền `UPDATE` trên **ít nhất một cột** để chạy `SELECT ... FOR UPDATE/SHARE`. Bảng hoàn toàn insert-only (như `message_embeds`, `message_poll_options`) **không thể** bị runtime khóa hàng — mọi khóa tuần tự hóa phải đặt trên bảng cha có cột cập nhật được (`messages`, `message_polls`, `conversations`).

### 9.1 Migration `000061_message_reply_moderation_and_sync` (Lát 1)

```sql
ALTER TABLE tutorhub.messages
    ADD COLUMN reply_to_message_id uuid,
    ADD COLUMN deletion_kind text,
    ADD COLUMN deleted_by_user_id uuid,
    ADD COLUMN change_seq bigint NOT NULL DEFAULT 0;

-- Backfill tombstone lịch sử là "người gửi tự thu hồi" (chạy bằng migration owner).
UPDATE tutorhub.messages
SET deletion_kind = 'recalled', deleted_by_user_id = author_user_id
WHERE state = 'deleted';

ALTER TABLE tutorhub.messages
    ADD CONSTRAINT messages_reply_to_fk
        FOREIGN KEY (tenant_id, conversation_id, reply_to_message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) NOT VALID,
    ADD CONSTRAINT messages_reply_to_not_self
        CHECK (reply_to_message_id IS NULL OR reply_to_message_id <> id),
    ADD CONSTRAINT messages_deleted_by_membership_fk
        FOREIGN KEY (tenant_id, deleted_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id) NOT VALID,
    ADD CONSTRAINT messages_deletion_valid CHECK (
        (state = 'active' AND deletion_kind IS NULL AND deleted_by_user_id IS NULL)
        OR (
            state = 'deleted'
            AND deletion_kind IN ('recalled', 'moderated')
            AND deleted_by_user_id IS NOT NULL
            AND (deletion_kind <> 'recalled' OR deleted_by_user_id = author_user_id)
        )
    ),
    ADD CONSTRAINT messages_change_seq_nonnegative CHECK (change_seq >= 0);

ALTER TABLE tutorhub.messages VALIDATE CONSTRAINT messages_reply_to_fk;
ALTER TABLE tutorhub.messages VALIDATE CONSTRAINT messages_deleted_by_membership_fk;

CREATE INDEX messages_change_seq_idx
    ON tutorhub.messages (tenant_id, conversation_id, change_seq)
    WHERE change_seq > 0;

CREATE INDEX messages_reply_to_idx
    ON tutorhub.messages (tenant_id, conversation_id, reply_to_message_id)
    WHERE reply_to_message_id IS NOT NULL;

ALTER TABLE tutorhub.conversations
    ADD COLUMN activity_seq bigint NOT NULL DEFAULT 0,
    ADD CONSTRAINT conversations_activity_seq_nonnegative CHECK (activity_seq >= 0);
```

Quyền runtime sau lát 1:

```sql
GRANT UPDATE (updated_at, activity_seq)
ON TABLE tutorhub.conversations TO tutorhub_runtime;

GRANT UPDATE (
    content, state, version, edited_at, deleted_at, updated_at,
    deletion_kind, deleted_by_user_id, change_seq
)
ON TABLE tutorhub.messages TO tutorhub_runtime;
-- reply_to_message_id KHÔNG có trong danh sách: bất biến sau INSERT.
```

- Bump trong Go (cùng transaction, sau khi đã khóa `conversations`): `UPDATE conversations SET activity_seq = activity_seq + 1 ... RETURNING activity_seq` → `UPDATE messages SET change_seq = $seq WHERE ...`. Cập nhật `change_seq` **không** đổi `version`/`updated_at` của tin (khóa lạc quan khi thu hồi không bị phá bởi cảm xúc).
- FK tự tham chiếu với `ON DELETE` mặc định vẫn đúng khi tenant/hội thoại bị cascade (cả hai hàng bị xóa trong cùng câu lệnh).

### 9.2 Migration `000062_message_reactions` (Lát 2)

```sql
CREATE TABLE tutorhub.message_reactions (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    user_id uuid NOT NULL,
    reaction_key text NOT NULL,
    tap_count smallint NOT NULL,
    first_reacted_at timestamptz NOT NULL,
    last_tapped_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_reactions_pk
        PRIMARY KEY (tenant_id, message_id, user_id, reaction_key),
    CONSTRAINT message_reactions_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_reactions_member_fk
        FOREIGN KEY (tenant_id, user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_reactions_key_valid
        CHECK (reaction_key IN ('like', 'love', 'haha', 'wow', 'sad', 'angry')),
    CONSTRAINT message_reactions_tap_count_valid CHECK (tap_count BETWEEN 0 AND 99),
    CONSTRAINT message_reactions_time_order
        CHECK (first_reacted_at <= last_tapped_at AND last_tapped_at <= updated_at)
);

CREATE INDEX message_reactions_message_idx
    ON tutorhub.message_reactions (tenant_id, conversation_id, message_id)
    WHERE tap_count > 0;

-- Sổ cái idempotency insert-only (không bao giờ UPDATE).
CREATE TABLE tutorhub.message_reaction_mutations (
    tenant_id uuid NOT NULL,
    actor_user_id uuid NOT NULL,
    client_mutation_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    operation text NOT NULL,
    reaction_key text,
    taps smallint,
    request_fingerprint bytea NOT NULL,
    created_at timestamptz NOT NULL,
    CONSTRAINT message_reaction_mutations_pk
        PRIMARY KEY (tenant_id, actor_user_id, client_mutation_id),
    CONSTRAINT message_reaction_mutations_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_reaction_mutations_shape_valid CHECK (
        (operation = 'add'
            AND reaction_key IN ('like', 'love', 'haha', 'wow', 'sad', 'angry')
            AND taps BETWEEN 1 AND 99)
        OR (operation = 'clear' AND reaction_key IS NULL AND taps IS NULL)
    ),
    CONSTRAINT message_reaction_mutations_fingerprint_valid
        CHECK (octet_length(request_fingerprint) = 32)
);

CREATE INDEX message_reaction_mutations_rate_idx
    ON tutorhub.message_reaction_mutations (tenant_id, actor_user_id, created_at DESC);
```

```sql
GRANT SELECT, INSERT ON TABLE
    tutorhub.message_reactions,
    tutorhub.message_reaction_mutations
TO tutorhub_runtime;

GRANT UPDATE (tap_count, first_reacted_at, last_tapped_at, updated_at)
ON TABLE tutorhub.message_reactions TO tutorhub_runtime;
-- message_reaction_mutations: 0 cột UPDATE.
```

- **"Cảm xúc cuối" (`last`)** = khóa có `last_tapped_at` lớn nhất với `tap_count > 0` → bỏ cột `is_last` của v1 (không phải cập nhật hai hàng mỗi lượt bấm).
- **Gỡ**: `tap_count = 0` trên mọi hàng của người đó; thả lại sau khi gỡ đặt lại `first_reacted_at`.
- **Trần 99/người/tin**: kiểm tra trong Go sau khi `SELECT ... FOR UPDATE` các hàng của `(message, user)`; lượt vượt trần bị **kẹp** (không lỗi), phản hồi trả `applied_taps`.
- **Retention sổ cái**: không cấp `DELETE` cho runtime. Dọn bằng hàm `SECURITY DEFINER` `tutorhub.prune_message_reaction_mutations(before, batch_limit)` do role bảo trì chỉ có `EXECUTE` (theo mẫu `DATABASE_POLL_MAINTENANCE_URL`), giữ tối thiểu 7 ngày — retry trễ hơn 7 ngày bị coi là lượt mới, bị chặn bởi trần 99.
- **Rate limit**: đếm `message_reaction_mutations` của actor trong 60 s (chỉ mục `rate_idx`): tối đa `120` mutation/phút (client đã gom 300 ms) → `429` + `Retry-After`.

### 9.3 Migration `000063_message_polls_and_pins` (Lát 3)

```sql
-- message_embeds: thêm nhánh 'poll' (mọi cột tham chiếu NULL); bảng vẫn SELECT, INSERT.
ALTER TABLE tutorhub.message_embeds DROP CONSTRAINT message_embeds_kind_valid;
ALTER TABLE tutorhub.message_embeds ADD CONSTRAINT message_embeds_kind_valid CHECK (
    (kind = 'contact_card' AND target_user_id IS NOT NULL AND media_space_id IS NULL AND sticker_id IS NULL)
    OR (kind = 'instant_class' AND media_space_id IS NOT NULL AND target_user_id IS NULL AND sticker_id IS NULL)
    OR (kind = 'sticker' AND sticker_id IS NOT NULL AND target_user_id IS NULL AND media_space_id IS NULL)
    OR (kind = 'poll' AND target_user_id IS NULL AND media_space_id IS NULL AND sticker_id IS NULL)
);

CREATE TABLE tutorhub.message_polls (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    created_by_user_id uuid NOT NULL,
    question text NOT NULL,
    allow_multiple boolean NOT NULL,
    voter_visibility text NOT NULL,
    hide_results_until_voted boolean NOT NULL,
    allow_member_options boolean NOT NULL,
    closes_at timestamptz,
    state text NOT NULL DEFAULT 'open',
    closed_at timestamptz,
    closed_by_user_id uuid,
    close_reason text,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_polls_pk PRIMARY KEY (tenant_id, message_id),
    CONSTRAINT message_polls_embed_fk
        FOREIGN KEY (tenant_id, message_id)
        REFERENCES tutorhub.message_embeds (tenant_id, message_id) ON DELETE CASCADE,
    CONSTRAINT message_polls_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_polls_creator_fk
        FOREIGN KEY (tenant_id, created_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_polls_closer_fk
        FOREIGN KEY (tenant_id, closed_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_polls_question_valid CHECK (
        char_length(question) BETWEEN 1 AND 200
        AND position(E'\n' IN question) = 0
        AND position(E'\r' IN question) = 0
        AND question = btrim(question)
    ),
    CONSTRAINT message_polls_visibility_valid
        CHECK (voter_visibility IN ('public', 'moderators', 'anonymous')),
    CONSTRAINT message_polls_deadline_valid CHECK (
        closes_at IS NULL
        OR (closes_at >= created_at + interval '5 minutes'
            AND closes_at <= created_at + interval '30 days')
    ),
    CONSTRAINT message_polls_lifecycle_valid CHECK (
        (state = 'open' AND closed_at IS NULL AND closed_by_user_id IS NULL AND close_reason IS NULL)
        OR (
            state = 'closed'
            AND closed_at IS NOT NULL
            AND close_reason IN ('manual', 'message_recalled')
            AND closed_by_user_id IS NOT NULL
        )
    )
);

CREATE TABLE tutorhub.message_poll_options (
    tenant_id uuid NOT NULL,
    message_id uuid NOT NULL,
    option_index smallint NOT NULL,
    label text NOT NULL,
    label_key text NOT NULL,          -- đã gập dấu/hoa trong Go để chống trùng
    added_by_user_id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    CONSTRAINT message_poll_options_pk PRIMARY KEY (tenant_id, message_id, option_index),
    CONSTRAINT message_poll_options_label_unique UNIQUE (tenant_id, message_id, label_key),
    CONSTRAINT message_poll_options_poll_fk
        FOREIGN KEY (tenant_id, message_id)
        REFERENCES tutorhub.message_polls (tenant_id, message_id) ON DELETE CASCADE,
    CONSTRAINT message_poll_options_author_fk
        FOREIGN KEY (tenant_id, added_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_poll_options_index_valid CHECK (option_index BETWEEN 0 AND 9),
    CONSTRAINT message_poll_options_label_valid CHECK (
        char_length(label) BETWEEN 1 AND 120
        AND position(E'\n' IN label) = 0
        AND label = btrim(label)
        AND char_length(label_key) BETWEEN 1 AND 480
    )
);

CREATE TABLE tutorhub.message_poll_votes (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    voter_user_id uuid NOT NULL,
    option_indexes smallint[] NOT NULL,
    first_voted_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_poll_votes_pk PRIMARY KEY (tenant_id, message_id, voter_user_id),
    CONSTRAINT message_poll_votes_poll_fk
        FOREIGN KEY (tenant_id, message_id)
        REFERENCES tutorhub.message_polls (tenant_id, message_id) ON DELETE CASCADE,
    CONSTRAINT message_poll_votes_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_poll_votes_voter_fk
        FOREIGN KEY (tenant_id, voter_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_poll_votes_indexes_valid CHECK (
        cardinality(option_indexes) <= 10
        AND (cardinality(option_indexes) = 0 OR array_ndims(option_indexes) = 1)
        AND option_indexes <@ '{0,1,2,3,4,5,6,7,8,9}'::smallint[]
    )
);

CREATE TABLE tutorhub.message_pins (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    state text NOT NULL,
    pinned_by_user_id uuid NOT NULL,
    pinned_at timestamptz NOT NULL,
    unpinned_by_user_id uuid,
    unpin_reason text,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_pins_pk PRIMARY KEY (tenant_id, conversation_id, message_id),
    CONSTRAINT message_pins_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_pins_pinner_fk
        FOREIGN KEY (tenant_id, pinned_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_pins_unpinner_fk
        FOREIGN KEY (tenant_id, unpinned_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_pins_state_valid CHECK (
        (state = 'pinned' AND unpinned_by_user_id IS NULL AND unpin_reason IS NULL)
        OR (
            state = 'unpinned'
            AND unpinned_by_user_id IS NOT NULL
            AND unpin_reason IN ('manual', 'message_recalled')
        )
    )
);

CREATE INDEX message_pins_active_idx
    ON tutorhub.message_pins (tenant_id, conversation_id, pinned_at DESC)
    WHERE state = 'pinned';
```

```sql
GRANT SELECT, INSERT ON TABLE
    tutorhub.message_polls,
    tutorhub.message_poll_options,
    tutorhub.message_poll_votes,
    tutorhub.message_pins
TO tutorhub_runtime;

GRANT UPDATE (state, closed_at, closed_by_user_id, close_reason, updated_at)
ON TABLE tutorhub.message_polls TO tutorhub_runtime;

GRANT UPDATE (option_indexes, updated_at)
ON TABLE tutorhub.message_poll_votes TO tutorhub_runtime;

GRANT UPDATE (state, pinned_by_user_id, pinned_at, unpinned_by_user_id, unpin_reason, updated_at)
ON TABLE tutorhub.message_pins TO tutorhub_runtime;
-- message_poll_options: 0 cột UPDATE (thêm phương án = INSERT; khóa tuần tự trên message_polls).
```

- **Hết hạn**: `effective_closed = state = 'closed' OR closes_at <= clock_timestamp()` — không cần worker, không cần ghi.
- **Thêm phương án**: `SELECT ... FROM message_polls FOR UPDATE` → `max(option_index) + 1` → `INSERT` option; trùng `label_key` → `409 poll_option_duplicate`.
- **Bầu**: kiểm tra chỉ số `< số phương án hiện có`, đã sắp xếp/không trùng, `len <= 1` khi `allow_multiple = false`; upsert `option_indexes`.
- **Ghim**: trần 10 kiểm tra dưới khóa `conversations` (đã giữ sẵn trong `authorizeMessageWrite`).

### 9.4 Migration `000064_message_user_marks` (Lát 4)

```sql
CREATE TABLE tutorhub.message_user_marks (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    starred boolean NOT NULL DEFAULT false,
    starred_at timestamptz,
    hidden boolean NOT NULL DEFAULT false,
    hidden_at timestamptz,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_user_marks_pk PRIMARY KEY (tenant_id, user_id, message_id),
    CONSTRAINT message_user_marks_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_user_marks_member_fk
        FOREIGN KEY (tenant_id, user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_user_marks_starred_valid
        CHECK ((starred AND starred_at IS NOT NULL) OR (NOT starred AND starred_at IS NULL)),
    CONSTRAINT message_user_marks_hidden_valid
        CHECK ((hidden AND hidden_at IS NOT NULL) OR (NOT hidden AND hidden_at IS NULL))
);

CREATE INDEX message_user_marks_sync_idx
    ON tutorhub.message_user_marks (tenant_id, user_id, conversation_id, updated_at);

CREATE INDEX message_user_marks_starred_idx
    ON tutorhub.message_user_marks (tenant_id, user_id, conversation_id, starred_at DESC)
    WHERE starred;

GRANT SELECT, INSERT ON TABLE tutorhub.message_user_marks TO tutorhub_runtime;
GRANT UPDATE (starred, starred_at, hidden, hidden_at, updated_at)
ON TABLE tutorhub.message_user_marks TO tutorhub_runtime;
```

- Ẩn một tin đồng thời bỏ đánh dấu (tin ẩn không còn xuất hiện trong "Đã đánh dấu").
- Không bao giờ chiếu dấu của người khác; không log `message_id` kèm hành động ẩn.

## 10. Thiết kế endpoint OpenAPI (đề xuất)

Mọi mutation: session + `X-CSRF-Token` + `X-TutorHub-Expected-Tenant-ID` + feature `conversations`; `404 conversation_not_found` che giấu hội thoại không đọc được; `404 message_not_found` cho tin không thuộc hội thoại; `409 message_deleted` cho tombstone; lỗi có cấu trúc + request ID.

| Phương thức & đường dẫn                                                   | Lát | Mô tả & lỗi chính                                                                                                                                                                                                             |
| ------------------------------------------------------------------------- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /conversations/{cid}/messages` (mở rộng)                            | 1,3 | Thêm `reply_to_message_id?`; `PollEmbedInput` mới (§4.3) gồm `pin_on_create`; `409 reply_target_unavailable` nếu tin gốc khác hội thoại/đã tombstone                                                                          |
| `DELETE /conversations/{cid}/messages/{mid}` (mở rộng)                    | 1   | Tác giả trong 24 giờ (D1) hoặc moderator; trả `DeletedMessage` có `deletion_kind`; `409 message_recall_window_expired`; `403 message_moderation_forbidden`                                                                    |
| `GET /conversations/{cid}/messages/{mid}/context?before=20&after=20`      | 1   | Cửa sổ quanh một tin cho nhảy tới ghim/trích/tìm kiếm; trả `items`, `before_cursor`, `after_cursor`, `has_newer`                                                                                                              |
| `GET /conversations/{cid}/changes?after_seq&marks_after&limit`            | 1   | Delta đồng bộ (§8.2); header `Cache-Control: private, no-store`                                                                                                                                                               |
| `Conversation.last_message` (projection)                                  | 1   | `{ message_id, sequence, author, state, deletion_kind?, kind, excerpt?, created_at }`; lát 4 bỏ qua tin người xem đã ẩn                                                                                                       |
| `POST /conversations/{cid}/messages/{mid}/reactions`                      | 2   | `{ client_mutation_id, operation: add, reaction_key, taps }` hoặc `{ client_mutation_id, operation: clear }` → `200 MessageReactionsSummary`; replay `200`; payload khác cùng ID → `409 reaction_idempotency_conflict`; `429` |
| `GET /conversations/{cid}/messages/{mid}/reactions?reaction_key&cursor`   | 2   | Danh sách ai đã thả (GIỮ v1), trang đầu kèm `viewer`                                                                                                                                                                          |
| `PUT /conversations/{cid}/messages/{mid}/poll/vote`                       | 3   | `{ option_indexes }`; `409 message_not_a_poll`, `409 poll_closed`, `400 invalid_input`                                                                                                                                        |
| `POST /conversations/{cid}/messages/{mid}/poll/options`                   | 3   | `{ label }`; replay cùng actor + cùng `label_key` → `200`; `409 poll_option_duplicate`, `409 poll_option_limit_reached`, `403 poll_options_locked`                                                                            |
| `POST /conversations/{cid}/messages/{mid}/poll/close`                     | 3   | Idempotent; `403 poll_close_forbidden`                                                                                                                                                                                        |
| `GET /conversations/{cid}/messages/{mid}/poll/voters?option_index&cursor` | 3   | Theo `voter_visibility`; `403 poll_voters_hidden`                                                                                                                                                                             |
| `GET /conversations/{cid}/polls?cursor`                                   | 3   | Bình chọn của hội thoại (mới nhất trước, gồm đã khóa) cho Bảng tin                                                                                                                                                            |
| `PUT /conversations/{cid}/messages/{mid}/pin`                             | 3   | `{ pinned: boolean }` idempotent; `403 pin_forbidden`, `409 conversation_pin_limit_reached`                                                                                                                                   |
| `GET /conversations/{cid}/pins`                                           | 3   | ≤ 10 tin ghim (`pinned_at DESC`) kèm trích đoạn — kể cả tin chưa nạp trong luồng                                                                                                                                              |
| `PUT /conversations/{cid}/viewer-marks`                                   | 4   | Batch `{ message_ids[1..100], starred? , hidden? }` → kết quả từng tin                                                                                                                                                        |
| `GET /conversations/{cid}/viewer-marks?starred=true&cursor`               | 4   | "Đã đánh dấu" của chính mình                                                                                                                                                                                                  |

Bổ sung vào `Conversation.viewer_access`: `can_moderate_messages`, `can_pin_messages`, `can_create_polls`, `can_react_messages`. Chiếu inline trên `ActiveMessage`: `reply_to?` (lát 1), `reactions?` (lát 2, bỏ khi tổng 0 như v1), `pinned?: { pinned_at, pinned_by }` (lát 3), `viewer_marks?` (lát 4). `PollEmbed` (lát 3):

```yaml
PollEmbed:
  kind: poll
  available: true
  question: string
  options: [{ index: 0..9, label: string, added_by_member: boolean }]
  allow_multiple: boolean
  voter_visibility: public | moderators | anonymous
  hide_results_until_voted: boolean
  allow_member_options: boolean
  closes_at: date-time | null
  remaining_seconds: integer | null # tính bằng clock_timestamp() như instant_class
  state: open | closed
  close_reason: manual | message_recalled | deadline
  viewer: { can_vote, can_add_option, can_close, can_view_voters, has_voted }
  tally: { visible: boolean, counts?: integer[], voters: integer, mine: integer[] }
```

## 11. ADR-0048 v1 — GIỮ / SỬA / BỔ SUNG

| Điểm của v1                                                                  | Kết luận     | Lý do                                                                                                          |
| ---------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------- |
| Bất biến zero-`DELETE`, column-level `UPDATE`, `0` quyền `PUBLIC`            | **GIỮ**      | Đúng chuẩn repo; bổ sung ghi chú quyền `FOR UPDATE` (§9)                                                       |
| Tombstone che cảm xúc/embed/tally/ghim; `409 message_deleted`                | **GIỮ**      | Đúng; thêm thao tác chủ động `unpin`/`close` trong transaction thu hồi                                         |
| 6 khóa cảm xúc Zalo, `tap_count 0..99`                                       | **GIỮ**      | Khớp thói quen Zalo đã giao trong `MSG-REACT-ZALO-02`                                                          |
| `is_last boolean`                                                            | **SỬA**      | Thay bằng `last_tapped_at`                                                                                     |
| `PUT .../reactions/mine` thay thế toàn phần                                  | **SỬA**      | Mất lượt bấm đa thiết bị → `POST` delta + `client_mutation_id` + sổ cái                                        |
| Rate limit "60 tin khác nhau/phút"                                           | **SỬA**      | Đếm trên sổ cái insert-only, đơn giản và có chỉ mục                                                            |
| Reaction yêu cầu `authorizeMessageWrite`                                     | **SỬA**      | Zalo cho thả emoji khi nhóm khóa đăng → `authorizeMessageReact`                                                |
| Chiếu `ActiveMessage.reactions` + danh sách ai thả với `active_member`       | **GIỮ**      | Bảo vệ PII tốt; thêm quy tắc thứ tự "bản thân đầu tiên"                                                        |
| Không tăng unread, không đổi `updated_at`, không thông báo cho reaction/vote | **GIỮ**      | Tránh nhiễu; thêm `activity_seq` riêng cho đồng bộ                                                             |
| Poll trong `message_embeds` (`poll_question/options/multiple`)               | **SỬA**      | Cần vòng đời (khóa, hạn, thêm phương án) → `message_polls` + `message_poll_options`                            |
| `PUT poll-vote`, `[]` = rút phiếu                                            | **GIỮ**      | Đúng nghĩa cho phiếu đơn                                                                                       |
| Tally chỉ tổng hợp, không có danh sách người bầu                             | **SỬA**      | `voter_visibility` 3 mức, mặc định lớp = `moderators`                                                          |
| Chuyển tiếp poll thành poll mới 0 phiếu                                      | **SỬA**      | Chặn chuyển tiếp (D6)                                                                                          |
| Thẻ `::: poll` cũ chỉ đọc, không parse phía server                           | **GIỮ**      | An toàn, không giả mạo                                                                                         |
| Không tự upload dữ liệu `localStorage` cũ                                    | **GIỮ**      | Tránh làm giả trạng thái chung; thêm thông báo một lần khi bỏ ghim local                                       |
| Ghim: `direct` cả hai, `class/room` moderator, trần 10                       | **GIỮ**      | Phù hợp lớp học; thêm ghim nguyên tử khi tạo bình chọn                                                         |
| Polling 4 s / 15 s bằng `refetchInterval` toàn bộ trang                      | **SỬA**      | Delta `/changes` + watermark, nhịp thích ứng                                                                   |
| Cho phép poll trong `direct`                                                 | **SỬA (D4)** | Zalo chỉ trong nhóm; 1-1 đã có `availability_poll`                                                             |
| Chia lát `01A` (reactions+polls) → `01B` (pins) → `01C` (marks)              | **SỬA**      | Gây nửa server nửa local (§12)                                                                                 |
| —                                                                            | **BỔ SUNG**  | `reply_to_message_id` + chiếu `reply_to`                                                                       |
| —                                                                            | **BỔ SUNG**  | Gỡ kiểm duyệt (`deletion_kind`, `deleted_by_user_id`), hạn thu hồi 24 giờ, `can_moderate_messages` cho `class` |
| —                                                                            | **BỔ SUNG**  | Endpoint `context` để nhảy tới tin sâu; `Conversation.last_message`                                            |
| —                                                                            | **BỔ SUNG**  | Tùy chọn Zalo: thời hạn, ẩn kết quả khi chưa bầu, thêm phương án, khóa                                         |
| Trạng thái ADR `Accepted` trong khi chủ dự án yêu cầu dừng                   | **SỬA**      | Đề nghị Trưởng nhóm kỹ thuật đưa về `Proposed`/thay bằng v2 sau báo cáo này                                             |

## 12. Mảng 8 — Phân lát triển khai sạch

Quy tắc chống "nửa server nửa local": **mỗi tính năng ở mỗi bản phát hành hoặc hoàn toàn local, hoặc hoàn toàn server** — không ghi kép, không đọc trộn. Khi một tính năng lên server, khóa tương ứng trong `chatThreadActionsStore.ts` bị bỏ qua và dọn ở lần ghi kế tiếp.

| Lát                                                      | Nội dung                                                                                                                                                                                                                                                                           | Migration | Phụ thuộc | Bỏ khỏi local store             |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | --------- | ------------------------------- |
| **1 — Nền tảng** (`MSG-SYNC-01`)                         | `reply_to_message_id` + khung trích theo ID; thu hồi 24 giờ + gỡ kiểm duyệt (sửa lỗi 404 của moderator); `activity_seq/change_seq` + `/changes` + nhịp poll thích ứng; endpoint `context` nhảy tới tin sâu; `Conversation.last_message`                                            | `000061`  | —         | —                               |
| **2 — Cảm xúc** (`MSG-SYNC-02`)                          | `message_reactions` + sổ cái; `POST` delta; hộp thoại Biểu cảm từ server; `authorizeMessageReact`                                                                                                                                                                                  | `000062`  | 1         | `reactions`                     |
| **3 — Bảng tin chung: Bình chọn + Ghim** (`MSG-SYNC-03`) | `message_polls/options/votes` + `message_pins`; hộp thoại ⚙️ đầy đủ; thẻ bình chọn mới; sheet người bình chọn; ghim nguyên tử khi tạo; banner & Bảng tin vùng "Của lớp" từ server; chặn chuyển tiếp poll. Có thể tách 2 PR nhưng **bật cùng nhau** qua feature `chat_shared_board` | `000063`  | 1         | `pinned`, `pollVotes`           |
| **4 — Dấu cá nhân + Chọn nhiều** (`MSG-SYNC-04`)         | `message_user_marks` (đánh dấu, xóa phía tôi) đồng bộ đa thiết bị; batch `viewer-marks`; vùng "Của tôi" trong Bảng tin; preview/tìm kiếm bỏ tin đã ẩn                                                                                                                              | `000064`  | 1         | `starred`, `hidden` (hết local) |
| **5 — Tùy chọn**                                         | Chuyển tiếp nhiều tin; "Tạo lại bình chọn này"; chỉ báo "có người thả cảm xúc vào tin của bạn"; cài đặt lớp "Cho phép học sinh ghim"; realtime SSE khi có ADR Redis                                                                                                                | —         | 2–4       | —                               |

Lý do thứ tự:

- Lát 1 sửa hai lỗi đang tồn tại trên `main` (rò nội dung qua trích dẫn, moderator gọi nhầm API) và tạo hạ tầng (`change_seq`, `context`) mà mọi lát sau dùng.
- Lát 2 và 3 cùng sửa `ConversationMessages.tsx` → làm tuần tự để tránh xung đột, dù khác bảng.
- Lát 3 gộp Bình chọn và Ghim vì công tắc "Ghim lên đầu trò chuyện" và hai tab Bảng tin là tài sản chung — tách ra sẽ có giai đoạn ghim local trên bình chọn server.
- Ghim local cũ: không đẩy lên server (sẽ biến ghim riêng của một máy thành ghim chung cả lớp); hiển thị một lần "Tin ghim trước đây chỉ lưu trên thiết bị này đã được gỡ. Giáo viên có thể ghim lại cho cả lớp."

## 13. Quyết định sản phẩm cần chủ dự án gật đầu

| #   | Câu hỏi                                                              | Lựa chọn                                                                 | Khuyến nghị                                                                                                            |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| D1  | Thời hạn thu hồi tin của chính mình                                  | 24 giờ (Zalo) / không giới hạn (Telegram 1-1) / 10 phút (Messenger 2019) | **24 giờ** cho thành viên thường; giáo viên/moderator không giới hạn với tin của mình — hạn chế xóa bằng chứng bắt nạt |
| D2  | Mặc định hiển thị người bình chọn trong lớp                          | Mọi người (Zalo) / Chỉ giáo viên / Ẩn danh (Telegram)                    | **Chỉ giáo viên**                                                                                                      |
| D3  | Ai được tạo bình chọn trong lớp                                      | Mọi thành viên (Zalo) / chỉ giáo viên                                    | Mọi thành viên, có rate limit; giáo viên khóa được mọi bình chọn                                                       |
| D4  | Bình chọn trong chat 1-1                                             | Tắt (Zalo) / bật (v1)                                                    | **Tắt**                                                                                                                |
| D5  | Ai được ghim trong lớp                                               | Chỉ giáo viên (v1, Telegram) / mọi thành viên (Zalo mặc định)            | **Chỉ giáo viên**; cài đặt mở rộng ở lát 5                                                                             |
| D6  | Chuyển tiếp bình chọn                                                | Chặn / tạo bản mới 0 phiếu (v1)                                          | **Chặn**, lát 5 thêm "Tạo lại"                                                                                         |
| D7  | Khi giáo viên tạm khóa chat phòng học: học sinh còn thả cảm xúc/bầu? | Có (Zalo cho thả emoji) / không                                          | **Có** cho cả cảm xúc và bầu; lớp lưu trữ thì không                                                                    |
| D8  | "Có thể thêm phương án" mặc định                                     | Bật / tắt                                                                | **Tắt** trong lớp                                                                                                      |
| D9  | Trần lượt bấm cảm xúc                                                | 99 / thấp hơn                                                            | **99** (giữ)                                                                                                           |
| D10 | Báo cho tác giả khi có người thả cảm xúc                             | Không / chỉ báo nhẹ (Telegram) / preview kiểu Messenger                  | **Không** ở lát 2; cân nhắc chỉ báo nhẹ ở lát 5                                                                        |
| D11 | Ghim local cũ                                                        | Bỏ + thông báo một lần / cho giáo viên "đẩy lên"                         | **Bỏ + thông báo**                                                                                                     |
| D12 | Gỡ kiểm duyệt có lưu nội dung để quản trị xem lại?                   | Xóa hẳn nội dung như thu hồi / lưu có kiểm soát                          | Xóa hẳn ở lát 1; cơ chế lưu vết an toàn trẻ em cần ADR riêng                                                           |

## 14. Rủi ro và việc cần kiểm chứng

- **Cần bấm thử trên Zalo thật (các mục `[?]`)**: trần tin ghim (3 hay 10), có tạo bình chọn trong 1-1 không, có thả cảm xúc lên thẻ bình chọn/danh thiếp không, preview danh sách khi có người thả cảm xúc (1-1 vs nhóm), nút trên thanh chọn nhiều, chuyển tiếp thẻ bình chọn, giá trị mặc định của từng công tắc trong "Tạo bình chọn", "Xóa chỉ ở phía tôi" có đồng bộ PC ↔ điện thoại không, trưởng/phó nhóm hiển thị dòng gì khi gỡ tin của thành viên.
- **Tranh chấp hàng nóng**: mọi cảm xúc/phiếu khóa `conversations FOR UPDATE` để cấp `activity_seq`; lớp 100 học sinh bấm cùng lúc sẽ xếp hàng (mỗi transaction vài ms). Cần đo trong load test; phương án dự phòng là bảng con `conversation_activity` hoặc sequence riêng.
- **ADR-0040 (xóa dữ liệu nhà cung cấp danh tính)**: hàng cảm xúc/phiếu/ghim giữ `user_id`; projection đã ẩn danh khi thành viên rời (`active_member: false`), nhưng Trưởng nhóm kỹ thuật cần xác nhận không mâu thuẫn quy trình erasure.
- **Gỡ kiểm duyệt xóa bằng chứng**: `content = NULL` không cho phép quản trị xem lại vụ việc; cần ADR an toàn trẻ em riêng nếu yêu cầu lưu vết.
- **Merge delta vào infinite query**: logic upsert nhiều trang + cửa sổ `context` tách rời dễ lỗi; cần unit test cho mọi trường hợp (tin mới, tin cũ ngoài cửa sổ, tombstone, `reset_required`).
- **Backfill `deletion_kind`** chạy trên toàn bảng `messages` khi migrate — cần đo thời gian trên bản sao dữ liệu staging (không chạy trên shared staging khi chưa được cấp phép).
- **Tìm kiếm** vẫn chỉ trên tin đã nạp; tìm kiếm server (theo ADR-0028) nằm ngoài các lát này.

## 15. Nguồn tham khảo

Zalo (chính thức):

- [Tạo bình chọn trong nhóm Zalo](https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/tham-do-y-kien/) — tùy chọn nâng cao, khóa bình chọn chỉ người tạo.
- [Ghim những tin nhắn quan trọng trong trò chuyện](https://help.zalo.me/huong-dan/chuyen-muc/nhan-tin-va-goi/nhan-tin/huong-dan-ghim-nhung-tin-nhan-quan-trong/)
- [Gửi, thu hồi và chia sẻ tin nhắn](https://help.zalo.me/huong-dan/chuyen-muc/nhan-tin-va-goi/nhan-tin/gui-tin-nhan-mien-phi/) — thu hồi trong 24 giờ, chuyển tiếp nhiều người nhận.
- [Tại sao bạn không thể nhắn tin trong một số nhóm Zalo?](https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/tai-sao-ban-khong-the-nhan-tin-trong-mot-so-nhom-zalo/) — quyền thành viên: sửa thông tin, ghi chú/nhắc hẹn, bình chọn, ghim, gửi tin; nhóm khóa đăng vẫn thả emoji.
- [Chặn thành viên mới xem tin nhắn cũ của nhóm](https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/chan-thanh-vien-moi/) — bảng tin nhóm vẫn hiển thị bình chọn, ghim, ghi chú.
- [Thêm phó nhóm](https://help.zalo.me/huong-dan/chuyen-muc/tro-chuyen-nhom/huong-dan-them-truong-nhom-pho-nhom/)
- [Chat nhóm trên Zalo (bản cũ)](https://help.zalo.me/article/chat-nhom-tren-zalo) — ghi 1 tin ghim, đã lỗi thời.

Zalo (thứ cấp):

- [FPT Shop — Cách thu hồi biểu cảm trên Zalo](https://fptshop.com.vn/tin-tuc/thu-thuat/cach-thu-hoi-bieu-cam-tren-zalo-207685)
- [Điện Thoại Vui — Cách ghim, bỏ ghim tin nhắn trên Zalo](https://dienthoaivui.com.vn/cach-ghim-tin-nhan-tren-zalo-tranh-bi-troi-tin-nhan)
- [Điện Thoại Vui — Cách tạo bình chọn trên Zalo](https://dienthoaivui.com.vn/cach-tao-binh-chon-tren-zalo-tham-khao-y-kien-nhom-tren-zalo)

Telegram (chính thức):

- [Message reactions (API)](https://core.telegram.org/api/reactions) và [Client configuration](https://core.telegram.org/api/config) — `reactions_user_max_default = 1`, `reactions_user_max_premium = 3`, `reactions_uniq_max = 11`.
- [Polls (API)](https://core.telegram.org/api/poll) — `public_voters`, `multiple_choice`, `quiz`, `open_answers`, `revoting_disabled`, `hide_results_until_close`, `close_period/close_date`, `poll_answers_max = 12`.
- [Telegram FAQ](https://telegram.org/faq) — xóa cho cả hai bên bất kỳ lúc nào trong chat 1-1; xóa không để lại dấu.
- [Pinned Messages 2.0](https://telegram.org/blog/pinned-messages-locations-playlists) và [Polls 2.0](https://telegram.org/blog/polls-2-0-vmq)

Microsoft / Meta / PostgreSQL:

- [Pin a chat message in Microsoft Teams](https://support.microsoft.com/en-us/teams/chat/pin-a-chat-message-to-the-top-of-a-chat-in-microsoft-teams) — 1 tin ghim mỗi chat.
- [Manage messaging policies in Teams](https://learn.microsoft.com/microsoftteams/messaging-policies-in-teams) — xóa tin đã gửi, chủ nhóm xóa tin người khác.
- [Limits and specifications for Microsoft Teams](https://learn.microsoft.com/microsoftteams/limits-specifications-teams)
- [TechCrunch — Messenger unsend 10 phút (2019)](https://techcrunch.com/2019/02/05/facebook-messenger-remove/amp)
- [PostgreSQL GRANT](https://www.postgresql.org/docs/current/sql-grant.html) — `SELECT ... FOR UPDATE/SHARE` cần quyền `UPDATE` trên ít nhất một cột.
