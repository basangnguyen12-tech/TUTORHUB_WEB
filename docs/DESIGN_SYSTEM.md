# TutorHub V2 Design System

## 1. Phạm vi

Design System cung cấp ngôn ngữ thị giác và component nền cho web TutorHub. Nó không
chứa API call, quyền nghiệp vụ, route hoặc state backend. Feature sở hữu nội dung và
luồng; `@tutorhub/ui` sở hữu hành vi UI dùng chung.

## 2. Cấu trúc

| Vùng                                      | Trách nhiệm                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/design-tokens/src/tokens.css`   | Semantic tokens, light/dark theme, reduced motion                                                                                          |
| `packages/design-tokens/src/fonts.css`    | `@font-face` tự host `Inter Variable` và font dự phòng căn chỉnh metric ([ADR-0051](adr/0051-self-hosted-inter-variable-ui-typography.md)) |
| `packages/ui/src`                         | Component React, CSS `.th-*`, story và unit test                                                                                           |
| `.storybook`                              | Catalog, docs và accessibility panel                                                                                                       |
| `scripts/check-design-token-contrast.mjs` | Gate tự động cho các cặp tương phản chữ chính                                                                                              |
| `apps/web/src`                            | Layout/feature sử dụng component; không sao chép primitive                                                                                 |

Web phải import theo thứ tự:

```ts
import "@tutorhub/design-tokens/fonts.css";
import "@tutorhub/design-tokens/tokens.css";
import "@tutorhub/ui/styles.css";
import "./styles.css";
```

## 3. Nguyên tắc thị giác

- Tông trung tính sáng, điểm nhấn xanh dương mang tính vận hành; màu success/warning/
  danger/info chỉ dùng theo ý nghĩa.
- Mật độ trung bình-cao để phù hợp dashboard giáo dục; control cao 32/40/48 px.
- Radius 4/6/8 px cho control và surface; dialog tối đa 12 px. Không lồng card trang trí.
- Shadow chỉ thể hiện elevation thật như menu, dialog, toast; section bình thường dùng
  đường viền hoặc khoảng cách.
- Font giao diện tự host **Inter Variable** (`@tutorhub/design-tokens/fonts.css`, [ADR-0051](adr/0051-self-hosted-inter-variable-ui-typography.md)) kèm `@font-face` dự phòng căn chỉnh metric để đồng nhất trên mọi hệ điều hành, rõ dấu tiếng Việt, chuẩn hóa thang độ đậm `400 / 500 / 600 / 700` qua token `--font-weight-*` (`700` dành cho số liệu lớn/tiêu đề chính, không dùng `>= 800`), chữ số đều độ rộng (`tabular-nums`) và không phụ thuộc CDN ngoài; `--font-family-mono` giữ font hệ thống.
- Motion 80-280 ms, chỉ mô tả thay đổi trạng thái; không dùng animation gây dịch layout.

### 3.1 Calendar visual direction Phase 3

Calendar dùng **Teams-inspired information architecture** nhưng không sao chép component,
icon hoặc nhận diện Microsoft. Visual direction riêng của route là **Warm Academic**, lấy
cảm hứng từ palette public của [Vauliys](https://vauliys.com/):

| Vai trò đề xuất       | Tham chiếu |
| --------------------- | ---------- |
| Canvas ivory          | `#FDFDF5`  |
| Sidebar/surface cream | `#EFEEDC`  |
| Soft green accent     | `#C5DE9B`  |
| Mint information fill | `#DDEDEB`  |
| Warm brown/gold       | `#8C6A49`  |
| Primary ink           | `#282828`  |
| Dark olive/inverse    | `#343831`  |

