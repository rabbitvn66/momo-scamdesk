# Mori — UI/UX Design (phong cách lấy cảm hứng từ MoMo)

Tên hiển thị: Mori; logo kính lúp và bố cục theo yêu cầu đổi nhận diện mới của owner thay thế hướng dẫn header/trang vào cũ; giữ toàn bộ token màu. Theo yêu cầu owner cập nhật, trang chủ chỉ kể chuyện và dẫn đến đăng nhập, không bày module; sau xác thực hiển thị thanh điều hướng riêng cho Người dùng / Nhân viên / Quản trị viên. Cổng đăng nhập có ba lựa chọn không gian ở dưới biểu mẫu; lựa chọn không cấp quyền, tài khoản được máy chủ xác thực mới quyết định vai trò. Giữ lối báo cáo ẩn danh ở đó. Trang kể chuyện có chuyển động CSS nhẹ, tắt khi người dùng yêu cầu giảm chuyển động. Theo cập nhật mới nhất, bỏ nhãn MoMo Hackathon khỏi giao diện; cảnh chuyển động làm nền như thiết kế ban đầu, chỉ làm dịu vùng sát khối chữ bằng lớp chuyển sắc mềm; giữ các điểm sáng, đường chỉ và kính lúp nổi bật ở phần nền còn lại; toàn bộ từng khối câu chuyện (chữ, nền, đường viền, hình minh họa và điểm thời gian) chuyển từ trắng đen sang màu khi cuộn đến vùng đọc giữa màn hình hoặc rê chuột lên khối. Trang chủ chỉ có một nút Đăng nhập ở cụm bên trái của header; bỏ liên kết Câu chuyện/Đọc câu chuyện và các CTA đăng nhập lặp lại. Header trang chủ giữ nút đăng nhập trong tầm nhìn khi cuộn; không hiển thị tab nghiệp vụ trước đăng nhập. Đường dẫn trang và nút quay về dùng cùng cỡ chữ 14 px. Khối trở về trắng đen khi không còn nằm trong vùng đọc và không được rê chuột hoặc lấy nét; chế độ giảm chuyển động vẫn đổi màu tức thời.

> Tài liệu cho coder restyle giao diện. **Chỉ đổi giao diện** (Tailwind, CSS, markup). Không đổi logic, API, schema, tên `data-testid`.
> Cập nhật: 29/11/2026. Hạn đóng băng tính năng: 01/12.

## 0. Nguyên tắc (đọc trước)

1. **Lấy cảm hứng, không sao chép.** Dùng tông hồng berry, bo góc lớn, nền sáng, chữ sans tròn. **Không** dùng logo MoMo, biểu tượng, mascot, ảnh hay minh họa của MoMo. Thương hiệu hiển thị vẫn là **Mori**. Không hiển thị nhãn cuộc thi trong giao diện.
2. **Lý do an toàn:** đây là sản phẩm chống lừa đảo. Giao diện giống hệt MoMo sẽ trông như hàng giả mạo. Hướng dẫn thương hiệu của MoMo cho đối tác cũng khuyên không dùng màu trùng hoặc quá giống màu thương hiệu MoMo.
3. **Không có mã màu chính thức của MoMo** trong tài liệu công khai mà nhóm tra được. Bảng màu dưới đây là **tông xấp xỉ do nhóm chọn**, đặt toàn bộ trong biến để đổi một chỗ. Nếu muốn khớp hơn, lấy mẫu màu từ ảnh chụp màn hình app MoMo rồi sửa 3 biến `--brand-*`.
4. Giữ `SyntheticBanner` trên mọi trang (ngoại lệ trang luyện tập, nếu làm, đã ghi ở `docs/decisions`).
5. Mobile-first: người báo cáo dùng điện thoại. Kiểm ở 375 px trước, rồi 768 px, rồi 1280 px.
6. Chỉ dùng Tailwind core + `next/font` (có sẵn trong Next). **Không thêm dependency.**

## 1. Design tokens

