"use client";

import {
  extractAndGroupAssignments,
  extractStudentScores,
  extractGradebookAverages,
  AssignmentGroups,
  StudentScoreRow,
  GradebookAverageRow,
} from "../lib/csvUtils";
import { parseParentCSV, ParentInfo } from "../lib/parentUtils";
import { inferQuarterFromFilename } from "../lib/quarterUtils";
import { buildAnnouncementEmailDraft } from "../lib/announcementUtils";
import {
  buildAssignmentEmailDraft,
  buildOverallEmailDraft,
  EmailDraft,
} from "../lib/messageUtils";

import { useState, useEffect } from "react";

type QuarterSuggestion = {
  quarter: string;
  year: number;
} | null;

export default function Dashboard() {
  const [file, setFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState("");
  const [suggestedQuarter, setSuggestedQuarter] = useState<QuarterSuggestion>(null);
  const [confirmedQuarter, setConfirmedQuarter] = useState("");
  const [assignments, setAssignments] = useState<AssignmentGroups | null>(null);
  const [selectedAssignment, setSelectedAssignment] = useState("");
  const [studentRows, setStudentRows] = useState<StudentScoreRow[]>([]);
  const [showOverall, setShowOverall] = useState(false);
  const [overallRows, setOverallRows] = useState<GradebookAverageRow[]>([]);

  // Step 3 state (announcement/individual selection)
  const [step3Mode, setStep3Mode] = useState<
    "none" | "announcement" | "individual"
  >("none");
  // Step 3B: personal message type gating
  const [personalMessageType, setPersonalMessageType] = useState<
    "none" | "assignment" | "overall"
  >("none");

  // Announcement state
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [announcementDraft, setAnnouncementDraft] = useState<{
    subject: string;
    body: string;
    bcc: string[];
    cc: string[];
    to : string[];
  } | null>(null);

  const FAKE_PARENT_EMAIL = ["Tylergeorge57@gmail.com"];
  const TEACHER_EMAIL = "tgeorge@olqaeastharlem.org";
  const PRINCIPAL_EMAIL = "james.sayer@olqaeastharlem.org";

  const [messageContext, setMessageContext] = useState("");
  const [studentDrafts, setStudentDrafts] = useState<
    { student: string; draft: EmailDraft; selected: boolean }[]
  >([]);
  const [studentSearch, setStudentSearch] = useState("");
  // --- FIX A: file input key for force-remount on reset ---
  const [fileInputKey, setFileInputKey] = useState(0);
  // Parent directory (Step 0)
const [parentCSVText, setParentCSVText] = useState("");
const [parentMap, setParentMap] = useState<Record<string, ParentInfo>>({});
const [parentFile, setParentFile] = useState<File | null>(null);
const [parentInputKey, setParentInputKey] = useState(0);

  function resetAll() {
    setParentCSVText("");
setParentMap({});
setParentFile(null);
setParentInputKey(prev => prev + 1);
    setFile(null);
    setCsvText("");
    setSuggestedQuarter(null);
    setConfirmedQuarter("");
    setAssignments(null);
    setSelectedAssignment("");
    setStudentRows([]);
    setShowOverall(false);
    setOverallRows([]);
    setStep3Mode("none");
    setPersonalMessageType("none");
    setAnnouncementTitle("");
    setAnnouncementBody("");
    setAnnouncementDraft(null);
    setMessageContext("");
    setStudentDrafts([]);
    setStudentSearch("");
    // FIX A: force file input remount so it can re-trigger on same file
    setFileInputKey(prev => prev + 1);
  }

  // --- Helper: Get parent emails for a student ---
  function getParentEmailsForStudent(studentName: string): string[] {
    return parentMap[studentName]?.emails ?? [];
  }


  function getParentEmailsForUploadedStudents(): string[] {
    if (!csvText) return [];

    // Collect student names that appear in the gradebook
    const gradebookStudents = new Set<string>();

    // From assignment scores
    studentRows.forEach(row => gradebookStudents.add(row.student));

    // From overall averages
    overallRows.forEach(row => gradebookStudents.add(row.student));

    // Fallback: extract all students from gradebook if none selected yet
    if (gradebookStudents.size === 0) {
      const allAssignments = extractAndGroupAssignments(csvText);
      Object.values(allAssignments).forEach(assignments => {
        assignments.forEach(a => {
          const rows = extractStudentScores(csvText, a);
          rows.forEach(r => gradebookStudents.add(r.student));
        });
      });
    }

    // Map students → parent emails
    const emails = Array.from(gradebookStudents).flatMap(student =>
      parentMap[student]?.emails ?? []
    );

    // Deduplicate
    return Array.from(new Set(emails));
  }

  function generateAnnouncementDraft() {
    if (!announcementTitle || !announcementBody) return;

    const draft = buildAnnouncementEmailDraft({
      announcementTitle,
      announcementBody,
      parentEmails: getParentEmailsForUploadedStudents(),
      teacherEmail: TEACHER_EMAIL,
      principalEmail: PRINCIPAL_EMAIL,
    });

    setAnnouncementDraft(draft);
  }

  function generateAssignmentDrafts() {
    if (!selectedAssignment || !messageContext) return;

    const drafts = studentRows.map((row) => ({
      student: row.student,
      selected: true,
      draft: buildAssignmentEmailDraft({
        studentName: row.student,
        assignmentName: selectedAssignment,
        score: row.score,
        announcement: messageContext,
        parentEmails: getParentEmailsForStudent(row.student),
        teacherEmail: TEACHER_EMAIL,
        principalEmail: PRINCIPAL_EMAIL,
      }),
    }));

    setStudentDrafts(drafts);
  }

  function generateOverallDrafts() {
    if (!messageContext) return;

    const drafts = overallRows.map((row) => ({
      student: row.student,
      selected: true,
      draft: buildOverallEmailDraft({
        studentName: row.student,
        average: row.average,
        announcement: messageContext,
        parentEmails: getParentEmailsForStudent(row.student),
        teacherEmail: TEACHER_EMAIL,
        principalEmail: PRINCIPAL_EMAIL,
      }),
    }));

    setStudentDrafts(drafts);
  }

  function sendViaGmail(draft: EmailDraft) {
    const to = encodeURIComponent(draft.to.join(","));
    const cc = encodeURIComponent(draft.cc.join(","));
    const subject = encodeURIComponent(draft.subject);
    const body = encodeURIComponent(draft.body);

    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&cc=${cc}&su=${subject}&body=${body}`;
    window.open(url, "_blank");
  }

  function sendAnnouncementViaGmail(draft: {
    subject: string;
    body: string;
    to?: string[];
    bcc?: string[];
    cc?: string[];
  }) {
    const to = encodeURIComponent((draft.to ?? []).join(","));
    const bcc = encodeURIComponent((draft.bcc ?? []).join(","));
    const cc = encodeURIComponent((draft.cc ?? []).join(","));
    const subject = encodeURIComponent(draft.subject);
    const body = encodeURIComponent(draft.body);

    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&bcc=${bcc}&cc=${cc}&su=${subject}&body=${body}`;
    window.open(url, "_blank");
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return; 

    setFile(uploadedFile);

    const text = await uploadedFile.text();
    setCsvText(text);

    const suggestion = inferQuarterFromFilename(uploadedFile.name);
    setSuggestedQuarter(suggestion);

    const grouped = extractAndGroupAssignments(text);
    setAssignments(grouped);
  }

  async function handleParentUpload(e: React.ChangeEvent<HTMLInputElement>) {
  const uploadedFile = e.target.files?.[0];
  if (!uploadedFile) return;

  setParentFile(uploadedFile);

  const text = await uploadedFile.text();
  setParentCSVText(text);

  const parsed = parseParentCSV(text);
  setParentMap(parsed);
}

  useEffect(() => {
    if (!selectedAssignment || !csvText) {
      setStudentRows([]);
      return;
    }

    setShowOverall(false);

    const rows = extractStudentScores(csvText, selectedAssignment);
    setStudentRows(rows);
  }, [selectedAssignment, csvText]);

  useEffect(() => {
    if (!showOverall || !csvText) {
      setOverallRows([]);
      return;
    }

    setSelectedAssignment("");
    setStudentRows([]);

    const rows = extractGradebookAverages(csvText);
    setOverallRows(rows);
  }, [showOverall, csvText]);

  const filteredStudentDrafts = studentDrafts.filter((item) =>
    item.student.toLowerCase().includes(studentSearch.toLowerCase())
  );
  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at top, #111827 0%, #000000 60%)",
        color: "#f9fafb",
        padding: "32px 24px",
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif",
      }}
    >
      <h1
  style={{
    fontSize: 34,
    fontWeight: 700,
    marginBottom: 24,
    letterSpacing: "0.06em",
    fontFamily:
      "'Playfair Display', 'Cormorant Garamond', 'Libre Baskerville', serif",
    textTransform: "uppercase",
  }}
