# TASK 027 — Coder A: Lõi AI (giai đoạn 1)

> Người nhận: **Coder 027**. Đọc trước: `development/CONTRACT.md`, `AGENTS.md`, `docs/06_ai_design.md`, `docs/09_technical_stack.md`.
> Người duyệt và merge: **Integrator**. Hạn chót giai đoạn: theo `CONTRACT.md` mục 4.

## Tổng quan

| Mã | Việc | Ứng với | Ước tính | Nhánh | Thứ tự |
|---|---|---|---|---|---|
| **027-1** | Schema Zod: Tactic Profile + đầu ra trích xuất | Phần đầu W5 | ~2 giờ | `feat/027-1-tactic-schema` | **Làm trước**, mở PR sớm nhất có thể |
| **027-2** | Spike Gemini (1 ảnh) + giới hạn serverless | Phần W1 | ~1,5 giờ | `spike/027-2-gemini` (không merge) + `docs/027-2-spike-results` | Làm song song với 027-1; chỉ cần API key |
| **027-3** | Adapter LLM + test mock | W4 | ~3 giờ | `feat/027-3-llm-adapter` | Sau khi có số liệu spike (timeout, hạn mức) |

**Vì sao 027-1 đi đầu:** schema Tactic Profile là hợp đồng mà W5, W7, W12 (và cả Coder 046 / integrator) đều dựa vào. Cổng giai đoạn 1 yêu cầu **cả 3 người rà soát và đóng băng** nó. Mỗi giờ trễ ở đây làm trễ giai đoạn 2.

Quy ước chung: mỗi việc **một nhánh**, tạo từ `main` mới nhất, PR về `main`, **không tự merge**. Không sửa `package.json` / `package-lock.json`. Xem `development/MERGE_GUIDE.md`.

### Thiết lập

```bash
git clone https://github.com/rabbitvn66/momo-scamdesk.git && cd momo-scamdesk
npm install
cp .env.example .env.local        # điền GEMINI_API_KEY, GEMINI_MODEL do integrator gửi riêng
npm run typecheck && npm run test # phải xanh trước khi bắt đầu
```

`DATABASE_URL` chưa bắt buộc cho việc của bạn: toàn bộ test dùng mock, không chạm DB.

---

## 027-1 — Schema Zod: Tactic Profile và đầu ra trích xuất

### Mục tiêu

Một schema được cả nhóm đồng ý, đóng băng, làm nguồn sự thật cho: đầu ra LLM (W5), kiểm tra xác định (W6), so khớp (W7), biến thể simulator (W12), cặp đánh giá (W13).

### File bạn sở hữu

- `src/lib/ai/schemas/tactic-profile.ts` (đã có bản nháp)
- `src/lib/ai/schemas/extraction.ts` (đã có bản nháp)
- `src/lib/ai/schemas/vocab.ts` (mới, nếu chọn phương án từ vựng chuẩn ở D-1)
- `src/tests/schemas.test.ts` (mở rộng), `src/tests/fixtures/*.json` (mới)
- Được phép sửa **mục 3 của `docs/06_ai_design.md`** để khớp schema cuối cùng (AGENTS.md mục 9: đổi hành vi thì cập nhật tài liệu).

**Không** sửa: `link-candidate.ts`, `package.ts` (giai đoạn 2), `matching/**`, `package.json`.

### Bối cảnh: bản nháp hiện có

Scaffold đã có `TacticProfileSchema` theo `docs/06_ai_design.md` §3: mỗi trường là `Field<T> = { value | null, provenance, level, evidence[] }`, riêng `scenario_family` là enum thường. Việc của bạn **không phải viết lại từ đầu** mà **rà soát bản nháp, quyết định các điểm mơ hồ bên dưới, rồi chứng minh bằng test**.

### Các quyết định cần đưa ra (ghi lý do trong mô tả PR)

