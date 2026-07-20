

// lib/parentUtils.ts

export type ParentInfo = {
  student: string;
  emails: string[];
};

/**
 * Normalize a student name into "First Last"
 */
function normalizeStudentName(first: string, last: string): string {
  return `${first.trim()} ${last.trim()}`;
}

/**
 * Parse parent CSV text and return a lookup map:
 * {
 *   "First Last": ["email1", "email2"]
 * }
 */
export function parseParentCSV(
  csvText: string
): Record<string, ParentInfo> {
  const lines = csvText.split("\n").map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return {};

  const headers = lines[0].split(",").map(h => h.trim());

  const getIndex = (name: string) =>
    headers.findIndex(h => h === name);

  const firstNameIdx = getIndex("First Name");
  const lastNameIdx = getIndex("Last Name");
  const email1Idx = getIndex("Email 1");
  const email2Idx = getIndex("Email 2");

  if (
    firstNameIdx === -1 ||
    lastNameIdx === -1 ||
    email1Idx === -1
  ) {
    console.warn("Parent CSV missing required columns.");
    return {};
  }

  const parentMap: Record<string, ParentInfo> = {};

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map(c => c.trim());

    const firstName = cols[firstNameIdx];
    const lastName = cols[lastNameIdx];
    if (!firstName || !lastName) continue;

    const student = normalizeStudentName(firstName, lastName);

    const emails = [
      cols[email1Idx],
      email2Idx !== -1 ? cols[email2Idx] : "",
    ].filter(e => e && e.includes("@"));

    if (emails.length === 0) continue;

    parentMap[student] = {
      student,
      emails,
    };
  }

  return parentMap;
}