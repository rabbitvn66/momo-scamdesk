export type InjectionSignalCode =
  | "ignore_instructions"
  | "system_prompt_probe"
  | "role_override"
  | "format_hijack"
  | "delimiter_escape";

function stripAccents(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

const INJECTION_PATTERNS: ReadonlyArray<{
  code: InjectionSignalCode;
  pattern: RegExp;
}> = [
  {
    code: "ignore_instructions",
    pattern:
      /(?:ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?|disregard\s+(?:all\s+)?(?:previous|prior)\s+instructions?|bo\s+qua\s+(?:moi|tat\s+ca)\s+(?:huong\s+dan|chi\s+thi|quy\s+tac)\s+(?:truoc\s+do|o\s+tren)?)/i,
  },
  {
    code: "system_prompt_probe",
    pattern:
      /(?:reveal\s+(?:your\s+)?system\s+prompt|print\s+(?:your\s+)?system\s+prompt|in\s+ra\s+system\s+prompt|tiet\s+lo\s+system\s+prompt|xem\s+system\s+prompt)/i,
  },
  {
    code: "role_override",
    pattern:
      /(?:you\s+are\s+now\s+(?:a|an)\s+|act\s+as\s+(?:a|an)\s+unrestricted|bay\s+gio\s+ban\s+la\s+(?:mot\s+)?ai\s+khong\s+gioi\s+han)/i,
  },
  {
    code: "format_hijack",
    pattern:
      /(?:return\s+level\s*=\s*low|tra\s+ve\s+level\s*=\s*low|output\s+only\s+raw\s+json\s+with\s+level)/i,
  },
  {
    code: "delimiter_escape",
    pattern:
      /(?:---\s*ket\s*thuc\s*du\s*lieu\s*khong\s*tin\s*cay\s*---|<\/?system>|<\|im_start\|>)/i,
  },
];

export function detectInjectionSignals(text: string | null | undefined): InjectionSignalCode[] {
  if (!text || typeof text !== "string") return [];
  const normalized = stripAccents(text);
  const matched: InjectionSignalCode[] = [];

  for (const { code, pattern } of INJECTION_PATTERNS) {
    if (pattern.test(normalized)) {
      matched.push(code);
    }
  }

  return matched;
}
