import type { AdvisoryContent } from "./content";

export interface AdvisoryLintIssue {
  code: string;
  field: string;
  message_vi: string;
}

const URL_REGEX = /https?:\/\/|www\.|\.com\b|\.vn\b|\.org\b|\.net\b/i;
const EMAIL_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_REGEX = /\b(0\d{8,10}|1900\d{4,6}|1800\d{4,6}|\+84\d{8,10})\b/;
const LONG_DIGITS_REGEX = /\b\d{6,}\b/;
const DEMO_CODE_REGEX = /\bDEMO-[A-Z0-9-]+\b/i;
const AGENCY_REGEX =
  /(?:công an|bộ công an|viện kiểm sát|tòa án|ngân hàng nhà nước|cục cảnh sát)/i;
const PROMISE_REGEX = /(?:hoàn tiền|thu hồi tiền|chắc chắn|100%|ngăn chặn được)/i;
const SHAME_REGEX = /(?<![\p{L}\p{M}\p{N}_])(?:ngu|dại|đáng đời|ngu ngốc|dai dot)(?![\p{L}\p{M}\p{N}_])/iu;
const HTML_MD_REGEX = /[<>]|```|\[[^\]]+\]\([^)]+\)/;
const LONG_QUOTE_REGEX = /"([^"]{20,})"/g;

function checkTextField(
  field: string,
  value: string,
  issues: AdvisoryLintIssue[]
) {
  if (URL_REGEX.test(value)) {
    issues.push({ code: "contains_url", field, message_vi: "Không được chứa URL hoặc tên miền." });
  }
  if (EMAIL_REGEX.test(value)) {
    issues.push({ code: "contains_email", field, message_vi: "Không được chứa địa chỉ email." });
  }
  if (PHONE_REGEX.test(value)) {
    issues.push({ code: "contains_phone", field, message_vi: "Không được chứa số điện thoại hoặc hotline." });
  }
  if (LONG_DIGITS_REGEX.test(value)) {
    issues.push({ code: "contains_long_digits", field, message_vi: "Không được chứa chuỗi số dài từ 6 chữ số trở lên." });
  }
  if (DEMO_CODE_REGEX.test(value)) {
    issues.push({ code: "contains_demo_id", field, message_vi: "Không được chứa mã định danh DEMO-*." });
  }
  if (AGENCY_REGEX.test(value)) {
    issues.push({ code: "contains_agency_name", field, message_vi: "Không được nêu tên cơ quan nhà nước cụ thể." });
  }
  if (PROMISE_REGEX.test(value)) {
    issues.push({ code: "contains_promise", field, message_vi: "Không được chứa lời hứa hoàn tiền hoặc cam kết 100%." });
  }
  if (SHAME_REGEX.test(value)) {
    issues.push({ code: "contains_shaming", field, message_vi: "Không được dùng từ ngữ gây xấu hổ hoặc đổ lỗi." });
  }
  if (HTML_MD_REGEX.test(value)) {
    issues.push({ code: "contains_html_or_markdown", field, message_vi: "Không được chứa thẻ HTML hoặc cú pháp markdown." });
  }
  for (const match of value.matchAll(LONG_QUOTE_REGEX)) {
    const words = match[1]?.trim().split(/\s+/) ?? [];
    if (words.length > 12) {
      issues.push({ code: "contains_long_quote", field, message_vi: "Không trích dẫn nguyên văn quá 12 từ." });
      break;
    }
  }
}

export function lintAdvisoryContent(content: AdvisoryContent): AdvisoryLintIssue[] {
  const issues: AdvisoryLintIssue[] = [];

  checkTextField("hook", content.hook, issues);
  checkTextField("story", content.story, issues);
  checkTextField("how_they_manipulate", content.how_they_manipulate, issues);
  checkTextField("stop_moment", content.stop_moment, issues);
  checkTextField("if_happened", content.if_happened, issues);
  checkTextField("reassurance", content.reassurance, issues);
  if (content.image) {
    checkTextField("image.alt", content.image.alt, issues);
    checkTextField("image.caption", content.image.caption, issues);
  }

  content.warning_signs.forEach((item, idx) => {
    checkTextField(`warning_signs[${idx}]`, item, issues);
  });
  content.safe_script.forEach((item, idx) => {
    checkTextField(`safe_script[${idx}]`, item, issues);
  });

  return issues;
}

export function lintAdvisoryTitle(title: string): AdvisoryLintIssue[] {
  const issues: AdvisoryLintIssue[] = [];
  checkTextField("title", title, issues);
  return issues;
}
