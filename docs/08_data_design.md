# 08. Data Design

## 1. Nguồn dữ liệu

| Nguồn | Loại | Ghi chú |
|---|---|---|
| Ca do reporter/giám khảo gửi | Đầu vào của luồng chạy thật | Trong MVP chỉ dùng dữ liệu synthetic; có thể thử nhiều nội dung mô phỏng khác nhau, không nhập thông tin cá nhân/tài khoản/giao dịch thật |
| Ca seed (kho nền để so khớp) | **Synthetic** | `is_synthetic = true`, hiển thị nhãn trong UI |
| Ca seed viết lại từ cảnh báo công khai | **Synthetic** | Nguồn nằm trong allowlist `data/sources/sources.json`; chỉ lưu metadata, URL và tóm tắt tự viết, không lưu toàn văn bài báo; bằng chứng phải nguyên văn trong báo cáo giả; xem `docs/decisions/DECISIONS.md` (D01–D07) |
| Biến thể do simulator sinh | **Synthetic**, có nhãn campaign | Dùng cho bộ đánh giá và gap report |
| Ảnh/chat mẫu cho giám khảo | Synthetic | Kèm hướng dẫn 1 trang |
| Mẫu Owner Action Package | Tự viết, gắn nhãn `illustrative` | Không ghi "đã xác minh" |

**Quy ước định danh giả:** tiền tố `DEMO` (ví dụ `DEMO-ACC-0012`, `DEMO-PHONE-0007`), domain đuôi `.example`; không trùng số/tài khoản/link thật. **Không** có dữ liệu cá nhân thật, dữ liệu giao dịch hay dữ liệu nội bộ MoMo. Người dùng thử sản phẩm cũng chỉ nhập dữ liệu mô phỏng; việc luồng API chạy thật không đồng nghĩa được phép đưa dữ liệu thật vào hệ thống.

**Pháp lý (nhắc lại):** Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP có hiệu lực từ 01/01/2026; số điện thoại, hình ảnh cá nhân, thông tin tài khoản số... có thể thuộc dữ liệu cá nhân. Nhóm cần tự đối chiếu văn bản chính thức. Dùng dữ liệu thật cần rà soát pháp lý riêng; tài liệu này không phải tư vấn pháp lý.

## 2. Kiểu dữ liệu chính

```text
cases ─┬─ case_files
       ├─ entities (định danh chuẩn hóa)
       ├─ evidence_refs
       ├─ case_links (self-join qua case_a/case_b)
       └─ owner_action_packages
audit_events · ai_cache · rate_limits
sim_campaigns ─ sim_variants     eval_pairs ─ eval_runs
drill_assignments (diễn tập nội bộ do admin kích hoạt)
```

## 3. Schema mục tiêu (rút gọn)

Đối chiếu code ngày 02/12/2026: schema có 16 bảng (12 bảng lõi, `security_alerts`, `security_reports`, `advisories`, `drill_assignments`). `eval_runs` dưới đây vẫn chỉ là thiết kế; đánh giá xuất file, không lưu bảng này. `practice_sessions` không được triển khai; trạng thái diễn tập lưu trong `drill_assignments` theo ngoại lệ được owner duyệt.

Không sửa schema Drizzle hoặc hợp đồng DB chỉ bằng cách sửa tài liệu. Nếu cần persistence cho W14 hoặc lưu `eval_runs`, phải tạo thay đổi code/schema/migration riêng, rà soát quyền sở hữu file và cập nhật contract nếu ảnh hưởng hợp đồng.

