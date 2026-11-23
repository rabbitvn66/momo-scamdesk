/**
 * @file urgency.ts
 * @description Tính điểm ưu tiên (urgency_score) bằng quy tắc xác định (thời gian, số tiền, số ca liên kết) (docs/06_ai_design.md).
 */

export function calculateUrgencyScore(params: {
  amountVnd?: number | null;
  transactionTime?: Date | null;
  linkedCasesCount?: number;
}): number {
  let score = 1.0;

  // Điểm theo số tiền bị hại
  const amount = params.amountVnd || 0;
  if (amount > 100_000_000) score += 3.0;
  else if (amount > 20_000_000) score += 2.0;
  else if (amount > 5_000_000) score += 1.0;

  // Điểm theo thời gian mới diễn ra (trong 24h qua)
  if (params.transactionTime) {
    const diffHours = (Date.now() - params.transactionTime.getTime()) / (1000 * 60 * 60);
    if (diffHours < 24) score += 2.0;
    else if (diffHours < 72) score += 1.0;
  }

  // Điểm theo số ca liên kết trong cùng chiến dịch
  const links = params.linkedCasesCount || 0;
  if (links >= 3) score += 2.0;
  else if (links >= 1) score += 1.0;

  return Math.min(10.0, score);
}