>
  "How's My Kid Doing?" - Parent Communication Dashboard
</h1>
      <button
        onClick={() => {
          if (confirm("Start a new task? This will clear all current work.")) {
            resetAll();
          }
        }}
        style={{
          marginBottom: 24,
          backgroundColor: "#020617",
          color: "#facc15",
          border: "1px solid #facc15",
          borderRadius: 10,
          fontWeight: 600,
          padding: "10px 16px",
          cursor: "pointer",
        }}
      >
        Start New Task / Reset
      </button>

{/* STEP 0: Upload Parent Directory */}
<div
  style={{
    marginBottom: 32,
    padding: 28,
    background: "linear-gradient(135deg, #020617 0%, #0b1f44 70%)",
    borderRadius: 16,
    border: "1px solid #d4af37",
    boxShadow: "0 20px 40px rgba(0,0,0,0.45)",
  }}
>
  <span
    style={{
      fontSize: 12,
      fontWeight: 700,
      letterSpacing: "0.08em",
      color: "#facc15",
    }}
  >
    STEP 0
  </span>

  <h2 style={{ marginTop: 6, fontSize: 22, fontWeight: 700 }}>
    Upload Parent Directory
  </h2>

  <p style={{ color: "#fde68a", marginTop: 6 }}>
    Upload your parent contact list. You may replace this file at any time.
  </p>

  <label
    style={{
      display: "block",
      padding: "14px 18px",
      borderRadius: 12,
      backgroundColor: "#d4af37",
      color: "#020617",
      fontWeight: 700,
      cursor: "pointer",
      width: "fit-content",
      boxShadow: "0 8px 20px rgba(212,175,55,0.45)",
    }}
  >
    Choose Parent CSV
    <input
      key={parentInputKey}
      type="file"
      accept=".csv"
      onChange={handleParentUpload}
      style={{ display: "none" }}
    />
  </label>

  {parentFile && (
    <p style={{ marginTop: 12, color: "#fde68a" }}>
      Parent directory loaded: <strong>{parentFile.name}</strong>
      <br />
      Students found: <strong>{Object.keys(parentMap).length}</strong>
    </p>
  )}