Đây là hướng thiết kế `PROPOSED`, chưa phải token/runtime đã triển khai. Khi thực hiện
P3-02, các màu phải được map thành semantic token Calendar, có light/dark/forced-colors,
test contrast và visual regression; không hard-code rải trong component. Dùng chữ tối
trên green/mint, giữ success/warning/danger/info tách khỏi màu thương hiệu và chỉ dùng
texture/doodle ở empty/low-density surface. Grid, time, form dùng token sans chung (`Inter Variable` tự host kèm `tabular-nums` theo [ADR-0051](adr/0051-self-hosted-inter-variable-ui-typography.md)).
Editorial serif chỉ dùng cho heading nếu là font open-source tự host có glyph tiếng Việt
và qua license/performance review. Không dùng font Henriette, logo, illustration,
texture, custom cursor hoặc branded asset Vauliys nếu chưa có giấy phép.
Soft green trên cream không đủ 3:1 để tự biểu thị selection, nên selected date/view phải
có thêm outline/underline/icon hoặc text ink tối. Control boundary dẫn xuất phải đạt
non-text contrast 3:1; giá trị đề xuất hiện tại là `#838276` trên cream, không dùng
`#8B8A7E` sát ngưỡng.

### 3.2 Overview (`/app/home`) & Management (`/app/workspace`, `/app/settings`) EdTech Bento direction (`HOME-BENTO-COLOR-01`, `MGMT-UI-REDESIGN-01`)

Trang Tổng quan (`/app/home`, `apps/web/src/pages/HomePage.css`) cùng hai bề mặt quản trị Workspace (`/app/workspace`, `apps/web/src/pages/WorkspacePage.css`) và Thiết lập (`/app/settings`, `apps/web/src/pages/ProfileSettingsPage.css`) áp dụng thống nhất ngôn ngữ **EdTech Bento đa sắc có nghĩa**:

- **5 sắc độ gắn nghĩa dữ liệu (`data-tone` → `--tone-{tint,strong,line,ink,fill,on}`)**:
  - Trên `/app/home`: `sky` (Lịch & phiên học), `emerald` (Lớp học), `indigo` (Tin nhắn & workspace), `amber` (Thông báo), `rose` (Tệp học liệu).
  - Trên `/app/workspace` & `/app/settings`: `amber` (Tổ chức & phương thức đăng nhập), `indigo` (Danh tính, hồ sơ, SSO & Lavie AI), `emerald` (Thành viên & lớp bảo vệ đang bật), `sky` (Hệ thống, cờ tính năng & thiết bị), `rose` (Chương trình thử nghiệm, thu hồi & vùng nguy hiểm).
  - Component không gán cứng mã màu vật lý mà đọc qua `--tone-*` ở cả Light và `[data-theme="dark"]`; mọi cặp chữ/nền và biên focus bắt buộc đạt WCAG 2.2 AA (`>= 4.5:1` chữ thường, `>= 3:1` UI/focus) kèm hỗ trợ `forced-colors` và `prefers-reduced-motion`.
- **Ngoại lệ bo góc, Hero & khung thẻ Bento**:
  - `/app/home` dùng bo góc mềm (`18–24px` cho Hero/thẻ lối tắt/khung Bento, `999px` cho thanh tìm kiếm pill & chip thông tin) và cho phép mô hình _khung thư mục màu bọc tờ nội dung trắng_ (`.home-card` bọc `.home-card__sheet`).
  - `/app/workspace` và `/app/settings` dùng Hero định danh ở đầu trang (minh họa học viện đồ dùng học tập trên Workspace; vòng trạng thái bảo mật chia khúc kèm bảng `"Lớp bảo vệ tài khoản"` trên Thiết lập), thanh mục lục neo dính (`<nav>` tới các phân khu luôn mount sẵn trong DOM) và thẻ phẳng có dải đầu thẻ tint theo sắc + huy hiệu đặc `40px` (`14–20px` radius) phù hợp với form quản trị mật độ cao.

## 4. Token

Feature chỉ dùng token semantic như `--color-text`, `--color-surface`,
`--color-accent`, `--space-4`, `--radius-sm`, `--shadow-md`. Không dùng hex hoặc tên
màu vật lý nếu giá trị có vai trò dùng chung.

