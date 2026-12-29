# Database foundation

Tài liệu này là runbook cho nền PostgreSQL của TutorHub V2 từ P1-05. Mọi agent
thay đổi schema, migration hoặc repository phải đọc tài liệu này trước khi sửa.

## Trạng thái hiện tại

- System of record: Neon PostgreSQL.
- Schema ứng dụng: `tutorhub`.
- Migration mới nhất trong source là `000074_conversation_nicknames`. Phần dưới ghi lại checkpoint lịch sử của P5-COLLAB-02 tại `000037_whiteboard_control_plane`:
  local schema/static/integration-tag compile PASS; Neon disposable/shared chưa forward. Shared
  staging vẫn ở `36 false`, media force-off và whiteboard production force-off. P4-01 đến P4-12 và
  Phase 4 đã `DONE`; P4-12 không thêm migration hoặc rollback.
  P4-06 disposable và shared đều PASS forward-only `31 false -> 32 false -> 32 false`, exact/default
  ACL và read-only gates; final ledger của cả hai là `32 false`. P3-06/P3-07A đã forward cả
  disposable và shared
  Neon tới `25 false`. P3-08 disposable đã forward-only
  `25 false -> 26 false -> 26 false`; exact content ACL và PostgreSQL gates PASS.
  P3-09 disposable đã forward-only tới `28 false`; shared staging đã forward-only
  `25 false -> 28 false -> 28 false`, re-provision exact content ACL và chạy full PostgreSQL
  content integration PASS. P4-01 disposable đã forward-only
  `28 false -> 29 false -> 29 false`, provision exact runtime ACL và PASS full media PostgreSQL
  integration. P4-02 disposable/shared sau đó forward-only `29 false -> 30 false -> 30 false`,
  provision exact RoomInstance/credential/webhook ACL và PASS PostgreSQL/provider gates. P4-03
  không có migration; exact ACL được reprovision trên disposable/shared và final ledger cả hai giữ
  `30 false`, không rollback. P4-04 disposable/shared đã đạt `30 false -> 31 false -> 31 false`,
  exact ACL/read-only gates, exact CI/security và deploy/live no-side-effect acceptance; không
  rollback và hai media feature tiếp tục off.
  P4-06 tiếp tục forward disposable/shared tới `32 false`; exact CI/security, deploy/live
  feature-off/privacy và post-live no-side-effect acceptance đều PASS, không rollback.
  P4-07 tiếp tục forward disposable/shared `32 false -> 33 false -> 33 false`, provision exact
  runtime/PUBLIC/maintenance/dependency ACL và giữ final/post-live
  `ledger=33 dirty=false media_features=false moderation_side_effects=0`. Exact runtime candidate
  `2c309eabed9a4b8425f12895df071ee5f06edfb0`, CI/security và deploy/live acceptance đều PASS;
  không rollback và disposable branch được giữ lại.
- Migration 1-5 đã được chạy và kiểm tra trên Neon; smoke
  `5 false -> rollback 4 false -> migrate 5 false` đạt ngày 2026-07-16.
- Migration `000006` đến `000013` đều có up/down path. Source và PostgreSQL 17 CI
  của P2-11 đã xác nhận `000013` qua migrate `13 -> 12 -> 13`, dry-run, apply/rerun,
  checkpoint/resume và reset. P2-12 ngày 2026-07-22 đã xác nhận branch Neon dùng một
  lần qua `12 false -> 13 false -> 12 false -> 13 false`; staging thật đã forward tới
  `13 false`. Role split, default/effective/direct ledger ACL và future-table probe
  đều đạt least-privilege sau remediation provisioning.
- Neon staging đã được forward và xác nhận `21 false` ngày 2026-07-30. Migration
  `000015` mở rộng in-place `outbox_events` cho lease/fencing/retry/
  dead-letter; migration `000016` tạo notification projection/preference và mở rộng
  feature-control key; migration `000017` thêm index đọc Calendar tổng hợp cùng
  `calendar_display_preferences`; migration `000018` tạo bounded recurring series/
  exception overlay và migration `000019` bổ sung iCal identity cùng idempotency
  receipts. Migration `000020` thêm working schedule/free-busy, attendee/audience,
  invitation và RSVP; migration `000021` tách immutable business snapshot khỏi
  per-recipient delivery method. Exact Core API runtime grants và P3-02C staging
  acceptance đã đạt; quyền worker, durable-host và các acceptance gate riêng của
  P3-03/P3-04 vẫn chưa đạt.
- Migration `000020` thêm working schedule/exception, audience/attendee, external
  recipient, immutable invitation snapshot, RSVP capability và participation receipt.
  Migration `000021` tách immutable business snapshot khỏi per-recipient delivery
  method do P3-05A sở hữu. Cả hai migration đã được chạy trên Neon staging; probe
  exact runtime ACL, smoke PostgreSQL và acceptance của P3-02C đã đạt. Delivery
  boundary vẫn thuộc P3-05A và chưa bật business email/notification side effect.
- Migration `000022` thêm Availability Poll/response/capability/Study Meeting, quota và
  maintenance hard-retention function. Disposable đã PASS chuỗi lịch sử `21 -> 22 -> 21 -> 22`
  và exact runtime ACL; function `SECURITY INVOKER` từng bị blocker `42501` như ADR-0024 ghi.
  Migration forward-only `000023` đã sửa boundary sang hardened `SECURITY DEFINER`; exact
  runtime/maintenance ACL và toàn bộ database gate P3-02D-A đã PASS ở `23 false`. Disposable
  này sau đó được forward lên `24 false` cho P3-06; shared Neon staging cũng đã được
  forward-only và xác nhận `24 false` trong acceptance P3-06.
- Phần lớn integration test rollback bằng transaction. Chỉ focused P2-09 suite có
  fixture tự dọn hoàn toàn được chạy trên staging ngày 2026-07-21; các suite concurrency
  có thể để lại audit append-only vẫn chỉ chạy trên database CI tạm thời.
- Core API đã được smoke test với Neon: `/ready` trả `ready` và `/health` trả `ok`.

Neon có branch `production` và branch staging tách biệt. Core API staging dùng pooled
runtime role tối thiểu quyền; migration job dùng direct migration role riêng. Kết nối,
readiness và smoke sau migration `000014` đã đạt trong P3-01. Các giá trị credential
không được ghi vào runbook hoặc artifact.

## Bốn connection URL nền tảng và URL bảo trì xác thực

| Biến                            | Đối tượng sử dụng       | Loại URL                                 | Quy tắc                                                    |
| ------------------------------- | ----------------------- | ---------------------------------------- | ---------------------------------------------------------- |
| `DATABASE_POOL_URL`             | Core API                | Neon pooled, hostname có `-pooler`       | Chỉ API runtime role; pool nhỏ theo connection budget      |
| `DATABASE_WORKER_URL`           | Outbox worker           | Neon pooled, hostname có `-pooler`       | Chỉ worker role; không fallback sang API/migration URL     |
| `DATABASE_MIGRATION_URL`        | CLI/release job         | Neon direct, hostname không có `-pooler` | Chỉ migration owner; không đưa vào runtime container       |
| `DATABASE_POLL_MAINTENANCE_URL` | Poll retention operator | Neon direct, hostname không có `-pooler` | Chỉ maintenance login; schema `USAGE` + function `EXECUTE` |
| `DATABASE_AUTH_MAINTENANCE_URL` | Job retention xác thực  | Direct, hostname không có `-pooler.`     | Login riêng, `USAGE` schema và `EXECUTE` hai hàm purge     |

Không dùng URL direct cho traffic ứng dụng thường xuyên. Không chia sẻ credential giữa
API và worker, không cho worker fallback sang `DATABASE_POOL_URL`, và không cấp URL
migration cho frontend, browser, Cloudflare Pages, Core API hoặc worker. Hai runtime
process không tự chạy migration khi khởi động.

### Retention xác thực từ migration 51

Sau khi chạy migration, release job dùng owner để gọi `ProvisionAuthFoundationRuntimeACL` và
`ProvisionAuthMaintenanceACL` cho hai role riêng. Runtime API ghi biên nhận gắn với challenge
và chỉ cập nhật các cột trạng thái. Job auth có quyền gọi
`tutorhub.purge_expired_auth_artifacts(integer)` và `tutorhub.purge_expired_deletion_receipts()`.
Hai hàm dùng quyền owner và cố định `search_path`. Job chỉ gọi hàm thứ nhất vì hàm đó đã xử lý cả biên nhận Meta.
Provision kiểm tra quyền hiệu lực trên bảng, cột, hàm và chủ sở hữu. Sau khi tạo role mới hoặc đổi default ACL, chạy lại provision.

| Dữ liệu                                            | Khi đủ điều kiện xóa                                                                    |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `auth_transactions` và challenge con, `auth_flows` | 24 giờ sau `expires_at` của transaction/flow                                            |
| `auth_challenge_deliveries`                        | 30 ngày sau `created_at`. Giữ metadata giao nhận khi FK `challenge_id` chuyển sang NULL |
| `user_phone_numbers`                               | 90 ngày sau `released_at` hoặc `removed_at` tương ứng. Giữ số active                    |
| `mfa_recovery_codes`                               | 30 ngày sau khi dùng hoặc vô hiệu hóa. Giữ mã còn hiệu lực                              |
| `external_data_deletion_requests`                  | Một năm sau `created_at`                                                                |

Dọn theo lô và bỏ qua hàng đang bị khóa. Bản ghi hết hạn xác thực ngay theo TTL của nó dù lịch purge chưa tới.
Chỉ chạy down 51 trên disposable sạch. Down chặn nếu còn receipt đã tách cha, và giữ lại quyền PUBLIC đã thu hẹp
trên các hàm kiểm tra dữ liệu. Xem lệnh provision, lịch job và quy trình lùi phiên bản trong [runbook Public Beta](AUTH_PUBLIC_BETA_RUNBOOK.md).

### Biên nhận email từ migration 52

`000052_auth_resend_provider` bổ sung `resend` vào CHECK `auth_deliveries_provider_valid` của
`tutorhub.auth_challenge_deliveries`. Dispatcher ghi biên nhận cho challenge bằng runtime role đã provision
và lưu HMAC-SHA-256 dạng hex 64 ký tự cho ID đã được nhà cung cấp chấp nhận. ACL và thời hạn lưu vẫn theo migration 51.
Khi lùi từ 52 về 51, transaction khóa bảng ở chế độ `ACCESS EXCLUSIVE` và trả SQLSTATE `55000`
nếu còn hàng mang provider `resend`, kể cả hàng đã tách cha. Khi đó giữ schema 52 để job xử lý theo retention.

## Cấu hình pool mặc định

| Biến                                | Mặc định | Ý nghĩa                                         |
| ----------------------------------- | -------: | ----------------------------------------------- |
| `DATABASE_MAX_CONNECTIONS`          |      `4` | Giới hạn kết nối của một Core API instance      |
| `DATABASE_MIN_CONNECTIONS`          |      `0` | Cho phép scale-to-zero khi rảnh                 |
| `DATABASE_CONNECT_TIMEOUT`          |    `10s` | Giới hạn thời gian mở/ping kết nối              |
| `DATABASE_QUERY_TIMEOUT`            |     `5s` | Timeout dùng cho readiness/repository operation |
| `DATABASE_MAX_CONNECTION_LIFETIME`  |    `30m` | Làm mới kết nối dài hạn                         |
| `DATABASE_MAX_CONNECTION_IDLE_TIME` |     `5m` | Thu hồi kết nối rảnh                            |
| `DATABASE_HEALTH_CHECK_PERIOD`      |     `1m` | Chu kỳ kiểm tra pool                            |

`application_name=tutorhub-core-api` được gắn cho API và worker phải dùng tên riêng
`tutorhub-outbox-worker` để quan sát trên Neon. Mọi truy vấn mạng/database phải chạy
ngoài UI thread ở các client native về sau.

## Schema source qua migration `000030`

| Bảng                               | Vai trò                                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `users`                            | Hồ sơ định danh nội bộ, email chuẩn hóa và trạng thái tài khoản                                                     |
| `identities`                       | Ánh xạ `(provider, subject)` từ OIDC, verified email và lần xác thực gần nhất                                       |
| `tenants`                          | Workspace với slug/name, locale/timezone, status, optimistic `version` và `archived_at`                             |
| `memberships`                      | Quan hệ user-tenant và role `org_admin/teacher/student/guest`                                                       |
| `sessions`                         | Hash session/CSRF, active tenant, `context_version`, idle/absolute expiry và revoke state                           |
| `auth_flows`                       | HMAC state/binding/nonce, PKCE verifier mã hóa và one-time consume                                                  |
| `classes`                          | Lớp học theo tenant; owner cùng tenant, timezone, lifecycle, optimistic version và archive state                    |
| `class_enrollments`                | Quan hệ user-class theo tenant, class role, trạng thái tham gia và các mốc lifecycle                                |
| `class_invite_codes`               | Mã mời lớp chỉ lưu HMAC, TTL, giới hạn lượt dùng, trạng thái và actor lifecycle                                     |
| `membership_invitations`           | Lời mời tenant một lần: normalized email, role, HMAC token, TTL và terminal state                                   |
| `outbox_events`                    | Transactional outbox có exact versioned event type, lease/fencing, retry và retained dead-letter                    |
| `audit_events`                     | Lịch sử tenant append-only cho actor/action/resource/outcome và request correlation                                 |
| `class_sessions`                   | Buổi học một lần theo class, UTC instant/IANA timezone, lifecycle và optimistic version                             |
| `class_session_series`             | Recurrence bounded theo class, civil-time/IANA timezone, stable iCal UID, sequence và optimistic version            |
| `class_session_exceptions`         | Tombstone/override occurrence theo stable key, retention policy và optimistic version                               |
| `class_session_mutation_receipts`  | Idempotency fingerprint cho update/cancel, tenant-scoped và append-only                                             |
| `notifications`                    | Projection tenant/user-scoped, idempotent theo source/recipient/effect và trạng thái read                           |
| `notification_preferences`         | Preference in-app/email, reminder, quiet-hours IANA và optimistic version                                           |
| `calendar_display_preferences`     | Preference Calendar tenant/user-scoped cho timezone, locale, view, density và optimistic version                    |
| `tenant_feature_control_revisions` | Phiên bản optimistic của override feature/quota theo tenant                                                         |
| `tenant_feature_overrides`         | Override feature typed theo tenant; global disable vẫn có quyền ưu tiên                                             |
| `tenant_quota_overrides`           | Override hard limit typed cho member/class, invitation, Calendar và message storage/send rate                       |
| `tenant_quota_windows`             | Bộ đếm fixed-window tenant-scoped cho invitation, Calendar và message send rate                                     |
| `rate_limit_windows`               | Bộ đếm anonymous shared; lưu purpose và SHA-256 đã domain-separate theo version/purpose/prefix                      |
| `legacy_import_runs`               | Ledger migration-role-only cho checksum, trạng thái và checkpoint fixture V1                                        |
| `legacy_import_run_items`          | Outcome/reason code bounded theo record để reconciliation và resume                                                 |
| `legacy_import_mappings`           | Mapping bền `(source_system, entity_type, external_id) -> target_id`; không chứa source payload                     |
| `conversations`                    | Container direct/class/room tenant-scoped; canonical direct pair, một conversation mỗi class hoặc MediaSpace        |
| `conversation_members`             | Hai membership row server-owned cho direct conversation; class membership luôn đọc từ enrollment                    |
| `room_conversation_settings`       | Trạng thái công tắc `participant_chat_enabled` cho room conversation; bảo toàn cột `UPDATE` của `conversations`     |
| `class_conversation_settings`      | Công tắc `allow_member_pins` cho class conversation (học sinh được ghim); bảo toàn cột `UPDATE` của `conversations` |
| `messages`                         | Message plain-text tenant/conversation-scoped, server sequence, idempotency fingerprint và tombstone lifecycle      |
| `message_attachments`              | Metadata/bytes dev giới hạn của ảnh và tệp đính kèm hội thoại (`direct`/`class`/`room`); xóa thành `NULL`           |
| `message_embeds`                   | Thẻ insert-only (`contact_card`, `instant_class`, `sticker`, `poll`) xác thực khi gửi, chiếu theo người đọc         |
| `message_reactions`                | Cảm xúc cộng dồn kiểu Zalo theo (tin, thành viên, khóa); `tap_count 0..99`, gỡ = đặt `0`, không `DELETE`            |
| `message_reaction_mutations`       | Sổ cái idempotency insert-only của delta cảm xúc (`add`/`clear`) + nguồn rate limit; dọn bằng hàm bảo trì           |
| `message_polls`                    | Vòng đời bình chọn kiểu Zalo (`open`/`closed`, hạn chót, hiển thị người bầu); câu hỏi/thiết lập bất biến            |
| `message_poll_options`             | Phương án bình chọn insert-only `0..9`, `label_key` đã gập dấu/hoa chống trùng                                      |
| `message_poll_votes`               | Phiếu bầu một hàng mỗi (bình chọn, thành viên); `option_indexes {}` = rút phiếu, không `DELETE`                     |
| `message_pins`                     | Ghim dùng chung tối đa 10 tin/hội thoại; bỏ ghim/thu hồi đặt `unpinned`, không `DELETE`                             |
| `message_user_marks`               | Dấu cá nhân đa thiết bị (`starred`, `hidden` "Xóa chỉ ở phía tôi"); bỏ dấu = đặt `false`, không `DELETE`            |
| `conversation_reaction_reads`      | Mốc đơn điệu "đã xem cảm xúc" của người xem theo hội thoại; chỉ báo cảm xúc chưa xem cho tác giả, không `DELETE`    |
| `member_presence`                  | Mốc hoạt động gần nhất trong Tin nhắn + lựa chọn chia sẻ của thành viên; ghi tối đa 1 lần/phút, không `DELETE`      |
| `conversation_nicknames`           | Biệt danh riêng người xem đặt cho thành viên kia của hội thoại direct; xóa = đặt `NULL`, không `DELETE`             |
| `lavie_threads`                    | Hội thoại riêng, con trỏ lá hiện tại, thời hạn giữ và version theo tenant/người dùng                                |
| `lavie_messages`                   | Các nhánh hội thoại, checkpoint nội dung, idempotency, feedback và quyết toán theo lượt                             |
| `lavie_usage_daily`                | Lượt, token, chi phí thực tế và giữ chỗ của thành viên theo ngày Việt Nam                                           |
| `lavie_safety_events`              | Mã phân loại an toàn và quyết định xử lý, runtime chỉ có quyền chèn                                                 |
| `lavie_artifacts`                  | Khóa artifact ổn định trong thread, loại và bộ đếm phiên bản                                                        |
| `lavie_artifact_versions`          | Nguồn đã kiểm duyệt, metadata và trạng thái hợp lệ của từng phiên bản gắn với message sinh ra nó                    |
| `tenant_message_usage`             | O(1) committed message/tombstone counter theo tenant để reserve storage quota trong transaction                     |
| `content_files`                    | Metadata class/room file (owner union `000056`), opaque object key, idempotent intent, finalize + verifier proof    |
| `tenant_file_usage`                | O(1) file-count/reserved-byte/committed-byte counter theo tenant                                                    |
| `message_receipts`                 | Self read marker đơn điệu theo tenant/conversation/user; tham chiếu exact message sequence/ID                       |
| `media_spaces`                     | Aggregate lifecycle tenant-scoped, bind đúng một ClassSession/occurrence/StudyMeeting                               |
| `media_room_instances`             | Exact RoomInstance intent/activation, opaque provider room/SID binding và terminal lifecycle                        |
| `media_space_members`              | Explicit same-tenant member boundary cho member-owned space                                                         |
| `media_admission_requests`         | Canonical join-attempt/lobby request, exact actor/room/version và terminal admission state                          |
| `media_participant_sessions`       | Participant lifecycle/capacity, opaque provider identity, credential transition và explicit rejoin restore          |
| `media_space_mutation_receipts`    | Idempotency receipt cho lifecycle/member/admission command, bind tenant/actor/space/version                         |
| `media_provider_webhook_receipts`  | Signed provider-event replay receipt, mapped exact RoomInstance và không lưu raw payload                            |

Ràng buộc quan trọng:

- Mã lớp chỉ duy nhất trong từng tenant.
- Foreign key tổng hợp chặn owner/member thuộc tenant khác.
- Repository luôn nhận `tenancy.Context` gồm `tenant_id` và `actor_user_id`.
- Class tiếp tục dùng `owner_user_id` làm owner implicit, không tạo enrollment riêng
  cho owner. `class_enrollments` giữ các role `co_teacher`, `teaching_assistant`,
  `student` với state `invited/active/suspended/left/removed`; mỗi user chỉ có một row
  trong một class và mọi foreign key actor/user đều bị khóa theo tenant.
- Chỉ enrollment `active` được nạp thành class role authoritative cho class/media.
  Enrollment inactive không cấp quyền; owner implicit và quyền organization vẫn được
  shared policy đánh giá độc lập. HTTP trả projection `viewer_access` do server tính,
  không tin class role do session hoặc browser tự khai.
- P2-06 dùng schema/index tenant-class-role-status của `000010`. P2-07 thêm migration
  `000011` riêng cho audit. Owner roster vẫn được đọc từ `classes.owner_user_id`, ghim
  trong projection và bị loại khỏi page enrollment. Search display name/email tenant/
  class-scoped dùng Unicode NFC, collapsed whitespace, lowercase và literal matching
  cho `%`/`_`; keyset ổn định theo normalized display name rồi `user_id`.