```sql
-- Ca
cases(
  id UUID PK,
  access_token TEXT,                         -- cho reporter xem lại ca của mình
  source TEXT CHECK (source IN ('reporter','seed','sim')),
  is_synthetic BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT CHECK (status IN ('processing','needs_confirmation','ready','in_progress','closed','degraded')),
  raw_text TEXT NULL,
  summary TEXT NULL,
  tactic_profile JSONB NULL,                 -- TacticProfile (Zod)
  scenario_family TEXT NULL,
  amount_vnd BIGINT NULL,
  transaction_time TIMESTAMPTZ NULL,
  field_state JSONB NULL,                    -- ai_extracted | reporter_confirmed | analyst_confirmed theo trường
  urgency_score REAL NULL,                   -- quy tắc xác định
  owner TEXT NULL,
  due_at TIMESTAMPTZ NULL,
  outcome TEXT NULL CHECK (outcome IN ('confirmed_scam','not_scam','unknown')),
  prompt_version TEXT, model_name TEXT,
  created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ, closed_at TIMESTAMPTZ NULL
)

-- Tệp đính kèm (ảnh đã nén, giới hạn kích thước chặt)
case_files(
  id UUID PK, case_id UUID FK, mime_type TEXT, size_bytes INT,
  data BYTEA, delete_after TIMESTAMPTZ, deleted_at TIMESTAMPTZ NULL
)

-- Định danh trích xuất
entities(
  id UUID PK, case_id UUID FK,
  type TEXT CHECK (type IN ('account','phone','url','domain')),
  value_normalized TEXT,                     -- dùng cho khớp chính xác
  value_masked TEXT,                         -- hiển thị
  bank TEXT NULL,
  needs_confirmation BOOLEAN DEFAULT FALSE,
  confirmed_by TEXT NULL CHECK (confirmed_by IN ('reporter','analyst')),
  lookup_eligible BOOLEAN DEFAULT FALSE      -- P1: lookup-lite
)
-- INDEX (type, value_normalized)

-- Tham chiếu bằng chứng
evidence_refs(
  id UUID PK, case_id UUID FK, field_path TEXT,   -- ví dụ 'tactic_profile.requested_action'
  source TEXT CHECK (source IN ('text','file')), file_id UUID NULL,
  excerpt TEXT,                              -- đoạn chữ mô hình đọc được; KHÔNG dùng tọa độ pixel
  provenance TEXT CHECK (provenance IN ('in_material','reporter_statement','inferred')),
  level TEXT CHECK (level IN ('high','medium','low')),
  verified_verbatim BOOLEAN NULL             -- kết quả kiểm tra nguyên văn
)

-- Liên kết giữa hai ca
case_links(
  id UUID PK, case_a UUID FK, case_b UUID FK,
  status TEXT CHECK (status IN ('suspected_link','confirmed_link','rejected_link','removed_link')),
  score REAL,                                -- điểm chiến thuật do code tính
  shared_indicators JSONB,                   -- tín hiệu riêng, không cộng vào score
  field_results JSONB,                       -- [{field, status, reason, evidence_a, evidence_b}]
  counter_evidence JSONB,
  config_version TEXT, prompt_version TEXT,
  decided_by TEXT NULL, decision_reason TEXT NULL, decided_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ
)
-- UNIQUE (LEAST(case_a,case_b), GREATEST(case_a,case_b))

-- Gói đề nghị (bản nháp, không tự gửi)
owner_action_packages(
  id UUID PK, case_id UUID FK,
  recipient TEXT CHECK (recipient IN ('risk_lead','legal')),
  template_id TEXT, template_label TEXT DEFAULT 'illustrative',
  content JSONB,                             -- dữ kiện, bằng chứng, thiếu, phần cần che, đề nghị
  missing_fields JSONB, redactions JSONB,
  status TEXT CHECK (status IN ('draft','reviewed','exported')),
  created_by TEXT, reviewed_by TEXT NULL, created_at TIMESTAMPTZ
)

-- Nhật ký kiểm toán
audit_events(
  id UUID PK, actor TEXT CHECK (actor IN ('ai','analyst','reporter','system')),
  action TEXT, target_type TEXT, target_id TEXT,
  detail JSONB NULL,                         -- không chứa toàn văn input
  created_at TIMESTAMPTZ
)

-- Cache AI và rate limit (thay cho bộ nhớ tiến trình)
ai_cache(key TEXT PK, response JSONB, prompt_version TEXT, created_at TIMESTAMPTZ)
rate_limits(key TEXT, window_start TIMESTAMPTZ, count INT, PRIMARY KEY (key, window_start))

-- Simulator
sim_campaigns(
  id TEXT PK, scenario_family TEXT, definition JSONB,   -- persona, steps, markers, url pattern, định danh giả
  generator_version TEXT, created_at TIMESTAMPTZ
)
sim_variants(
  id UUID PK, campaign_id TEXT FK, case_id UUID FK NULL,
  variant_type TEXT CHECK (variant_type IN ('base','hard_positive','hard_negative','easy_negative')),
  seed INT, generator_version TEXT
)

-- Bộ đánh giá
eval_pairs(
  id UUID PK, case_a UUID FK, case_b UUID FK,
  label TEXT CHECK (label IN ('same_campaign','different_campaign','uncertain')),
  pair_type TEXT,                            -- hard_positive | hard_negative | easy_negative
  split TEXT CHECK (split IN ('dev','holdout')),
  labeled_by TEXT, labeled_at TIMESTAMPTZ, dataset_version TEXT, notes TEXT NULL
)
eval_runs(
  id UUID PK, run_at TIMESTAMPTZ, config_version TEXT, prompt_version TEXT,
  dataset_version TEXT, split TEXT, threshold REAL,
  tp INT, fp INT, fn INT, tn INT, excluded_uncertain INT,
  baseline JSONB, errors JSONB
)

-- Diễn tập được admin giao (ngoại lệ chốt nộp)
drill_assignments(
  id UUID PK DEFAULT gen_random_uuid(),
  scenario_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | in_progress | completed | cancelled
  created_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ NULL, completed_at TIMESTAMPTZ NULL,
  result JSONB NULL,
  is_synthetic BOOLEAN NOT NULL DEFAULT TRUE CHECK (is_synthetic = true)
)
```