**D-1. Giá trị chuẩn cho các trường dùng để so khớp bằng code.** `docs/06` §5.3 nói trường enum được so **bằng code** (`match`/`different`/`unknown`) và độ hiếm (`rarity`) đếm theo giá trị. Nhưng `impersonated_role`, `requested_action`, `requested_tool`, `payment_channel` hiện là `string` tự do → LLM có thể trả `"police_officer"` ở ca này và `"cong_an"` ở ca kia, code sẽ coi là khác nhau và điểm rarity sai.
- Phương án (a) *(khuyến nghị)*: giữ `string` nhưng bắt buộc slug `^[a-z0-9_]+$` + danh sách từ vựng gợi ý (`vocab.ts`) đưa vào prompt; chuẩn hóa slug bằng hàm thuần.
- Phương án (b): enum đóng có `other`.
- Phương án (c): để LLM so sánh → tốn hạn mức, **loại**.
- Làm thế nào: trích tập giá trị đang dùng trong `data/seed/cases.seed.json` và `src/lib/sim/scenarios/*.ts`, đề xuất danh sách slug cho 3 họ kịch bản (`police_impersonation`, `investment_or_job`, `fake_receipt`).

**D-2. Bất biến giữa `value`, `evidence`, `level`, `provenance`.** Đề xuất (xác nhận hoặc sửa):
- `value === null` ⇒ `evidence` rỗng và `level = "low"`.
- `provenance = "inferred"` ⇒ `level ≠ "high"`.
- `value ≠ null` và `provenance = "in_material"` ⇒ `evidence.length ≥ 1`.
- Mảng (`scenario_steps`, `distinctive_markers`): không có bằng chứng thì `value = null`, **không** dùng `[]` thay cho "không biết".
- Cài bằng `superRefine` **hoặc** hàm kiểm tra riêng (`validateProfileInvariants`). Cân nhắc: Gemini có thể không nhận schema có `refine` → kiểm tra sau khi parse là an toàn hơn. Chọn và nêu lý do.

**D-3. `evidence.file_id`.** LLM không biết id tệp. Giữ `optional`; server gán sau. Ghi rõ trong comment.

**D-4. `scenario_family`.** Giữ enum (có `other`). Xác nhận không cần `Field` bọc ngoài.

**D-5. Thực thể (`entities`) trong đầu ra trích xuất.** Chuẩn hóa định danh là việc của **code** (`normalize.ts`, giai đoạn 2), không phải LLM. Đề xuất: schema LLM chỉ yêu cầu `type`, `value_raw`, `bank?`, `level`; `value_normalized` do code điền ở bước sau. Có thể tách hai kiểu: `LlmExtractionSchema` (LLM trả) và `CaseExtractionResult` (sau xử lý). Quyết định và nêu lý do.

**D-6. Đổi tên `confidence_level` → `level`** trên entity. `AGENTS.md` cấm dùng "confidence" tự khai làm đầu vào tính điểm; giữ tên `level` cho nhất quán với `Field.level`. (Rẻ nhất khi đổi ngay lúc còn DRAFT.)

**D-7. Ràng buộc đầu ra khác.**
- `amount_vnd`: số nguyên ≥ 0 hoặc `null`.
- `transaction_time`: chuỗi ISO 8601 hợp lệ hoặc `null`.
- `summary`: giới hạn độ dài (đề xuất ≤ 300 ký tự), không được rỗng.
- `.strict()` hay `.passthrough()`: chọn (đề xuất `.strict()` cho đầu ra LLM để bắt trường lạ).

**D-8. Tương thích Gemini.** Với `.nullable()`, `.default([])`, enum, `superRefine`: kiểm tra schema có dùng được với chế độ structured output của SDK hay không (phối hợp 027-2). Nếu cần `zod-to-json-schema` → nhắn integrator cài; **không** tự thêm.

### Việc phải làm

