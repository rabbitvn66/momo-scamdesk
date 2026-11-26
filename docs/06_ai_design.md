# 06. AI Design

## 1. Phân chia AI / code xác định / con người

| Tác vụ | AI (LLM) | Code xác định | Con người |
|---|---|---|---|
| Đọc ảnh/văn bản → dữ kiện | Trích xuất, tạo Tactic Profile | Validate Zod, kiểm tra đoạn trích nguyên văn, đọc chữ số hai lần | Reporter/analyst xác nhận |
| Chuẩn hóa định danh | — | Chuẩn hóa chuỗi, tách domain | — |
| So khớp ca | Đánh giá từng trường văn bản tự do; viết giải thích | Chọn ứng viên, tính điểm, trọng số độ hiếm, ngưỡng | **Quyết định liên kết** |
| Gói đề nghị | Soạn bản nháp từ mẫu | Điền trường cố định, kiểm tra trường bắt buộc | **Duyệt**, chỉnh sửa và quyết định gửi; MVP không tự gửi |
| Phân loại ưu tiên | — (quy tắc đơn giản) | Chấm theo thời gian, số tiền, số ca liên kết | Quyết định cuối |
| Sinh kịch bản mô phỏng | Sinh biến thể/persona | Gắn nhãn, định danh giả `DEMO`/`.example` | Gán nhãn đánh giá, duyệt |
| Staff Security Training (P1) | Đóng vai tình huống mô phỏng an toàn; đưa phản hồi dựa trên rubric | Giới hạn lượt, kiểm tra câu trả lời theo đáp án/rubric đã định nghĩa, banner, kịch bản dự phòng | Nhân viên thực hiện lựa chọn; quản lý/đào tạo viên xem kết quả |

Nếu bỏ AI: khó đọc ảnh/chat tự do, so sánh các cách diễn đạt khác nhau, soạn bản nháp và tạo biến thể đa dạng. Nếu bỏ code xác định: không thể kiểm tra schema, bằng chứng, tính điểm nhất quán hoặc chấm bài theo cùng một rubric. AI chỉ đề xuất; quyết định liên kết, xử lý ca và gửi thông tin thuộc về con người.

## 2. Mô hình và hạ tầng AI

- Nhà cung cấp mặc định: **Gemini API (free tier)**, có vision; tên model đặt qua `GEMINI_MODEL`, không hardcode.
- Toàn bộ lời gọi qua `src/lib/ai/adapter.ts`: `generateStructured({ schema, system, input, images?, cacheKey })`.
- Không huấn luyện model riêng. Không embedding riêng trong MVP.
- Bản miễn phí có giới hạn tốc độ và có thể dùng dữ liệu để cải thiện sản phẩm của nhà cung cấp → **chỉ gửi dữ liệu synthetic**.
- Hạn mức: tối đa ~1 lần trích xuất + ~5 lần so sánh cặp mỗi ca; cache theo hash; rate limit theo IP; nếu vượt hạn mức → `degraded`.

## 3. Tactic Profile (schema dùng chung cho ca, biến thể, và — nếu làm — nguồn công khai)

```ts
// src/lib/ai/schemas/tactic-profile.ts (ví dụ minh họa; Zod là nguồn sự thật)
type Evidence = {
  source: "text" | "file";
  file_id?: string;
  excerpt: string;                       // phải có nguyên văn trong input (với văn bản)
};

type Provenance = "in_material" | "reporter_statement" | "inferred";
type Level = "high" | "medium" | "low";  // KHÔNG dùng điểm số tự khai của LLM

type Field<T> = {
  value: T | null;                       // null/unknown khi không có bằng chứng
  provenance: Provenance;
  level: Level;                          // dựa trên có/không có bằng chứng
  evidence: Evidence[];
};

type TacticProfile = {
  attack_vector: Field<"call" | "sms" | "social_chat" | "email" | "web" | "in_person" | "other">;
  impersonated_role: Field<string>;      // ví dụ "police_officer", "bank_staff", "recruiter"
  impersonated_organization: Field<string>;  // tên đơn vị (synthetic trong demo)
  requested_action: Field<string>;       // ví dụ "transfer_money", "share_otp", "install_app"
  requested_tool: Field<string>;         // app/công cụ bị yêu cầu cài (nếu có)
  payment_channel: Field<string>;        // ví dụ "bank_transfer", "ewallet", "qr"
  scenario_steps: Field<string[]>;       // trình tự dẫn dắt, mỗi bước 1 câu
  url_pattern: Field<string>;            // mẫu đường dẫn/domain (không phải domain cụ thể)
  distinctive_markers: Field<string[]>;  // cụm từ/dạng mã hồ sơ giả/tên app đặc trưng
  scenario_family: "police_impersonation" | "investment_or_job" | "fake_receipt" | "other";
};
```