## 4. Quy tắc xử lý dữ liệu

**Chuẩn hóa định danh (`normalize.ts`):** bỏ khoảng trắng/dấu phân cách, SĐT về một dạng (+84 / 0), hạ chữ thường, tách domain từ URL, loại tham số theo dõi.

**Provenance:**

| Giá trị | Nghĩa |
|---|---|
| `in_material` | Có trong tài liệu/ảnh người báo cáo cung cấp (nhớ: vẫn do reporter cung cấp, chưa được xác thực độc lập) |
| `reporter_statement` | Người báo cáo khai |
| `inferred` | AI suy luận, cần xác nhận |

**Trạng thái trường:** `ai_extracted` → `reporter_confirmed` → `analyst_confirmed`. Trường chưa xác nhận **không** được dùng để bật chia sẻ (lookup) hoặc đưa vào gói đề nghị mà không gắn cờ.

**Chống gán nhãn sai:**
- Một ca đơn lẻ chỉ là "có báo cáo", không phải "đã xác nhận lừa đảo".
- `confirmed_link` chỉ do analyst, kèm lý do; `removed_link` khi phát hiện sai, lưu lý do và audit.
- (P1) `lookup_eligible` chỉ bật khi analyst xác nhận chỉ báo thuộc chiến dịch **và** đủ điều kiện (≥ 2 báo cáo độc lập hoặc analyst + người duyệt thứ hai).

**Lưu giữ và xóa:** ảnh có `delete_after` (mặc định 24 giờ cho dữ liệu demo); xóa khi truy cập/khi gọi script dọn; ghi audit.

**Che dữ liệu:** `value_masked` cho hiển thị; analyst xem đầy đủ; gói đề nghị liệt kê `redactions`. Trước khi gửi LLM, che các trường không cần thiết nếu có thể (dữ liệu demo vốn là synthetic).

**Tách dữ liệu:** mọi bản ghi demo `is_synthetic = true`. Nếu sau này có dữ liệu thật, phải tách môi trường và có rà soát pháp lý trước.


## 5. Đối chiếu triển khai hiện tại

| Nhóm dữ liệu | Bảng trong thiết kế | Trạng thái `schema.ts` |
|---|---|---|
| Case và tệp | `cases`, `case_files` | Có khai báo |
| Định danh và bằng chứng | `entities`, `evidence_refs` | Có khai báo |
| Matching và quyết định | `case_links` | Có khai báo |
| Điều phối và audit | `owner_action_packages`, `audit_events` | Có khai báo |
| Cache và giới hạn | `ai_cache`, `rate_limits` | Có khai báo |
| Simulator | `sim_campaigns`, `sim_variants` | Có khai báo |
| Evaluation | `eval_pairs`, `eval_runs` | Chỉ `eval_pairs` có khai báo; `eval_runs` chưa có |
| Staff Security Training | `drill_assignments` | Đã có schema/migration và query nguyên tử cho tạo, bắt đầu, trả lời, kết thúc, hủy |

**Phạm vi W14:** lưu tối thiểu trong `drill_assignments`, không thêm `practice_sessions` hoặc LMS. Pending có `result = null`; in_progress lưu `{ analyst_id, choices }`; completed bổ sung `score`, `results` (đạt/chưa đạt và giải thích mỗi tiêu chí), `feedback`, `feedback_source`, phiên bản kịch bản/rubric/prompt. JWT gắn assignment và analyst; DB compare-and-swap trên trạng thái và choices chống replay. Chỉ admin tạo/hủy pending và đọc danh sách kết quả, analyst chỉ truy cập đợt đã giao. Không có endpoint công khai tự tạo phiên.