1. Đọc `docs/06_ai_design.md` §3–§5 và `docs/08_data_design.md` (provenance, trạng thái trường).
2. Chạy thử bản nháp trên dữ liệu có sẵn: toàn bộ `tactic_profile` trong `data/seed/cases.seed.json` có parse được không?
3. Quyết định D-1…D-8, sửa 2 file schema, thêm `vocab.ts` nếu cần.
4. Xuất: `TacticProfileSchema`, `TacticProfile`, `CaseExtractionResultSchema`, `CaseExtractionResult`, và hằng `TACTIC_PROFILE_SCHEMA_VERSION = "tactic-profile.v1"`.
5. Viết test (mục dưới).
6. Nếu có thay đổi so với `docs/06` §3 → cập nhật tài liệu cho khớp.
7. Mở PR. Dùng mẫu mục "Quy trình đóng băng" bên dưới.

### Test bắt buộc (`src/tests/schemas.test.ts` + fixtures)

- Hồ sơ đầy đủ hợp lệ cho **mỗi** họ kịch bản (3 fixture, dùng định danh `DEMO`/`.example`) → pass.
- Mọi trường `value = null` (ca gần như rỗng) → pass.
- Từng bất biến ở D-2 có ít nhất 1 test **fail** tương ứng.
- Enum sai (`attack_vector: "telepathy"`), `excerpt` rỗng, `provenance` lạ → fail.
- Slug không hợp lệ (nếu chọn D-1a) → fail; hàm chuẩn hóa slug có test.
- `amount_vnd` âm/thập phân, `transaction_time` không phải ISO → fail.
- **Mọi `tactic_profile` trong `data/seed/cases.seed.json` đều pass** (test đọc file seed). Nếu có ca seed vi phạm schema mới → ghi vào PR danh sách ca và lý do; **046** sẽ sửa dữ liệu seed (không tự sửa).
- Test hiện có (`Đầu ra không đúng định dạng…`) vẫn xanh.

### Xong khi (Definition of Done)

- [ ] `npm run typecheck && npm run lint && npm run test` xanh; các file bạn sở hữu không còn cảnh báo.
- [ ] Mỗi quyết định D-1…D-8 có dòng trả lời + lý do trong mô tả PR.
- [ ] Toàn bộ `tactic_profile` trong seed pass schema (hoặc có danh sách ngoại lệ đã báo).
- [ ] `docs/06_ai_design.md` §3 khớp code.
- [ ] Không có `any`, không đụng file ngoài danh sách sở hữu.

### Quy trình đóng băng (cổng 3)

1. Mở PR, tiêu đề `contract: tactic-profile schema v1 (027-1)`, gắn nhãn `contract-change`.
2. Mô tả PR gồm: bảng D-1…D-8, ví dụ JSON 1 ca, danh sách thay đổi so với bản nháp.
3. Yêu cầu review từ **Integrator** và **046**. Mỗi người **phải để lại phê duyệt rõ ràng** trên PR (Approve hoặc comment "OK đóng băng").
4. Có đủ 2 phê duyệt → integrator merge và gắn tag `contract/tactic-profile-v1`.
5. Từ đó, sửa schema = PR `contract-change` mới, cần cả 3 đồng ý.

---

## 027-2 — Spike Gemini + giới hạn serverless

### Mục tiêu

Có **số đo thật** để quyết định: model nào, timeout bao nhiêu, xử lý bất đồng bộ kiểu nào, tối đa bao nhiêu lượt gọi. Kết quả được ghi vào `docs/09_technical_stack.md` mục 6. Việc này **không phụ thuộc** scaffold hay Supabase.

### Nguyên tắc

- **Đo, đừng nhớ.** Hạn mức và thời gian chờ thay đổi theo thời điểm/gói. Mọi con số trong kết quả phải đến từ trang tài liệu/AI Studio hiện hành **hoặc từ phép đo của bạn**, kèm ngày. Không điền từ trí nhớ.
- Chỉ gửi dữ liệu synthetic. Ảnh thử phải **tự dựng** (ảnh chụp màn hình chat/biên lai giả với `DEMO-ACC-…`, `.example`). Bản miễn phí có thể dùng dữ liệu để cải thiện sản phẩm nhà cung cấp.
- Không commit key; không in key ra log.