- `audit_events` luôn có `tenant_id`, actor user hoặc system nhất quán, action/resource
  đã validate, outcome `succeeded/denied/failed`, request ID và UUID request-instance.
  User actor tham chiếu user authoritative nhưng không bắt buộc đã là member của tenant:
  accept invitation có thể xác định target tenant hợp lệ trước khi actor gia nhập; target
  này phải do server resolve từ token, không nhận tenant scope do client tự khai.
  Bulk roster gắn `target_user_id` server-owned để fallback từng item dedupe đúng với
  atomic audit nếu phản hồi commit bị lỗi hoặc không chắc chắn.
  Trigger `ENABLE ALWAYS` từ chối update/delete/truncate; public API chỉ có list.
  Source IP chỉ giữ IPv4 `/24` hoặc IPv6 `/56`, user agent chỉ giữ SHA-256 và hai trường
  này không xuất hiện trong API projection. Metadata là object phẳng, bounded, string
  allowlist; constraint chặn key liên quan token/secret/session/email/name/payload/error.
- Opaque roster cursor chỉ mang user ID cùng hash scope/filter, không mang display name
  hoặc email; hash ràng buộc tenant, class, normalized search và status. Role update
  P2-06 là last-write-wins có refetch, chưa thêm version/CAS cho enrollment.
- Direct enrollment chỉ tìm active tenant member theo normalized email, tạo/reactivate
  role `student` và không tạo owner/manager trùng. Suspend/remove/leave dùng transition
  có điều kiện; suspended/removed không thể tự join lại bằng invite code, còn manager
  có thể direct-reactivate theo policy.
- Class invite token có prefix `thciv1_`, entropy 256-bit và database chỉ giữ unique
  purpose-bound HMAC 32 byte. TTL bị chặn trong khoảng 15 phút đến 30 ngày; usage limit
  từ 1 đến 1000 và `usage_count` không được vượt giới hạn.
- Join invite khóa class, tenant membership, enrollment và invite code trong transaction.
  Join mới/rejoin từ `invited` hoặc `left` tăng usage đúng một lần; replay của active
  enrollment và principal đã có quyền quản lý không tiêu thụ lượt. Lượt cuối atomically
  chuyển code sang `exhausted`; expired/revoked/exhausted/cross-scope đều unavailable.
- Archive chặn direct enrollment, create code, join mới và media request mới, nhưng giữ
  enrollment/code lịch sử; manager vẫn list/revoke code và active enrollee vẫn có thể
  leave. Restore không tự phát lại credential hay thay đổi enrollment/code state.
- Class có `timezone`, `version > 0`, `archived_at` và `archived_from_status`; archive
  draft/active rồi restore chính xác trạng thái trước, còn update chỉ cho draft -> active.
- `CreateClass` ghi lớp draft và sự kiện `class.created` trong cùng transaction.
- Get/List luôn lọc `tenant_id`; truy cập chéo tenant trả về not found.
- HTTP list/create/detail/mutation lấy `tenant_id`, actor và permission từ active
  session; request không có trường tenant hoặc owner.
- List class hỗ trợ status và opaque keyset cursor, dùng index theo
  `(tenant_id, status, created_at DESC, id DESC)` hoặc
  `(tenant_id, created_at DESC, id DESC)`.
- Tạo lớp yêu cầu `class.create` và CSRF; đọc lớp yêu cầu `class.view`.
- Update/archive/restore/transfer ownership dùng `expected_version` CAS. Các mutation
  khóa tenant, class và membership liên quan theo thứ tự ổn định, đọc lại membership
  authoritative rồi reauthorize shared policy trong transaction.
- Chỉ `org_admin` hoặc owner implicit có `class.archive` và
  `class.transfer_ownership`. Transfer target phải là active member cùng tenant đủ điều
  kiện `class.create` và actor có recent authentication trong 10 phút.
- Success event class create/update/archive/restore/ownership transfer, enrollment
  create/reactivate/suspend/remove/join/rejoin/leave/role-changed và invite-code
  create/revoke/expire/exhaust được ghi vào
  transactional outbox cùng business mutation; payload không chứa description, token
  thô, token hash, email, display name hoặc session secret. Event
  `class.enrollment.role_changed` chỉ giữ ID, role trước/sau, status và source allowlist.
- Tenant list được giới hạn bởi user membership active; detail/update/archive bắt buộc
  tenant path trùng active tenant context.
- Đọc tenant yêu cầu `tenant.view`; update/archive yêu cầu `tenant.manage` và CSRF.
- Update/archive dùng `expected_version` và SQL compare-and-swap rồi tăng version;
  stale request không ghi đè dữ liệu mới hơn.
- Create từ workspace hiện hữu, switch, update và archive khóa membership row; create,
  update và archive reauthorize qua shared policy trong transaction để concurrent
  revoke/demotion không giữ quyền từ snapshot cũ. Bootstrap khóa user rồi kiểm tra lại
  không có membership active trước khi insert để tuần tự hóa nhiều session onboarding.
- Create/switch/archive dùng `sessions.context_version` để CAS privilege context trước
  khi xoay session/CSRF. Archive xóa active context của các session còn trỏ tenant đó.
- Success event `tenant.created/updated/archived/switched` được ghi vào outbox trong
  cùng transaction; payload không chứa token, cookie hoặc session secret.
- Success mutation tenant/membership/class/enrollment/roster/invite-code P2-02 đến
  P2-06 đồng thời append audit trong cùng business transaction và outbox boundary;
  audit insert lỗi sẽ rollback mutation. Authenticated no-op/denied/failed attempt ghi
  bằng transaction riêng và dedupe theo server-generated request-instance/action.
- Invitation token chỉ lưu purpose-bound HMAC 32 byte unique; một tenant/email chỉ có
  một row `pending`, TTL tối đa 30 ngày và state/timestamp bị khóa bằng CHECK constraint.
- Composite FK buộc invited/accepted/revoked actor có membership cùng tenant. Create,
  revoke và accept ghi lifecycle event trong business transaction; payload allowlist
  không chứa raw token, token hash, email hoặc session identifier.
- Accept khóa tenant/session/identity-user/membership/invitation theo thứ tự ổn định,
  yêu cầu verified linked identity khớp email và tạo tối đa một membership/event.
- Feature/quota override khóa tenant bằng advisory transaction lock, dùng revision
  compare-and-swap và không thể vượt global safety ceiling. Capacity member/class được
  kiểm tra trong cùng transaction với mutation; invitation rate dùng fixed window.
- `rate_limit_windows` không lưu địa chỉ client thô. Bucket là SHA-256 có domain
  separation theo limiter version, purpose và prefix đã được edge xác thực; purpose
  vẫn là một phần khóa window nhưng không thay thế việc bind purpose vào digest.
  Storage lỗi làm anonymous flow fail closed.

## Runtime grants và retention cho migration 000012

Migration không hardcode tên role vì mỗi môi trường có thể dùng runtime role khác.
Ngay sau `pnpm db:migrate`, migration owner phải thay `tutorhub_runtime` trong ví dụ
dưới đây bằng runtime role thực tế rồi cấp đúng quyền tối thiểu:

```sql
GRANT USAGE ON SCHEMA tutorhub TO tutorhub_runtime;
GRANT SELECT, INSERT, UPDATE
  ON tutorhub.tenant_feature_control_revisions,
     tutorhub.tenant_quota_windows,
     tutorhub.rate_limit_windows
  TO tutorhub_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON tutorhub.tenant_feature_overrides,
     tutorhub.tenant_quota_overrides
  TO tutorhub_runtime;
```

Kết nối bằng runtime URL và xác nhận `has_table_privilege` cho đúng ma trận trên;
runtime role không được là superuser, owner bảng hoặc có `TRUNCATE`. Core API chỉ được
deploy sau khi smoke capability read, feature-control update và limiter read/write đạt.

Hai bảng window là dữ liệu vận hành có thời hạn, không phải lịch sử nghiệp vụ. Chạy
cleanup bằng migration/maintenance role, theo lô tối đa 10.000 row, ít nhất mỗi ngày;
không cấp `DELETE` hai bảng này cho Core API chỉ để dọn dữ liệu:

```sql
WITH expired AS (
  SELECT purpose, bucket_hash, window_started_at
  FROM tutorhub.rate_limit_windows
  WHERE window_ends_at < now() - interval '24 hours'
  ORDER BY window_ends_at
  LIMIT 10000
  FOR UPDATE SKIP LOCKED
)
DELETE FROM tutorhub.rate_limit_windows target
USING expired
WHERE target.purpose = expired.purpose
  AND target.bucket_hash = expired.bucket_hash
  AND target.window_started_at = expired.window_started_at;

WITH expired AS (
  SELECT tenant_id, quota_key, window_started_at
  FROM tutorhub.tenant_quota_windows
  WHERE window_ends_at < now() - interval '7 days'
  ORDER BY window_ends_at
  LIMIT 10000
  FOR UPDATE SKIP LOCKED
)
DELETE FROM tutorhub.tenant_quota_windows target
USING expired
WHERE target.tenant_id = expired.tenant_id
  AND target.quota_key = expired.quota_key
  AND target.window_started_at = expired.window_started_at;
```

Lặp mỗi statement cho tới khi `DELETE 0`, ghi metric row count/duration nhưng không log
bucket hash. Trước pilot phải chuyển hai statement thành maintenance job có owner và
alert; index expiry của migration `000012` hỗ trợ đường quét này.

## Ledger fixture V1 của migration 000013

Ba bảng `legacy_import_*` chỉ dành cho CLI chạy bằng migration role. Không cấp quyền
cho `tutorhub_runtime`, frontend, Pages Function hoặc API container. Ledger chỉ lưu
external key bounded, UUID V2, checksum SHA-256, outcome/reason code và checkpoint;
không lưu source JSON, email, token, password hoặc connection URL.

Dry-run dùng cùng transform/upsert path trong transaction rollback. Apply commit từng
record cùng mapping/checkpoint để lỗi không làm mất vị trí resume. Natural key đã tồn tại
nhưng chưa có mapping bị từ chối fail-closed; tool không tự gộp identity/tenant/class.
Chi tiết contract và reset nằm tại `docs/P2_11_V1_FIXTURE_IMPORT.md`.

### Remediation default ACL Neon cho P2-12

Nếu migration owner đã có default table ACL cấp quyền cho runtime role, `CREATE TABLE`
sẽ materialize grant đó trên cả bảng nội bộ mới. `REVOKE ... FROM PUBLIC` trong migration
không thu hồi grant trực tiếp này. Không sửa migration `000013` đã chạy và không hardcode
tên role môi trường vào migration lịch sử. Thay `neondb_owner` và `tutorhub_runtime` dưới
đây bằng hai role thực tế và chạy bằng migration owner trên branch dùng một lần trước:

```sql
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner
  REVOKE ALL PRIVILEGES ON TABLES FROM tutorhub_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA tutorhub
  REVOKE ALL PRIVILEGES ON TABLES FROM tutorhub_runtime;

REVOKE ALL PRIVILEGES ON TABLE
  tutorhub.legacy_import_runs,
  tutorhub.legacy_import_mappings,
  tutorhub.legacy_import_run_items
FROM tutorhub_runtime;

REVOKE CREATE ON SCHEMA tutorhub FROM tutorhub_runtime;
GRANT USAGE ON SCHEMA tutorhub TO tutorhub_runtime;
```

Hai câu `ALTER DEFAULT PRIVILEGES` xử lý riêng default ACL global và ACL scoped trong
schema; câu `REVOKE` tiếp theo dọn các grant đã materialize. Ba bảng này không dùng
sequence/identity nên không cần cấp hoặc thu hồi sequence privilege. Sau khi remediation
và toàn bộ assertion đạt trên branch dùng một lần, áp dụng cùng remediation lên staging
đích bằng migration owner rồi chạy lại toàn bộ assertion trước khi forward migration.
Không suy diễn kết quả disposable thành kết quả staging. Chạy assertion bằng migration
connection mà không ghi URL/password vào output:

```sql
WITH ledger(table_name) AS (
  VALUES
    ('legacy_import_runs'),
    ('legacy_import_mappings'),
    ('legacy_import_run_items')
), privileges(privilege_name) AS (
  VALUES
    ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'),
    ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')
)
SELECT count(*) AS effective_privilege_count
FROM ledger
CROSS JOIN privileges
WHERE has_table_privilege(
  'tutorhub_runtime',
  format('tutorhub.%I', ledger.table_name),
  privileges.privilege_name
);

SELECT count(*) AS direct_acl_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, ARRAY[]::aclitem[])) acl
WHERE n.nspname = 'tutorhub'
  AND c.relname IN (
    'legacy_import_runs',
    'legacy_import_mappings',
    'legacy_import_run_items'
  )
  AND acl.grantee = 'tutorhub_runtime'::regrole;

SELECT count(*) AS default_table_acl_count
FROM pg_default_acl d
CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
WHERE d.defaclrole = 'neondb_owner'::regrole
  AND d.defaclobjtype = 'r'
  AND (
    d.defaclnamespace = 0
    OR d.defaclnamespace = 'tutorhub'::regnamespace
  )
  AND acl.grantee = 'tutorhub_runtime'::regrole;

SELECT
  has_schema_privilege('tutorhub_runtime', 'tutorhub', 'USAGE') AS schema_usage,
  has_schema_privilege('tutorhub_runtime', 'tutorhub', 'CREATE') AS schema_create;
```

Kết quả bắt buộc lần lượt là `0`, `0`, `0`, rồi `schema_usage=true` và
`schema_create=false`. Cuối cùng tạo bảng probe trong transaction; kết quả phải là `0`
và `ROLLBACK` phải xóa bảng:

```sql
BEGIN;
CREATE TABLE tutorhub.p2_12_acl_probe (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
SELECT count(*) AS probe_effective_privilege_count
FROM unnest(ARRAY[
  'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
]) AS permissions(privilege_name)
WHERE has_table_privilege(
  'tutorhub_runtime', 'tutorhub.p2_12_acl_probe', permissions.privilege_name
);
ROLLBACK;
SELECT to_regclass('tutorhub.p2_12_acl_probe') IS NULL AS probe_removed;
```

Đây là security remediation không được đảo ngược: rollback schema hoặc ứng dụng không
được re-grant runtime vào ledger hay khôi phục default ACL rộng.

## Runtime grant cho migration 000014

Default ACL đã được thu hồi có chủ ý nên migration owner tạo bảng
`tutorhub.class_sessions` nhưng runtime role không tự nhận quyền. Sau khi migration
`000014` chạy bằng direct migration URL, migration owner phải cấp đúng quyền mà
repository P3-01 dùng:

```sql
REVOKE ALL PRIVILEGES
ON TABLE tutorhub.class_sessions
FROM tutorhub_runtime;

GRANT SELECT, INSERT, UPDATE
ON TABLE tutorhub.class_sessions
TO tutorhub_runtime;
```

Không cấp `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, ownership hoặc schema
`CREATE`. Xác minh effective privilege bằng migration connection:

```sql
SELECT
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.class_sessions', 'SELECT'
  ) AS runtime_select,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.class_sessions', 'INSERT'
  ) AS runtime_insert,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.class_sessions', 'UPDATE'
  ) AS runtime_update,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.class_sessions', 'DELETE'
  ) AS runtime_delete,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.class_sessions', 'TRUNCATE'
  ) AS runtime_truncate;
```

Kết quả bắt buộc là `true, true, true, false, false`. Sau đó dùng runtime connection
chạy focused integration/smoke; không in connection string ra terminal hoặc artifact.

## Lease schema và role grants cho migration 000015

Migration `000015` mở rộng bảng `outbox_events` hiện hữu, không tạo queue hoặc bảng
dead-letter thứ hai. `lease_token` là fencing generation `bigint` theo từng event, bắt
đầu từ `0` và phải tăng atomically mỗi lần claim. Một lease active giữ đồng thời
`lease_owner`, `lease_token > 0`, `leased_at` và `leased_until`; ack/retry/dead-letter
phải compare-and-set theo `(id, lease_owner, lease_token)`. `attempts` tiếp tục chỉ đếm
lần xử lý thất bại, còn `available_at` giữ lịch retry/backoff. Dead-letter là terminal
state bằng `dead_lettered_at`, vẫn giữ row gốc để inspect/replay có kiểm soát và không
bị claim hoặc cleanup như published event.

`last_error` chỉ được lưu error **code** đã redact, lowercase và tối đa 100 ký tự; không
lưu error message, stack trace, provider response, token, signed URL hoặc nội dung riêng
tư. Khi migrate, giá trị legacy không đạt format này được thay bằng một code cố định
`legacy_error_redacted` trước khi constraint được bật; không làm migration fail hoặc giữ
lại arbitrary text có thể chứa dữ liệu nhạy cảm. Version contract tiếp tục nằm trong exact `event_type`, ví dụ
`class_session.scheduled.v1`; không có cột `event_version` thứ hai. `tenant_id` tiếp tục
nullable cho event global/system và handler phải tự validate context của type đã đăng ký.
Worker chỉ claim exact event type allowlist; event Phase 1/2 unversioned hoặc historical
không được tự mark published/dead-letter.

Foreign key `tenant_id` vẫn giữ hành vi `ON DELETE CASCADE` từ migration `000003` để
không đổi lifecycle ngoài phạm vi P3-03; API hiện chỉ archive tenant. Trước khi bổ sung
physical tenant delete phải có retention/erasure decision và drain/reconcile outbox,
vì hard delete hiện có thể xóa cả pending/dead-letter thuộc tenant đó.

Migration dùng `ALTER TABLE` và build B-tree index trong transaction theo runner hiện
tại (`statement_timeout=2m`), nên sẽ chặn writer trong cửa sổ DDL. Trước staging phải
đo row count/index-build time trên branch disposable cùng cỡ dữ liệu và chọn release
window ngắn. Nếu table vượt budget, tạo migration online/concurrent mới được review;
không sửa file `000015` sau khi đã chạy và không tăng timeout mù.

Tên role phụ thuộc môi trường nên không hardcode vào migration. Sau khi migrate bằng
migration owner, thay hai placeholder dưới đây bằng API runtime role và worker role thật,
rồi thu hồi grant cũ trước khi cấp lại:

```sql
REVOKE ALL PRIVILEGES
ON TABLE tutorhub.outbox_events
FROM tutorhub_runtime;

REVOKE ALL PRIVILEGES
ON TABLE tutorhub.outbox_events
FROM tutorhub_worker;

REVOKE ALL PRIVILEGES
ON ALL TABLES IN SCHEMA tutorhub
FROM tutorhub_worker;

REVOKE ALL PRIVILEGES
ON ALL SEQUENCES IN SCHEMA tutorhub
FROM tutorhub_worker;

REVOKE CREATE ON SCHEMA tutorhub, public FROM tutorhub_worker;

GRANT USAGE ON SCHEMA tutorhub TO tutorhub_runtime, tutorhub_worker;

GRANT INSERT (
  tenant_id,
  aggregate_type,
  aggregate_id,
  event_type,
  payload,
  occurred_at,
  available_at
)
ON TABLE tutorhub.outbox_events
TO tutorhub_runtime;

GRANT SELECT
ON TABLE tutorhub.outbox_events
TO tutorhub_worker;

GRANT UPDATE (
  attempts,
  available_at,
  published_at,
  last_error,
  lease_owner,
  lease_token,
  leased_at,
  leased_until,
  dead_lettered_at
)
ON TABLE tutorhub.outbox_events
TO tutorhub_worker;
```

API role không có `SELECT/UPDATE/DELETE/TRUNCATE`; worker role không có
`INSERT/DELETE/TRUNCATE/REFERENCES/TRIGGER`, không được update event identity, tenant,
aggregate, type, payload hoặc occurred time và không có table/column privilege trên bảng
nghiệp vụ khác. Worker phải là direct LOGIN (`session_user = current_user`), không
superuser/create-role/create-db/replication/bypass-RLS, không có membership và không sở
hữu database/schema/table. Cả hai role không có schema `CREATE` và không dùng chung URL.
Vì `outbox_events` là bảng
có sẵn, `REVOKE ... FROM PUBLIC` trong migration không thu hồi direct/inherited grant
của role môi trường; bước provisioning trên là bắt buộc. Nếu role từng có column-level
ACL riêng, phải liệt kê `information_schema.column_privileges` và revoke ACL legacy đó
trước khi grant allowlist mới; negative effective-privilege probe bên dưới là authority.

Xác minh grant sơ bộ bằng migration connection, không in credential:

```sql
SELECT
  has_schema_privilege('tutorhub_runtime', 'tutorhub', 'USAGE') AS api_schema_usage,
  has_schema_privilege('tutorhub_runtime', 'tutorhub', 'CREATE') AS api_schema_create,
  has_any_column_privilege(
    'tutorhub_runtime', 'tutorhub.outbox_events', 'INSERT'
  ) AS api_insert,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.outbox_events', 'SELECT'
  ) AS api_select,
  has_any_column_privilege(
    'tutorhub_runtime', 'tutorhub.outbox_events', 'UPDATE'
  ) AS api_update,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.outbox_events', 'DELETE'
  ) AS api_delete,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.outbox_events', 'TRUNCATE'
  ) AS api_truncate,
  has_schema_privilege('tutorhub_worker', 'tutorhub', 'USAGE') AS worker_schema_usage,
  has_schema_privilege('tutorhub_worker', 'tutorhub', 'CREATE') AS worker_schema_create,
  has_table_privilege(
    'tutorhub_worker', 'tutorhub.outbox_events', 'SELECT'
  ) AS worker_select,
  has_any_column_privilege(
    'tutorhub_worker', 'tutorhub.outbox_events', 'UPDATE'
  ) AS worker_update,
  has_table_privilege(
    'tutorhub_worker', 'tutorhub.outbox_events', 'INSERT'
  ) AS worker_insert,
  has_table_privilege(
    'tutorhub_worker', 'tutorhub.outbox_events', 'DELETE'
  ) AS worker_delete,
  has_table_privilege(
    'tutorhub_worker', 'tutorhub.outbox_events', 'TRUNCATE'
  ) AS worker_truncate,
  has_any_column_privilege(
    'tutorhub_worker', 'tutorhub.outbox_events', 'REFERENCES'
  ) AS worker_references,
  has_table_privilege(
    'tutorhub_worker', 'tutorhub.outbox_events', 'TRIGGER'
  ) AS worker_trigger;
