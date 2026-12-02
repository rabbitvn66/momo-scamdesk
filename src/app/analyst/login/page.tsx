import { redirect } from "next/navigation";

/** Một cổng đăng nhập duy nhất cho cả ba vai trò. */
export default function AnalystLoginPage() {
  redirect("/login");
}