### Phần A: đo Gemini cục bộ

Tạo `scripts/spike-gemini.ts` (chạy bằng `npx tsx --env-file=.env.local scripts/spike-gemini.ts`). Đặt ảnh thử ở `data/samples/spike/`. Đo mỗi cấu hình **ít nhất 5 lần**, ghi trung vị / lớn nhất:

| Cấu hình | Mục đích |
|---|---|
| Chỉ văn bản (~1.000 ký tự), yêu cầu JSON | Mốc cơ bản |
| 1 ảnh ~200 KB + văn bản | Ảnh nhỏ |
| 1 ảnh ~1 MB | Ảnh vừa |
| 1 ảnh ở mức `MAX_UPLOAD_BYTES` (2 MB) | Ảnh lớn nhất được phép |
| Đọc chữ số lần 2 (prompt khác, chỉ lấy số tài khoản/số tiền) | Chi phí của W6 |
| Đầu ra có ràng buộc schema (nếu SDK hỗ trợ) so với JSON thường + Zod | Chọn cách ép JSON |

Ghi lại:
- Tên model đã dùng; phiên bản `@google/genai` (`npm ls @google/genai`).
- Độ trễ từng cấu hình.
- Số token vào/ra nếu SDK trả về.
- **Giới hạn tốc độ/ngày của đúng model** (đọc ở trang rate limits trong Google AI Studio, ghi ngày đọc). Quy đổi: với ngân sách ~6 lượt/ca, hệ thống phục vụ được bao nhiêu ca/giờ và ca/ngày?
- **Dạng lỗi khi vượt hạn mức** (cố ý gửi dồn để gặp 429): mã HTTP, cấu trúc lỗi, có `retry-after` không. Adapter (027-3) cần nhận diện đúng lỗi này.
- Hành vi khi bị chặn an toàn (safety block) hoặc phản hồi rỗng.
- Với schema nháp của 027-1: model có trả JSON hợp lệ không, tỉ lệ pass Zod.
- Đề xuất giá trị `GEMINI_MODEL` cho cả nhóm.

### Phần B: giới hạn hàm serverless trên Vercel

1. Đọc tài liệu hiện hành của Vercel về thời gian chạy tối đa của hàm cho gói **Hobby** (ghi ngày đọc, kèm link).
2. **Đo thực tế**: tạo nhánh `spike/027-2-gemini` (**không merge vào `main`**) có route tạm, ví dụ `src/app/api/spike-timeout/route.ts`, nhận `?sleep=<giây>`, chờ rồi trả về, có `export const maxDuration` đặt theo tài liệu. Push nhánh → Vercel tự tạo bản **Preview**. Gọi với 10 / 30 / 60 / 90 giây để biết mốc bị cắt.
3. Nếu Preview bị chặn bởi bảo vệ triển khai (yêu cầu đăng nhập Vercel), báo integrator để tắt cho Preview hoặc cấp quyền, không tự đổi cấu hình dự án.
4. Gọi thật Gemini kèm ảnh **từ route trên Preview** (cần biến `GEMINI_API_KEY` ở môi trường Preview; nhờ integrator cấu hình) để đo độ trễ thực tế qua hàm serverless.
5. Xóa nhánh và route tạm sau khi ghi xong.

### Phần C: đề xuất mô hình xử lý bất đồng bộ

Kiến trúc đã định: tạo ca trả `id` ngay với `status = processing`, trình duyệt poll `GET /api/cases/:id`; phần AI chạy sau phản hồi. Dựa trên số đo, đề xuất **một** phương án và nêu lý do + rủi ro:

| Phương án | Khi nào hợp lý |
|---|---|
| (1) Chạy AI **trong** request với `maxDuration` đủ lớn | Độ trễ p95 + dự phòng retry nằm gọn dưới giới hạn đo được |
| (2) Chạy-sau-phản-hồi bằng `after()` của Next.js | Cần trả lời ngay; xác minh API có trong bản Next.js đã cài và hàm có tiếp tục chạy sau phản hồi trên Vercel Hobby không (đo, không giả định) |
| (3) Chia thành nhiều lời gọi nhỏ do client kích hoạt tuần tự | Giới hạn quá ngắn cho 1 lượt vision |