Breakpoint được tài liệu hóa ở 480/768/1024/1280 px. CSS custom properties không dùng
trực tiếp được trong điều kiện media query, vì vậy giá trị số được lặp có kiểm soát tại
media query và phải giữ đồng bộ với token.

Dark theme dùng `data-theme="dark"` trên `document.documentElement` khi người dùng bật chế độ tối trong `AppShell` (`tutorhub.theme`, xem [ADR-0052](adr/0052-app-shell-theme-command-search-and-saas-sidebar.md)); các màn hình xác thực công khai (`/sign-in`, `/complete-registration`, `/account-link`) giữ nền sáng mặc định và phòng học trực tuyến giữ phạm vi studio tối riêng.

## 5. Component công khai

- Action: `Button`, `IconButton`.
- Form: `TextField`, `TextAreaField`, `Select`, `SelectField`.
- Navigation: `Tabs`, `Menu` và các subcomponent tương ứng.
- Overlay: `Dialog`, `Drawer`, `Tooltip`, `Toast`.
- Feedback: `Skeleton`, `SkeletonGroup`, `EmptyState`, `ErrorState`,
  `ForbiddenState`, `OfflineState`, `StatusBadge`.

Quy tắc sử dụng:

1. Dùng `Button` cho command; link điều hướng vẫn là link.
2. Dùng `IconButton` chỉ với biểu tượng quen thuộc và luôn truyền `label` đã dịch.
3. Không đặt placeholder thay cho label. Error phải được truyền vào field để có
   `aria-invalid` và accessible description.
4. Dialog cho tác vụ ngắn, cần quyết định; Drawer cho cấu hình phụ cần nhiều chiều cao.
5. Toast chỉ báo kết quả không chặn. Lỗi cần người dùng xử lý phải nằm gần nguồn lỗi.
6. Loading không xóa layout; dùng skeleton có kích thước ổn định hoặc loading state của
   button. Khi gọi mạng, mutation không chạy trên render path.

## 6. Accessibility gate

- Unit test hiện bao phủ loading button, icon-only action, field/select description,
  dialog focus/Escape và tabs arrow navigation.
- `pnpm --filter @tutorhub/design-tokens test` kiểm tra tám cặp light/dark đạt 4.5:1.
- Storybook bật addon a11y với `test: "error"`; story không được có lỗi axe nghiêm trọng.
- Kiểm tra thủ công tối thiểu: Tab/Shift+Tab, Enter/Space, Escape, arrow key, zoom 200%,
  mobile width 320 px, reduced motion và Windows High Contrast khi component liên quan.

## 7. Lệnh phát triển

```powershell
pnpm storybook
pnpm storybook:build
pnpm --filter @tutorhub/ui test
pnpm --filter @tutorhub/design-tokens test
pnpm verify
```

Storybook chạy tại `http://localhost:6006`. Output tĩnh `storybook-static/` chỉ là build
artifact và bị Git-ignore.

## 8. Quy trình thêm component

1. Xác nhận component giải quyết hành vi dùng chung ở ít nhất hai feature hoặc có rủi ro
   accessibility đủ lớn để tập trung hóa.
2. Ưu tiên compose primitive hiện có; chỉ thêm dependency sau ADR hoặc giải thích kỹ thuật.
3. Định nghĩa API semantic, forward ref nếu người dùng cần focus, không expose màu vật lý.
4. Thêm CSS namespaced `.th-*`, story cho trạng thái chính và test hành vi quan trọng.
5. Chạy UI test, token contrast, Storybook build, web test/build và kiểm tra responsive.
6. Cập nhật file này nếu contract hoặc quy tắc sử dụng thay đổi.

## 9. Migration từ giao diện cũ

Migration theo luồng đang được chỉnh sửa, không thay toàn bộ ứng dụng trong một commit.
Ưu tiên route states, app shell, workspace/classroom form và các overlay. Giữ nguyên
contract API, i18n key và permission check; chỉ thay primitive/rendering. CSS cũ chỉ xóa
khi không còn selector sử dụng và đã có kiểm tra trực quan tương đương.