```

Các cột positive phải `true`; mọi cột mang nghĩa CREATE/quyền dư phải `false`. Sau đó
khởi động worker bằng chính `DATABASE_WORKER_URL`: startup probe mới là authority cho
direct-login, membership, ownership, exact column allowlist và quyền trên bảng khác.
Negative test phải cấp tạm SELECT một bảng nghiệp vụ hoặc CREATE schema rồi chứng minh
probe từ chối, sau đó revoke. API không được insert `published_at/lease_*/dead_lettered_at`;
worker không được update `tenant_id/event_type/payload`.

Local compose không tự tạo credential worker. Sau migration, migration owner có thể tạo
role development riêng (password dưới đây chỉ là placeholder local đã có trong
`.env.example`, tuyệt đối không dùng ở hosted environment), rồi chạy grant block trên:

```sql
CREATE ROLE tutorhub_worker
  LOGIN PASSWORD 'tutorhub_worker_local'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
```

Nếu PostgreSQL local cũ còn cho `PUBLIC` tạo object trong schema `public`, harden local
bằng `REVOKE CREATE ON SCHEMA public FROM PUBLIC;`; chỉ revoke trực tiếp từ worker không
thể triệt quyền thừa kế qua `PUBLIC`.

Rollback ứng dụng phải dừng worker và giữ schema `15`; API phiên bản cũ vẫn tương thích
vì các writer hiện hữu chỉ insert cột cũ và cột lease có default/null an toàn. Database
down `15 -> 14` chỉ dành cho disposable/test hoặc tình huống đã reconcile: migration lấy
`ACCESS EXCLUSIVE`, fail nếu còn bất kỳ retained lease state hoặc dead-letter, và không tự biến
dead-letter thành published. Nếu đã có dead-letter cần inspect/replay/purge theo runbook
được phê duyệt; không bypass guard hay blanket mark published để ép rollback. Role grant
đã thu hẹp không được re-grant rộng khi rollback. Redaction
`last_error -> legacy_error_redacted` là security cleanup có chủ ý và không được khôi
phục arbitrary legacy text trong down migration.

## Notification projection và role grants cho migration 000016

Migration `000016` tạo hai bảng tenant/user-scoped:

- `tutorhub.notifications`: projection idempotent theo
  `(source_outbox_event_id, recipient_user_id, effect_key)`, chỉ cho phép thay đổi
  `read_at` sau khi row được tạo;
- `tutorhub.notification_preferences`: preference self-scoped, full replacement bằng
  optimistic `version` và quiet-hours theo IANA timezone.

Migration không hardcode role môi trường và chỉ `REVOKE ... FROM PUBLIC`. Sau khi chạy
bằng migration owner, thu hồi grant cũ rồi cấp đúng bề mặt Core API cần dùng:

```sql
REVOKE ALL PRIVILEGES
ON TABLE tutorhub.notifications, tutorhub.notification_preferences
FROM tutorhub_runtime;

GRANT SELECT
ON TABLE tutorhub.notifications
TO tutorhub_runtime;

GRANT UPDATE (read_at)
ON TABLE tutorhub.notifications
TO tutorhub_runtime;

GRANT SELECT
ON TABLE tutorhub.notification_preferences
TO tutorhub_runtime;

GRANT INSERT (
  tenant_id,
  user_id,
  in_app_enabled,
  email_enabled,
  reminder_offset_minutes,
  quiet_hours_enabled,
  quiet_hours_start,
  quiet_hours_end,
  quiet_hours_timezone,
  version,
  created_at,
  updated_at
)
ON TABLE tutorhub.notification_preferences
TO tutorhub_runtime;

GRANT UPDATE (
  in_app_enabled,
  email_enabled,
  reminder_offset_minutes,
  quiet_hours_enabled,
  quiet_hours_start,
  quiet_hours_end,
  quiet_hours_timezone,
  version,
  updated_at
)
ON TABLE tutorhub.notification_preferences
TO tutorhub_runtime;
```

API role không được `INSERT` notification, cập nhật cột notification ngoài `read_at`,
hoặc có `DELETE/TRUNCATE/REFERENCES/TRIGGER` trên hai bảng. Repository vẫn bắt buộc
membership authoritative và predicate tenant/user; grant không thay authorization.

Worker có hai exact ACL state đi cùng
`OUTBOX_ENABLE_IN_APP_NOTIFICATION_CANARY`:

1. **Gate tắt (mặc định):** worker không có bất kỳ table/column privilege nào trên
   `notifications` hoặc `notification_preferences`.
2. **Gate bật cho controlled canary:** ngoài exact outbox ACL của `000015`, worker chỉ
   có column-level `INSERT` vào tám cột projection dưới đây và không có quyền trên
   `notification_preferences`.

```sql
REVOKE ALL PRIVILEGES
ON TABLE tutorhub.notifications, tutorhub.notification_preferences
FROM tutorhub_worker;

GRANT INSERT (
  tenant_id,
  recipient_user_id,
  source_outbox_event_id,
  effect_key,
  kind,
  template_key,
  context,
  occurred_at
)
ON TABLE tutorhub.notifications
TO tutorhub_worker;
```

Không cấp table-level `INSERT`: startup probe yêu cầu chính xác tám column grant trên
và từ chối mọi `SELECT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER`, ownership, membership,
DDL hoặc quyền bảng nghiệp vụ khác. Gate và grant phải chuyển cùng nhau khi worker đã
dừng: grant nhưng vẫn chạy gate tắt là quyền dư; bật gate trước khi grant là thiếu quyền;
cả hai trường hợp đều phải fail startup. Rollback canary làm ngược lại: dừng worker,
revoke notification grant, đặt gate false rồi mới khởi động lại.

`FEATURE_CONTROL_ENABLE_IN_APP_NOTIFICATIONS` là product-visibility guardrail độc lập,
không thay database ACL và phải giữ `false` trên staging/production cho tới khi P3-03B
cùng P3-04 acceptance đạt. Canary `system.worker_canary` luôn bị API feed loại bỏ.

Down `16 -> 15` xóa cả hai projection table và override key
`in_app_notifications`; chỉ dùng trên disposable/test hoặc sau khi worker đã dừng và
notification state được đánh giá. Application rollback giữ schema 16 là đường ưu tiên;
không chạy down chỉ để tắt feature.

## Calendar read projection và runtime grant cho migration 000017

Migration `000017` không tạo một domain Event thứ hai. Nó chỉ thêm index bounded-read
cho `class_sessions` và bảng preference riêng theo `(tenant_id, user_id)`. Calendar API
vẫn kiểm tra active tenant/member ở server, chỉ đọc những ClassSession mà actor có quyền
theo source policy, và dùng overlap half-open `starts_at < to AND ends_at > from`.

Default ACL đã bị thu hồi có chủ ý nên sau khi chạy migration bằng direct migration
role, migration owner phải cấp đúng quyền cần cho Core API runtime:

```sql
REVOKE ALL PRIVILEGES
ON TABLE tutorhub.calendar_display_preferences
FROM tutorhub_runtime;

GRANT SELECT, INSERT, UPDATE
ON TABLE tutorhub.calendar_display_preferences
TO tutorhub_runtime;
```

Không cấp `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, ownership hoặc schema `CREATE`.
Runtime đã có `SELECT` trên các bảng nguồn `tenants`, `memberships`, `users`, `classes`,
`class_enrollments` và `class_sessions` từ các migration trước; không mở rộng thêm quyền
ghi lên source chỉ để phục vụ Calendar. Xác minh exact privilege sau grant:

```sql
SELECT
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.calendar_display_preferences', 'SELECT'
  ) AS runtime_select,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.calendar_display_preferences', 'INSERT'
  ) AS runtime_insert,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.calendar_display_preferences', 'UPDATE'
  ) AS runtime_update,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.calendar_display_preferences', 'DELETE'
  ) AS runtime_delete,
  has_table_privilege(
    'tutorhub_runtime', 'tutorhub.calendar_display_preferences', 'TRUNCATE'
  ) AS runtime_truncate;
```

Kết quả bắt buộc là `true, true, true, false, false`. Smoke tiếp theo phải chứng minh
read projection bị giới hạn tenant/source permission và preference update CAS trả `409`
khi version cũ. Application rollback giữ schema 17 là đường ưu tiên. Down `17 -> 16`
xóa preference Calendar và index đọc; chỉ chạy trên disposable/test hoặc sau khi đánh
giá mất dữ liệu preference.

## Recurrence series, exception và runtime grants cho migration 000018/000019

Migration `000018` tạo `class_session_series` và `class_session_exceptions`, đồng thời
gắn `series_id`, `occurrence_key` và civil-time identity vào `class_sessions`.
Migration `000019` thêm `ical_uid`/`sequence` contract và
`class_session_mutation_receipts`. Cả ba bảng mới đều `REVOKE ALL FROM PUBLIC`; source
không hardcode tên runtime role.

Sau khi chạy migration bằng direct migration role, thay `tutorhub_runtime` bằng role
runtime thực tế rồi cấp đúng ma trận dưới đây:

```sql
REVOKE ALL PRIVILEGES
ON TABLE
  tutorhub.class_session_series,
  tutorhub.class_session_exceptions,
  tutorhub.class_session_mutation_receipts
FROM tutorhub_runtime;

GRANT SELECT, INSERT, UPDATE
ON TABLE
  tutorhub.class_session_series,
  tutorhub.class_session_exceptions
TO tutorhub_runtime;

GRANT SELECT, INSERT
ON TABLE tutorhub.class_session_mutation_receipts
TO tutorhub_runtime;
```

Không cấp `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, ownership hoặc schema
`CREATE`. Cancel occurrence/series là tombstone hoặc `UPDATE`; receipt là append-only
để replay idempotent. Cleanup exception/receipt và hard delete series không thuộc quyền
Core API runtime.

Runtime không được đọc receipt bằng `SELECT ... FOR UPDATE` vì PostgreSQL yêu cầu quyền
`UPDATE` cho khóa hàng này. Mutation cùng series được tuần tự hóa bằng khóa trên series
row; primary key của receipt tiếp tục chặn idempotency collision.

Xác minh effective privilege bằng migration connection; kết quả bắt buộc theo thứ tự
là `true,true,true,false,false` cho series và exceptions, và
`true,true,false,false,false` cho receipts:

```sql
SELECT
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_series', 'SELECT') AS series_select,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_series', 'INSERT') AS series_insert,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_series', 'UPDATE') AS series_update,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_series', 'DELETE') AS series_delete,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_series', 'TRUNCATE') AS series_truncate,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_exceptions', 'SELECT') AS exception_select,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_exceptions', 'INSERT') AS exception_insert,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_exceptions', 'UPDATE') AS exception_update,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_exceptions', 'DELETE') AS exception_delete,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_exceptions', 'TRUNCATE') AS exception_truncate,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_mutation_receipts', 'SELECT') AS receipt_select,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_mutation_receipts', 'INSERT') AS receipt_insert,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_mutation_receipts', 'UPDATE') AS receipt_update,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_mutation_receipts', 'DELETE') AS receipt_delete,
  has_table_privilege('tutorhub_runtime', 'tutorhub.class_session_mutation_receipts', 'TRUNCATE') AS receipt_truncate;
```

Sau grant phải chạy focused recurring integration/smoke bằng runtime URL: create series,
read overlay, edit one/following/all, cancel tombstone, stale `409`, changed-payload
idempotency conflict, cross-tenant concealment và one-time/recurring half-open conflict.
Không in connection string, token hoặc dữ liệu fixture ra terminal/artifact. Application
rollback giữ schema 19 là đường ưu tiên; down `19 -> 18` chỉ chạy trên disposable/test
và sau khi đã đánh giá mất receipt/UID.

## Working schedule, participation và delivery boundary 000020/000021

Migration `000020` tạo working schedule tenant/user-scoped, weekly/special-hour
interval và holiday/out-of-office exception; đồng thời bổ sung audience authority cho
session/series, encrypted external recipient, attendee/RSVP state, immutable invitation
revision/recipient snapshot, hashed RSVP capability và append-only participation receipt.
Các trigger/constraint giữ cap interval/exception, source scope, RSVP state, token
expiry/revoke và snapshot immutability.

Migration `000021` làm rõ delivery boundary: invitation revision là encrypted immutable
business/audience snapshot, không phải delivery ledger hoặc rendered MIME. Revision-level
`method` phải `NULL` cho snapshot mới; P3-05A mới suy `REQUEST`/`CANCEL` theo recipient
từ audience diff và source lifecycle. Migration cũng cho phép protected display name
một ký tự theo kích thước envelope AES-GCM thực tế.

P3-02C đã chuyển sang `DONE` ngày 2026-07-30 sau khi staging acceptance đạt. Neon
staging ở `21 false`; migration `000020/000021`, exact Core API runtime ACL, smoke
PostgreSQL và các probe trong
[`P3_02C_STAGING_ACCEPTANCE.md`](P3_02C_STAGING_ACCEPTANCE.md) đều đã có bằng chứng.
Các lần thay đổi database sau này vẫn phải dùng direct migration role, cấp đúng
least-privilege matrix và không in URL/credential, raw capability, email hoặc
decrypted snapshot ra terminal/artifact.

Application rollback giữ schema 21 là đường ưu tiên sau khi forward thành công. Database
down `21 -> 20 -> 19` chỉ chạy trên disposable/test hoặc sau khi dừng runtime liên quan,
đánh giá dữ liệu participation/snapshot và có backup/restore plan.

## Availability Poll, Study Meeting và hard-retention purge 000022/000023

Migration `000022` tạo các bảng tenant-scoped sau:

- `availability_polls`;
- `availability_poll_slots`;
- `availability_poll_participants`;
- `availability_poll_capabilities`;
- `availability_poll_responses`;
- `availability_poll_answers`;
- `availability_poll_mutation_receipts`;
- `study_meetings`.

Migration đồng thời mở rộng feature/quota constraint cho `availability_polls`, poll
active/range/slot/participant/create/capability-create và Study Meeting active/create-rate.
Mọi tenant/class/participant/capability/response relation dùng composite integrity; raw
capability token không được lưu. `availability_poll_mutation_receipts` là append-only.

Migration `000023` không đổi schema nghiệp vụ. Đây là forward-only security correction:
purge function chuyển sang `SECURITY DEFINER`, dùng `search_path = pg_catalog, pg_temp`,
schema-qualify mọi application relation, không dynamic SQL và revoke `PUBLIC EXECUTE`.
Down `000023` chỉ gỡ purge function để fail closed, không phục hồi invoker contract đã lỗi
và không xóa dữ liệu `000022`. Lượt acceptance hiện tại không chạy rollback này.

`retention_until` là hard-retention boundary, không phải deadline worker:

- poll `draft/open/closed` neo boundary tối đa 180 ngày sau `deadline_at`;
- poll `finalized/cancelled` neo boundary tối đa 180 ngày sau terminal transition;
- maintenance purge có thể xóa poll ở mọi lifecycle khi boundary đã tới. Nó không đổi
  status, không auto-close, không ghi outbox/delivery và không thuộc P3-02D-B;
- index `(retention_until, tenant_id, id)` bao phủ mọi lifecycle để batch purge không
  suy giảm thành full-table scan khi số poll bỏ quên tăng;
- trước khi xóa poll, function đặt `study_meetings.source_poll_id = NULL`; các poll child
  còn lại phải bị xóa qua FK cascade.

### Exact Core API runtime grants

Migration revoke `PUBLIC` nhưng không tự cấp role deployment. Chạy bằng migration owner,
thay `tutorhub_runtime` nếu staging dùng tên khác:

```sql
BEGIN;

GRANT USAGE ON SCHEMA tutorhub TO tutorhub_runtime;

REVOKE ALL PRIVILEGES ON FUNCTION
    tutorhub.purge_expired_availability_polls(integer)
FROM tutorhub_runtime;

REVOKE ALL PRIVILEGES ON TABLE
    tutorhub.availability_polls,
    tutorhub.availability_poll_slots,
    tutorhub.availability_poll_participants,
    tutorhub.availability_poll_capabilities,
    tutorhub.availability_poll_responses,
    tutorhub.availability_poll_answers,
    tutorhub.availability_poll_mutation_receipts,
    tutorhub.study_meetings
FROM tutorhub_runtime;

GRANT SELECT, INSERT, UPDATE ON TABLE
    tutorhub.availability_polls,
    tutorhub.availability_poll_slots,
    tutorhub.availability_poll_participants,
    tutorhub.availability_poll_capabilities,
    tutorhub.availability_poll_responses,
    tutorhub.availability_poll_answers,
    tutorhub.study_meetings
TO tutorhub_runtime;

GRANT SELECT, INSERT ON TABLE
    tutorhub.availability_poll_mutation_receipts
TO tutorhub_runtime;

COMMIT;
```

Core API runtime tuyệt đối không nhận `DELETE` trên bất kỳ bảng migration `000022` nào,
không nhận `EXECUTE` purge function và không nhận `UPDATE/DELETE` mutation receipt.
Deployment probe phải tính cả quyền kế thừa qua role membership, không chỉ đọc row grant.

### Exact maintenance purge grants

Sau migration `000023`, function `tutorhub.purge_expired_availability_polls(integer)` là
hardened `SECURITY DEFINER`, dùng `FOR UPDATE SKIP LOCKED` và trả số poll đã xóa. Chỉ cấp
entry point cho dedicated maintenance role; ví dụ dưới dùng
`tutorhub_poll_maintenance` làm placeholder cho exact role đã được provision:

```sql
BEGIN;

REVOKE ALL PRIVILEGES ON SCHEMA tutorhub FROM tutorhub_poll_maintenance;
GRANT USAGE ON SCHEMA tutorhub TO tutorhub_poll_maintenance;

REVOKE ALL PRIVILEGES ON TABLE
    tutorhub.availability_polls,
    tutorhub.availability_poll_slots,
    tutorhub.availability_poll_participants,
    tutorhub.availability_poll_capabilities,
    tutorhub.availability_poll_responses,
    tutorhub.availability_poll_answers,
    tutorhub.availability_poll_mutation_receipts,
    tutorhub.study_meetings
FROM tutorhub_poll_maintenance;

-- Revoke the column grants used by the old 000022 invoker contract.
REVOKE SELECT (tenant_id, id, retention_until)
ON TABLE tutorhub.availability_polls
FROM tutorhub_poll_maintenance;

REVOKE SELECT (tenant_id, source_poll_id), UPDATE (source_poll_id)
ON TABLE tutorhub.study_meetings
FROM tutorhub_poll_maintenance;

REVOKE ALL PRIVILEGES ON FUNCTION
    tutorhub.purge_expired_availability_polls(integer)
FROM tutorhub_poll_maintenance;

GRANT EXECUTE ON FUNCTION
    tutorhub.purge_expired_availability_polls(integer)
TO tutorhub_poll_maintenance;

COMMIT;
```

Maintenance không cần và không được có table/column privilege trực tiếp trên bất kỳ bảng
`000022` nào; function owner thực hiện lock/detach/delete theo body đã review. Exact-login
acceptance phải chứng minh function kích hoạt FK cascade, còn direct `SELECT`, `UPDATE` và
`DELETE` của maintenance login đều fail. Nếu deployment cần mở thêm quyền để làm smoke
xanh, dừng rollout và review function/ownership thay vì cấp wildcard.

Batch hợp lệ là `1..1000`, mặc định `100`. `NULL`, `0`, số âm và `>1000` phải fail với
SQLSTATE `22023`; không tự chuyển `NULL` thành default. Chạy nhiều batch bounded cho tới
khi trả `0`, có rate/transaction monitoring phù hợp, không gọi từ request path Core API:

```sql
SELECT tutorhub.purge_expired_availability_polls(100);
```

### ACL và cascade acceptance tối thiểu

Chạy các probe sau bằng migration owner sau khi cấp role. Mọi cột `*_must_be_false` phải
`false`; hai cột `*_must_be_true` phải `true`:

```sql
SELECT
    has_function_privilege(
        'tutorhub_runtime',
        'tutorhub.purge_expired_availability_polls(integer)',
        'EXECUTE'
    ) AS runtime_execute_must_be_false,
    has_table_privilege(
        'tutorhub_runtime',
        'tutorhub.availability_polls',
        'DELETE'
    ) AS runtime_poll_delete_must_be_false,
    has_schema_privilege(
        'tutorhub_poll_maintenance',
        'tutorhub',
        'USAGE'
    ) AS maintenance_schema_usage_must_be_true,
    has_function_privilege(
        'tutorhub_poll_maintenance',
        'tutorhub.purge_expired_availability_polls(integer)',
        'EXECUTE'
    ) AS maintenance_execute_must_be_true,
    has_schema_privilege(
        'tutorhub_poll_maintenance',
        'tutorhub',
        'CREATE'
    ) AS maintenance_schema_create_must_be_false,
    has_table_privilege(
        'tutorhub_poll_maintenance',
        'tutorhub.availability_polls',
        'DELETE'
    ) AS maintenance_poll_delete_must_be_false,
    has_any_column_privilege(
        'tutorhub_poll_maintenance',
        'tutorhub.availability_polls',
        'SELECT'
    ) AS maintenance_poll_select_must_be_false,
    has_any_column_privilege(
        'tutorhub_poll_maintenance',
        'tutorhub.study_meetings',
        'UPDATE'
    ) AS maintenance_source_update_must_be_false;