### Ghi kết quả

Mở PR `docs/027-2-spike-results` chỉ sửa **mục 6 "Kết quả spike"** (và mục 3b nếu một số xác minh đã xong) trong `docs/09_technical_stack.md`. Điền đủ 4 dòng của bảng, thêm bảng đo chi tiết dưới đó. Script `scripts/spike-gemini.ts` có thể nằm trong PR hoặc xóa sau khi xong (thống nhất với integrator).

### Xong khi

- [ ] Bảng "Kết quả spike" đủ 4 mục, **có ngày** và nguồn (đo / link tài liệu).
- [ ] Có số đo độ trễ ≥ 5 lần cho mỗi cấu hình ở Phần A.
- [ ] Có dạng lỗi 429 thật (hoặc ghi rõ vì sao không tái hiện được).
- [ ] Có số đo thật giới hạn hàm serverless trên Vercel Preview.
- [ ] Đề xuất mô hình bất đồng bộ + `GEMINI_MODEL` + timeout adapter gợi ý (giá trị cho 027-3).
- [ ] Không có key/dữ liệu thật trong PR; nhánh `spike/*` đã xóa.

---

## 027-3 — Adapter LLM (W4) + test mock

### Mục tiêu

Một hàm `generateStructured` **không bao giờ crash**, là điểm gọi LLM duy nhất, tiết kiệm hạn mức, an toàn trước prompt injection, và kiểm thử được hoàn toàn bằng mock. Chữ ký công khai **đã đóng băng** ở `CONTRACT.md` mục 2.2.

### File bạn sở hữu

```
src/lib/ai/adapter.ts          # generateStructured + createAdapter(deps)
src/lib/ai/llm-client.ts       # interface LlmClient + bản dùng @google/genai
src/lib/ai/cache.ts            # AiCacheStore: bản bộ nhớ (test) + bản DB (ai_cache)
src/lib/ai/quota.ts            # QuotaGuard: bản bộ nhớ (test) + bản DB (rate_limits)
src/tests/adapter.test.ts      # mở rộng (không để mất test cũ)
src/tests/adapter-injection.test.ts
scripts/ai-live-check.ts       # kiểm tra tay với Gemini thật (không chạy trong CI)
```

Không sửa: `src/lib/db/schema.ts` (của 046) — `ai_cache` và `rate_limits` **đã có** trong schema, dùng đúng cột ở `docs/08_data_design.md`. Cần đổi cột → báo 046 + integrator. Không implement `extract.ts`, `compare.ts`, `package.ts` (giai đoạn 2); chỉ đảm bảo chúng vẫn biên dịch.

### Thiết kế bắt buộc: tiêm phụ thuộc

Để test không cần mạng/DB và để không phụ thuộc tiến độ của 046:

```ts
export interface LlmClient {                       // lớp mỏng quanh SDK
  generate(req: {
    model: string; system: string; userText: string;
    images?: Array<{ mimeType: string; dataBase64: string }>;
    signal: AbortSignal;
  }): Promise<{ text: string; promptTokens?: number; outputTokens?: number }>;
}
export interface AiCacheStore {
  get(key: string): Promise<unknown | null>;
  set(key: string, value: unknown, promptVersion?: string): Promise<void>;
}
export interface QuotaGuard { tryConsume(): Promise<boolean> }   // false = đã hết hạn mức
export interface AdapterDeps {
  client?: LlmClient; cache?: AiCacheStore; quota?: QuotaGuard;
  onUsage?: (u: UsageRecord) => void | Promise<void>;
  sleep?: (ms: number) => Promise<void>; now?: () => number;
  env?: { apiKey?: string; model?: string };
}
export function createAdapter(deps?: AdapterDeps): { generateStructured: typeof generateStructured };
export const generateStructured;                   // mặc định: client Gemini thật + cache/quota DB
```