</div>

      {/* STEP 1: Upload Gradebook */}
      <div
        style={{
          marginBottom: 32,
          padding: 28,
          background:
            "linear-gradient(135deg, #0b1f44 0%, #020617 70%)",
          borderRadius: 16,
          border: "1px solid #1e3a8a",
          boxShadow: "0 20px 40px rgba(0,0,0,0.45)",
        }}
      >
        <div style={{ marginBottom: 16 }}>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#93c5fd",
            }}
          >
            STEP 1
          </span>
          <h2
            style={{
              marginTop: 6,
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            Upload Gradebook CSV
          </h2>
          <p style={{ color: "#c7d2fe", marginTop: 6 }}>
            Upload your FACTS gradebook export to begin communicating with parents.
          </p>
        </div>

        <label
          style={{
            display: "block",
            padding: "14px 18px",
            borderRadius: 12,
            backgroundColor: "#1e3a8a",
            color: "white",
            fontWeight: 600,
            cursor: "pointer",
            width: "fit-content",
            boxShadow: "0 8px 20px rgba(30,58,138,0.45)",
          }}
        >
          Choose CSV File
          <input
            key={fileInputKey}
            type="file"
            accept=".csv"
            onChange={handleUpload}
            style={{ display: "none" }}
          />
        </label>

        {file && (
          <p style={{ marginTop: 12, color: "#e0e7ff" }}>
            Selected file: <strong>{file.name}</strong>
          </p>
        )}
      </div>

      {/* Quarter Selection */}
      {file && (
        <div
          style={{
            marginTop: 32,
            padding: 28,
            background:
              "linear-gradient(135deg, #0b1f44 0%, #020617 70%)",
            borderRadius: 16,
            border: "1px solid #1e3a8a",
            boxShadow: "0 20px 40px rgba(0,0,0,0.45)",
          }}
        >
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#93c5fd",
            }}
          >
            STEP 2
          </span>
          <h3
            style={{
              marginTop: 6,
              fontSize: 22,
              fontWeight: 700,
              color: "#f9fafb",
            }}
          >
            Confirm Academic Quarter
          </h3>

          {suggestedQuarter && (
            <p>
              Suggested:{" "}
              <strong>
                {suggestedQuarter.quarter} ({suggestedQuarter.year})
              </strong>
            </p>
          )}

          <select
            value={confirmedQuarter}
            onChange={(e) => setConfirmedQuarter(e.target.value)}
            style={{
              width: "100%",
              padding: "12px 14px",
              borderRadius: 10,
              border: "1px solid #2563eb",
              backgroundColor: "#020617",
              color: "#f9fafb",
              outline: "none",
              marginTop: 12,
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: "0 6px 18px rgba(37,99,235,0.25)",
            }}
          >
            <option value="">Select quarter...</option>
            <option value="Q1-2026">Q1 (2026)</option>
            <option value="Q2-2026">Q2 (2026)</option>
            <option value="Q3-2026">Q3 (2026)</option>
            <option value="Q4-2026">Q4 (2026)</option>
          </select>

          {/* --- FIX B: Quarter reset button (scoped reset for step 2) --- */}
          <button
            onClick={() => {
              setConfirmedQuarter("");
              setStep3Mode("none");
              setPersonalMessageType("none");
            }}
            style={{
              marginTop: 12,
              background: "none",
              border: "none",
              color: "#93c5fd",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Reset quarter selection
          </button>

          {!confirmedQuarter && (
            <p style={{ color: "red", marginTop: 8 }}>
              Quarter selection is required before continuing.
            </p>
          )}
        </div>
      )}

      

      {/* --- STEP 3: Communication Type Selector --- */}
      {confirmedQuarter && (
        <div
          style={{
            marginTop: 32,
            padding: 28,
            background:
              "linear-gradient(135deg, #0b1f44 0%, #020617 70%)",
            borderRadius: 16,
            border: "1px solid #d4af37",
            boxShadow: "0 20px 40px rgba(0,0,0,0.45)",
          }}
        >
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#facc15",
            }}
          >
            STEP 3
          </span>
          <h3
            style={{
              marginTop: 6,
              fontSize: 22,
              fontWeight: 700,
              color: "#f9fafb",
            }}
          >
            Choose How You Want to Communicate
          </h3>

          <div style={{ marginTop: 16, display: "flex", gap: 12 }}>
            <button
              onClick={() => setStep3Mode("announcement")}
              style={{
                backgroundColor:
                  step3Mode === "announcement" ? "#d4af37" : "#020617",
                color: step3Mode === "announcement" ? "#020617" : "#f9fafb",
                border: "1px solid #d4af37",
                borderRadius: 12,
                padding: "12px 18px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              General Class Announcement
            </button>

            <button
              onClick={() => setStep3Mode("individual")}
              style={{
                backgroundColor:
                  step3Mode === "individual" ? "#d4af37" : "#020617",
                color: step3Mode === "individual" ? "#020617" : "#f9fafb",
                border: "1px solid #d4af37",
                borderRadius: 12,
                padding: "12px 18px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Individual Student Messages
            </button>
          </div>
          {/* --- FIX B: Step 3 communication choice reset (scoped) --- */}
          <button
            onClick={() => {
              setStep3Mode("none");
              setPersonalMessageType("none");
              setSelectedAssignment("");
              setStudentRows([]);
              setOverallRows([]);
              setStudentDrafts([]);
              setMessageContext("");
              setShowOverall(false);
            }}
            style={{
              marginTop: 16,
              background: "none",
              border: "none",
              color: "#facc15",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Reset communication choice
          </button>
        </div>
      )}

      {/* --- Step 3A: General Announcement Section --- */}
      {confirmedQuarter && step3Mode === "announcement" && (
        <div
          style={{
            marginTop: 32,
            padding: 24,
            backgroundColor: "#020617",
            borderRadius: 14,
            border: "1px solid #1f2937",
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
          }}
        >
          <button
           onClick={() => {
  setStep3Mode("none");
  setPersonalMessageType("none");
  setSelectedAssignment("");
  setStudentRows([]);
  setOverallRows([]);
  setStudentDrafts([]);
  setMessageContext("");
  setStudentSearch("");
  setShowOverall(false);
}}
            style={{
              marginBottom: 12,
              background: "none",
              border: "none",
              color: "#93c5fd",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            ← Back to communication options
          </button>
          <h3>General Class Announcement</h3>

          <input
            type="text"
            placeholder="Announcement title (e.g. Module 2 Test Graded)"
            value={announcementTitle}
            onChange={(e) => setAnnouncementTitle(e.target.value)}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #374151",
              backgroundColor: "#020617",
              color: "#f9fafb",
              outline: "none",
              marginBottom: 8,
            }}
          />

          <textarea
            placeholder="Announcement message (no scores, no student names)"
            value={announcementBody}
            onChange={(e) => setAnnouncementBody(e.target.value)}
            rows={4}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #374151",
              backgroundColor: "#020617",
              color: "#f9fafb",
              outline: "none",
              marginBottom: 8,
            }}
          />

          <button
            disabled={!announcementTitle || !announcementBody}
            onClick={generateAnnouncementDraft}
            style={{
              backgroundColor:
                announcementTitle && announcementBody ? "#2563eb" : "#9ca3af",
              color: "white",
              borderRadius: 10,
              fontWeight: 600,
              padding: "10px 16px",
              boxShadow: "0 8px 20px rgba(37,99,235,0.35)",
              border: "none",
              cursor:
                announcementTitle && announcementBody ? "pointer" : "not-allowed",
            }}
          >
            Generate Announcement Email
          </button>

          {announcementDraft && (
            <div
              style={{
                marginTop: 16,
                backgroundColor: "#111827",
                padding: 16,
                borderRadius: 10,
                border: "1px solid #1f2937",
              }}
            >
              <h4>Announcement Email Preview</h4>

              <p>
                <strong>Subject:</strong> {announcementDraft.subject}
              </p>

              <pre style={{ whiteSpace: "pre-wrap" }}>
{announcementDraft.body}
              </pre>

              <p>
                <strong>To:</strong> {(announcementDraft.to ?? []).join(", ")}
              </p>
              <p>
                <strong>BCC:</strong> {(announcementDraft.bcc ?? []).join(", ")}
              </p>
              <p>
                <strong>CC:</strong> {(announcementDraft.cc ?? []).join(", ")}
              </p>

              <button
                style={{
                  marginTop: 12,
                  backgroundColor: "#2563eb",
                  color: "white",
                  borderRadius: 10,
                  fontWeight: 600,
                  padding: "10px 16px",
                  boxShadow: "0 8px 20px rgba(37,99,235,0.35)",
                  border: "none",
                  cursor: "pointer",
                }}
                onClick={() => sendAnnouncementViaGmail(announcementDraft)}
              >
                Send Announcement via Gmail
              </button>
            </div>
          )}
        </div>
      )}

      {step3Mode === "individual" &&
        personalMessageType === "assignment" &&
        confirmedQuarter &&
        assignments && (
        <div
          style={{
            marginTop: 32,
            padding: 24,
            backgroundColor: "#020617",
            borderRadius: 14,
            border: "1px solid #1f2937",
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
          }}
        >
          <h3>Select Assignment</h3>

          {Object.entries(assignments).map(([category, items]) =>
            items.length > 0 ? (
              <div key={category} style={{ marginBottom: 12 }}>
                <strong>{category.toUpperCase()}</strong>
                <ul style={{ paddingLeft: 0, listStyle: "none" }}>
                  {items.map((a) => (
                    <li
                      key={a}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 10,
                        cursor: "pointer",
                        marginBottom: 6,
                        backgroundColor:
                          selectedAssignment === a ? "#1d4ed8" : "#020617",
                        border: "1px solid #1f2937",
                        transition: "all 0.15s ease",
                        color: selectedAssignment === a ? "#f9fafb" : "#f9fafb",
                      }}
                      onClick={() => setSelectedAssignment(a)}
                    >
                      <label style={{ cursor: "pointer" }}>
                        <input
                          type="radio"
                          name="assignment"
                          value={a}
                          checked={selectedAssignment === a}
                          onChange={() => setSelectedAssignment(a)}
                          style={{ marginRight: 8 }}
                        />
                        {a}
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null
          )}

          {!selectedAssignment && (
            <p style={{ color: "red" }}>
              Select an assignment to continue.
            </p>
          )}
        </div>
      )}

      {step3Mode === "individual" &&
        personalMessageType === "assignment" &&
        selectedAssignment &&
        studentRows.length > 0 && (
        <div
          style={{
            marginTop: 32,
            padding: 24,
            backgroundColor: "#020617",
            borderRadius: 14,
            border: "1px solid #1f2937",
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
          }}
        >
          <h3>Preview Student Scores</h3>
          <div style={{ overflowX: "auto" }}>
            <table
              border={1}
              cellPadding={8}
              style={{
                width: "100%",
                borderCollapse: "collapse",
                backgroundColor: "#020617",
                color: "#f9fafb",
              }}
            >
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {studentRows.map((row, i) => (
                  <tr key={i}>
                    <td>{row.student}</td>
                    <td>{row.score ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {step3Mode === "individual" &&
        personalMessageType === "overall" &&
        showOverall &&
        overallRows.length > 0 && (
        <div
          style={{
            marginTop: 32,
            padding: 24,
            backgroundColor: "#020617",
            borderRadius: 14,
            border: "1px solid #1f2937",
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
          }}
        >
          <h3>Preview Overall Grade Averages</h3>
          <div style={{ overflowX: "auto" }}>
            <table
              border={1}
              cellPadding={8}
              style={{
                width: "100%",
                borderCollapse: "collapse",
                backgroundColor: "#020617",
                color: "#f9fafb",
              }}
            >
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Overall Average</th>
                </tr>
              </thead>
              <tbody>
                {overallRows.map((row, i) => (
                  <tr key={i}>
                    <td>{row.student}</td>
                    <td>{row.average !== null ? `${row.average}%` : "N/A"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- Step 3B: Individual Student Updates Section --- */}
      {step3Mode === "individual" && (
        <div
          style={{
            marginTop: 40,
            padding: 24,
            backgroundColor: "#020617",
            borderRadius: 14,
            border: "1px solid #1f2937",
            boxShadow: "0 10px 30px rgba(0,0,0,0.4)",
          }}
        >
          <button
            onClick={() => {
              setStep3Mode("none");
              setPersonalMessageType("none");
            }}
            style={{
              marginBottom: 12,
              background: "none",
              border: "none",
              color: "#93c5fd",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            ← Back to communication options
          </button>
          {/* --- FIX B: Individual messages reset (scoped, non-destructive) --- */}
          <button
            onClick={() => {
              setPersonalMessageType("none");
              setSelectedAssignment("");
              setStudentRows([]);
              setOverallRows([]);
              setStudentDrafts([]);
              setMessageContext("");
              setShowOverall(false);
            }}
            style={{
              marginBottom: 12,
              background: "none",
              border: "none",
              color: "#93c5fd",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Reset message setup
          </button>
          <h3>Individual Student Updates</h3>
          <div style={{ marginTop: 12, marginBottom: 16, display: "flex", gap: 12 }}>
            <button
  onClick={() => {
    setPersonalMessageType("assignment");
    setShowOverall(false);
    setOverallRows([]);
  }}
              style={{
                backgroundColor:
                  personalMessageType === "assignment" ? "#2563eb" : "#020617",
                color: "white",
                border: "1px solid #2563eb",
                borderRadius: 10,
                fontWeight: 600,
                padding: "10px 16px",
                cursor: "pointer",
              }}
            >
              Assignment Scores
            </button>

            <button
  onClick={() => {
    setPersonalMessageType("overall");
    setShowOverall(true);
    setSelectedAssignment("");
    setStudentRows([]);
  }}
              style={{
                backgroundColor:
                  personalMessageType === "overall" ? "#2563eb" : "#020617",
                color: "white",
                border: "1px solid #2563eb",
                borderRadius: 10,
                fontWeight: 600,
                padding: "10px 16px",
                cursor: "pointer",
              }}
            >
              Overall Grade
            </button>
          </div>
          <input
            type="text"
            placeholder="Search student name..."
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            style={{
              width: "100%",
              marginBottom: 12,
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #374151",
              backgroundColor: "#020617",
              color: "#f9fafb",
              outline: "none",
            }}
          />
          <div style={{ marginBottom: 12 }}>
            <button
              onClick={() =>
                setStudentDrafts(studentDrafts.map(d => ({ ...d, selected: true })))
              }
              style={{
                marginRight: 8,
                backgroundColor: "#020617",
                color: "#e5e7eb",
                border: "1px solid #374151",
                borderRadius: 10,
                fontWeight: 600,
                padding: "10px 16px",
                boxShadow: "none",
                cursor: "pointer",
              }}
            >
              Select All
            </button>
            <button
              onClick={() =>
                setStudentDrafts(studentDrafts.map(d => ({ ...d, selected: false })))
              }
              style={{
                backgroundColor: "#020617",
                color: "#e5e7eb",
                border: "1px solid #374151",
                borderRadius: 10,
                fontWeight: 600,
                padding: "10px 16px",
                boxShadow: "none",
                cursor: "pointer",
              }}
            >
              Deselect All
            </button>
          </div>

          <textarea
            placeholder="Context for parents (e.g. Module 2 Test was graded and is out of 20 points)"
            value={messageContext}
            onChange={(e) => setMessageContext(e.target.value)}
            rows={4}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #374151",
              backgroundColor: "#020617",
              color: "#f9fafb",
              outline: "none",
              marginBottom: 12,
            }}
          />

          {personalMessageType === "assignment" && studentRows.length > 0 && (
            <button
              onClick={generateAssignmentDrafts}
              style={{
                backgroundColor: "#2563eb",
                color: "white",
                borderRadius: 10,
                fontWeight: 600,
                padding: "10px 16px",
                boxShadow: "0 8px 20px rgba(37,99,235,0.35)",
                border: "none",
                cursor: "pointer",
              }}
            >
              Generate Assignment Emails
            </button>
          )}
          {personalMessageType === "overall" && overallRows.length > 0 && (
            <button
              onClick={generateOverallDrafts}
              style={{
                marginLeft: 8,
                backgroundColor: "#2563eb",
                color: "white",
                borderRadius: 10,
                fontWeight: 600,
                padding: "10px 16px",
                boxShadow: "0 8px 20px rgba(37,99,235,0.35)",
                border: "none",
                cursor: "pointer",
              }}
            >
              Generate Overall Grade Emails
            </button>
          )}
          {studentDrafts.length > 0 && (
            <div style={{ marginTop: 20 }}>
              {filteredStudentDrafts.map((item, i) => (
                <div
                  key={i}
                  style={{
                    border: "1px solid #1f2937",
                    borderRadius: 10,
                    padding: 18,
                    marginBottom: 12,
                    backgroundColor: "#111827",
                    color: "#f9fafb",
                    boxShadow: "0 2px 10px rgba(0,0,0,0.12)",
                  }}
                >
                  <label style={{ fontWeight: "bold" }}>
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={() => {
                        setStudentDrafts((prev) =>
                          prev.map((d) =>
                            d.student === item.student
                              ? { ...d, selected: !d.selected }
                              : d
                          )
                        );
                      }}
                    />{" "}
                    {item.student}
                  </label>

                  <pre style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>
Subject: {item.draft.subject}

{item.draft.body}
                  </pre>

                  <button
                    disabled={!item.selected}
                    style={{
                      marginTop: 8,
                      backgroundColor: item.selected ? "#2563eb" : "#9ca3af",
                      color: "white",
                      borderRadius: 10,
                      fontWeight: 600,
                      padding: "10px 16px",
                      boxShadow: item.selected
                        ? "0 8px 20px rgba(37,99,235,0.35)"
                        : "none",
                      border: "none",
                      cursor: item.selected ? "pointer" : "not-allowed",
                    }}
                    onClick={() => {
                      if (item.selected) sendViaGmail(item.draft);
                    }}
                  >
                    Send via Gmail
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
} 