```

Probe thêm `pg_proc.prosecdef = true`, exact
`proconfig = ARRAY['search_path=pg_catalog, pg_temp']`, function owner khác runtime và
maintenance login, owner không phải superuser, cùng `PUBLIC EXECUTE = false`. Maintenance
login phải có `CREATE` trên schema `tutorhub` bằng `false`.

Ngoài probe metadata, đăng nhập **đúng maintenance role** trên disposable database và
chứng minh:

1. batch `1` xóa đúng một poll tới hard-retention boundary;
2. Study Meeting outcome còn tồn tại nhưng `source_poll_id` thành `NULL`;
3. slot/participant/capability/response/answer/receipt của poll bị cascade sạch;
4. poll chưa tới boundary không bị xóa;
5. `NULL`, `0`, `1001` đều bị từ chối;
6. role không thể `SELECT`, `UPDATE` hoặc `DELETE` trực tiếp trên poll/Study Meeting/child;
   Core API runtime không thể gọi function hoặc xóa poll.

Không chạy purge acceptance trên shared production hoặc dữ liệu người dùng thật.

## Conversation core 000024

Migration `000024` tạo `conversations` và `conversation_members`, đồng thời thêm feature
key `conversations`. Mỗi direct conversation giữ đúng canonical pair
`direct_user_low_id < direct_user_high_id`; partial unique index chặn duplicate khi hai
phía create đồng thời. Mỗi class có tối đa một conversation qua partial unique index.
Class không snapshot roster vào `conversation_members`: quyền đọc/ghi luôn được tính lại
từ owner và `class_enrollments` authoritative. Archive giữ conversation để đọc nhưng
không cấp `chat.send`; feature emergency-off chỉ chặn create và không xóa/ẩn history.

Migration revoke `PUBLIC` và không hardcode tên role môi trường. Sau khi forward bằng
migration owner, provision exact Core API runtime role như sau, thay
`tutorhub_runtime` bằng role thật của môi trường:

```sql
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE
    tutorhub.conversations,
    tutorhub.conversation_members
FROM tutorhub_runtime;

GRANT SELECT, INSERT ON TABLE
    tutorhub.conversations,
    tutorhub.conversation_members
TO tutorhub_runtime;

COMMIT;
```

Ở gate P3-06/version 24, runtime role không được nhận `UPDATE`, `DELETE`, `TRUNCATE`,
`REFERENCES`, `TRIGGER` hoặc ownership trên hai bảng này. Sau migration `000025`, chỉ
`conversations.updated_at` được nhận column-level `UPDATE` như phần kế tiếp; bảng
`conversation_members` vẫn không có update path. API chỉ ghi hai `conversation_members`
do server resolve; request direct chỉ nhận exact target-member email và không nhận
participant ID/array.
`conversation_members` không phải nguồn authorization: direct access vẫn kiểm tra canonical
pair trên `conversations`, còn class access luôn lấy từ owner/enrollment authoritative.
P3-07 không được tin hoặc mở generic mutation cho bảng này nếu chưa giữ đúng invariant
hai direct member/không snapshot class roster và bổ sung DB enforcement khi xuất hiện write
path mới.
Audit `conversation.created.v1` chỉ append khi insert conversation mới thực sự thắng;
replay canonical không tạo audit hoặc side effect thứ hai. P3-06 không tạo message,
outbox delivery, notification hoặc realtime transport.

## Persistent message và read marker 000025

Migration `000025` tạo `messages`, `tenant_message_usage` và `message_receipts`, mở rộng
quota typed với `messages_per_tenant` cùng `message_sends_per_hour`, rồi revoke `PUBLIC`.
Message dùng positive sequence cục bộ theo conversation, unique idempotency key theo
tenant/author, request fingerprint 32 byte và lifecycle `active/deleted`. Delete là column
update xóa content và giữ tombstone; runtime không có SQL `DELETE`. Read marker tham chiếu
exact message `(tenant_id, conversation_id, sequence, id)` và chỉ tiến về phía trước.
Storage capacity reserve/increment `tenant_message_usage` O(1) trong cùng send transaction,
dưới tenant advisory lock; rollback/replay/conflict không được làm counter tăng.

Migration không hardcode role môi trường. Sau forward, migration owner phải provision
exact Core API runtime role; thay `tutorhub_runtime` bằng role thật:

```sql
BEGIN;

GRANT USAGE ON SCHEMA tutorhub TO tutorhub_runtime;
REVOKE CREATE ON SCHEMA tutorhub FROM tutorhub_runtime;

REVOKE ALL PRIVILEGES ON TABLE
    tutorhub.conversations,
    tutorhub.conversation_members,
    tutorhub.messages,
    tutorhub.tenant_message_usage,
    tutorhub.message_receipts,
    tutorhub.room_conversation_settings,
    tutorhub.message_attachments,
    tutorhub.message_embeds,
    tutorhub.message_reactions,
    tutorhub.message_reaction_mutations,
    tutorhub.message_polls,
    tutorhub.message_poll_options,
    tutorhub.message_poll_votes,
    tutorhub.message_pins,
    tutorhub.message_user_marks,
    tutorhub.class_conversation_settings,
    tutorhub.conversation_reaction_reads,
    tutorhub.member_presence,
    tutorhub.conversation_nicknames
FROM tutorhub_runtime;

REVOKE ALL PRIVILEGES ON TABLE
    tutorhub.conversations,
    tutorhub.conversation_members,
    tutorhub.messages,
    tutorhub.tenant_message_usage,
    tutorhub.message_receipts,
    tutorhub.room_conversation_settings,
    tutorhub.message_attachments,
    tutorhub.message_embeds,
    tutorhub.message_reactions,
    tutorhub.message_reaction_mutations,
    tutorhub.message_polls,
    tutorhub.message_poll_options,
    tutorhub.message_poll_votes,
    tutorhub.message_pins,
    tutorhub.message_user_marks,
    tutorhub.class_conversation_settings,
    tutorhub.conversation_reaction_reads,
    tutorhub.member_presence,
    tutorhub.conversation_nicknames
FROM PUBLIC;

GRANT SELECT, INSERT ON TABLE
    tutorhub.conversations,
    tutorhub.conversation_members,
    tutorhub.messages,
    tutorhub.tenant_message_usage,
    tutorhub.message_receipts,
    tutorhub.room_conversation_settings,
    tutorhub.message_attachments,
    tutorhub.message_embeds,
    tutorhub.message_reactions,
    tutorhub.message_reaction_mutations,
    tutorhub.message_polls,
    tutorhub.message_poll_options,
    tutorhub.message_poll_votes,
    tutorhub.message_pins,
    tutorhub.message_user_marks,
    tutorhub.class_conversation_settings,
    tutorhub.conversation_reaction_reads,
    tutorhub.member_presence,
    tutorhub.conversation_nicknames
TO tutorhub_runtime;

GRANT UPDATE (updated_at, activity_seq)
ON TABLE tutorhub.conversations
TO tutorhub_runtime;

GRANT UPDATE (
    content, state, version, edited_at, deleted_at, updated_at,
    deletion_kind, deleted_by_user_id, change_seq
)
ON TABLE tutorhub.messages
TO tutorhub_runtime;

GRANT UPDATE (message_count, updated_at)
ON TABLE tutorhub.tenant_message_usage
TO tutorhub_runtime;

GRANT UPDATE (last_read_sequence, last_read_message_id, updated_at)
ON TABLE tutorhub.message_receipts
TO tutorhub_runtime;

GRANT UPDATE (participant_chat_enabled, updated_by_user_id, updated_at)
ON TABLE tutorhub.room_conversation_settings
TO tutorhub_runtime;

GRANT UPDATE (message_id, state, inline_bytes, updated_at)
ON TABLE tutorhub.message_attachments
TO tutorhub_runtime;

GRANT UPDATE (tap_count, first_reacted_at, last_tapped_at, updated_at)
ON TABLE tutorhub.message_reactions
TO tutorhub_runtime;

GRANT UPDATE (state, closed_at, closed_by_user_id, close_reason, updated_at)
ON TABLE tutorhub.message_polls
TO tutorhub_runtime;

GRANT UPDATE (option_indexes, updated_at)
ON TABLE tutorhub.message_poll_votes
TO tutorhub_runtime;

GRANT UPDATE (
    state, pinned_by_user_id, pinned_at, unpinned_by_user_id, unpin_reason, updated_at
)
ON TABLE tutorhub.message_pins
TO tutorhub_runtime;

GRANT UPDATE (starred, starred_at, hidden, hidden_at, updated_at)
ON TABLE tutorhub.message_user_marks
TO tutorhub_runtime;

GRANT UPDATE (allow_member_pins, updated_by_user_id, updated_at)
ON TABLE tutorhub.class_conversation_settings
TO tutorhub_runtime;

GRANT UPDATE (seen_at, updated_at)
ON TABLE tutorhub.conversation_reaction_reads
TO tutorhub_runtime;

GRANT UPDATE (last_active_at, share_presence, updated_at)
ON TABLE tutorhub.member_presence
TO tutorhub_runtime;

GRANT UPDATE (nickname, updated_at)
ON TABLE tutorhub.conversation_nicknames
TO tutorhub_runtime;

-- MSG-UX-POLISH-01 room_session_at / room_ended_at & room document retention:
GRANT SELECT (opened_at, ended_at, cancelled_at)
ON TABLE tutorhub.media_spaces
TO tutorhub_runtime;