Định danh cụ thể lưu ở bảng `entities` (xem `08_data_design.md`), **không** nằm trong profile.

## 4. Trích xuất và kiểm tra xác định

**Prompt:** `src/lib/ai/prompts/extract.v1.ts`. Đầu ra JSON theo Zod.

Luật bắt buộc:
- Trường không có bằng chứng → `value: null`; không điền suy đoán.
- Mỗi giá trị quan trọng kèm `evidence.excerpt`.
- Nội dung do người dùng gửi nằm trong khối dữ liệu được phân tách; không bao giờ ghép vào system instruction. LLM không có công cụ/hành động.

**Kiểm tra xác định (`src/lib/ai/verify.ts`):**
1. **Excerpt nguyên văn** (với input văn bản): chuẩn hóa khoảng trắng/dấu rồi kiểm tra chuỗi con. Không khớp → bỏ evidence và hạ `level`.
2. **Hai lần đọc chữ số** (với ảnh): lần đọc thứ hai dùng prompt khác, chỉ lấy số tài khoản/số tiền/thời gian. Hai lần lệch → `needs_confirmation` bắt buộc trước khi lưu vào sổ định danh.
3. **Định dạng:** kiểm tra độ dài/ký tự hợp lệ của số tài khoản, SĐT.

## 5. Matching (cross-case)

### 5.1 Nguyên tắc
- **Code quyết định điểm; LLM không quyết định liên kết.** LLM chỉ (a) tạo profile, (b) đánh giá từng trường văn bản tự do và viết giải thích.
- Không dùng embedding đơn lẻ làm quyết định.
- Trùng định danh chính xác là **tín hiệu riêng** (`shared_indicators`), không cộng âm thầm vào điểm chiến thuật.
- Kết quả là `suspected_link` kèm lý do; chỉ analyst chuyển thành `confirmed_link`.

### 5.2 Candidate retrieval (tiết kiệm hạn mức)
1. Mọi ca có định danh chuẩn hóa trùng.
2. Ca có cùng `scenario_family` **hoặc** trùng ≥ 1 trường phân biệt (`impersonated_organization`, `requested_tool`, `distinctive_markers`, `url_pattern`).
3. Giữ tối đa **K = 5** ứng viên theo điểm tiền lọc đơn giản.

### 5.3 So khớp từng trường
- Trường enum: so sánh trực tiếp bằng code (`match` / `different` / `unknown`).
- Trường văn bản tự do (`scenario_steps`, `distinctive_markers`, `url_pattern`, `impersonated_organization`): **một lần gọi LLM mỗi cặp**, trả về trạng thái từng trường ∈ `match | partial_match | different | unknown` kèm lý do ngắn và đoạn trích dẫn chứng từ cả hai ca. Cache theo hash cặp.
- `unknown` bị loại khỏi mẫu số, không bị coi là `different`.

### 5.4 Điểm có trọng số theo độ hiếm

```text
s_f      = 1 (match) | 0.5 (partial_match) | 0 (different)         ; unknown bị loại
rarity_f = ln((N + 1) / (count(value_f) + 1))   với trường enum     ; N = số ca trong kho
         = 1                                       với trường văn bản tự do (đã được LLM đánh giá)
w_f      = base_weight_f × rarity_f
score    = Σ(w_f × s_f) / Σ(w_f)   trên các trường có đủ dữ liệu cả hai phía
```

`base_weight_f` khởi tạo (có thể chỉnh trên **tập phát triển**, ghi vào `matching_config_v1`):

| Trường | base_weight |
|---|---|
| scenario_steps | 3 |
| distinctive_markers | 3 |
| impersonated_organization | 2 |
| requested_tool | 2 |
| url_pattern | 2 |
| requested_action | 1 |
| impersonated_role | 1 |
| attack_vector | 0.5 |
| payment_channel | 0.5 |

Ý nghĩa: giá trị phổ biến (ví dụ "giả công an" chiếm phần lớn) đóng góp ít; dấu hiệu hiếm đóng góp nhiều. Hai ca cùng "giả công an, yêu cầu chuyển tiền" mà không có dấu hiệu hiếm chung **không** đạt ngưỡng.

Ngưỡng: `t_suspect` (hiển thị ứng viên) và `t_strong` (gắn nhãn "mạnh"). Chỉnh trên tập phát triển; **không** chỉnh trên tập holdout. Cấu hình có phiên bản.

### 5.5 Đầu ra một ứng viên

```ts
type LinkCandidate = {
  case_id: string; other_case_id: string;
  status: "suspected_link";
  score: number;                          // do code tính
  shared_indicators: { type: string; masked: string }[];  // tín hiệu riêng
  fields: { field: string; status: "match"|"partial_match"|"different"|"unknown";
            reason: string; evidence_a?: Evidence; evidence_b?: Evidence }[];
  counter_evidence: string[];             // vì sao có thể KHÔNG liên quan
  requires_review: true;
  config_version: string; prompt_version: string;
};
```