Đặt trong `src/app/globals.css` (biến CSS) và ánh xạ vào `tailwind.config.*` (`theme.extend.colors`). Trang hiện đã dùng lớp `text-primary`, nên định nghĩa `primary` sẽ lan sang các trang analyst mà không phải sửa từng file.

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--brand-600` (`primary`) | `#A50064` | Nút chính, liên kết, tiêu điểm |
| `--brand-700` | `#85004F` | Hover/active nút chính |
| `--brand-500` | `#C2185B` | Biểu tượng nhấn, viền focus phụ |
| `--brand-100` | `#FCE4F1` | Nền chip, nền thông tin nhẹ |
| `--brand-50` | `#FFF5FA` | Nền vùng nổi bật |
| `--plum-900` | `#3B0A2A` | Tiêu đề lớn, chữ trên nền hồng nhạt |
| `--ink-900` | `#1F2330` | Chữ chính |
| `--ink-600` | `#515A6B` | Chữ phụ |
| `--ink-400` | `#8A93A3` | Gợi ý, placeholder |
| `--line` | `#E6E8EE` | Viền, đường kẻ |
| `--surface` | `#FFFFFF` | Thẻ |
| `--bg` | `#F7F7FA` | Nền trang |
| `--success` | `#15803D` | Thành công, "Sẵn sàng" |
| `--warning` | `#B45309` (chữ) / `#FEF3C7` (nền) | Cảnh báo, "Cần xác nhận", banner synthetic |
| `--danger` | `#C62828` (chữ) / `#FDECEC` (nền) | Lỗi, "Suy giảm AI" |
| `--info` | `#1D4ED8` | Thông tin |

Lưu ý: **không dùng hồng cho lỗi**, vì hồng là màu thương hiệu; lỗi dùng đỏ `--danger`. Trạng thái luôn có **chữ** kèm màu (không chỉ dựa màu).

Độ tương phản chữ trắng trên `#A50064` tính nhẩm khoảng 7,5:1; coder kiểm lại bằng công cụ trước khi chốt. Chữ phụ `--ink-600` trên `--bg` phải đạt 4,5:1.

### Chữ

- Phông: **Be Vietnam Pro** qua `next/font/google` (hỗ trợ tiếng Việt, dáng tròn gần phong cách MoMo). Có phương án dự phòng `system-ui, sans-serif`.
- Cỡ: tiêu đề trang 28/36 px (mobile 24/32), tiêu đề thẻ 18/26, chữ thường 15/24, chữ nhỏ 13/20. Số tiền và mã ca dùng chữ đậm, số tabular (`tabular-nums`).

### Hình khối

- Bo góc: thẻ `16px`, ô nhập `12px`, nút và chip `999px`.
- Bóng: thẻ `0 1px 2px rgba(31,35,48,.06), 0 4px 16px rgba(31,35,48,.06)`. Không bóng nặng.
- Khoảng cách: bội của 4 px; padding thẻ 20 px (mobile) / 24 px (desktop); khoảng cách giữa các thẻ 16 px.
- Vùng bấm tối thiểu 44×44 px.

## 2. Thành phần dùng chung (`src/components/common/*`)

| Thành phần | Quy cách |
|---|---|
| Header | Nền trắng, viền dưới `--line`. Khách thấy logo Mori và một nút Đăng nhập ở cụm bên trái; không có nhãn cuộc thi hoặc tab nghiệp vụ. Sau đăng nhập dùng sidebar theo vai trò, menu gọn trên mobile. |
| Nút chính | Nền `--brand-600`, chữ trắng, hover `--brand-700`, bo tròn, cao 48 px, trạng thái `disabled` xám nhạt rõ ràng, có vòng focus 3 px `--brand-100` + viền `--brand-600` |
| Nút phụ | Nền trắng, viền `--brand-600`, chữ `--brand-600` |
| Nút nguy hiểm (Từ chối/Gỡ) | Viền và chữ `--danger`, nền trắng |
| Ô nhập | Cao 48 px, viền `--line`, focus viền `--brand-600`; nhãn phía trên cỡ 13 px đậm; thông báo lỗi dưới ô bằng chữ `--danger` kèm biểu tượng |
| Thẻ | Nền trắng, bo 16 px, bóng nhẹ, tiêu đề 18 px |
| Chip/Badge | Cao 24 px, bo tròn, chữ 12 px đậm; `StatusBadge` giữ nguyên tên và props, chỉ đổi class màu theo token |
| Cảnh báo (Alert) | Nền nhạt theo ngữ nghĩa, viền trái 4 px, biểu tượng + tiêu đề + nội dung; `role="alert"` cho lỗi |
| Banner synthetic | Giữ nền vàng, chữ đậm đủ tương phản, luôn trên cùng |
| Bảng | Tiêu đề nền `--brand-50`, chữ `--ink-600` in hoa nhỏ; hàng cách nhau bằng `--line`; hover hàng nền `--bg`. **Mobile (<768 px) chuyển thành danh sách thẻ** |
| Bước (stepper) | Dùng cho luồng báo cáo: **1 Gửi nội dung → 2 AI đọc → 3 Xác nhận**; bước hiện tại tô `--brand-600`, bước xong có dấu tích |
| Trạng thái rỗng | Biểu tượng đơn giản (nét), một câu mô tả, một nút hành động |
| Khung tải | Dòng chữ thật ("Đang tải lên…", "AI đang đọc nội dung…"); không thanh phần trăm giả |