COMMIT;
```

Không cấp table-level `UPDATE`. Runtime không được `DELETE`, `TRUNCATE`, `REFERENCES`,
`TRIGGER`, ownership hoặc membership trong migration role. `conversation_members` không
có column update grant; `request_fingerprint`, author, conversation, sequence, client ID
và created timestamp đều immutable qua runtime. `tenant_message_usage` chỉ có
`UPDATE(message_count, updated_at)` cho reservation nội bộ dưới tenant advisory lock;
không có generic API mutation. Khi remediation một role đã từng được provision khác
allowlist, phải revoke cả stale column `UPDATE/REFERENCES` trước block trên.
Exact defensive SQL, zero-row table/column probe và owner preflight nằm tại
[`P3_07A_STAGING_ACCEPTANCE.md`](P3_07A_STAGING_ACCEPTANCE.md).

P3-07A không tạo audit/outbox/notification event cho mỗi send/read và không lưu message
body trong audit, outbox, log, metric, error hoặc cursor. Feature `conversations` tắt chỉ
chặn send/edit/delete mới; committed history, self read marker và identical replay không
mutation vẫn đọc được. Realtime/delivery tiếp tục thuộc P3-07B.

## Chạy migration

Tạo `.env.local` từ `.env.example` và điền migration, API, worker cùng poll-maintenance URL
đúng role. File này đã được Git ignore; không in URL ra terminal, issue, log hoặc tài liệu.

Nạp biến môi trường trong PowerShell mà không in giá trị:

```powershell
Get-Content .env.local | ForEach-Object {
  $line = $_.Trim()
  if ($line -and -not $line.StartsWith('#')) {
    $parts = $line -split '=', 2
    if ($parts.Count -eq 2) {
      Set-Item -Path "Env:$($parts[0].Trim())" -Value $parts[1].Trim()
    }
  }
}
```

Sau đó chạy:

```powershell
pnpm db:version
pnpm db:migrate
pnpm db:version
```

Sau khi áp dụng toàn bộ migration trong source hiện tại lên database được phép, kết quả mục tiêu
là `31 false`. P4-01 đã chạy disposable/shared `28 false -> 29 false -> 29 false`; P4-02 tiếp tục
forward-only `29 false -> 30 false -> 30 false`. P4-03 không có migration và chỉ reprovision/probe
exact ACL ở ledger `30 false`. P4-04 disposable và shared đã PASS forward-only
`30 false -> 31 false -> 31 false`, exact ACL/read-only snapshot và final ledger `31 false`. Không
rollback; shared chỉ được forward sau disposable report, exact CI/security và owner approval.
Neon disposable P3-07A đã đạt chuỗi forward-only
`24 false -> 25 false -> 25 false`, exact ACL và focused/full PostgreSQL gates theo
[`P3_07A_STAGING_ACCEPTANCE.md`](P3_07A_STAGING_ACCEPTANCE.md).
Shared Neon đã được owner phê duyệt và forward-only ngày 2026-08-05 qua chuỗi
`24 false -> 25 false -> 25 false`; exact runtime ACL, `PUBLIC` zero-grant và role safety
PASS. Không chạy mutation/concurrency fixture suite trên shared.
Không chạy database rollback thêm cho P3-02D-A. Emergency down `000023` chỉ disable purge
function; down `000022` mới phá hủy poll/Study Meeting data. Recovery ưu tiên application
rollback hoặc migration forward mới.
Không chạy rollback `000025` trong acceptance P3-07A; lỗi sau forward phải được xử lý bằng
application rollback/fail-closed hoặc một forward migration reviewed.

## Kiểm thử

Unit test và static verification:

```powershell
pnpm verify
```

Integration test bằng PostgreSQL thật:

```powershell
pnpm test:integration
```

P3-03/P3-04/P3-02A phải kiểm tra riêng migrate `14 -> 15 -> 16 -> 17`, rollback
`17 -> 16`, rollback `16 -> 15`, rollback tiếp `15 -> 14`, rồi migrate lại tới `17`;
nullable `tenant_id`, writer insert shape cũ và feature-control constraint qua mỗi
version phải còn tương thích. PostgreSQL worker
suite phải chứng minh nhiều replica claim bằng
`FOR UPDATE SKIP LOCKED`, fencing token chặn stale owner, crash/lease-expiry reclaim,
retry/backoff, duplicate idempotency, permanent/max-attempt dead-letter và graceful
shutdown. Không dùng database down để test dead-letter bằng cách biến row terminal thành
pending; rollback guard được verify riêng và fixture worker phải chạy trên database CI
tạm thời.

P3-02B/P3-02C phải kiểm tra tiếp migrate `17 -> 18 -> 19 -> 20 -> 21`, rollback
`21 -> 20 -> 19`, migrate lại tới `21`, exact runtime ACL, snapshot immutability,
capability expiry/revoke, concurrent RSVP, cancellation lifecycle và
cross-tenant/cross-class concealment. Local compile/test không thay thế PostgreSQL staging
evidence.

P3-02D-A đã kiểm tra historical sequence `21 -> 22 -> 21 -> 22` trên disposable; không
rollback thêm. Forward `22 -> 23` và migrate idempotent đều PASS ở `23 false`; exact Core
API/maintenance ACL; poll ownership/quota/isolation/capability lifecycle; Study Meeting
conflict/quota; public capability expiry/revoke/rate/privacy; hard-retention batch validation
và parent/FK cascade đều đã có PostgreSQL evidence PASS. Shared staging, authenticated
browser/API và manual NVDA acceptance cũng PASS.

P3-06 đã forward `23 -> 24` trên disposable mà không rollback `000022/000023`; rerun giữ
`24 false`. Exact runtime ACL, canonical direct và one-class create dưới concurrency,
authoritative active membership/enrollment, archived-class read-only, feature-off history,
cross-tenant concealment và audit-once đều PASS bằng PostgreSQL thật. Shared staging sau đó
cũng được forward-only tới `24 false`, re-provision exact ACL và hoàn tất acceptance trên
exact P3-06 candidate.

P3-07A có unit/HTTP và integration test cho message idempotency/conflict,
cross-conversation race, author CAS/tombstone, stable keyset pagination, monotonic self-read,
bounded unread, direct/class authorization, tenant isolation, quota/rate, exact column ACL
và audit/outbox privacy. Disposable PostgreSQL đã chứng minh O(1)
`tenant_message_usage` reserve, PK/FK/check constraint, cascade, 4.096-row bounded query
plan, rollback/no-drift sau replay/quota/rate failure và database-error detail sanitization.
Exact ACL và full conversation suite 5/5, zero `SKIP`, đều PASS; final ledger disposable
giữ `25 false`. Shared staging cũng đã forward-only tới `25 false`, migrate lặp idempotent,
re-provision exact ACL và hoàn tất controlled authenticated acceptance trên exact candidate
`a21ec385`; không rollback.

P3-08 adds forward migration `000026`: `content_files` stores class-scoped metadata,
opaque object keys, idempotency fingerprints, the reserved lifecycle
`pending/uploaded/processing/ready/rejected`, and immutable B2 finalize proof.
`tenant_file_usage` keeps O(1) file count plus reserved/committed bytes. The runtime role
receives table `SELECT` and exact column-level `INSERT/UPDATE` only; it receives no table
`INSERT/UPDATE`, `DELETE`, or P3-10 processing columns. Migration, disposable ACL, and
PostgreSQL gates are recorded in `docs/P3_08_STAGING_ACCEPTANCE.md`. P3-08 is `VERIFY` after
the disposable gates passed; shared staging remains unmigrated at this checkpoint.

P3-09 adds forward migration `000027_version_bound_file_finalize`. B2 S3 presigned PUT does
not return or enforce a trustworthy SHA-256, so migration `000027` clears the unverified
stored checksum claim from existing `uploaded/processing` rows and changes the lifecycle
constraint: pending/uploaded/processing have no stored checksum, while `ready` requires the
verified stored SHA-256 to equal the expected digest. Finalize persists exact-version
size/MIME/ETag only; P3-10 must stream-hash and scan the immutable version before `ready`.
The Core API runtime ACL therefore no longer includes `UPDATE(stored_checksum_sha256)`.
Disposable forward-only `26 false -> 27 false -> 27 false`, exact ACL and PostgreSQL content
integration passed; shared staging remains `25 false`.

P3-09 multipart adds forward migration `000028_content_file_multipart_uploads`: durable private
provider upload ownership plus issued part number/length manifests. Core API receives SELECT
and exact column INSERT/UPDATE only; the parts table has no UPDATE because the locked parent
session serializes part issuance and completion. Disposable owner/runtime preflight and
forward-only `27 false -> 28 false` passed; the full content integration suite proved tenant/
creator isolation, single-PUT barrier, part replay conflict, exact completion, abort and expiry.
Final disposable remains `28 false`. Shared staging was later forwarded `25 false -> 28 false`,
re-provisioned idempotently with the exact four-table ACL and passed all three content PostgreSQL
integration tests using the real runtime login. B2 browser CORS/lifecycle was provisioned with a
separate temporary admin key and read back idempotently. Single/multipart provider smoke passed
CORS/exposed ETag, complete, exact-version GET, explicit abort and cleanup. Final candidate
`d6365b5` is live on Render/Cloudflare with file uploads forced off until P3-10.

P4-01 adds forward migration `000029_classroom_media_spaces`: hai feature mặc định off, bốn
media quota và sáu relation `media_spaces`, `media_room_instances`, `media_space_members`,
`media_admission_requests`, `media_participant_sessions`, `media_space_mutation_receipts`.
Source union chỉ lưu ClassSession/occurrence/StudyMeeting; instant command phải tạo/bind
StudyMeeting. P4-01 chỉ cấp runtime exact column SELECT/INSERT/UPDATE cho space,
room-instance intent và mutation receipt; member/participant chỉ có exact column SELECT,
admission zero-grant. Không có LiveKit token, provider call hoặc webhook. Exact
forward/ACL/probe nằm tại
[`P4_01_STAGING_ACCEPTANCE.md`](P4_01_STAGING_ACCEPTANCE.md). Tại checkpoint 2026-08-09,
disposable đã PASS forward-only `28 false -> 29 false -> 29 false`, exact ACL và full media
PostgreSQL integration. Exact candidate đã PASS CI/security; shared đã PASS forward-only
`28 false -> 29 false -> 29 false`, exact ACL và focused ACL integration. Cả hai final ledger
giữ `29 false`, không rollback.

P4-02 adds forward migration `000030_room_instance_livekit_binding`: RoomInstance nhận opaque
provider room/SID lifecycle, ParticipantSession nhận opaque provider identity và exact attempt
binding, signed webhook dùng replay receipt riêng. Runtime chỉ có exact column SELECT/INSERT/UPDATE;
provider receipt không lộ raw payload/identifier và legacy receipt vẫn zero-grant. Disposable/shared
đều PASS forward-only `29 false -> 30 false -> 30 false`, owner/runtime separation, exact ACL và
focused PostgreSQL gates; không rollback. Chi tiết tại
[`P4_02_STAGING_ACCEPTANCE.md`](P4_02_STAGING_ACCEPTANCE.md).

P4-03 không có migration. Canonical join-attempt dùng `media_admission_requests` và exact
`media_participant_sessions`; runtime không được `INSERT(joining_at)` và chỉ được
`UPDATE(joining_at)` trong credential transition. Exact disposable lifecycle/concurrency/quota/
privacy/join-attempt/provider gates PASS; shared chỉ reprovision exact ACL và chạy focused read-only
probe, không fixture/migration/rollback. Exact deploy/live acceptance giữ ledger `30 false` và bảy
media relation `0 -> 0`; hai media feature tiếp tục force-off. Chi tiết tại
[`P4_03_STAGING_ACCEPTANCE.md`](P4_03_STAGING_ACCEPTANCE.md).

P4-04 adds forward migration `000031_media_lobby_admission_restore`: mở rộng exact operation
allowlist của `media_space_mutation_receipts` cho member invite/revoke/restore và admission
admit/deny/cancel/restore; thêm `rejoin_restored_at`/`rejoin_restored_by`, same-tenant membership FK,
consistency check và partial index cho removed participant chưa explicit restore. Restore không
revive terminal ParticipantSession. Runtime ACL candidate chỉ có exact column grants cần cho
lobby/admission/member flow; không `DELETE`, DDL, ownership, migration role hoặc broad table grant.
Source/local, disposable và exact CI/security gates đã PASS. Disposable rồi shared đều được
forward-only `30 false -> 31 false -> 31 false`; exact/default ACL, lobby/admission/invite race,
lifecycle/RoomInstance và shared read-only snapshot gates PASS. Không chạy shared mutation/provider
fixture, không rollback; snapshot trước/sau live giống hệt ở ledger `31 false` và media feature off.
Chi tiết tại [`P4_04_STAGING_ACCEPTANCE.md`](P4_04_STAGING_ACCEPTANCE.md).

P4-06 đã forward migration `000032_media_participant_signals`: thêm projection/signal/roster counter
cho RoomInstance, opaque `participant_key` + `roster_sequence` cho ParticipantSession và ba relation
tenant-scoped `media_participant_hand_states`, `media_reaction_events`,
`media_signal_mutation_receipts`. Hand là bounded durable state (`is_raised`) và chỉ dùng exact column
`UPDATE`; reaction có exact visible TTL 10 giây; receipt không lưu nội dung riêng tư/provider ID và
có hard retention 24 giờ. Hai maintenance function `purge_expired_media_reactions(integer)` và
`purge_expired_media_signal_receipts(integer)` dùng static `SECURITY DEFINER`, batch 1..1000 và
`FOR UPDATE SKIP LOCKED`; principal maintenance hiện có chỉ nhận exact `EXECUTE`, runtime/PUBLIC
không có direct table `DELETE`.
Runtime candidate chỉ cần exact column ACL trên relation media mới/cột mới. Repository P4-06 chỉ đọc
`users(id, display_name)` nhưng giữ nguyên table `SELECT` dùng chung đã được các phase trước chấp nhận;
`rate_limit_windows` giữ exact SELECT/INSERT/UPDATE, không revoke phá vỡ module khác. Source/local,
Neon disposable và shared staging đều PASS. Disposable read-only preflight
xác thực ba principal direct owner/direct maintenance/pooled runtime ở `31 false`; forward-only
`31 false -> 32 false -> 32 false`, exact runtime/PUBLIC/maintenance/dependency ACL, roster/signal
concurrency/tenant/privacy/rate-limit, 24 giờ replay và bounded retention purge/two-transaction
`SKIP LOCKED` đều PASS. Final postflight giữ `32 false`, media feature force-off, P4-06 side-effect
count `0`; branch được giữ lại và không rollback. Shared owner preflight, forward-only
`31 false -> 32 false -> 32 false`, exact ACL và final read-only snapshot đều PASS. Exact candidate
`d773641f796076b90f31a876ee840a427db43372` cũng PASS CI/security, deploy/live feature-off/privacy
và post-live no-side-effect acceptance; shared final giữ `32 false`.
Chi tiết tại
[`P4_06_STAGING_ACCEPTANCE.md`](P4_06_STAGING_ACCEPTANCE.md).

P4-07 đã forward migration `000033_media_moderation_commands`: tạo
`media_room_role_assignments` tenant/space/RoomInstance-scoped cho dynamic co-host lifecycle và mở
rộng `media_space_mutation_receipts` cho lock/unlock, promote/demote, mute/remove, exact target/result
versions cùng durable provider-effect status/lease/attempt. Receipt không lưu raw provider error hoặc
provider identifier mới; provider effect được reconcile qua authoritative binding sau khi claim.
Migration revoke toàn bộ quyền `PUBLIC` trên relation mới. Runtime chỉ nhận exact column-level
`SELECT/INSERT/UPDATE` cần cho assignment, moderation receipt và bounded reconcile; không có broad
table grant, `DELETE`, DDL hay ownership. Exact PUBLIC/maintenance/dependency ACL tiếp tục fail closed.
Disposable và shared đều PASS forward-only `32 false -> 33 false -> 33 false`, idempotent migrate,
exact ACL và read-only final gate. Shared final rồi post-live cùng giữ
`ledger=33 dirty=false media_features=false moderation_side_effects=0`. Exact runtime candidate
`2c309eabed9a4b8425f12895df071ee5f06edfb0` PASS Verify `31814509810`, Security `31814509808`,
Render deployment `dep-d9vjhvp5efls73ea5l3g` `Live`, Cloudflare Pages deployment
`1b935dc9-7498-4a3c-81c6-2571ca080c53` exact SHA success và live `16/16` + Admin feature-off/
conceal/accessibility/resource/log acceptance. Không rollback; disposable branch được giữ lại và
P4-11 physical/manual/load/outage gates vẫn deferred. Chi tiết tại
[`P4_07_STAGING_ACCEPTANCE.md`](P4_07_STAGING_ACCEPTANCE.md).

Với P2-05, cần kiểm tra riêng migrate 9 -> 10, rollback 10 -> 9, migrate lại 9 -> 10;
tenant-scoped FK/unique/state constraints; direct enroll và các transition; same-user
replay; concurrent join ở usage limit; atomic exhausted/expired state; archive guard;
active enrollment projection cho class/media; cross-tenant concealment và
transactional outbox. Local hiện mới compile integration-tag vì không nạp DB test env;
không coi đó là bằng chứng runtime PostgreSQL đã chạy.

P2-06 không đổi schema. PostgreSQL integration test bổ sung owner dedupe, pagination
không lặp/mất, UUID tie-break cho tên trùng, Unicode/literal-wildcard search, status
filter, role hierarchy/outbox redaction, projection API sau mutation, archived-class
guards và cross-class/cross-tenant denial. Integration-tag compile xanh local; runtime
chưa chạy vì không nạp DB test env và sẽ do CI PostgreSQL 17 xác nhận sau push.

P2-07 cần kiểm tra migrate 10 -> 11, rollback 11 -> 10, migrate lại 10 -> 11; trigger
append-only cho update/delete/truncate; metadata/IP/UA constraints; actor/tenant FK;
atomic business/outbox/audit; tenant A không query được audit tenant B; cursor bind mọi
filter và authoritative `audit.view`. Integration-tag compile xanh local; runtime
PostgreSQL chưa chạy vì không nạp DB test env.

CI tạo PostgreSQL 17 tạm thời, chạy migration từ database sạch rồi chạy integration
test. Test có transaction bao ngoài sẽ rollback toàn bộ. Concurrency test commit thật có
thể giữ fixture audit duy nhất đến khi database test tạm bị hủy; đây là hệ quả có chủ ý
của lịch sử append-only và không phải quy trình cleanup cho staging/production.

## P5-COLLAB-02 — whiteboard control-plane schema

Migration `000037_whiteboard_control_plane` là forward candidate đầu tiên của Phase 5. Migration chỉ
lưu PostgreSQL control-plane metadata: tenant/source/document binding, lifecycle/version,
current/revoke generation, capability policy, immutable snapshot catalog và bounded mutation
idempotency receipt. Excalidraw scene, Yjs operations/history, awareness và undo/redo không được lưu
trong PostgreSQL.

Năm relation mới đều có `tenant_id`, tenant-composite FK và `PUBLIC` revoke:

- `whiteboard_documents` — một document cho một `media_space`, lifecycle CAS và exact current
  generation FK;
- `whiteboard_document_generations` — immutable descriptor, pin Yjs `13.6.27` và Hocuspocus `4.6.0`;
- `whiteboard_capability_policies` — audience hữu hạn với `view/edit/present`;
- `whiteboard_snapshots` — immutable content-addressed B2 metadata, Excalidraw `0.18.1`, hash 32 byte,
  kích thước tối đa 64 MiB và retention private-alpha đúng 14 ngày;
- `whiteboard_document_mutation_receipts` — bounded command idempotency, không phải operation log.

Exact ACL candidate dùng column-level `INSERT/UPDATE`. Runtime chỉ có table-level `SELECT`; không có
table-level `INSERT/UPDATE/DELETE`. Generation/snapshot/receipt không thể `UPDATE/DELETE`. Maintenance
chỉ có schema `USAGE`, không có DML P5-COLLAB-02; bounded retention purge thuộc P5-COLLAB-07 và không
được pre-grant. Disposable acceptance và ba confirmation được ghi tại
[`P5_COLLAB_02_STAGING_ACCEPTANCE.md`](P5_COLLAB_02_STAGING_ACCEPTANCE.md).

Shared staging vẫn ở `36 false`; không được forward hoặc provision P5-COLLAB-02 ACL trước khi
disposable `36 -> 37 -> 37` và exact candidate CI/security PASS.

## ROOM-TOOLS-CODE-02A — code workspace collaboration schema (`000054`)

Migration `000054_code_workspace_collaboration` mở rộng ràng buộc `tenant_feature_overrides_key_valid` với
`classroom_code_tool` và `classroom_code_collaboration`, đồng thời tạo 5 bảng có `tenant_id`, khóa ngoại
tổng hợp theo `tenant_id` và `REVOKE ALL ON TABLE ... FROM PUBLIC`:

- `code_workspaces` — `UNIQUE (tenant_id, media_space_id)`, vòng đời `created|open|suspended|closed`, CAS `version`, `current_generation`, `revoke_generation`;
- `code_workspace_generations` — khóa mô tả bất biến `^cw_[A-Za-z0-9_-]{22,125}$`, pin `yjs 13.6.27` và `hocuspocus 4.6.0`;
- `code_workspace_checkpoints` — checkpoint Yjs nén tối đa `524288` byte (`512 KiB`), `checksum` 32 byte, `writer_fence > 0`;
- `code_workspace_actor_grants` — quyền `edit` tạm thời theo `(tenant_id, workspace_id, actor_user_id)`, TTL tối đa `30 phút`;
- `code_workspace_mutation_receipts` — biên nhận idempotency cho `open|suspend|resume|close`.

Trước khi bật runtime sau khi chạy migration `000054` trên Neon, migration owner phải cấp đúng quyền tối thiểu
trong cùng cửa sổ triển khai (vì `NeonCheckpointStore.probe()` của `services/whiteboard-runtime` kiểm tra quyền trên
`tutorhub.code_workspace_checkpoints` ngay khi bảng tồn tại):

1. Cho role Core API (`tutorhub_runtime`): `SELECT` trên 4 bảng control-plane (`code_workspaces`, `code_workspace_generations`, `code_workspace_actor_grants`, `code_workspace_mutation_receipts`, **không** cấp trên `code_workspace_checkpoints`, **không** cấp `DELETE`/`TRUNCATE`), cùng `INSERT`/`UPDATE` đúng các cột mà `PostgresCodeWorkspaceRepository` sử dụng (`INSERT` trên 4 bảng; `UPDATE` trên `code_workspaces` và `code_workspace_actor_grants`).
2. Cho role Collaboration Runtime (`COLLAB_DATABASE_URL`): `SELECT, INSERT, UPDATE` trên `tutorhub.code_workspace_checkpoints` (**không** cấp `DELETE`/`TRUNCATE`).

## ROOM-TOOLS-CODE-03A — code snippets and scratchpads schema (`000055`)

Migration `000055_code_snippets_and_scratchpads` mở rộng `tenant_feature_overrides_key_valid` với `code_snippet_library`,
mở rộng `tenant_quota_overrides_key_valid` / `tenant_quota_overrides_limit_valid` với `code_snippets_per_member` (`1..1000`)
và `code_storage_bytes_per_tenant` (`1..524288000`), đồng thời tạo 2 bảng có `tenant_id`, khóa ngoại tổng hợp và `REVOKE ALL FROM PUBLIC`:

- `code_snippets` — snippet cá nhân (`visibility = 'personal'`, `class_id IS NULL`) hoặc chia sẻ theo lớp (`visibility = 'class'`, `class_id IS NOT NULL`), tối đa `65536` byte UTF-8, `content_sha256` 32 byte, CAS `version`, xóa mềm `deleted_at`;
- `code_scratchpads` — bản nháp đa tệp bền vững theo `(tenant_id, owner_user_id, media_space_id)`, tối đa `256 KiB` mã + `16 KiB` `stdin_text`, hết hạn sau `30 ngày` (`expires_at`), cờ chủ động đồng ý `shared_with_staff` / `shared_at` cho đội ngũ giảng dạy xem chỉ đọc.

Vì `GetCapabilities` của `featurecontrol` cũng đọc dung lượng sử dụng trên 2 bảng này, ngay trong cửa sổ chạy migration `000055`
trên Neon phải cấp cho role Core API (`tutorhub_runtime`, **không** cấp `DELETE`/`TRUNCATE` và **không** cấp cho role collaboration runtime):

- `tutorhub.code_snippets`: `SELECT` toàn bảng; `INSERT (id, tenant_id, owner_user_id, updated_by, visibility, class_id, title, description, file_name, language, content, byte_length, content_sha256, create_idempotency_key, create_request_fingerprint)`; `UPDATE (title, description, file_name, language, content, byte_length, content_sha256, version, updated_by, updated_at, deleted_at)`.
- `tutorhub.code_scratchpads`: `SELECT` toàn bảng; `INSERT (tenant_id, owner_user_id, media_space_id, files_json, active_index, stdin_text, byte_length, expires_at)`; `UPDATE (files_json, active_index, stdin_text, byte_length, shared_with_staff, shared_at, version, updated_at, expires_at)`.

## ROOM-TOOLS-FILES-01A — classroom files owner union and ready verifier (`000056`)

Migration `000056_classroom_files_and_ready_verifier` (ADR-0045 §2) mở rộng `tenant_feature_overrides_key_valid`
với `classroom_files_tool` (giữ nguyên 15 khóa của `000055`) và mở rộng `tutorhub.content_files`:

| Cột / ràng buộc                                                                                               | Ý nghĩa                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `owner_kind text NOT NULL DEFAULT 'class'` (`class`, `media_space`)                                           | Owner union; hàng cũ giữ `class`                                                                                                                                           |
| `class_id` nullable + `media_space_id uuid`                                                                   | `content_files_owner_union_valid`: đúng một owner; FK `(tenant_id, media_space_id) → media_spaces (tenant_id, id) ON DELETE CASCADE`                                       |
| `allow_student_download boolean NOT NULL DEFAULT true`                                                        | Học sinh tải bản gốc qua `download-capability`; Core API đặt `false` mặc định cho tệp phòng                                                                                |
| `expires_at timestamptz`                                                                                      | `NULL` hoặc `> created_at`; tệp `media_space` bắt buộc có (30 ngày)                                                                                                        |
| `page_count integer`, `first_page_aspect double precision`, `active_content boolean`, `rejection_reason text` | Đầu ra P3-10-PDF/Image: `1..300` trang, tỉ lệ `0.1..10`, cờ nội dung chủ động, mã lỗi `^[a-z0-9_]{3,64}$` chỉ khi `rejected`; hàng chưa `ready` không mang đầu ra verifier |
| `content_files_media_space_viewer_type_valid`                                                                 | Tệp phòng chỉ nhận PDF ≤ `52428800` B hoặc PNG/JPEG/WebP ≤ `10485760` B                                                                                                    |
| `content_files_storage_proof_consistent`                                                                      | Giữ nguyên văn `000027` (`ready` ⇒ `stored_checksum_sha256 = expected` 32 byte)                                                                                            |
| `content_files_media_space_created_idx`                                                                       | `(tenant_id, media_space_id, created_at DESC, id DESC) WHERE deleted_at IS NULL AND owner_kind = 'media_space'`                                                            |
| `content_files_verifier_recovery_idx`                                                                         | `(updated_at, id) WHERE deleted_at IS NULL AND status IN ('uploaded', 'processing')` cho `SKIP LOCKED` recovery                                                            |

`discovery` tiếp tục `JOIN authorized_classes ON class.id = file.class_id`, nên hàng `class_id IS NULL` không bao giờ
xuất hiện trong tìm kiếm/“tệp gần đây”. Rollback `000056.down` fail-closed (`RAISE EXCEPTION`) nếu còn tệp `media_space`,
sau đó khôi phục nguyên văn ràng buộc `000027` và allowlist `000055`.

Exact ACL cho role Core API (`tutorhub_runtime`) phải được migration owner cấp lại ngay trong cửa sổ chạy `000056`
(**không** `DELETE`/`TRUNCATE`; PUBLIC vẫn bị `REVOKE ALL`):

- `tutorhub.content_files`: `SELECT` toàn bảng;
  `INSERT (id, tenant_id, class_id, creator_user_id, client_request_id, request_fingerprint, object_key, display_name, declared_media_type, expected_size_bytes, expected_checksum_sha256, upload_expires_at, created_at, updated_at, owner_kind, media_space_id, allow_student_download, expires_at)`;
  `UPDATE (status, version, stored_size_bytes, stored_media_type, storage_etag, storage_version_id, uploaded_at, deleted_at, deletion_reason, updated_at, stored_checksum_sha256, processing_at, ready_at, rejected_at, page_count, first_page_aspect, active_content, rejection_reason, allow_student_download)`.
  So với P3-09, verifier thuần Go nay sở hữu `stored_checksum_sha256` và các cột vòng đời `processing_at/ready_at/rejected_at`.
- `tutorhub.tenant_file_usage`, `content_file_multipart_uploads`, `content_file_multipart_parts`: không đổi so với `000028`.
- Phụ thuộc chỉ đọc mới của quyền phòng: `SELECT` trên `tutorhub.media_room_instances`, `tutorhub.media_room_role_assignments`,
  `tutorhub.media_participant_sessions` (role production đã có từ P4; bootstrap CI cấp lại tường minh).

## ROOM-TOOLS-FILES-02A — PDF presentation and annotations schema (`000057`)

Migration `000057_pdf_presentations_and_annotations` (ADR-0045 §1, §4 Slice 2) mở rộng `tenant_feature_overrides_key_valid`
với `classroom_pdf_collaboration` (giữ nguyên 16 khóa của `000056`) và tạo 5 bảng có `tenant_id`, khóa ngoại tổng hợp theo
`tenant_id` và `REVOKE ALL ON TABLE ... FROM PUBLIC`. Không bảng nào lưu bytes PDF, văn bản trích xuất, object key hay
presigned URL; nét chú thích chỉ nằm trong checkpoint Yjs.

| Bảng                                 | Ràng buộc chính                                                                                                                                                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pdf_presentations`                  | Một dòng cho mỗi `(tenant_id, media_space_id, content_file_id, file_version_id)` (`UNIQUE`); FK tới `tenants`, `media_spaces` và `content_files (tenant_id, id)` (`ON DELETE CASCADE`), `memberships`; `file_version_id` `1..512` ký tự, `page_count 1..300`, vòng đời `created | open   | suspended | closed`, CAS `version`, `current_generation`, `revoke_generation`; partial unique `pdf_presentations_one_open_per_space_idx (tenant_id, media_space_id) WHERE status = 'open'` |
| `pdf_presentation_generations`       | Mô tả bất biến `^pd_[A-Za-z0-9_-]{22,125}$`, `UNIQUE (provider_document_name)`, pin `yjs 13.6.27` / `hocuspocus 4.6.0`                                                                                                                                                          |
| `pdf_presentation_checkpoints`       | PK `(tenant_id, presentation_id, generation)`, `byte_length 1..1048576` (`1 MiB`), `octet_length(yjs_state) = byte_length`, `checksum` 32 byte, `writer_fence >= 1`, `causal_watermark >= 1`                                                                                    |
| `pdf_presentation_actor_grants`      | Quyền `edit` (chú thích) tạm thời theo `(tenant_id, presentation_id, actor_user_id)`, TTL `60..1800` giây; thu hồi bằng `revoked_at` (không `DELETE`)                                                                                                                           |
| `pdf_presentation_mutation_receipts` | Biên nhận idempotency cho `open                                                                                                                                                                                                                                                 | switch | suspend   | resume                                                                                                                                                                         | close` |

Mở lại cùng tệp + cùng phiên bản (kể cả sau `close`) tái dùng đúng dòng, generation và checkpoint (nét chữa được giữ).
Rollback `000057.down` xóa 5 bảng, xóa override `classroom_pdf_collaboration` và khôi phục nguyên văn allowlist `000056`.