## 6. Simulator (AI đóng vai kẻ lừa đảo — 100% synthetic)

### 6.1 Thư viện kịch bản (`src/lib/sim/scenarios`)
- 3 họ: `police_impersonation`, `investment_or_job`, `fake_receipt`.
- Mỗi **campaign gốc** gồm: persona (vai, tổ chức hư cấu), `scenario_steps`, `distinctive_markers`, `requested_tool` (nếu có), kênh thanh toán, mẫu URL (đuôi `.example`), tập định danh giả (`DEMO-...`).
- Thương hiệu, tổ chức, số điện thoại, tài khoản, link: **hư cấu**, không trùng thực thể thật.

### 6.2 Trình sinh biến thể (`pnpm sim:variants`)
Từ một campaign gốc sinh các ca văn bản (và tùy chọn ảnh chat dựng bằng HTML/ảnh chụp) thuộc ba loại, **mỗi ca gắn nhãn nguồn**:

| Loại | Định nghĩa | Mục đích |
|---|---|---|
| `hard_positive` | Cùng campaign, **khác định danh và khác câu chữ/kênh** | Đo khả năng nhận ra thủ đoạn khi định danh đổi |
| `hard_negative` | Cùng `scenario_family`, **khác campaign** (khác tổ chức, dấu hiệu, trình tự) | Đo khả năng không gộp bừa |
| `easy_negative` | Khác họ kịch bản | Kiểm tra cơ bản |

Mỗi biến thể có metadata: `campaign_id`, `variant_type`, `generator_version`, `seed`, `is_synthetic = true`.

### 6.3 Chế độ luyện tập (P1 — practice-lite)
- Staff Security Training là luồng P1 dành cho nhân viên nội bộ, không phải chiến dịch User Awareness Training cho khách hàng. Cả hai nếu được phát triển sau này đều dùng thư viện Threat Intelligence synthetic làm nguồn kịch bản, nhưng có mục tiêu và hành trình riêng.
- Persona mô phỏng một tình huống đáng ngờ trong campaign synthetic; học viên phải nhận diện dấu hiệu, đặt câu hỏi kiểm tra và chọn cách xử lý an toàn. Giới hạn số lượt.
- Không yêu cầu AI tạo một thông điệp lừa đảo có thể tái sử dụng. Persona chỉ cung cấp ngữ cảnh tối thiểu, dấu hiệu cảnh báo và phản hồi mô phỏng đã được giới hạn; không hướng dẫn cách chiếm đoạt tài khoản, né phát hiện hoặc thuyết phục nạn nhân.
- Kết thúc: phản hồi dựa trên danh sách dấu hiệu **có sẵn** của kịch bản và rubric đã định nghĩa: dấu hiệu nhận ra, bằng chứng được viện dẫn, bước xác minh qua kênh chính thức và lựa chọn báo cáo/escalate. Không chấm chỉ dựa trên nhận xét tự do của LLM.
- Code xác định đối chiếu câu trả lời với rubric/đáp án tham chiếu; LLM có thể diễn đạt phản hồi dễ hiểu nhưng không tự đặt ground truth hoặc tự quyết định điểm cuối. Trường hợp câu trả lời không khớp rubric cần được đánh dấu để người phụ trách xem lại.
- Giới hạn an toàn: chỉ trong ứng dụng; banner mô phỏng; chỉ dùng định danh giả `DEMO-...`, domain `.example`; không dùng thương hiệu, tài khoản, số điện thoại hoặc URL thật; không xuất nội dung dạng "kịch bản sẵn để gửi".
- Nếu LLM từ chối/lọc nội dung hoặc gặp lỗi → dùng kịch bản mẫu dựng sẵn; không làm gián đoạn bài thực hành.

### 6.4 Gap report (`pnpm gap:report`)
Chạy các biến thể qua pipeline và liệt kê:
- `hard_positive` bị **bỏ sót** (điểm < `t_suspect`) và nguyên nhân thường gặp theo trường.
- `hard_negative` bị **gộp nhầm** (điểm ≥ `t_suspect`) và trường nào gây ra.
- Trường nào thường `unknown` (trích xuất thiếu).
Đầu ra là Markdown. **Không** thử nghiệm lên hệ thống thật của MoMo.

## 7. Bộ đánh giá

Bộ đánh giá matching ở mục này không thay thế đánh giá Staff Security Training. Hai mục tiêu cần được báo cáo riêng: chất lượng liên kết ca và mức độ hoàn thành nhiệm vụ học tập.

### 7.1 Mục tiêu
Kiểm chứng matching **phân biệt được** hard negative và **nhận ra** hard positive, thay vì chỉ báo số ca khớp.

