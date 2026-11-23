/**
 * @file persona.ts
 * @description Điều phối chatbot đóng vai đối tượng lừa đảo trong chế độ luyện tập P1: Practice-lite.
 */

export async function chatWithSimulatorPersona(message: string, history: Array<{ role: string; content: string }>) {
  // Đóng vai với giới hạn lượt nghiêm ngặt và cờ synthetic
  return { reply: "Mô phỏng trả lời (P1)", finished: false };
}