Exact ACL phải được migration owner cấp ngay trong cửa sổ chạy `000057` (`NeonCheckpointStore.probe()` đòi đủ quyền trên
`tutorhub.pdf_presentation_checkpoints` ngay khi bảng tồn tại). **Không** cấp `DELETE`/`TRUNCATE` cho role nào; PUBLIC vẫn bị
`REVOKE ALL`:

| Bảng                                 | `tutorhub_runtime` (Core API)                                                                                                                                                                                                                                                                                                                                                     | `tutorhub_collab_worker` (Collaboration Runtime) |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `pdf_presentations`                  | `SELECT`; `INSERT (id, tenant_id, media_space_id, content_file_id, file_version_id, page_count, status, create_idempotency_key, create_request_fingerprint, created_by, updated_by, opened_at, opened_by)`; `UPDATE (status, version, revoke_generation, updated_by, updated_at, opened_at, opened_by, suspended_at, suspended_by, resumed_at, resumed_by, closed_at, closed_by)` | không                                            |
| `pdf_presentation_generations`       | `SELECT`; `INSERT (tenant_id, presentation_id, generation, provider_document_name, reason, created_by)`                                                                                                                                                                                                                                                                           | không                                            |
| `pdf_presentation_checkpoints`       | không                                                                                                                                                                                                                                                                                                                                                                             | `SELECT, INSERT, UPDATE`                         |
| `pdf_presentation_actor_grants`      | `SELECT`; `INSERT (tenant_id, presentation_id, actor_user_id, capability, granted_by, granted_at, expires_at)`; `UPDATE (granted_by, granted_at, expires_at, revoked_at, revoked_by, version)`                                                                                                                                                                                    | không                                            |
| `pdf_presentation_mutation_receipts` | `SELECT`; `INSERT (tenant_id, actor_user_id, idempotency_key, request_fingerprint, operation, presentation_id, result_presentation_version, result_generation, result_revoke_generation, result_status)`                                                                                                                                                                          | không                                            |

`PdfPresentationService` còn đọc (chỉ `SELECT`, đã có từ P4/`000056`) `tutorhub.media_room_instances`,
`tutorhub.media_room_role_assignments`, `tutorhub.media_participant_sessions` và `tutorhub.content_files` (qua
`content.Service.DescribeRoomDocument`).

## ROOM-TOOLS-FILES-03A — room document study notes and retention schema (000058)

Mỗi hàng trong `tutorhub.document_study_notes` lưu ghi chú của một thành viên theo
`(tenant_id, owner_user_id, media_space_id, content_file_id)`. Sau 30 ngày kể từ lần ghi cuối,
API trả bản rỗng và lần lưu kế tiếp ghi đè cùng hàng. Người dùng xóa nội dung bằng cách lưu mảng rỗng.
Khóa ngoại tổng hợp ràng buộc thành viên, phòng và tài liệu trong cùng tenant.

Migration owner chạy `000058` và cấp các quyền sau cho Core API trong cùng cửa sổ triển khai:

```sql
GRANT SELECT ON TABLE tutorhub.document_study_notes TO tutorhub_runtime;
GRANT INSERT (tenant_id, owner_user_id, media_space_id, content_file_id, notes_json, byte_length, expires_at)
    ON TABLE tutorhub.document_study_notes TO tutorhub_runtime;
GRANT UPDATE (notes_json, byte_length, version, updated_at, expires_at)
    ON TABLE tutorhub.document_study_notes TO tutorhub_runtime;
GRANT UPDATE (expires_at) ON TABLE tutorhub.content_files TO tutorhub_runtime;
```

Core API dùng quyền đọc hiện có trên `media_spaces`, `conversations` và `message_attachments`.
PUBLIC bị thu hồi quyền trên bảng ghi chú. Các quyền của `tutorhub_collab_worker` giữ nguyên.
Hai partial index hỗ trợ tìm phòng đóng và tệp phòng đến hạn. Tác vụ nền neo hạn vào thời điểm
đóng phòng + 30 ngày, xóa mềm theo lô và hoàn quota trong cùng giao dịch. Sau commit, Core API
yêu cầu B2 xóa phiên bản đã lưu hoặc hủy multipart đang hoạt động theo kiểu best-effort.
Rollback xóa bảng và dữ liệu ghi chú cùng hai index mới. Khi rollback về `000057`, migration owner
thu hồi `UPDATE (expires_at)` trên `content_files` để khôi phục ACL phiên bản trước.

## MSG-COMPOSER-TOOLS-01 — structured message embeds schema (000059)

Migration `000059_message_embeds` (ADR-0046) tạo bảng con insert-only `tutorhub.message_embeds`
khóa chính `(tenant_id, message_id)`, khóa ngoại tổng hợp tới `tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE`,
`tutorhub.memberships (tenant_id, user_id)` và `tutorhub.media_spaces (tenant_id, id)`, cùng `CHECK` phân nhánh chặt
theo `kind IN ('contact_card', 'instant_class')` và hai index `(tenant_id, conversation_id, message_id)` /
`(tenant_id, media_space_id) WHERE media_space_id IS NOT NULL`.

Bảng thu hồi toàn bộ quyền từ `PUBLIC`. Trong cùng cửa sổ chạy forward migration `000059` trước khi
triển khai Core API mới, migration owner cấp đúng quyền `SELECT, INSERT` (không cấp `UPDATE`, `DELETE` hay `TRUNCATE`;
tin thu hồi ẩn embed qua trạng thái tombstone của `messages`):

```sql
REVOKE ALL ON TABLE tutorhub.message_embeds FROM PUBLIC;
GRANT SELECT, INSERT ON TABLE tutorhub.message_embeds TO tutorhub_runtime;
```

Quyền của `tutorhub_collab_worker` và các role bảo trì không thay đổi. Rollback `000059.down` xóa bảng
`tutorhub.message_embeds` (ưu tiên roll-forward trên môi trường chia sẻ vì xóa bảng sẽ làm mất metadata thẻ đã gửi).

## MSG-STICKER-01 — sticker message embeds and `chat_stickers` feature control (000060)

Migration `000060_message_embed_stickers` (ADR-0047) thêm cột `sticker_id text` vào `tutorhub.message_embeds` kèm
`CHECK message_embeds_sticker_id_valid` (`char_length(sticker_id) BETWEEN 3 AND 97` và khớp
`^[a-z0-9_]{1,32}:[a-z0-9_-]{1,64}$`), mở rộng `message_embeds_kind_valid` thành 3 nhánh phân biệt
(`contact_card`, `instant_class`, `sticker`), và bổ sung `'chat_stickers'` vào `tenant_feature_overrides_key_valid`.

Quyền của `tutorhub_runtime` trên `tutorhub.message_embeds` giữ nguyên `SELECT, INSERT` (cấp mức bảng từ `000059`
tự động bao phủ cột `sticker_id`, không cấp `UPDATE`/`DELETE`). Rollback `000060.down` chặn hạ cấp bằng lỗi
`restrict_violation` nếu tồn tại bất kỳ dòng `kind = 'sticker'` nào.

## MSG-SYNC-01 — reply-by-ID, recall vs. moderation and delta sync watermark (000061)

Migration `000061_message_reply_moderation_and_sync` (ADR-0048 v2 §2) mở rộng `tutorhub.messages` và
`tutorhub.conversations`:

- `messages.reply_to_message_id uuid` — tham chiếu bất biến tới tin gốc cùng hội thoại
  (`messages_reply_to_fk` → `tutorhub.messages (tenant_id, conversation_id, id)`,
  `messages_reply_to_not_self`). Projection đọc `reply_to` được giải quyết lúc đọc: tin gốc đã thu hồi
  hoặc bị gỡ chỉ trả `{ message_id, state }`, không lộ nội dung hay tác giả.
- `messages.deletion_kind text` + `messages.deleted_by_user_id uuid` (`messages_deleted_by_membership_fk`
  → `tutorhub.memberships (tenant_id, user_id)`) và `CHECK messages_deletion_valid`: tin `active` không có
  hai cột này; tin `deleted` có `deletion_kind IN ('recalled', 'moderated')`, người xóa bắt buộc, và
  `recalled` chỉ do chính tác giả. Đây là vết trách nhiệm không chứa nội dung của thao tác gỡ kiểm
  duyệt; thao tác tin nhắn vẫn không ghi `audit_events`/`outbox_events` (ranh giới P4-08).
- `messages.change_seq bigint NOT NULL DEFAULT 0` (`CHECK >= 0`) và
  `conversations.activity_seq bigint NOT NULL DEFAULT 0` (`CHECK >= 0`): watermark hai cấp cho
  `GET /api/v1/conversations/{conversation_id}/changes`. Mỗi lần gửi, sửa, thu hồi hoặc gỡ tin, Core API
  tăng `activity_seq` dưới khóa `conversations ... FOR UPDATE` sẵn có và gán giá trị mới vào `change_seq`
  của tin; thu hồi/gỡ không đổi `conversations.updated_at`.
- Index `messages_change_seq_idx (tenant_id, conversation_id, change_seq) WHERE change_seq > 0` và
  `messages_reply_to_idx (tenant_id, conversation_id, reply_to_message_id) WHERE reply_to_message_id IS NOT NULL`.

Backfill (chạy bằng migration owner trong cùng transaction): tombstone cũ nhận
`deletion_kind = 'recalled', deleted_by_user_id = author_user_id`; mọi tin nhận `change_seq = sequence`;
mỗi hội thoại nhận `activity_seq = max(sequence)` (hoặc `0`). Backfill quét toàn bảng `messages` — đo thời
gian trên bản sao dữ liệu trước khi chạy ở môi trường chia sẻ.

Trong cùng cửa sổ chạy forward migration `000061` trước khi triển khai Core API mới, migration owner cấp
đúng các cột mới (danh sách đầy đủ ở khối quyền runtime chuẩn phía trên):

```sql
GRANT UPDATE (updated_at, activity_seq)
ON TABLE tutorhub.conversations
TO tutorhub_runtime;

GRANT UPDATE (
    content, state, version, edited_at, deleted_at, updated_at,
    deletion_kind, deleted_by_user_id, change_seq
)
ON TABLE tutorhub.messages
TO tutorhub_runtime;
```

`reply_to_message_id` **không** được cấp `UPDATE` (bất biến sau `INSERT`). Runtime vẫn không có
`DELETE`, `TRUNCATE`, `REFERENCES` hay `TRIGGER`. Rollback `000061.down` khóa hai bảng, chặn hạ cấp bằng
`restrict_violation` nếu tồn tại `reply_to_message_id IS NOT NULL` hoặc `deletion_kind = 'moderated'`,
rồi gỡ ràng buộc, index và cột theo thứ tự ngược; quyền cột trên các cột bị xóa mất theo cột.

## MSG-SYNC-02 — Zalo tap-accumulating reactions and idempotent delta ledger (000062)

Migration `000062_message_reactions` (ADR-0048 v2 §3, D7/D9/D10) thêm hai bảng:

- `tutorhub.message_reactions` — PK `(tenant_id, message_id, user_id, reaction_key)`;
  `message_reactions_message_fk` → `tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE`,
  `message_reactions_member_fk` → `tutorhub.memberships (tenant_id, user_id)`;
  `reaction_key IN ('like', 'love', 'haha', 'wow', 'sad', 'angry')`, `tap_count smallint BETWEEN 0 AND 99`,
  `first_reacted_at <= last_tapped_at <= updated_at`. Mỗi lượt bấm cộng vào `tap_count`; tổng lượt của một
  người trên cả 6 khóa của một tin bị Core API kẹp ở `99` (trả `applied_taps`). "Gỡ cảm xúc" đặt
  `tap_count = 0` (runtime không cần `DELETE`); thả lại sau khi gỡ đặt lại `first_reacted_at`. Cảm xúc cuối
  của người xem = hàng `tap_count > 0` có `last_tapped_at` mới nhất (hòa theo thứ tự Zalo).
  Index `message_reactions_message_idx (tenant_id, conversation_id, message_id) WHERE tap_count > 0`
  (chiếu theo trang) và `message_reactions_list_idx (tenant_id, message_id, last_tapped_at DESC, user_id)
WHERE tap_count > 0` (danh sách "Biểu cảm").
- `tutorhub.message_reaction_mutations` — sổ cái idempotency **insert-only** PK
  `(tenant_id, actor_user_id, client_mutation_id)`; FK tới `messages ON DELETE CASCADE` và
  `memberships (tenant_id, actor_user_id)`; `operation = 'add'` có `reaction_key` hợp lệ + `taps BETWEEN 1 AND 99`,
  `operation = 'clear'` có `reaction_key IS NULL AND taps IS NULL`; `request_fingerprint` đúng 32 byte
  (SHA-256 domain-separated gồm conversation, message, operation, key, taps). Replay cùng ID + cùng
  fingerprint trả trạng thái hiện tại; khác payload/tin/hội thoại → `409 reaction_idempotency_conflict`.
  Index `message_reaction_mutations_rate_idx (tenant_id, actor_user_id, created_at DESC)` phục vụ rate limit
  `<= 120` mutation/60 giây/actor (`429` + `Retry-After`); `message_reaction_mutations_retention_idx (created_at)`
  phục vụ dọn sổ cái.
- Hàm bảo trì `tutorhub.prune_message_reaction_mutations(p_before timestamptz, p_batch_limit integer)`:
  `SECURITY DEFINER`, `SET search_path = pg_catalog, tutorhub, pg_temp`, từ chối `p_before` mới hơn 7 ngày và
  `p_batch_limit` ngoài `1..10000`, xóa theo lô `FOR UPDATE SKIP LOCKED`, trả số hàng đã xóa. Migration chỉ
  `REVOKE ALL ON FUNCTION ... FROM PUBLIC`; runtime API **không** được `EXECUTE`.

Thay đổi cảm xúc thực sự (`applied_taps > 0` hoặc `clear` xóa ít nhất một hàng) tăng
`conversations.activity_seq` và gán `messages.change_seq` dưới khóa `conversations ... FOR UPDATE` của
`authorizeMessageReact`; **không** đổi `conversations.updated_at`, `messages.version`, `messages.updated_at`
hay `unread_count` (D10). Không ghi `audit_events`/`outbox_events` (ranh giới P4-08) và không log
`reaction_key`, `taps` hoặc lựa chọn cảm xúc.

Sau khi chạy forward `000062` bằng migration owner và trước khi triển khai Core API mới, cấp đúng quyền
runtime (thay `tutorhub_runtime` bằng role thật; khối runtime chuẩn phía trên đã gồm hai bảng này):

```sql
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE
    tutorhub.message_reactions,
    tutorhub.message_reaction_mutations
FROM tutorhub_runtime;

GRANT SELECT, INSERT ON TABLE
    tutorhub.message_reactions,
    tutorhub.message_reaction_mutations
TO tutorhub_runtime;

GRANT UPDATE (tap_count, first_reacted_at, last_tapped_at, updated_at)
ON TABLE tutorhub.message_reactions
TO tutorhub_runtime;

COMMIT;
```

`message_reaction_mutations` có **0** cột `UPDATE`; cả hai bảng không có `DELETE`, `TRUNCATE`, `REFERENCES`
hay `TRIGGER` cho runtime. `SELECT ... FOR UPDATE` chỉ chạy trên `message_reactions` (có cột cập nhật được),
không bao giờ trên sổ cái. Nếu cần dọn sổ cái định kỳ, cấp riêng cho login bảo trì (không phải runtime API):

```sql
GRANT USAGE ON SCHEMA tutorhub TO tutorhub_reaction_maintenance;
GRANT EXECUTE ON FUNCTION tutorhub.prune_message_reaction_mutations(timestamptz, integer)
TO tutorhub_reaction_maintenance;
-- Ví dụ: SELECT tutorhub.prune_message_reaction_mutations(now() - interval '7 days', 5000);
```

Rollback `000062.down` khóa hai bảng, chặn hạ cấp bằng `restrict_violation` nếu tồn tại hàng
`message_reactions.tap_count > 0`, rồi xóa hàm, index và hai bảng theo thứ tự ngược.

## MSG-SYNC-03 — Zalo polls and shared pins (000063)

Migration `000063_message_polls_and_pins` (ADR-0048 v2 §4, D2–D8) mở rộng `message_embeds_kind_valid` bằng nhánh
`kind = 'poll' AND target_user_id IS NULL AND media_space_id IS NULL AND sticker_id IS NULL` (bảng vẫn insert-only,
`SELECT, INSERT`) và thêm bốn bảng:

- `tutorhub.message_polls` — PK `(tenant_id, message_id)`; FK `message_polls_embed_fk` →
  `message_embeds (tenant_id, message_id) ON DELETE CASCADE`, `message_polls_message_fk` →
  `messages (tenant_id, conversation_id, id) ON DELETE CASCADE`, người tạo/người khóa → `memberships`.
  `question` 1..200 ký tự một dòng đã trim; `voter_visibility IN ('public', 'moderators', 'anonymous')` (mặc định API
  `public` theo D2, công tắc "Ẩn người bình chọn" = `anonymous`, bất biến); `closes_at` `NULL` hoặc
  `[created_at + 5 phút, created_at + 30 ngày]`; `state = 'open'` (mọi cột khóa `NULL`) hoặc `state = 'closed'` với
  `closed_at`, `closed_by_user_id` và `close_reason IN ('manual', 'message_recalled')`. Hết hạn được **tính lúc đọc**
  (`closes_at <= clock_timestamp()`, chiếu `close_reason: "deadline"`), không có worker và không ghi DB. Index
  `message_polls_conversation_idx (tenant_id, conversation_id, created_at DESC)` phục vụ tab Bảng tin "Bình chọn".
- `tutorhub.message_poll_options` — **insert-only**, PK `(tenant_id, message_id, option_index)`, `option_index BETWEEN 0 AND 9`,
  `label` 1..120 ký tự không CR/LF đã trim, `label_key` (Core API gập NFD → bỏ dấu, `đ → d`, chữ thường, gộp khoảng
  trắng) unique theo `(tenant_id, message_id, label_key)`. Thêm phương án khóa hàng cha `message_polls ... FOR UPDATE` rồi
  mới tính chỉ số kế tiếp; trùng → `409 poll_option_duplicate`, quá 10 → `409 poll_option_limit_reached`.
- `tutorhub.message_poll_votes` — PK `(tenant_id, message_id, voter_user_id)`, `option_indexes smallint[]` gồm `0..10` phần tử
  thuộc `0..9` (không `NULL`), `first_voted_at <= updated_at`. Rút phiếu = `'{}'` (runtime không cần `DELETE`).
  `voter_user_id` được lưu cả với bình chọn `anonymous` (một người một phiếu, đổi phiếu) nhưng **không bao giờ** được chiếu.
  Index `message_poll_votes_list_idx (tenant_id, message_id, updated_at DESC, voter_user_id) WHERE cardinality(option_indexes) > 0`
  phục vụ sheet "N người bình chọn".
- `tutorhub.message_pins` — PK `(tenant_id, conversation_id, message_id)`; `state = 'pinned'` (không người bỏ ghim) hoặc
  `state = 'unpinned'` với `unpinned_by_user_id` + `unpin_reason IN ('manual', 'message_recalled')`;
  `created_at <= pinned_at <= updated_at`. Index `message_pins_active_idx (tenant_id, conversation_id, pinned_at DESC)
WHERE state = 'pinned'`. Trần **10** tin đang ghim/hội thoại kiểm tra dưới khóa `conversations ... FOR UPDATE`
  (`409 conversation_pin_limit_reached`).

Quyền (Core API): `can_create_polls` = có quyền đăng tin trong `class`/`room`, luôn `false` trong `direct` (D3/D4,
`403 poll_forbidden`); `can_pin_messages` = cả hai bên `direct`, chỉ moderator trong `class`/`room` (D5, `403 pin_forbidden`).
Bầu và khóa đi qua cổng `authorizeMessageReact` (D7: được khi giáo viên tạm khóa chat phòng); thêm phương án và ghim đi qua
`authorizeMessageWrite`. `pin_on_create` ghim nguyên tử trong cùng transaction gửi tin. Thu hồi/gỡ kiểm duyệt
(`DeleteMessage`) trong cùng transaction đặt ghim `unpinned/message_recalled` (trả suất trần 10) và khóa bình chọn đang mở
với `close_reason = 'message_recalled'`. Mọi thay đổi bầu/phương án/khóa/ghim tăng `conversations.activity_seq` và gán
`messages.change_seq`; **không** đổi `conversations.updated_at`, `messages.version` hay `unread_count`. Không ghi
`audit_events`/`outbox_events` (P4-08) và không log `question`, `label`, `option_indexes`. Rate limit bầu `<= 60`
yêu cầu/60 giây/actor là cửa sổ trượt trong tiến trình Core API (theo từng instance; không có sổ cái phiếu).

Sau khi chạy forward `000063` bằng migration owner và trước khi triển khai Core API mới, cấp đúng quyền runtime (thay
`tutorhub_runtime` bằng role thật; khối runtime chuẩn phía trên đã gồm bốn bảng này):