`MaskedValue`: giữ chữ đơn sắc (font mono), nền `--bg`, bo 8 px; nút "Xem đầy đủ" cỡ nhỏ nằm cạnh.

## 3. Từng màn hình

### 3.1 Trang chủ `/`
Hero nền tối với cảnh chuyển động Mori và khối chữ dễ đọc. Phần kể chuyện gồm bốn chương, có hai lời kể nguyên văn từ ca seed giả lập, giải thích “đối chiếu 47” là tên thủ tục do người mạo danh tự dựng trong câu chuyện, không thay đổi dữ liệu gốc. Cuộn để đọc; giữ hiệu ứng trắng đen sang màu theo vùng đọc. Chỉ một liên kết Đăng nhập trong header, không lặp CTA trong hero hoặc cuối trang. Báo cáo ẩn danh vẫn truy cập từ trang đăng nhập.

### 3.2 `/report` (người báo cáo)
- Một thẻ lớn: stepper, ô văn bản (đếm ký tự bên phải dưới), khu tải ảnh (viền nét đứt `--brand-500`, nền `--brand-50`, hiển thị kích thước trước/sau nén), nút **Điền ví dụ** dạng liên kết nhỏ.
- Lời nhắc dữ liệu synthetic ở thẻ vàng nhạt phía trên ô nhập.
- Nút gửi chính chiếm toàn chiều rộng trên mobile; khi đang gửi hiện nút **Hủy** bên cạnh.

### 3.3 `/report/[id]` (xác nhận)
- Stepper đang ở bước 3. Tóm tắt trong thẻ nền `--brand-50`.
- Mỗi định danh là một thẻ nhỏ: nhãn loại (Số điện thoại / Tên miền / Số tài khoản) trên, ô nhập dưới. Định danh `needs_confirmation` có viền `--warning` và dòng cảnh báo chữ số.
- Khối **Số tiền** và **Thời gian giao dịch** hai cột (desktop) / một cột (mobile).
- Ô tích xác nhận trong thẻ riêng; nút **Xác nhận thông tin & Gửi phân tích** cố định ở đáy màn hình mobile.
- Màn hình cảm ơn: biểu tượng khiên tích xanh (giữ), mã ca rút gọn, thẻ lưu ý "mô phỏng, không cam kết thu hồi tiền" màu vàng nhạt.

### 3.4 `/analyst/login`
Thẻ giữa màn hình, rộng tối đa 400 px; hiển thị tài khoản demo trong khung `--brand-50` nhỏ (để giám khảo dễ thử).

### 3.5 `/analyst` (hàng đợi)
- Thanh trên: tiêu đề, bộ lọc trạng thái dạng chip, liên kết Audit.
- Bảng (desktop) / thẻ (mobile): mã ca (mono), **mức ưu tiên** (chip, kèm chữ "Ưu tiên", không chỉ số), kịch bản, số tiền (đậm, tabular), trạng thái, người phụ trách, số ca liên kết, chip "Synthetic".
- Chú thích dưới bảng: "Mức ưu tiên là thứ tự xử lý theo quy tắc, không phải xác suất lừa đảo."

### 3.6 `/analyst/cases/[id]` (chi tiết)
Bố cục hai cột desktop (trái 2/3 hồ sơ và liên kết, phải 1/3 quản lý ca và gói đề nghị); một cột mobile.
- **Liên kết:** hai nhóm tách rõ, mỗi nhóm một tiêu đề: **Trùng định danh** (chip định danh, ghi chú "không tính vào điểm thủ đoạn") và **Tương đồng thủ đoạn** (điểm, nhãn Nghi vấn/Mạnh). Bảng theo từng trường với chip `Khớp / Một phần / Khác / Chưa rõ` (có chữ), hai đoạn trích đặt cạnh nhau. Khối **"Vì sao có thể KHÔNG liên quan"** là thẻ viền `--warning`, đặt nổi bật, mở sẵn.
- Nút **Xác nhận / Từ chối / Gỡ** mở hộp thoại: tiêu đề, ô lý do (bắt buộc ≥ 5 ký tự, đếm ký tự), nút Hủy + nút xác nhận.
- **Gói đề nghị:** nhãn **ILLUSTRATIVE** to, viền `--brand-600`; "Thông tin còn thiếu" và "Dữ liệu đã được che" là hai danh sách chip; thanh trạng thái draft → reviewed → exported; **tuyệt đối không có nút Gửi**.

