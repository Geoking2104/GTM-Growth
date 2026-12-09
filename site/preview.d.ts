export function auditUrlShape(
  url: URL,
  dict: unknown
): {
  score: number;
  passed: number;
  total: number;
  checks: Array<{ label: string; status: "pass" | "fail"; evidence: string; fix?: string }>;
};