```sql
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE
    tutorhub.message_polls,
    tutorhub.message_poll_options,
    tutorhub.message_poll_votes,
    tutorhub.message_pins
FROM tutorhub_runtime;

GRANT SELECT, INSERT ON TABLE
    tutorhub.message_polls,
    tutorhub.message_poll_options,
    tutorhub.message_poll_votes,
    tutorhub.message_pins
TO tutorhub_runtime;

GRANT UPDATE (state, closed_at, closed_by_user_id, close_reason, updated_at)
ON TABLE tutorhub.message_polls
TO tutorhub_runtime;

GRANT UPDATE (option_indexes, updated_at)
ON TABLE tutorhub.message_poll_votes
TO tutorhub_runtime;

GRANT UPDATE (
    state, pinned_by_user_id, pinned_at, unpinned_by_user_id, unpin_reason, updated_at
)
ON TABLE tutorhub.message_pins
TO tutorhub_runtime;

COMMIT;
```

`message_poll_options` có **0** cột `UPDATE`; cả bốn bảng không có `DELETE`, `TRUNCATE`, `REFERENCES` hay `TRIGGER` cho
runtime; quyền trên `message_embeds` giữ nguyên `SELECT, INSERT`. `SELECT ... FOR UPDATE` chỉ chạy trên `message_polls`
(có cột cập nhật được), không bao giờ trên `message_poll_options`/`message_embeds`. Thứ tự khóa: nguồn P4-08 →
`conversations` → `messages` → `message_polls` → `message_poll_votes`/`message_pins`.

Rollback `000063.down` khóa năm bảng, chặn hạ cấp bằng `restrict_violation` nếu còn `message_embeds.kind = 'poll'` hoặc
`message_pins.state = 'pinned'`, rồi xóa index/bảng theo thứ tự ngược (`message_pins`, `message_poll_votes`,
`message_poll_options`, `message_polls`) và khôi phục ràng buộc ba loại thẻ của `000060`.

## MSG-SYNC-04 — Personal message marks (000064)

Migration `000064_message_user_marks` (ADR-0048 v2 §5) thêm bảng dấu cá nhân đồng bộ đa thiết bị:

- `tutorhub.message_user_marks` — PK `(tenant_id, user_id, message_id)`; FK `message_user_marks_message_fk` →
  `messages (tenant_id, conversation_id, id) ON DELETE CASCADE`, `message_user_marks_member_fk` → `memberships (tenant_id, user_id)`.
  `starred`/`starred_at` ("Đánh dấu") và `hidden`/`hidden_at` ("Xóa chỉ ở phía tôi") luôn đi theo cặp
  (`message_user_marks_starred_valid`, `message_user_marks_hidden_valid`); `message_user_marks_exclusive_hidden`
  cấm `hidden AND starred` (ẩn tin luôn bỏ đánh dấu); `created_at <= updated_at`. Bỏ dấu = đặt cờ `false`,
  runtime không cần `DELETE`.
- Index `message_user_marks_sync_idx (tenant_id, user_id, conversation_id, updated_at, message_id)` phục vụ con trỏ
  `marks_after` của `GET .../changes`; `message_user_marks_starred_idx (..., starred_at DESC, message_id DESC) WHERE starred`
  phục vụ vùng "🔒 Của tôi" (`GET .../viewer-marks?starred=true`); `message_user_marks_hidden_idx (tenant_id, user_id,
conversation_id, message_id) WHERE hidden` phục vụ mọi phép `NOT EXISTS` lọc tin đã ẩn.

Core API: `PUT .../viewer-marks` (batch `1..100` tin) và `GET .../viewer-marks` dùng cổng đọc `authorizeConversationRead`
cùng feature `conversations` (vẫn dùng được khi phòng tạm khóa chat, lớp `archived` hoặc phòng đã đóng). Ghi tuần tự theo
`(tenant, user, conversation)` bằng `pg_advisory_xact_lock` rồi mới đọc `clock_timestamp()`, nên `(updated_at, message_id)`
của cùng người xem luôn đơn điệu và con trỏ không bỏ sót lần ghi đồng thời từ thiết bị khác. Đánh dấu tombstone →
`409 message_deleted`; ẩn được cả tin `active` lẫn tombstone. Dấu **không bao giờ** tăng `conversations.activity_seq`,
`conversations.updated_at`, `messages.change_seq`, `messages.version` hay `unread_count`, không ghi
`audit_events`/`outbox_events` (P4-08) và Core API không log `message_id`/`user_id` của thao tác. Tin bị chính người xem
ẩn được lọc khỏi trang tin, cửa sổ `context`, `changes`, ghim, bình chọn, `last_message`, `unread_count`; trích dẫn trả
lời chiếu `reply_to.state = "hidden"` (0 ký tự tác giả/nội dung). Không bao giờ chiếu dấu của người khác. Rate limit
`<= 120` yêu cầu/60 giây/actor là cửa sổ trượt trong tiến trình Core API.

Sau khi chạy forward `000064` bằng migration owner và trước khi triển khai Core API mới, cấp đúng quyền runtime (thay
`tutorhub_runtime` bằng role thật; khối runtime chuẩn phía trên đã gồm bảng này):

```sql
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE tutorhub.message_user_marks FROM tutorhub_runtime;

GRANT SELECT, INSERT ON TABLE tutorhub.message_user_marks TO tutorhub_runtime;

GRANT UPDATE (starred, starred_at, hidden, hidden_at, updated_at)
ON TABLE tutorhub.message_user_marks
TO tutorhub_runtime;

COMMIT;
```

Runtime có **0** quyền `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` hay table-level `UPDATE` trên bảng này; cột định danh
(`tenant_id`, `user_id`, `conversation_id`, `message_id`, `created_at`) bất biến sau `INSERT`. Không có `SELECT ... FOR UPDATE`
trên bảng; tuần tự hóa bằng advisory lock giao dịch.

Rollback `000064.down` khóa bảng, chặn hạ cấp bằng `restrict_violation` nếu còn hàng `starred OR hidden`, rồi `DROP TABLE`.
Khi rollback hợp lệ, Web cũ không còn đọc được dấu; bản Web mới không bao giờ tự tải dấu `localStorage` cũ
(`tutorhub:chat-thread-state:*`) lên server mà chỉ quét bỏ chúng.

## MSG-SYNC-05A — Class pin setting & unseen reactions (000065)

Migration `000065_class_pins_and_reaction_seen` (ADR-0048 v2 §6) thêm hai bảng con và hai partial index:

- `tutorhub.class_conversation_settings` — PK `(tenant_id, conversation_id)`; FK `class_conversation_settings_conversation_fk`
  → `conversations (tenant_id, id) ON DELETE CASCADE`, `class_conversation_settings_updater_membership_fk` →
  `memberships (tenant_id, user_id)`. `allow_member_pins boolean NOT NULL DEFAULT false` (mở rộng `D5`), `updated_by_user_id`,
  `updated_at`. Bảng con giữ nguyên hợp đồng `UPDATE` theo cột của `conversations` (giống `room_conversation_settings`).
- `tutorhub.conversation_reaction_reads` — PK `(tenant_id, conversation_id, user_id)`; FK `conversation_reaction_reads_conversation_fk`
  → `conversations ON DELETE CASCADE`, `conversation_reaction_reads_member_fk` → `memberships (tenant_id, user_id)`;
  `seen_at <= updated_at` (`conversation_reaction_reads_time_order`). Không chạm `message_receipts`.
- `messages_author_active_idx (tenant_id, conversation_id, author_user_id, sequence DESC) WHERE state = 'active'` và
  `message_reactions_tapped_idx (tenant_id, conversation_id, message_id, last_tapped_at DESC) WHERE tap_count > 0` giữ phép
  đếm cảm xúc chưa xem theo hội thoại luôn đi qua index.

Core API:

- `PUT .../class-settings` (`updateClassConversationSettings`): khóa lớp → thành viên → ghi danh → `conversations FOR UPDATE`
  theo đúng thứ tự `P4-08` (`authorizeMessageWrite`), chỉ moderator lớp (`can_manage_pin_settings`, tức
  `can_moderate_messages`) được đổi; lớp `archived` → `409 conversation_read_only`, `direct`/`room` → `409
conversation_kind_mismatch`, không phải moderator → `403 pin_settings_forbidden`. Upsert idempotent bằng
  `clock_timestamp()`; không ghi `audit_events`/`outbox_events`, không tăng `activity_seq`. Khi `allow_member_pins = true`,
  mọi thành viên đăng được tin trong lớp nhận `can_pin_messages = true` cho `PUT .../pin` và `pin_on_create`;
  `requirePinAuthority` đọc cờ dưới khóa hội thoại mà cổng ghi đã giữ.
- Tin `m` có cảm xúc chưa xem cho người xem `v` khi `m.author_user_id = v`, `m.state = 'active'`, `m` không bị `v` ẩn và tồn
  tại cảm xúc của người khác (`user_id <> v`, `tap_count > 0`) có `last_tapped_at > COALESCE(seen_at, '-infinity')`. Đếm kẹp
  trần `99`, chiếu `unseen_reaction_count` + `unseen_reaction_message_id` (tin mới nhất theo `sequence`) trên `Conversation`,
  `MessagePage` và trang `GET .../changes` có thay đổi; không đổi `unread_count`, `conversations.updated_at` hay thông báo.
- `POST .../reactions/read` (`markConversationReactionsRead`): cổng đọc + feature `conversations` (dùng được khi lớp `archived`,
  phòng đóng hoặc tắt chat), `seen_at = greatest(clock_timestamp(), max(last_tapped_at))` upsert đơn điệu bằng `greatest`.
  Rate limit `<= 120` yêu cầu/60 giây/actor (cửa sổ trượt trong tiến trình). Không tăng `activity_seq`, không log ID.

Sau khi chạy forward `000065` bằng migration owner và trước khi triển khai Core API mới, cấp đúng quyền runtime (thay
`tutorhub_runtime` bằng role thật; khối runtime chuẩn phía trên đã gồm hai bảng này):

```sql
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE
    tutorhub.class_conversation_settings,
    tutorhub.conversation_reaction_reads
FROM tutorhub_runtime;

GRANT SELECT, INSERT ON TABLE
    tutorhub.class_conversation_settings,
    tutorhub.conversation_reaction_reads
TO tutorhub_runtime;

GRANT UPDATE (allow_member_pins, updated_by_user_id, updated_at)
ON TABLE tutorhub.class_conversation_settings
TO tutorhub_runtime;

GRANT UPDATE (seen_at, updated_at)
ON TABLE tutorhub.conversation_reaction_reads
TO tutorhub_runtime;

COMMIT;
```

Runtime có **0** quyền `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` hay table-level `UPDATE` trên hai bảng; cột định danh
(`tenant_id`, `conversation_id`, `user_id`) bất biến sau `INSERT`.

Rollback `000065.down` khóa hai bảng, chặn hạ cấp bằng `restrict_violation` nếu còn lớp `allow_member_pins = true` hoặc còn
bất kỳ hàng `conversation_reaction_reads` nào, rồi gỡ `message_reactions_tapped_idx`, `messages_author_active_idx`,
`conversation_reaction_reads`, `class_conversation_settings` theo thứ tự ngược.

### MSG-UX-POLISH-01 — member presence (000073)

Migration `000073_member_presence_and_conversation_ux` (ADR-0053 §1) thêm trạng thái hoạt động an toàn riêng tư cho
hội thoại riêng:

- `tutorhub.member_presence` — PK `(tenant_id, user_id)`; FK `member_presence_membership_fk` → `memberships (tenant_id,
user_id) ON DELETE CASCADE`; `member_presence_time_order CHECK (last_active_at <= updated_at)`. Mỗi thành viên một
  hàng: mốc hoạt động gần nhất trong Tin nhắn và lựa chọn `share_presence` (mặc định `true`).
- Ghi có throttle ngay trong SQL: `INSERT ... ON CONFLICT DO UPDATE ... WHERE presence.share_presence AND
presence.last_active_at < EXCLUDED.last_active_at - interval '60 seconds'`. Vì vậy mỗi thành viên bị ghi tối đa một
  lần/phút dù heartbeat (`POST /api/v1/conversations/presence`), gửi tin hay đánh dấu đã đọc đến dồn dập. Câu lệnh chỉ
  chèn cho membership `active` của user `active` và không ghi khi thành viên đã tắt chia sẻ (tối thiểu hóa dữ liệu).
- Core API không bao giờ trả `last_active_at`. Hội thoại `direct` chỉ nhận `peer_presence.status`: `online` (≤ 180
  giây), `recent` kèm `inactive_minutes` (< 24 giờ), `offline` hoặc `hidden`. Quy tắc đối ứng: người xem tắt chia sẻ
  thì không thấy trạng thái của ai; người kia tắt thì người xem nhận `hidden`. Membership hoặc user không còn `active`
  thì không có projection.
- Ranh giới P4-08: không ghi `audit_events`, `outbox_events` và không log trạng thái hoạt động. Heartbeat và PUT dùng
  chung giới hạn 30 yêu cầu/phút/actor (HTTP 429 + `Retry-After`). Phần ghi kèm khi gửi/đọc chạy trong transaction
  ngắn riêng sau khi tin đã commit; lỗi bị bỏ qua để không làm hỏng hay chậm tin nhắn.

Sau khi chạy forward `000073` bằng migration owner và trước khi triển khai Core API mới, cấp đúng quyền runtime (thay
`tutorhub_runtime` bằng role thật; khối runtime chuẩn phía trên đã gồm bảng này):

```sql
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE tutorhub.member_presence FROM tutorhub_runtime;
REVOKE ALL PRIVILEGES ON TABLE tutorhub.member_presence FROM PUBLIC;

GRANT SELECT, INSERT ON TABLE tutorhub.member_presence TO tutorhub_runtime;

GRANT UPDATE (last_active_at, share_presence, updated_at)
ON TABLE tutorhub.member_presence
TO tutorhub_runtime;

-- MSG-UX-POLISH-01 room_session_at / room_ended_at & room document retention:
GRANT SELECT (opened_at, ended_at, cancelled_at)
ON TABLE tutorhub.media_spaces
TO tutorhub_runtime;

COMMIT;
```

Runtime không có `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` hay `UPDATE` toàn bảng; hàng chỉ mất theo membership
(`ON DELETE CASCADE`). Test ACL trong `postgres_repository_integration_test.go` khóa đúng tập quyền này.

Rollout: áp dụng `000073.up` (chỉ tạo bảng mới, không khóa bảng hiện có, không backfill), cấp quyền như trên, rồi triển
khai Core API trước Web. Web cũ bỏ qua các trường mới vì mọi trường mới trong contract đều tùy chọn. Core API mới chạy
trên DB chưa có `000073` sẽ lỗi khi đọc danh sách hội thoại, nên migration phải đi trước binary.

Rollback `000073 → 000072` khóa `member_presence` ở `SHARE ROW EXCLUSIVE`. Nếu còn thành viên đã tắt chia sẻ, migration
trả `restrict_violation` (SQLSTATE `23001`), vì xóa lựa chọn đó sẽ âm thầm bật lại trạng thái hoạt động của họ khi bảng
được tạo lại. Khi đủ điều kiện, migration xóa bảng (quyền mất theo bảng). Hạ binary về bản trước `000073` vẫn an toàn mà
không cần hạ migration: bản cũ đơn giản bỏ qua bảng.

### MSG-NICKNAME-01 — conversation nicknames (000074)

Migration `000074_conversation_nicknames` thêm "Biệt danh" riêng tư cho hội thoại direct:

- `tutorhub.conversation_nicknames` — PK `(tenant_id, conversation_id, user_id)`; FK
  `conversation_nicknames_member_fk` → `conversation_members (tenant_id, conversation_id, user_id) ON DELETE CASCADE`;
  `conversation_nicknames_shape CHECK` cho `nickname` là `NULL` hoặc 1–40 ký tự (code point), không khoảng trắng đầu/cuối,
  không ký tự điều khiển. Mỗi người xem tối đa một hàng mỗi hội thoại.
- `PUT /api/v1/conversations/{conversation_id}/nickname` (CSRF, `{"nickname": string | null}`) chỉ áp dụng cho hội thoại
  `direct` (lớp/phòng trả 409 `conversation_nickname_direct_only`); quyền đọc hội thoại là đủ. Chuỗi rỗng hoặc `null` xóa
  biệt danh bằng cách đặt `NULL`, không tạo hàng mới. Core API còn chặn ký tự điều khiển hướng chữ (bidi override) và
  giới hạn 30 lần đổi/phút/actor (HTTP 429 + `Retry-After`).
- `Conversation.viewer_nickname` chỉ được chiếu cho đúng người đã đặt, chỉ trên hội thoại `direct`; `title` vẫn là tên
  gốc. Thành viên kia không bao giờ thấy biệt danh.
- Ranh giới P4-08: không ghi `audit_events`, `outbox_events`, không tăng `activity_seq` và không log giá trị biệt danh.

Sau khi chạy forward `000074` bằng migration owner và trước khi triển khai Core API mới, cấp đúng quyền runtime (thay
`tutorhub_runtime` bằng role thật; khối runtime chuẩn phía trên đã gồm bảng này):

```sql
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE tutorhub.conversation_nicknames FROM tutorhub_runtime;
REVOKE ALL PRIVILEGES ON TABLE tutorhub.conversation_nicknames FROM PUBLIC;

GRANT SELECT, INSERT ON TABLE tutorhub.conversation_nicknames TO tutorhub_runtime;

GRANT UPDATE (nickname, updated_at)
ON TABLE tutorhub.conversation_nicknames
TO tutorhub_runtime;

COMMIT;
```

Runtime không có `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` hay `UPDATE` toàn bảng; hàng chỉ mất theo thành viên hội
thoại (`ON DELETE CASCADE`). Test ACL trong `postgres_repository_integration_test.go` khóa đúng tập quyền này.

Rollout: áp dụng `000074.up` (chỉ tạo bảng mới, không khóa bảng hiện có, không backfill), cấp quyền như trên, rồi triển
khai Core API trước Web. Core API mới chạy trên DB chưa có `000074` sẽ lỗi khi đọc danh sách hội thoại, nên migration phải
đi trước binary.

Rollback `000074 → 000073` khóa bảng ở `SHARE ROW EXCLUSIVE` và trả `restrict_violation` (SQLSTATE `23001`) nếu còn biệt
danh khác `NULL`, vì xóa bảng sẽ âm thầm mất dữ liệu người dùng đã đặt. Hạ binary về bản trước `000074` vẫn an toàn mà
không cần hạ migration: bản cũ bỏ qua bảng.

## Lavie AI, migration 000066

Các bảng `lavie_threads`, `lavie_messages` và `lavie_safety_events` ràng buộc cùng tenant và chủ sở hữu. Khóa cha và lá hiện tại thuộc cùng thread. Bảng `lavie_usage_daily` dùng ngày dân sự Việt Nam. Bộ đếm giữ chỗ token và chi phí ngăn các lượt đồng thời tiêu vượt ngân sách. Message lưu digest 32 byte để so đối lệnh gửi lại. Sự kiện an toàn chỉ chứa các nhãn máy cùng khóa tham chiếu.

### Migration 000067 · Tệp đính kèm và trích dẫn

`lavie_attachments` quản lý upload theo tenant, chủ sở hữu và mã idempotency. Finalize xác minh nội dung và chốt version B2. Khi sửa một câu hỏi, nhánh mới có metadata riêng và dùng lại version B2 với hạn lưu gốc. Tin nhắn người dùng có thể giữ snapshot trích dẫn. Message và usage ngày có thêm bộ đếm `images_in`.

### Lavie Artifacts, migration 000068

`lavie_artifacts` giữ khóa ổn định theo thread và bộ đếm phiên bản. `lavie_artifact_versions` lưu từng phiên bản bất biến cùng message sinh ra nó, số byte, SHA-256 và kết quả xác thực. `message_offset` là vị trí byte UTF-8 của ký tự xuống dòng ngay trước token do server ghi, hoặc NULL nếu message không có tham chiếu. Metadata trả về cho UI có vị trí này để phân biệt token minh họa trong lời giảng với tham chiếu thực. Core API dùng cùng vị trí khi replay và dựng ngữ cảnh. Mỗi nội dung tối đa 256 KiB. Khóa ngoại giới hạn cùng tenant, chủ sở hữu và thread. Khi hàm bảo trì xóa thread, PostgreSQL xóa cả hai bảng con theo khóa ngoại.

### Lavie trong lớp học, migration 000069

`lavie_threads.class_id` được gắn lúc tạo thread. `lavie_class_policies` lưu cấu hình lớp và thời điểm mở khóa thi. `lavie_class_document_pages` lưu văn bản trang do nhân sự lớp xác nhận cho đúng phiên bản PDF. `lavie_message_citations` giữ vị trí byte UTF-8 và liên kết đến trang đã xác thực. Khi dọn thread, các trích dẫn được xóa theo khóa ngoại. Thẻ `message_embeds.kind = 'lavie_share'` có snapshot riêng ở `lavie_message_shares`. Quyền đọc snapshot đi theo hội thoại và trạng thái active của tin nhắn cha. Snapshot tồn tại độc lập với lịch dọn thread của người gửi.

Rollback `000069 → 000068` khóa bốn bảng mới cùng `lavie_threads` và `message_embeds`. Bất kỳ chính sách, trang, trích dẫn, snapshot, thread gắn lớp hoặc thẻ chia sẻ nào còn tồn tại đều chặn rollback với SQLSTATE `23001`.

Rollback `000070 → 000069` khóa hai bảng override, `lavie_messages`, `lavie_usage_daily` và `lavie_voice_sessions`. Override Voice, số giây đã dùng hoặc đang giữ, hay bất kỳ hàng phiên nào đều chặn rollback với SQLSTATE `23001`.