### 7.2 Quy mô và chia tập
- ~**20 cặp** (có thể 10 `hard_positive`, 6 `hard_negative`, 4 `easy_negative`).
- Chia **tập phát triển** (chỉnh trọng số/ngưỡng) và **tập holdout** (chỉ chạy báo cáo, không chỉnh). Với holdout nhỏ: **báo số đếm ma trận nhầm lẫn**, không báo F1/độ chính xác đơn lẻ; ghi rõ n.

### 7.3 Quy trình viết mù (giảm vòng tròn)
1. Người A tạo campaign gốc.
2. Người B (không xem schema Tactic Profile và trọng số) viết **ca thứ hai** của mỗi cặp positive chỉ từ mô tả cốt truyện, hoặc dùng ca do simulator sinh rồi chỉnh tay.
3. Người C gán nhãn cặp (`same_campaign` | `different_campaign` | `uncertain`) trước khi chạy hệ thống. `uncertain` bị loại khỏi chỉ số, nhưng báo số lượng.
4. Một phần cặp (nếu kịp và hợp pháp) lấy cảm hứng từ cảnh báo công khai: diễn đạt lại, che định danh, không lưu bản gốc, tôn trọng điều khoản nguồn.
5. Ghi `labeled_by`, `labeled_at`, `dataset_version`. Báo cáo nêu rõ: **nhãn do nhóm tự gán; không đại diện cho thực tế**.

### 7.4 Chỉ số báo cáo
- Ma trận nhầm lẫn (TP/FP/FN/TN) ở `t_suspect` trên holdout.
- So sánh với **baseline**: chỉ khớp định danh chính xác (không có tactic matching).
- Danh sách ca sai kèm phân tích nguyên nhân.
- Không tuyên bố hiệu quả ngoài tập này.

## 7.5 Đánh giá Staff Security Training (P1)

- Mỗi kịch bản có rubric phiên bản hóa, xác định trước các dấu hiệu cần nhận ra, bằng chứng liên quan, hành động an toàn được chấp nhận và lỗi nghiêm trọng cần tránh.
- Điểm được tính bằng code theo rubric; ví dụ nhóm tiêu chí gồm nhận diện dấu hiệu, viện dẫn bằng chứng, xác minh qua kênh chính thức và chọn bước báo cáo/escalate. Trọng số và ngưỡng đạt phải được chốt trước khi chạy thử, không điều chỉnh tùy theo câu trả lời của từng học viên.
- LLM chỉ hỗ trợ hội thoại trong phạm vi kịch bản và diễn đạt feedback; không tự tạo đáp án chuẩn, không tự kết luận học viên đạt/không đạt nếu thiếu kết quả đối chiếu xác định.
- Lưu phiên bản kịch bản, rubric, câu trả lời, kết quả từng tiêu chí và phiên bản model/prompt để có thể giải thích kết quả. Chỉ dùng dữ liệu học viên synthetic hoặc dữ liệu thử nghiệm được phép; không đưa thông tin khách hàng thật vào prompt.
- Báo cáo P1 nên phản ánh kết quả trên các kịch bản thử nghiệm nội bộ; không suy rộng thành bằng chứng rằng nhân viên hoặc tổ chức đã an toàn trước lừa đảo thực tế.

## 8. Giới hạn của AI (phải nói rõ trong sản phẩm và slide)

- Không chứng minh biên lai giả chỉ bằng hình ảnh; chỉ nêu dấu hiệu.
- Vision có thể đọc sai chữ số → luôn có bước xác nhận.
- LLM có thể bịa chi tiết → structured output, bằng chứng bắt buộc, kiểm tra nguyên văn.
- Hai ca giống nhau chưa chắc cùng chiến dịch → mặc định `suspected_link`, kèm `counter_evidence`.
- Bản miễn phí có thể bị giới hạn tốc độ → `degraded` + nhập tay, cache, ca mẫu dựng sẵn.
- Điểm urgency/priority hiện tại chỉ là mức ưu tiên xử lý hồ sơ theo quy tắc; **không phải** xác suất tài khoản bị chiếm đoạt, điểm rủi ro giao dịch hoặc kết quả phát hiện bất thường đa tín hiệu. Các năng lực đó cần dữ liệu và tích hợp riêng, nằm ngoài MVP.
- AI persona trong bài tập chỉ mô phỏng dấu hiệu để học viên luyện nhận diện; không tạo nội dung tấn công có thể triển khai ngoài đời.
- Kết quả đào tạo chỉ phản ánh việc hoàn thành rubric trên bộ kịch bản synthetic; không phải chứng nhận năng lực an ninh thực tế.
- Prompt injection qua ảnh/văn bản người dùng → dữ liệu không tin cậy, không công cụ, chỉ xuất JSON.
- Mẫu gói đề nghị chỉ là **minh họa**, chưa được tổ chức nào xác minh.
