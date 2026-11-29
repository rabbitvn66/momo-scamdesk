"use client";

export interface PackagesPanelProps {
  caseId: string;
  caseStatus: string;
}

// Khung tạm: nhánh feat/analyst-packages-audit thay bằng bản đầy đủ.
export function PackagesPanel({ caseId }: PackagesPanelProps) {
  return <section data-testid="packages-panel" data-case-id={caseId} />;
}