### LAVIE-07A — Bộ nhớ, sổ lỗi sai và xác nhận hành động

`lavie_memory_preferences` mặc định tắt theo từng thành viên. Một hàng tùy chọn cũng làm khóa khi kiểm tra trần 50 mục `lavie_memories` và 200 mục `lavie_mistakes` chưa ẩn, kể cả mục đã lưu trữ. Bộ nhớ chỉ nạp mục đang bật khi người dùng đã bật tùy chọn chung. Sổ lỗi sai phân biệt mục tự gom trong lượt Gia sư với mục người dùng tự lưu. Ngày cần ôn tính đến hết hôm nay theo giờ Việt Nam, gồm cả mục quá hạn. Cả hai loại dữ liệu có hạn lưu 365 ngày. Ẩn rút thời hạn còn tối đa 30 ngày. Hàm bảo trì dùng chung ngân sách lô và bỏ qua hàng đang khóa. Khi dọn thread, khóa nguồn được đặt NULL để giữ mục học tập đến hạn riêng.

`lavie_action_proposals` lưu đề xuất, vị trí byte UTF-8 và kết quả xác nhận. Xác nhận khóa đề xuất rồi ghi tài nguyên miền và quyết định trong cùng giao dịch. Khi dọn thread, đề xuất bị xóa theo, tài nguyên đã tạo vẫn theo vòng đời của miền. `lavie_messages` lưu tóm tắt lượt đọc skill và tối đa ba gợi ý.

Rollback `000072 → 000071` khóa bốn bảng mới cùng `lavie_messages`. Chỉ cần một hàng trong bốn bảng, hoặc một trong hai cột `skill_executions`, `follow_up_suggestions` khác NULL (kể cả mảng rỗng), PostgreSQL trả SQLSTATE `23001`. Khi đủ điều kiện, migration khôi phục hàm purge của 000071.

Sau khi áp dụng `000072_lavie_memory_skills_mistakes.up.sql`, migration owner chạy khối dưới bằng psql, với `-v runtime_role=<role API>` và `-v lavie_maintenance_role=<login bảo trì Lavie>`. Login bảo trì tách riêng khỏi owner, Core API và login bảo trì auth. Cấp quyền theo transaction và chạy lại được sau khi xoay vòng role. Trong schema `tutorhub`, chỉ migration owner được tạo đối tượng.

<!-- lavie-acl-begin -->

```sql
BEGIN;
SELECT set_config('lavie_acl.runtime', :'runtime_role', true),
       set_config('lavie_acl.maintenance', :'lavie_maintenance_role', true);

DO $acl$
DECLARE
    runtime_name text := current_setting('lavie_acl.runtime');
    maintenance_name text := current_setting('lavie_acl.maintenance');
    target text;
    rel text;
    cols text;
    updates text;
BEGIN
    IF runtime_name = maintenance_name THEN
        RAISE EXCEPTION 'runtime and Lavie maintenance must be distinct';
    END IF;
    FOREACH target IN ARRAY ARRAY[runtime_name, maintenance_name] LOOP
        IF NOT EXISTS (SELECT FROM pg_roles r WHERE r.rolname = target
            AND r.rolcanlogin AND NOT r.rolsuper AND NOT r.rolcreaterole AND NOT r.rolcreatedb
            AND NOT r.rolreplication AND NOT r.rolbypassrls AND r.rolname <> current_user
            AND NOT has_schema_privilege(r.oid, 'tutorhub', 'CREATE')
            AND NOT EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid)
            AND NOT EXISTS (SELECT FROM pg_class c WHERE c.relnamespace = 'tutorhub'::regnamespace
                            AND c.relowner = r.oid)
            AND NOT EXISTS (SELECT FROM pg_proc f WHERE f.pronamespace = 'tutorhub'::regnamespace
                            AND f.proowner = r.oid)) THEN
            RAISE EXCEPTION 'unsafe Lavie runtime or maintenance role';
        END IF;
    END LOOP;
    FOR rel, updates IN VALUES
        ('lavie_threads', 'title, title_source, default_mode, pinned_at, current_leaf_message_id, last_message_at, hidden_at, retention_until, version, updated_at'),
        ('lavie_messages', 'status, content, skill_executions, follow_up_suggestions, reasoning_summary, reserved_tokens, reserved_cost_micros_usd, input_tokens, cached_input_tokens, output_tokens, reasoning_tokens, cost_micros_usd, images_in, images_out, reserved_images_out, tool_calls_count, ttft_ms, finish_reason, error_code, feedback_rating, feedback_reason, feedback_at, updated_at, completed_at'),
        ('lavie_usage_daily', 'runs, deep_runs, reserved_tokens, reserved_cost_micros_usd, input_tokens, cached_input_tokens, output_tokens, reasoning_tokens, cost_micros_usd, images_in, images_out, reserved_images_out, audio_seconds, reserved_audio_seconds, updated_at'),
        ('lavie_attachments', 'thread_id, message_id, parent_attachment_id, width_px, height_px, page_count, extracted_text, storage_version_id, inline_bytes, status, rejection_reason, version, updated_at'),
        ('lavie_artifacts', 'artifact_type, title, language, latest_version, updated_at'),
        ('lavie_artifact_versions', ''),
        ('lavie_safety_events', ''),
        ('lavie_class_policies', 'allow_full_solutions, exam_lock_mode, exam_lock_until, custom_instructions, version, updated_by_user_id, updated_at'),
        ('lavie_class_document_pages', 'storage_version_id, content, indexed_by_user_id, updated_at'),
        ('lavie_message_citations', ''),
        ('lavie_message_shares', ''),
        ('lavie_voice_sessions', 'status, thread_id, upstream_session_id, close_pending, reserved_seconds, reserved_cost_micros_usd, actual_seconds, cost_micros_usd, user_message_id, assistant_message_id, message_ids, completed_at, updated_at'),
        ('lavie_generated_images', 'status, storage_version_id, message_offset, updated_at'),
        ('lavie_tool_executions', ''),
        ('lavie_memory_preferences', 'enabled, version, updated_at'),
        ('lavie_memories', 'enabled, subject, content, hidden_at, retention_until, version, updated_at'),
        ('lavie_action_proposals', 'payload, status, result_resource_id, decided_at, version, updated_at'),
        ('lavie_mistakes', 'mastery_level, review_count, last_reviewed_at, next_review_at, archived_at, hidden_at, retention_until, version, updated_at'),
        ('message_embeds', '')
    LOOP
        SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) INTO STRICT cols
        FROM pg_attribute a WHERE a.attrelid = format('tutorhub.%I', rel)::regclass
          AND a.attnum > 0 AND NOT a.attisdropped;
        EXECUTE format('REVOKE ALL ON tutorhub.%I FROM PUBLIC, %I, %I', rel, runtime_name, maintenance_name);
        EXECUTE format('REVOKE ALL (%s) ON tutorhub.%I FROM PUBLIC, %I, %I', cols, rel, runtime_name, maintenance_name);
        IF rel = 'lavie_safety_events' THEN
            EXECUTE format('GRANT INSERT ON tutorhub.%I TO %I', rel, runtime_name);
        ELSE
            EXECUTE format('GRANT SELECT, INSERT ON tutorhub.%I TO %I', rel, runtime_name);
            IF updates <> '' THEN
                EXECUTE format('GRANT UPDATE (%s) ON tutorhub.%I TO %I', updates, rel, runtime_name);
            END IF;
        END IF;
    END LOOP;
    EXECUTE format('GRANT USAGE ON SCHEMA tutorhub TO %I, %I', runtime_name, maintenance_name);
    EXECUTE format('REVOKE ALL ON FUNCTION tutorhub.purge_lavie_expired(integer) FROM PUBLIC, %I, %I', runtime_name, maintenance_name);
    EXECUTE format('REVOKE ALL ON FUNCTION tutorhub.expire_lavie_voice_session(uuid,uuid,uuid) FROM PUBLIC, %I, %I', runtime_name, maintenance_name);
    EXECUTE format('REVOKE ALL ON FUNCTION tutorhub.interrupt_stale_lavie_message(uuid,uuid,uuid,uuid) FROM PUBLIC, %I, %I', runtime_name, maintenance_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION tutorhub.interrupt_stale_lavie_message(uuid,uuid,uuid,uuid) TO %I', runtime_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION tutorhub.expire_lavie_voice_session(uuid,uuid,uuid) TO %I', runtime_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION tutorhub.purge_lavie_expired(integer) TO %I', maintenance_name);
END
$acl$;
COMMIT;
```

<!-- lavie-acl-end -->

Runtime chỉ chèn sự kiện an toàn. Trên `lavie_artifact_versions`, `lavie_message_citations`, `lavie_message_shares`, `lavie_tool_executions` và `message_embeds`, runtime chỉ có `SELECT, INSERT`. Mười ba bảng còn lại cho cập nhật đúng các cột liệt kê. Quyền cập nhật thread loại trừ `class_id`. Cả 19 bảng trong khối ACL có 0 quyền `DELETE`/`TRUNCATE` cho runtime.

Login bảo trì nhận `EXECUTE` trên `tutorhub.purge_lavie_expired(integer)`. Lệnh `auth-maintenance lavie --batch-size 500 --max-batches 10` dùng `DATABASE_LAVIE_MAINTENANCE_URL` trỏ tới kết nối trực tiếp của login này. Mỗi lô xử lý tối đa 5.000 mục, ngoài các hàng con được xóa theo FK.

Khi chủ phiên kết thúc cuộc gọi có transcript, trạng thái `finalizing` ghi thời lượng thực và giải phóng chỗ giữ trước khi kiểm duyệt. Hàm bảo trì quyết toán trước các phiên Voice hoặc lượt STT hết hạn, theo ngày Việt Nam đã giữ chỗ. Toàn bộ số giây và chi phí đang giữ chuyển thành đã dùng. Phiên có mã upstream được đánh dấu để Core API đóng. Sau 30 ngày, hàm dọn cả phiên mà nhà cung cấp chưa xác nhận đóng. Phiên mồ côi vừa được quyết toán có một phút để Core API thử đóng lần cuối trước khi hàng đủ điều kiện xóa. Bảng chỉ giữ định danh, trạng thái, mốc thời gian và số liệu quyết toán. Audio và SDP chỉ đi qua bộ nhớ.

Thread hết hạn hoặc đã ẩn 30 ngày được dọn tiếp. Attachment được purge ở hạn retention, khi intent pending hết hạn, hoặc sau 24 giờ ở trạng thái ready chưa gắn, rejected hay expired. Usage được giữ lại. Reviewer kỹ thuật cấu hình lịch mỗi giờ và lifecycle B2 cho prefix `lavie/` để dọn cả phiên bản cũ sau thời hạn 30 ngày. Các nhánh chia sẻ cùng object nên purge metadata từng nhánh không trực tiếp xóa object.

Ảnh AI được kiểm duyệt trước khi ghi. Bản ghi B2 `pending` giữ khóa object trong khi PUT và chuyển thành `ready` khi đã biết version. Khi run bị gián đoạn, cả đường đọc thread và lịch bảo trì đều dùng hàm `SECURITY INVOKER` `interrupt_stale_lavie_message` để quyết toán đúng một lần theo ngày Việt Nam lúc giữ chỗ. Intent B2 `pending` hoặc ảnh `ready` chứng minh provider đã sinh ảnh. Khi chưa có bằng chứng, hệ thống nhả lượt ảnh và tiếp tục giữ dự phòng chi phí. Mỗi lượt quyết toán tính một mục trong lô bảo trì. Nếu khóa ngân sách hoặc hàng dữ liệu đang bận, việc xử lý được hoãn sang lô sau. Ảnh và thread còn giữ chỗ được bảo vệ tới khi quyết toán. Hàm bảo trì dọn intent còn `pending` sau 24 giờ và dọn ảnh khi hết hạn lưu 90 ngày. Việc purge thread cũng xóa metadata ảnh và lịch sử tool qua khóa ngoại. Trên B2, Reviewer kỹ thuật cấu hình lifecycle riêng cho **mọi phiên bản** dưới prefix `lavie-images/` với thời hạn 90 ngày, bao gồm cả object mồ côi nếu PUT thành công nhưng mất phản hồi hoặc giao dịch hoàn tất ảnh thất bại. Prefix `lavie/` của attachment tiếp tục dùng thời hạn 30 ngày.

Rollback `000068 → 000067` khóa cả hai bảng artifact và trả SQLSTATE `23001` nếu còn bất kỳ dòng nào. Khi cả hai bảng trống, rollback bỏ bảng phiên bản trước, sau đó bỏ bảng artifact.

Rollback `000067 → 000066` khóa các bảng và trả SQLSTATE `23001` nếu còn attachment, snapshot hoặc usage ảnh trên message/ngày. Khi kho trống, rollback khôi phục hàm purge và schema của 000066.

Rollback `000066 → 000065` giữ khóa chặn ghi và trả SQLSTATE `23001` nếu tồn tại bất kỳ dòng nào ở bốn bảng hoặc năm override Lavie. Khi kho trống, rollback phục hồi chính xác hai catalog trước 000066.

## Quy tắc thay đổi schema

1. Không sửa migration đã chạy; tạo migration số tiếp theo với cặp `up/down`.
2. Migration phải chạy được từ database sạch và từ version liền trước.
3. Mọi bảng nghiệp vụ tenant-scoped phải có `tenant_id`, index phù hợp và deny test.
4. Mọi repository phải nhận tenant context; không dùng tenant do request body tự khai.
5. Không ghi password, access token, session token hoặc secret thô vào database/log.
6. Event cần độ bền phải ghi bằng outbox trong cùng transaction với dữ liệu nghiệp vụ.
7. Cập nhật OpenAPI/generated client khi thay đổi contract công khai.

## Việc còn lại

- P1-06 đã triển khai OIDC/BFF, session rotation, CSRF và `/api/v1/me`; cả ZITADEL local và staging đã được provision và smoke test.
- P1-06B đã hoàn thành list/create/detail class; các lát cắt enrollment, invite code và roster thuộc Phase 2.
- P1-10 đã hoàn thành database/branch staging riêng, runtime role và migration role riêng.
- P2-04 đã bổ sung class lifecycle/ownership/archive và migration `000009`.
- P2-05 đã bổ sung enrollment, class invite code và migration `000010`.
- P2-06 đã bổ sung roster search/filter/keyset pagination, role hierarchy, single/bulk
  mutation, outbox và UI mà không cần migration mới.
- P2-07 đã bổ sung audit append-only, migration `000011`, atomic writer, tenant query
  API và UI org admin; retention/erasure/partitioning production chốt ở Phase 8.
- P2-09 đã áp dụng migration `000012` trên staging, cấp grants runtime tối thiểu và
  chạy bounded cleanup `rate_limit_windows=0`, `tenant_quota_windows=0` ngày
  2026-07-21; maintenance định kỳ tiếp tục theo runbook ở trên.
- P2-11 đã hoàn tất source và PostgreSQL 17 CI cho fixture V1 ẩn danh
  user/tenant/membership/class bằng migration `000013`. P2-12 đã xác nhận Neon staging
  migration 13, role split/default ACL và importer idempotency trên disposable branch;
  production data/cohort migration vẫn thuộc discovery/cutover phase sau.
- P3-03A/P3-04 đã bổ sung migration `000015`/`000016`; P3-02A/P3-02B bổ sung
  `000017`/`000018`/`000019`; P3-02C bổ sung `000020/000021`; P3-02D-A bổ sung
  `000022/000023`; P3-06 bổ sung `000024`; P3-07A bổ sung `000025`; P3-08 bổ sung forward
  migration `000026` và đang `VERIFY`.
  Shared Neon staging ở `25 false`; P3-08 disposable ở `26 false` sau rerun idempotent.
  Exact Core API/maintenance ACL, toàn bộ database gate P3-02D-A, authenticated browser/API
  và manual NVDA acceptance đều PASS, nên P3-02D-A đã `DONE`.
  Migration/ACL/database gate disposable của `000025`, shared forward/ACL, exact deploy,
  CI/security và live role/accessibility/log-privacy gate đều PASS; P3-07A đã `DONE`.
  Worker ACL, durable-host, controlled-canary/crash-reclaim và các gate P3-03/P3-04
  vẫn là gate bên ngoài, hiện được phân loại `DEFERRED/VERIFY` chứ không tự động bỏ qua.
- P3-02A Calendar shell/read projection, P3-02B recurrence/class-conflict và
  P3-02C working schedule/free-busy, internal/external audience, organizer transfer,
  cancellation lifecycle và RSVP đều đã đạt staging gate. Delivery/email side effect
  vẫn bị khóa cho tới khi P3-03B/P3-05A và các provider gate tương ứng hoàn tất.
- P4-01 đã `DONE`: disposable/shared forward-only giữ `29 false`, exact ACL/PostgreSQL,
  fresh local verify, exact candidate GitHub CI/security, deploy và live feature-off acceptance
  đều PASS. Hai media feature tiếp tục off; acceptance không tạo provider side effect.
- P4-02 đã `DONE`: disposable/shared forward-only giữ `30 false`, exact
  RoomInstance/credential/webhook ACL, provider smoke, CI/security và deploy/live acceptance PASS.
- P4-03 đã `DONE` không migration/rollback: disposable functional/provider và shared exact
  ACL/read-only gate PASS; final ledger giữ `30 false`, live feature-off/privacy acceptance không
  tạo row trên bảy media relation.
- P4-04 đã `DONE`: local/disposable, exact CI/security, shared forward-only migration/ACL/read-only
  snapshot và deploy/live privacy/no-side-effect acceptance đều PASS. Không rollback; disposable và
  shared final đều là `31 false`, hai media feature tiếp tục off.
- P4-05 đã `DONE` không migration/rollback/ACL mutation: disposable và shared chỉ chạy read-only
  ledger/feature/ACL gate; shared before/after live đều giữ `31 false`, exact ACL và toàn bộ bounded
  media aggregate/outbox/audit count không đổi. Shell/layout nghiệm thu bằng fixture và isolated
  LiveKit project; shared không tạo provider/database side effect.
- P4-06 đã `DONE` ngày 2026-08-13 trên exact candidate
  `d773641f796076b90f31a876ee840a427db43372`: disposable/shared forward-only
  `31 false -> 32 false -> 32 false`, exact ACL/PostgreSQL, CI/security, deploy/live feature-off/
  privacy và post-live no-side-effect acceptance đều PASS. Không rollback; shared final là
  `32 false`, hai media feature tiếp tục off.
- P4-07 đã `DONE` ngày 2026-08-14 trên exact runtime candidate
  `2c309eabed9a4b8425f12895df071ee5f06edfb0`: disposable/shared forward-only
  `32 false -> 33 false -> 33 false`, exact ACL, final/post-live
  `ledger=33 dirty=false media_features=false moderation_side_effects=0`, CI/security, exact
  Render/Cloudflare deploy và live feature-off/privacy/accessibility/no-side-effect acceptance đều
  PASS. Không rollback; disposable branch được giữ lại.
- P4-08 đã `DONE` ngày 2026-08-15: migration `000034_persistent_room_conversations` mở rộng
  canonical `conversations` bằng `media_space_id`, tenant-composite FK, partial unique index và room
  shape. Disposable/shared đều forward-only `33 false -> 34 false -> 34 false`; exact ACL,
  authority/concurrency/privacy, CI/security và deploy/live feature-off acceptance PASS.
- P4-09 đã `DONE`: migration `000035_media_room_recovery` chỉ mở rộng exact
  `media_space_mutation_receipts.operation` allowlist bằng `recover` và buộc start/recover receipt
  có result RoomInstance. Không thêm bảng hoặc runtime privilege. Recovery khóa exact latest failed
  instance, tạo `attempt_number + 1` dưới one-active partial unique invariant và giữ provider call
  ngoài transaction. Disposable owner preflight, forward-only/idempotent migration, exact ACL,
  recovery concurrency và toàn bộ media PostgreSQL regression PASS. Disposable/shared đều đạt
  forward-only/idempotent `34 false -> 35 false -> 35 false`; exact ACL, final/post-live snapshot
  giữ `35 dirty=false`, media force-off và shared `recovery_side_effects=0`. Exact CI/security,
  Render/Cloudflare và live privacy/concealment/accessibility acceptance đều PASS.
- P4-10 đã `DONE`: migration `000036_media_join_diagnostics` thêm bounded event schema,
  exact tenant/space/room/participant FK, retention đúng 30 ngày và maintenance-only bounded
  `SECURITY DEFINER ... SKIP LOCKED` purge. Runtime chỉ có exact column SELECT/INSERT; không
  UPDATE/DELETE/function execute. Disposable/shared forward-only `35 false -> 36 false -> 36 false`,
  exact ACL, metric math, retention/purge concurrency, CI/security và shared/live gates đều PASS.
- P4-12 không có migration hoặc rollback. Disposable final ở `ledger=36 dirty=false` đã PASS exact
  lifecycle resolver/authority/concurrency/quota/privacy và runtime ACL. Shared final read-only
  snapshot giữ `ledger=36 dirty=false media_features=false`, diagnostics hết hạn/retention violation
  bằng `0` và `retained_enabled_media_overrides=0` sau Admin kill-switch. Disposable branch tiếp tục
  được giữ lại; không có shared schema write ngoài lịch sử forward-only đã nghiệm thu.
- Chưa có backup/restore drill, PITR gate hoặc connection load test cho pilot.