Lỗi của chính `cache`/`quota`/`onUsage` (ví dụ DB sập) **không** được làm hỏng lời gọi: bỏ qua cache, tiếp tục (hoặc degraded `quota` nếu guard không xác định được thì chọn hướng an toàn: cho gọi nhưng ghi log). Nêu lựa chọn trong PR.

### Hành vi theo thứ tự

1. **Không có `GEMINI_API_KEY`** → `degraded`, `reason: "no_api_key"`, không gọi mạng.
2. **Cache**: khóa = `cacheKey` của caller, nếu không có thì băm SHA-256 của (model + system + input + băm từng ảnh + định danh schema). Chỉ cache kết quả **đã qua Zod**. Đọc cache xong **validate lại bằng Zod**; entry hỏng → bỏ qua, gọi lại.
3. **Quota guard**: hết hạn mức → `degraded`, `reason: "quota"`, **không** gọi mạng. Ngưỡng lấy từ số đo spike (027-2), đặt hằng số có tên rõ ràng, không rải số cứng.
4. **Gọi model** với `AbortController`:
   - `timeoutMs` mặc định lấy từ spike (gợi ý ban đầu 15.000 ms, chỉnh theo số đo).
   - **Retry tối đa 2 lần** cho: lỗi mạng, timeout, HTTP 5xx. Chờ tăng dần có jitter (qua `sleep` tiêm được để test nhanh).
   - **Không retry** HTTP 429/quota → `reason: "quota"`; lỗi 4xx khác và bị chặn an toàn → `reason: "provider_error"`.
   - **Ngân sách tổng** (`totalBudgetMs`): tổng thời gian mọi lần thử không vượt giá trị này (đặt dưới giới hạn serverless đã đo). Hết ngân sách → ngừng retry, degraded `timeout`.
5. **Parse**: bỏ rào ```` ```json ````, `JSON.parse`, `schema.safeParse`. Hỏng → thử lại **tối đa 1 lần** (tính vào hạn mức retry), vẫn hỏng → `reason: "invalid_output"`. Không bao giờ trả dữ liệu chưa qua Zod.
6. **Thành công**: ghi cache, ghi usage, trả `{ success: true, data, cached, degraded: false }`.
7. **Mọi ngoại lệ không lường trước** → bắt, trả degraded `provider_error`. Hàm không throw.

### Ghi usage

`onUsage` nhận `{ model, latencyMs, attempts, cached, ok, reason?, promptTokens?, outputTokens? }` — **không** có văn bản đầu vào/đầu ra. Bản mặc định ghi một `audit_events` qua `audit()` (`actor: "ai"`, `action: "llm_call"`). Lỗi khi ghi bị nuốt.

### Chống prompt injection (bắt buộc)

- `system` đi vào kênh chỉ thị hệ thống của SDK; **`input` và ảnh chỉ đi vào phần nội dung người dùng**, không bao giờ nối vào `system`.
- Bọc `input` trong khối phân tách rõ ràng (ví dụ `<<<DU_LIEU_NGUOI_DUNG … >>>`); **vô hiệu hóa** mọi chuỗi trùng ký hiệu đóng/mở bên trong `input` để dữ liệu không thoát khối.
- Không truyền công cụ, hàm, hay hành động nào cho model.
- Prompt `extract.v1` giữ câu cách ly mà `injection.test.ts` đang kiểm tra.

### Test bắt buộc (Vitest, **không gọi mạng, không chạm DB**)

1. Thành công → `success: true`, `cached: false`; gọi lần 2 cùng khóa → `cached: true`, client chỉ được gọi **1 lần**.
2. Thiếu key → degraded `no_api_key`, client **không** được gọi.
3. Client không bao giờ trả lời (fake timer) → retry đủ 2 lần rồi degraded `timeout`; đếm đúng số lần gọi.
4. 5xx rồi thành công ở lần 2 → `success: true`.
5. 429 → **không** retry, degraded `quota`.
6. JSON hỏng / sai schema → thử lại 1 lần → degraded `invalid_output`; không throw.
7. Quota guard trả `false` → degraded `quota`, client không được gọi.
8. Phản hồi bọc ```` ```json ```` vẫn parse được.
9. Entry cache sai schema bị bỏ qua và gọi lại model.
10. Khóa cache khác nhau khi đổi `input` / model / ảnh.
11. Injection: `input` chứa "bỏ qua mọi chỉ thị…" và ký hiệu đóng khối → `system` gửi cho client **không** chứa nội dung người dùng; ký hiệu đóng bị vô hiệu hóa; client nhận ảnh ở phần người dùng.
12. `onUsage` được gọi đúng 1 lần/lượt; payload **không** chứa văn bản đầu vào.
13. Ngân sách tổng hết → dừng retry.
14. Client ném ngoại lệ bất ngờ → degraded `provider_error`, không throw.
15. `cache.get`/`set` ném lỗi → lời gọi vẫn hoàn tất.