### 3.7 `/analyst/audit`
Bảng nhỏ gọn, nhãn actor có chữ (AI / Analyst / Reporter / Hệ thống) và màu khác nhau, cột `detail` rút gọn, bộ lọc ở trên, phân trang dưới.

## 4. Chuyển động và trạng thái

- Chuyển màu nút/viền 150 ms. Tôn trọng `prefers-reduced-motion` (tắt mọi chuyển động).
- Mọi nút bấm có trạng thái: mặc định, hover, focus (nhìn rõ), đang xử lý (khóa + chữ "Đang…"), vô hiệu.
- Mọi danh sách và bảng có trạng thái rỗng và trạng thái lỗi bằng tiếng Việt.

## 5. Khả năng tiếp cận (bắt buộc)

- Tương phản chữ ≥ 4,5:1 (chữ lớn ≥ 3:1). Kiểm các cặp token trước khi chốt.
- Không dùng màu làm tín hiệu duy nhất; có chữ hoặc biểu tượng.
- Có `label` cho mọi ô nhập, `aria-label` cho nút biểu tượng, vòng focus nhìn thấy được, thứ tự Tab hợp lý.
- Giữ nguyên tất cả `data-testid` đã có (phục vụ e2e).

## 6. Phân task cho coder (tránh xung đột với 027 và 046)

027 và 046 đang xây giao diện analyst. Để hai bên không đụng nhau, restyle chia hai đợt:

| Đợt | Khi nào | Phạm vi file | Ai |
|---|---|---|---|
| **A. Token và nền** | Làm ngay, nhánh riêng `feat/ui-tokens` | `tailwind.config.*`, `src/app/globals.css`, `src/app/layout.tsx` (phông + header + footer), `src/app/page.tsx` (trang chủ), `src/app/(public)/report/**`, `src/app/analyst/login/page.tsx`. **Không** sửa `src/app/analyst/page.tsx`, `src/app/analyst/cases/**`, `src/app/analyst/audit/**`, `src/components/analyst/**`, `src/components/common/*` | Coder thứ ba |
| **B. Thành phần dùng chung và trang analyst** | **Sau khi** merge nhánh của 027 và 046 | `src/components/common/*`, `src/app/analyst/**`, `src/components/analyst/**` | Một coder, hoặc 027/046 làm tiếp |

Vì các trang analyst hiện đã dùng `text-primary`, đợt A đã làm chúng đổi sang màu thương hiệu mới mà không cần sửa file.

### Prompt cho đợt A (dán sau Prompt 0)

```text
Nhánh: tạo feat/ui-tokens từ main. KHÔNG commit các file chưa theo dõi trong data/.
TASK UI-A — Áp dụng design tokens và restyle trang công khai theo docs/ui_ux_design.md (đọc kỹ mục 0, 1, 2, 3.1–3.4, 4, 5).
Được sửa: tailwind.config.*, src/app/globals.css, src/app/layout.tsx, src/app/page.tsx, src/app/(public)/report/**, src/app/analyst/login/page.tsx, và file mới trong src/components/ui/ nếu cần (Alert, Stepper...).
KHÔNG sửa: src/app/analyst/page.tsx, src/app/analyst/cases/**, src/app/analyst/audit/**, src/components/analyst/**, src/components/common/* (đang có người khác làm), src/lib/**, API, schema.
Chỉ đổi giao diện: không đổi logic, không đổi tên hay vị trí data-testid, không thêm dependency (phông dùng next/font/google: Be Vietnam Pro, kèm font dự phòng). Không dùng logo/ảnh của MoMo. Chip "MoMo Hackathon" giữ dạng chữ.
Kiểm tra: typecheck, lint, test (số test không giảm), build. Chạy thử ở 375 px, 768 px, 1280 px và chụp ảnh: trang chủ, /report, /report/[id] (đủ trạng thái: có định danh, degraded), màn hình cảm ơn, /analyst/login.
Báo cáo: dán NGUYÊN VĂN output của git log --oneline -5; git diff --stat main; typecheck; lint (dòng tổng kết); npm test (Test Files và Tests). Không viết "đã chạy" nếu chưa chạy.
```

## 7. Tiêu chí xong

- [ ] Tất cả màu lấy từ token; không còn mã màu rải rác trong component mới.
- [ ] Không có logo/ảnh/ biểu tượng của MoMo trong repo.
- [ ] Banner synthetic hiển thị ở mọi trang, đọc rõ.
- [ ] 375 px không có cuộn ngang; bảng chuyển thành thẻ.
- [ ] Tương phản đạt; thao tác bằng bàn phím được.
- [ ] `typecheck`, `lint`, `test`, `build` đều qua; e2e smoke không vỡ vì `data-testid`.