**Phạm vi W13:** theo `docs/10_mvp_scope.md`, kết quả đánh giá được xuất ra `reports/eval-results.json`. Bảng `eval_runs` chỉ cần triển khai nếu nhóm quyết định lưu lịch sử đánh giá trong DB; hiện không được mô tả như đã hoạt động.


## 6. Ranh giới lưu trữ và trạng thái thực tế

- Database là **Supabase PostgreSQL**, truy cập qua `postgres` (postgres-js) + Drizzle. Contract quy định không dùng Supabase Auth, Storage hoặc Realtime trong MVP.
- Ảnh đã nén lưu trực tiếp trong cột `bytea` của `case_files`; không có bucket/Object Storage trong kiến trúc hiện tại. Vì vậy phải giữ giới hạn dung lượng chặt và chính sách `delete_after`.
- `src/lib/db/schema.ts` khai báo 16 bảng; 4 bảng bổ sung được ghi dưới đây. Không có `eval_runs` và `practice_sessions`.
- `scripts/eval-run.ts` xuất báo cáo đánh giá ra file; không ghi `eval_runs`. Không xem sự tồn tại của schema là bằng chứng đã migrate database triển khai.
- `POST /api/cases` lưu ca và khởi chạy pipeline; GET/PATCH kiểm tra analyst hoặc token của đúng người báo cáo trước truy vấn. Các API nội bộ kiểm tra vai trò riêng, không dựa vào middleware trang.

> **Cập nhật 01/12/2026 (D21):** Quy tắc `lookup_eligible` đã được hiện thực qua `evaluateIndicatorEligibility` (`src/lib/indicators/eligibility.ts`) và `POST /api/cases/[id]/indicators` (yêu cầu `outcome = 'confirmed_scam'`, `confirmed_by IS NOT NULL`, `needs_confirmation = false`, và >= 2 ca phân biệt không phải `sim`; tự động thu hồi khi đổi `outcome` khỏi `confirmed_scam`).

### Bảng 13: `security_alerts` (Ngoại lệ D10 theo D23)

Lưu cảnh báo bảo mật hệ thống tổng hợp theo cửa sổ thời gian và `dedupe_key` (`rule_code:ip12:bucket`), bật RLS, CHECK `severity` (`low|medium|high`) và `status` (`open|acknowledged|closed`), index `(status, severity, last_seen_at)`. Không lưu chuỗi thô do người dùng nhập.

### Bảng 14: `security_reports` (Ngoại lệ D10 lần hai theo D26)

Lưu báo cáo sự cố bảo mật công khai tối giản (`category`, `area`, `reporter_severity`, `description <= 1000`, `status`, `subject_key`, `delete_after = created_at + 30d`), bật RLS, CHECK constraints và index `(status, created_at)`. Không lưu thông tin liên hệ.

### Bảng 15: `advisories` (Ngoại lệ D10 lần ba theo D28)

Lưu gợi ý, bản nháp và cảnh báo đã xuất bản (`status: suggested|draft|published|rejected|archived`, `audience: public|staff`, `category: fraud|cyber`, `origin: system_cases|system_security|news|manual`), bật RLS, CHECK constraints và index `(status, audience, published_at)`.

### Bảng 16: `drill_assignments` (ngoại lệ owner duyệt 02/12/2026)

Migration `drizzle/0003_drill_assignments.sql`: CHECK trạng thái và synthetic, bật RLS, index `(status, created_at)`. API dùng kết nối server DB; không cấp policy truy cập trực tiếp từ client. Admin hủy chỉ khi pending; bắt đầu và lưu lựa chọn cùng audit trong transaction. `drill_*` bị lọc khỏi audit analyst, gồm cả metadata training cũ. Không lưu ghi chú tự do của học viên, mật khẩu hay thông tin cá nhân trong kết quả.

Kịch bản `staff_helpdesk.v1` có ngoại lệ tên gửi/mã yêu cầu tự nhiên trước reveal theo `06` §6.3 và `AGENTS` §3.3; dữ liệu DB vẫn synthetic. Kết quả chỉ dùng đào tạo, không kỷ luật/xếp hạng.

### Nạp lại nội dung seed khi chốt

`npm run db:seed -- --refresh-content` cập nhật nội dung của đúng ca seed synthetic và evidence tương ứng, giữ định danh, trạng thái/đánh giá/quyết định xử lý đã có. Không dùng `--reset` để cập nhật nội dung trên DB đã có quyết định. Kiểm tra lại liên kết đã lưu nếu chúng dựa vào evidence cũ; không tự sửa quyết định của analyst.