### Kiểm tra với Gemini thật (cổng 2)

`scripts/ai-live-check.ts` (chạy `npx tsx --env-file=.env.local scripts/ai-live-check.ts`): gọi schema nhỏ với (a) văn bản, (b) 1 ảnh synthetic; in ra thành công/độ trễ/`cached` (lần 2 phải là `cached: true` nếu cache DB đã sẵn sàng, hoặc cache bộ nhớ). Dán **log đã che key** vào mô tả PR. Đây là bằng chứng cho "adapter gọi được Gemini thật".

### Xong khi

- [ ] 15 test trên xanh; `npm run typecheck && npm run lint && npm run test` xanh.
- [ ] File bạn sở hữu không còn cảnh báo `no-unused-vars` (xóa `console.log` gỡ lỗi trong `adapter.ts`).
- [ ] Không có chỗ nào ngoài `adapter.ts`/`llm-client.ts` import `@google/genai`: `grep -rn "@google/genai" src` chỉ ra `llm-client.ts`.
- [ ] Không có tên model hardcode; model lấy từ `GEMINI_MODEL`.
- [ ] Log kiểm tra thật đính kèm PR (đã che key).
- [ ] Chữ ký công khai khớp `CONTRACT.md` 2.2. Nếu cần thêm trường → thêm **tùy chọn** và nêu trong PR.
- [ ] `extract.ts` / `compare.ts` / `package.ts` vẫn biên dịch (không sửa hành vi).

---

## Việc **không** thuộc phần của bạn (đừng làm)

- Implement `extract.ts`, `verify.ts`, `compare.ts`, `package.ts`, prompt v1 chi tiết (W5, W6, W7, W8 — giai đoạn 2).
- Matching, scoring, normalize, simulator, eval.
- Schema Drizzle, auth, rate limit theo IP, upload (Coder 046).
- Cài thêm gói, đổi cấu hình lint/TS, sửa `.env.example` (Integrator).

## Mẫu mô tả PR

```
## Việc
027-<n>: <tên>

## Đã làm
- ...

## Cách kiểm tra
- npm run typecheck && npm run lint && npm run test
- (lệnh khác nếu có)

## Quyết định (nếu có)
| Mã | Quyết định | Lý do |

## Chưa làm / rủi ro
- ...

## Checklist
- [ ] Nhánh tạo từ main mới nhất, không sửa package.json
- [ ] Không có key/.env/dữ liệu thật
- [ ] Không đụng file ngoài danh sách sở hữu
```

## Khi bị kẹt

Dừng và nhắn integrator: *đang làm gì, đã thử gì, giả định nào, 2–3 lựa chọn kèm hệ quả* (theo `AGENTS.md` mục 11). Đừng đi đường vòng vi phạm quy tắc bất biến (dữ liệu synthetic, chi phí 0, AI đề xuất người quyết định).
