import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  FileSpreadsheet,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Trash2,
  Upload,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { api } from "../api/client";
import { FLOORS } from "../three/campusConstants";
import RathinamLogo from "./RathinamLogo";

export default function AdminDashboardModal({ onClose, onLogout, onPreviewHall3D, onCampusUpdated }) {
  const [tab, setTab] = useState("dashboard"); // dashboard | timetable | upload_hall | students | exams | halls | emails | reports | settings
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overview, setOverview] = useState(null);
  const [waLogs, setWaLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState("");
  const [error, setError] = useState("");

  // Timetable PDF Extraction Preview State
  const [timetableFile, setTimetableFile] = useState(null);
  const [timetablePreview, setTimetablePreview] = useState([]);
  const [timetableMeta, setTimetableMeta] = useState(null);
  const [timetableDocId, setTimetableDocId] = useState(null);

  // Hall Allocation PDF/CSV Extraction Preview State
  const [hallAllocFile, setHallAllocFile] = useState(null);
  const [hallAllocPreview, setHallAllocPreview] = useState([]);
  const [hallAllocSummary, setHallAllocSummary] = useState(null);
  const [hallAllocDocId, setHallAllocDocId] = useState(null);
  const [sendEmailOnPublish, setSendEmailOnPublish] = useState(true);
  const [createMissingOnPublish, setCreateMissingOnPublish] = useState(false);

  // EMAIL NOTIFICATION CENTER State
  const [emailSubject, setEmailSubject] = useState(
    "Rathinam Technical Campus – Examination Timetable Published"
  );
  const [emailBody, setEmailBody] = useState(
    "Dear Student,\n\nThe examination timetable and hall allocation details are now available.\n\nPlease log in to the Rathinam 3D Exam Hall Navigation System to view your personal examination information.\n\nRegards,\nExamination Cell\nRathinam Technical Campus."
  );
  const [selectAllStudents, setSelectAllStudents] = useState(true);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [validEmailsOnly, setValidEmailsOnly] = useState(true);
  const [skipFlaggedRecords, setSkipFlaggedRecords] = useState(true);
  const [sendingBulkEmail, setSendingBulkEmail] = useState(false);
  const [retryingAllEmails, setRetryingAllEmails] = useState(false);
  const [retryingLogId, setRetryingLogId] = useState(null);
  const [bulkProgress, setBulkProgress] = useState(null);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [warningsReviewed, setWarningsReviewed] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);

  // Individual Student Email Sending State
  const [studentEmailSearch, setStudentEmailSearch] = useState("");
  const [selectedSingleStudentId, setSelectedSingleStudentId] = useState("");
  const [sendingSingleStudentId, setSendingSingleStudentId] = useState(null);
  const [confirmSingleFlagged, setConfirmSingleFlagged] = useState(null);
  const [singleSendResult, setSingleSendResult] = useState(null);

  // Action-level Loading / Spinner States
  const [extractingTimetable, setExtractingTimetable] = useState(false);
  const [publishingTimetable, setPublishingTimetable] = useState(false);
  const [extractingHallAlloc, setExtractingHallAlloc] = useState(false);
  const [publishingHallAlloc, setPublishingHallAlloc] = useState(false);
  const [importingRoster, setImportingRoster] = useState(false);
  const [creatingStudent, setCreatingStudent] = useState(false);
  const [savingStudentEdit, setSavingStudentEdit] = useState(false);
  const [savingQuickFixId, setSavingQuickFixId] = useState(null);

  // Bulk Student Roster Import State (no demo fallback)
  const [rosterText, setRosterText] = useState("");
  const [rosterFile, setRosterFile] = useState(null);
  const [replaceExistingRoster, setReplaceExistingRoster] = useState(true);

  // Student CRUD & Edit State
  const [studentForm, setStudentForm] = useState({
    register_number: "",
    full_name: "",
    email: "",
    phone: "",
    department: "MCA",
    password: "",
  });
  const [editingStudent, setEditingStudent] = useState(null);
  const editStudentFormRef = useRef(null);

  // Examination CRUD State
  const [examForm, setExamForm] = useState({
    id: null,
    subject_code: "",
    subject_name: "",
    exam_date: "",
    session: "FN",
    exam_time: "",
    tower: "Tower A",
    block: "Tower A",
    department: "MCA",
    is_published: true,
  });

  // Manual Hall Allotment State
  const [allotForm, setAllotForm] = useState({
    id: null,
    register_number: "",
    subject_code: "",
    subject_name: "",
    exam_title: "",
    exam_date: "",
    session: "FN",
    exam_time: "",
    tower: "Tower A",
    block: "Tower A",
    floor_index: 1,
    hall_number: "",
    seat_number: "",
    send_email: false,
  });

  // Configurable 3D Hall Form
  const [hallForm, setHallForm] = useState({
    tower: "Main Academic Block",
    floor_index: 0,
    hall_number: "",
    wing: "Center",
    rows: 5,
    cols: 6,
    bay_index: 10,
    corridor_side: "front",
  });

  // WhatsApp Webhook Form
  const [waForm, setWaForm] = useState({
    verify_token: "",
    phone_number_id: "",
    access_token: "",
    auto_notify_on_allotment: true,
    simulation_mode: true,
  });

  async function loadAll(silent = false) {
    if (!silent) setLoading(true);
    try {
      const [ov, wa] = await Promise.all([api.getAdminOverview(), api.getWhatsAppConfig()]);
      setOverview(ov);
      setWaLogs(wa.logs || []);
      if (wa.config) {
        setWaForm({
          verify_token: wa.config.verify_token || "",
          phone_number_id: wa.config.phone_number_id || "",
          access_token: "",
          auto_notify_on_allotment: !!wa.config.auto_notify_on_allotment,
          simulation_mode: !!wa.config.simulation_mode,
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (editingStudent && tab === "students") {
      setTimeout(() => {
        editStudentFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 40);
    }
  }, [editingStudent?.id, tab]);

  function validateIndianPhoneInput(rawPhone) {
    const raw = (rawPhone || "").trim();
    if (!raw) return { ok: true, value: "" };
    let digits = raw.replace(/[\s\-().+]/g, "");
    if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
    else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return {
        ok: false,
        error: "Invalid Indian mobile number. Enter a 10-digit number starting with 6–9.",
      };
    }
    return { ok: true, value: digits };
  }

  // --- Timetable PDF Extract & Publish ---
  async function handleExtractTimetable(e) {
    e.preventDefault();
    if (!timetableFile || extractingTimetable) return;
    setExtractingTimetable(true);
    setError("");
    setBanner("");
    try {
      const res = await api.extractTimetablePdf(timetableFile);
      setTimetablePreview(res.records || []);
      setTimetableMeta(res.meta || null);
      setTimetableDocId(res.document_id || null);
      setBanner(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setExtractingTimetable(false);
    }
  }

  async function handlePublishTimetable() {
    if (!timetablePreview.length || publishingTimetable) return;
    setPublishingTimetable(true);
    setError("");
    setBanner("");
    try {
      const res = await api.publishTimetable(timetablePreview, true, timetableDocId);
      const supersededText = res.superseded_examinations
        ? ` (superseded ${res.superseded_examinations} old timetable row(s))`
        : "";
      setBanner(
        `Published ${res.saved_count} active timetable record(s) and PDF to student dashboards${supersededText}.`
      );
      setTimetablePreview([]);
      setTimetableFile(null);
      setTimetableDocId(null);
      await loadAll(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setPublishingTimetable(false);
    }
  }

  // --- Hall Allocation PDF/CSV Extract & Publish ---
  async function handleExtractHallAllocations(e) {
    e.preventDefault();
    if (!hallAllocFile || extractingHallAlloc) return;
    setExtractingHallAlloc(true);
    setError("");
    setBanner("");
    try {
      const res = await api.extractAllotmentsPreview(hallAllocFile);
      setHallAllocPreview(res.records || []);
      setHallAllocSummary(res.summary || null);
      setHallAllocDocId(res.document_id || null);
      if (res.meta?.warning) setError(res.meta.warning);
      setBanner(
        `Extracted ${res.summary?.total || 0} row(s): ${res.summary?.matched || 0} matched, ${
          res.summary?.unmatched || 0
        } unmatched, ${res.summary?.duplicates || 0} duplicate(s). Review before publishing.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setExtractingHallAlloc(false);
    }
  }

  async function handlePublishHallAllocations() {
    if (!hallAllocPreview.length || publishingHallAlloc) return;
    setPublishingHallAlloc(true);
    setError("");
    setBanner("");
    try {
      const res = await api.publishAllotments(hallAllocPreview, {
        sendEmails: sendEmailOnPublish,
        createMissingStudents: createMissingOnPublish,
        documentId: hallAllocDocId,
      });
      setBanner(
        `${res.message} ${
          res.skipped?.length ? `Skipped ${res.skipped.length} unmatched record(s).` : ""
        }`
      );
      setHallAllocPreview([]);
      setHallAllocSummary(null);
      setHallAllocFile(null);
      setHallAllocDocId(null);
      await loadAll();
      onCampusUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setPublishingHallAlloc(false);
    }
  }

  async function handleSendSingleStudentEmail(student, allowFlagged = false) {
    if (!student || sendingSingleStudentId || sendingBulkEmail || retryingAllEmails) return;

    const warningEntry = overview?.email_audit?.warnings?.find((w) => w.student_id === student.id);
    const hasSyntaxError = !student.has_valid_email;
    if (hasSyntaxError) {
      setError(
        `Cannot send to ${student.register_number} (${student.full_name}): invalid or typo email '${
          student.email || "missing"
        }'. Fix the email before sending.`
      );
      return;
    }

    const flaggedIssues = (warningEntry?.issues || []).filter((i) =>
      ["mismatched_link", "duplicate_name", "duplicate_email"].includes(i.type)
    );
    if (flaggedIssues.length > 0 && !allowFlagged) {
      setConfirmSingleFlagged({
        student,
        warnings: flaggedIssues.map((i) => i.message),
      });
      return;
    }

    setConfirmSingleFlagged(null);
    setSendingSingleStudentId(student.id);
    setError("");
    setBanner("");

    try {
      const res = await api.sendSingleStudentEmail({
        student_id: student.id,
        subject: emailSubject,
        message: emailBody,
        allow_flagged: allowFlagged,
      });
      setSingleSendResult(res.result || null);
      setBanner(res.message || `Email processed for ${student.register_number}.`);

      if (res.log) {
        setOverview((prev) => {
          if (!prev) return prev;
          const nextLogs = [res.log, ...(prev.email_logs || []).filter((l) => l.id !== res.log.id)];
          const incSent = res.log.status === "sent" ? 1 : 0;
          const incPending = res.log.status === "pending" ? 1 : 0;
          const incFailed = res.log.status === "failed" ? 1 : 0;
          return {
            ...prev,
            email_logs: nextLogs,
            stats: {
              ...prev.stats,
              emails_sent: (prev.stats?.emails_sent || 0) + incSent,
              emails_pending: (prev.stats?.emails_pending || 0) + incPending,
              emails_failed: (prev.stats?.emails_failed || 0) + incFailed,
            },
          };
        });
      }
    } catch (err) {
      if (err.status === 409 && err.data?.requires_confirmation) {
        setConfirmSingleFlagged({
          student,
          warnings: err.data.warnings || [err.message],
        });
      } else {
        setError(err.message);
      }
    } finally {
      setSendingSingleStudentId(null);
    }
  }

  async function handleConfirmSendBulkEmail() {
    if (sendingBulkEmail || !overview) return;
    setConfirmSendOpen(false);
    setSendingBulkEmail(true);
    setError("");
    setBanner("");
    const targetIds = selectAllStudents
      ? overview.students.map((s) => s.id)
      : selectedStudentIds;
    const chunkSize = 15;
    const aggregated = {
      total: 0,
      sent: 0,
      failed: 0,
      pending: 0,
      skipped_invalid_email: 0,
      skipped_flagged: 0,
      smtp_configured: overview.stats?.smtp_configured,
      results: [],
    };

    try {
      setBulkProgress({
        current: 0,
        total: targetIds.length,
        label: `Preparing to process 0 of ${targetIds.length} student(s)...`,
      });
      for (let i = 0; i < targetIds.length; i += chunkSize) {
        const chunk = targetIds.slice(i, i + chunkSize);
        const processed = Math.min(i + chunk.length, targetIds.length);
        setBulkProgress({
          current: i,
          total: targetIds.length,
          label: `Sending emails (${i + 1}–${processed} of ${targetIds.length})...`,
        });
        const res = await api.sendBulkCustomEmails({
          subject: emailSubject,
          message: emailBody,
          select_all: false,
          student_ids: chunk,
          valid_emails_only: validEmailsOnly,
          skip_flagged: skipFlaggedRecords,
        });
        aggregated.total += res.total || 0;
        aggregated.sent += res.sent || 0;
        aggregated.failed += res.failed || 0;
        aggregated.pending += res.pending || 0;
        aggregated.skipped_invalid_email += res.skipped_invalid_email || 0;
        aggregated.skipped_flagged += res.skipped_flagged || 0;
        aggregated.smtp_configured = res.smtp_configured;
        if (Array.isArray(res.results)) {
          aggregated.results.push(...res.results);
        }
        setBulkProgress({
          current: processed,
          total: targetIds.length,
          label: `Processed ${processed} of ${targetIds.length} student(s)...`,
        });
      }
      setBulkResult(aggregated);
      setBanner(
        `Bulk Email Completed: ${aggregated.sent} sent, ${aggregated.skipped_invalid_email} skipped (invalid email), ${aggregated.skipped_flagged} skipped (flagged), ${aggregated.pending} pending, ${aggregated.failed} failed out of ${aggregated.total} student(s).`
      );
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingBulkEmail(false);
      setBulkProgress(null);
    }
  }

  async function handleRetryAllEmails() {
    if (retryingAllEmails || !overview) return;
    setRetryingAllEmails(true);
    setError("");
    setBanner("");

    const queuedIds = (overview.email_logs || [])
      .filter((l) => l.status !== "sent")
      .map((l) => l.id);
    const queuedTotal =
      (overview.stats?.emails_failed || 0) + (overview.stats?.emails_pending || 0);

    try {
      if (queuedTotal > queuedIds.length || queuedIds.length === 0) {
        setBulkProgress({
          current: 0,
          total: queuedTotal || 1,
          label: `Retrying ${queuedTotal} queued notification(s)...`,
        });
        const res = await api.retryAllEmailLogs({
          valid_emails_only: validEmailsOnly,
          skip_flagged: false,
        });
        setBulkResult(res);
        setBanner(
          `Retry Complete: ${res.sent} sent, ${res.skipped_invalid_email || 0} skipped (invalid email), ${res.pending} pending, ${res.failed} failed out of ${res.total} queued.`
        );
      } else {
        const chunkSize = 15;
        const aggregated = {
          total: 0,
          sent: 0,
          failed: 0,
          pending: 0,
          skipped_invalid_email: 0,
          skipped_flagged: 0,
          smtp_configured: overview.stats?.smtp_configured,
          results: [],
        };
        setBulkProgress({
          current: 0,
          total: queuedIds.length,
          label: `Retrying 0 of ${queuedIds.length} queued notification(s)...`,
        });
        for (let i = 0; i < queuedIds.length; i += chunkSize) {
          const chunk = queuedIds.slice(i, i + chunkSize);
          const processed = Math.min(i + chunk.length, queuedIds.length);
          setBulkProgress({
            current: i,
            total: queuedIds.length,
            label: `Retrying notifications (${i + 1}–${processed} of ${queuedIds.length})...`,
          });
          const res = await api.retryAllEmailLogs({
            valid_emails_only: validEmailsOnly,
            skip_flagged: false,
            log_ids: chunk,
          });
          aggregated.total += res.total || 0;
          aggregated.sent += res.sent || 0;
          aggregated.failed += res.failed || 0;
          aggregated.pending += res.pending || 0;
          aggregated.skipped_invalid_email += res.skipped_invalid_email || 0;
          aggregated.skipped_flagged += res.skipped_flagged || 0;
          if (Array.isArray(res.results)) {
            aggregated.results.push(...res.results);
          }
          setBulkProgress({
            current: processed,
            total: queuedIds.length,
            label: `Retried ${processed} of ${queuedIds.length} notification(s)...`,
          });
        }
        setBulkResult(aggregated);
        setBanner(
          `Retry Complete: ${aggregated.sent} sent, ${aggregated.skipped_invalid_email} skipped (invalid email), ${aggregated.pending} pending, ${aggregated.failed} failed out of ${aggregated.total} queued.`
        );
      }
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setRetryingAllEmails(false);
      setBulkProgress(null);
    }
  }

  async function handleRetrySingleLog(log) {
    if (retryingLogId) return;
    setRetryingLogId(log.id);
    setError("");
    try {
      const res = await api.retryEmailLog(log.id);
      setBanner(
        `Retry status for ${res.log.recipient_email}: ${res.log.status}${
          res.log.error_message ? ` (${res.log.error_message})` : ""
        }`
      );
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setRetryingLogId(null);
    }
  }

  function updateTimetableRow(idx, field, val) {
    setTimetablePreview((rows) =>
      rows.map((r, i) => (i === idx ? { ...r, [field]: val } : r))
    );
  }

  function updateHallAllocRow(idx, field, val) {
    setHallAllocPreview((rows) =>
      rows.map((r, i) => (i === idx ? { ...r, [field]: val } : r))
    );
  }

  async function handleImportRoster(e) {
    e.preventDefault();
    if (importingRoster || (!rosterFile && !rosterText.trim())) return;
    setImportingRoster(true);
    setError("");
    setBanner("");
    try {
      const res = rosterFile
        ? await api.importStudentsCsvFile(rosterFile, replaceExistingRoster)
        : await api.importStudentsRoster(rosterText, replaceExistingRoster);
      setBanner(res.message);
      setRosterText("");
      setRosterFile(null);
      await loadAll(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setImportingRoster(false);
    }
  }

  async function handleQuickFixStudent(studentId, patch) {
    if (savingQuickFixId) return;
    setSavingQuickFixId(studentId);
    setError("");
    try {
      const res = await api.updateStudent(studentId, { ...patch, requeue_emails: true });
      const requeuedMsg = res.requeued_emails
        ? ` Re-queued ${res.requeued_emails} failed/pending email notification(s).`
        : "";
      setBanner(`Student record updated.${requeuedMsg} Re-checking warnings...`);
      await loadAll(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingQuickFixId(null);
    }
  }

  async function handleCreateStudent(e) {
    e.preventDefault();
    if (creatingStudent) return;
    const phoneCheck = validateIndianPhoneInput(studentForm.phone);
    if (!phoneCheck.ok) {
      setError(phoneCheck.error);
      return;
    }
    setCreatingStudent(true);
    setError("");
    setBanner("");
    try {
      await api.createStudent({ ...studentForm, phone: phoneCheck.value });
      setBanner(`Student ${studentForm.register_number} created.`);
      setStudentForm({ register_number: "", full_name: "", email: "", phone: "", department: "MCA", password: "" });
      await loadAll(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingStudent(false);
    }
  }

  async function handleSaveStudentEdit(e) {
    e.preventDefault();
    if (!editingStudent || savingStudentEdit) return;
    const phoneCheck = validateIndianPhoneInput(editingStudent.phone);
    if (!phoneCheck.ok) {
      setError(phoneCheck.error);
      return;
    }
    setSavingStudentEdit(true);
    setError("");
    setBanner("");
    try {
      const res = await api.updateStudent(editingStudent.id, {
        ...editingStudent,
        phone: phoneCheck.value,
        requeue_emails: true,
      });
      const requeuedMsg = res.requeued_emails
        ? ` (${res.requeued_emails} failed/pending email(s) re-queued)`
        : "";
      setBanner(`Updated student record ${editingStudent.register_number}.${requeuedMsg}`);
      setEditingStudent(null);
      await loadAll(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingStudentEdit(false);
    }
  }

  async function handleSaveExam(e) {
    e.preventDefault();
    setError("");
    setBanner("");
    try {
      await api.upsertExamination(examForm);
      setBanner(`Saved examination ${examForm.subject_code}.`);
      setExamForm({
        id: null,
        subject_code: "",
        subject_name: "",
        exam_date: "2026-05-18",
        session: "FN",
        exam_time: "09:30 AM - 12:30 PM",
        tower: "Main Academic Block",
        block: "Block A",
        department: "All",
        is_published: true,
      });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveAllotment(e) {
    e.preventDefault();
    setError("");
    setBanner("");
    try {
      await api.upsertAllotment(allotForm);
      setBanner(`Saved hall allocation for ${allotForm.register_number}.`);
      setAllotForm({ ...allotForm, id: null, register_number: "" });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveHall(e) {
    e.preventDefault();
    setError("");
    setBanner("");
    try {
      await api.saveHallConfig(hallForm);
      setBanner(`Configured 3D hall ${hallForm.hall_number}.`);
      setHallForm({ ...hallForm, hall_number: "" });
      await loadAll();
      onCampusUpdated?.();
    } catch (err) {
      setError(err.message);
    }
  }

  const sidebarItems = [
    { id: "dashboard", label: "Admin Dashboard", icon: LayoutDashboard },
    { id: "timetable", label: "Upload Timetable", icon: Upload },
    { id: "upload_hall", label: "Upload Hall Allocation", icon: FileSpreadsheet },
    { id: "students", label: "Manage Students", icon: Users },
    { id: "exams", label: "Manage Examinations", icon: Calendar },
    { id: "halls", label: "Manage Hall Allocation", icon: Building2 },
    { id: "emails", label: "Email Notifications", icon: Mail },
    { id: "reports", label: "Reports", icon: BarChart3 },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const activeUploadStatus = extractingTimetable
    ? `Extracting timetable entries from ${timetableFile?.name || "PDF"}...`
    : publishingTimetable
    ? "Replacing old timetable and publishing latest schedule..."
    : extractingHallAlloc
    ? `Extracting & validating ${hallAllocFile?.name || "hall allocation file"}...`
    : publishingHallAlloc
    ? "Publishing hall allocations & generating individual student PDFs..."
    : importingRoster
    ? `Uploading & processing ${rosterFile?.name || "student roster"}...`
    : null;

  return (
    <div className="portal-backdrop">
      {activeUploadStatus && (
        <div className="upload-overlay-backdrop" role="status" aria-live="polite" aria-busy="true">
          <div className="upload-overlay-card">
            <div className="upload-spinner-ring">
              <UploadCloud size={28} color="#38bdf8" />
            </div>
            <div style={{ fontSize: "1.08rem", fontWeight: 800, color: "#f8fafc" }}>
              Uploading and Processing… Please wait
            </div>
            <div style={{ fontSize: "0.82rem", color: "#94a3b8", lineHeight: 1.5 }}>
              {activeUploadStatus}
            </div>
          </div>
        </div>
      )}
      <div className="glass-panel-strong portal-shell">
        <div className="portal-mobile-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <RathinamLogo size="sm" showSubtitle={false} />
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#38bdf8" }}>Admin Console</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => setMobileMenuOpen((v) => !v)}>
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>

        {/* Admin Sidebar Menu */}
        <aside className={`portal-sidebar ${mobileMenuOpen ? "open" : ""}`}>
          <div style={{ paddingBottom: 14, borderBottom: "1px solid rgba(56, 189, 248, 0.18)" }}>
            <RathinamLogo size="sm" showSubtitle={false} />
            <div style={{ marginTop: 10, fontSize: "0.72rem", color: "#38bdf8", fontWeight: 700 }}>
              RATHINAM EXAMINATION CELL
            </div>
            <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#fff" }}>
              Administrator Portal
            </div>
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: 5, flex: 1, marginTop: 12 }}>
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-nav-btn ${tab === item.id ? "active" : ""}`}
                  onClick={() => {
                    setTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                    <Icon size={15} />
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>

          <div style={{ display: "grid", gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={onClose}>
              <Eye size={14} /> View 3D Campus
            </button>
            <button type="button" className="btn btn-danger" onClick={onLogout || onClose}>
              <LogOut size={15} /> Logout
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="portal-main">
          {(banner || error) && (
            <div style={{ position: "sticky", top: 0, zIndex: 15, display: "grid", gap: 8, marginBottom: 14 }}>
              {banner && (
                <div className="badge badge-green" style={{ padding: "10px 14px", borderRadius: 10, width: "100%", boxShadow: "0 8px 24px rgba(2,6,23,0.65)" }}>
                  <CheckCircle2 size={14} /> {banner}
                </div>
              )}
              {error && (
                <div className="login-error" style={{ marginBottom: 0, boxShadow: "0 8px 24px rgba(2,6,23,0.65)" }}>
                  <AlertTriangle size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  {error}
                </div>
              )}
            </div>
          )}

          {loading ? (
            <div style={{ padding: 40, textAlign: "center", color: "#94a3b8" }}>Loading administration records...</div>
          ) : (
            <>
              {/* 1. ADMIN DASHBOARD OVERVIEW */}
              {tab === "dashboard" && overview && (
                <div style={{ display: "grid", gap: 18 }}>
                  <div>
                    <h2 style={{ fontSize: "1.35rem", fontWeight: 800 }}>Admin Dashboard</h2>
                    <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                      Examination schedule, student hall allocations, and notification delivery overview
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
                    <div className="glass-panel" style={{ padding: 14 }}>
                      <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>REGISTERED STUDENTS</div>
                      <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{overview.stats.total_students}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 14 }}>
                      <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>EXAMINATIONS</div>
                      <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#7dd3fc" }}>{overview.stats.total_examinations}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 14 }}>
                      <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>HALL ALLOCATIONS</div>
                      <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#38bdf8" }}>{overview.stats.total_allotments}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 14 }}>
                      <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>EMAILS SENT / PENDING</div>
                      <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#4ade80" }}>
                        {overview.stats.emails_sent} / {overview.stats.emails_pending}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-primary" onClick={() => setTab("timetable")}>
                      <Upload size={15} /> Upload Timetable PDF
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => setTab("upload_hall")}>
                      <FileSpreadsheet size={15} /> Upload Hall Allocation PDF
                    </button>
                    <button type="button" className="btn" onClick={() => setTab("emails")}>
                      <Mail size={15} /> Email Delivery Reports
                    </button>
                  </div>
                </div>
              )}

              {/* 2. UPLOAD TIMETABLE PDF -> EXTRACT -> EDIT -> PUBLISH */}
              {tab === "timetable" && (
                <div style={{ display: "grid", gap: 16 }}>
                  <div>
                    <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Upload Examination Timetable PDF</h2>
                    <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                      Extract subject code, subject name, date, FN/AN session, time, and tower. Verify and edit before publishing.
                    </div>
                  </div>

                  <form onSubmit={handleExtractTimetable} className="glass-panel" style={{ padding: 16, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="file"
                      accept=".pdf"
                      className="input"
                      style={{ flex: 1, minWidth: 240 }}
                      onChange={(e) => setTimetableFile(e.target.files?.[0] || null)}
                      disabled={extractingTimetable || publishingTimetable}
                    />
                    <button type="submit" className="btn btn-primary" disabled={!timetableFile || extractingTimetable || publishingTimetable}>
                      {extractingTimetable ? <Loader2 size={15} className="spin-icon" /> : <Upload size={15} />}
                      {extractingTimetable ? "Extracting Timetable PDF..." : "Extract Timetable PDF"}
                    </button>
                  </form>

                  {(extractingTimetable || publishingTimetable) && (
                    <div
                      className="glass-panel"
                      style={{
                        padding: "14px 18px",
                        borderColor: "rgba(56, 189, 248, 0.55)",
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        color: "#7dd3fc",
                        fontWeight: 600,
                        fontSize: "0.86rem",
                      }}
                    >
                      <Loader2 size={18} className="spin-icon" />
                      <span>
                        {extractingTimetable
                          ? `Extracting & parsing ${timetableFile?.name || "timetable PDF"}... Please wait.`
                          : "Publishing examination timetable records and PDF to student dashboards..."}
                      </span>
                    </div>
                  )}

                  {timetableMeta?.warning && (
                    <div className="login-error">{timetableMeta.warning}</div>
                  )}

                  {timetablePreview.length > 0 && (
                    <div className="glass-panel" style={{ padding: 16 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                        <strong>Extracted Timetable Preview (Editable — Not Yet Published)</strong>
                        <button type="button" className="btn btn-primary" disabled={publishingTimetable} onClick={handlePublishTimetable}>
                          {publishingTimetable ? <Loader2 size={15} className="spin-icon" /> : <CheckCircle2 size={15} />}
                          {publishingTimetable ? "Publishing Timetable..." : "Publish Timetable to Students"}
                        </button>
                      </div>
                      <div style={{ overflowX: "auto" }}>
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Subject Code</th>
                              <th>Subject Name</th>
                              <th>Date</th>
                              <th>Session</th>
                              <th>Time</th>
                              <th>Tower</th>
                              <th>Block</th>
                            </tr>
                          </thead>
                          <tbody>
                            {timetablePreview.map((r, i) => (
                              <tr key={i}>
                                <td><input className="input" value={r.subject_code} onChange={(e) => updateTimetableRow(i, "subject_code", e.target.value)} /></td>
                                <td><input className="input" value={r.subject_name} onChange={(e) => updateTimetableRow(i, "subject_name", e.target.value)} /></td>
                                <td><input className="input" value={r.exam_date} onChange={(e) => updateTimetableRow(i, "exam_date", e.target.value)} /></td>
                                <td>
                                  <select className="select" value={r.session} onChange={(e) => updateTimetableRow(i, "session", e.target.value)}>
                                    <option value="FN">FN</option>
                                    <option value="AN">AN</option>
                                  </select>
                                </td>
                                <td><input className="input" value={r.exam_time} onChange={(e) => updateTimetableRow(i, "exam_time", e.target.value)} /></td>
                                <td><input className="input" value={r.tower} onChange={(e) => updateTimetableRow(i, "tower", e.target.value)} /></td>
                                <td><input className="input" value={r.block} onChange={(e) => updateTimetableRow(i, "block", e.target.value)} /></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3. UPLOAD HALL ALLOCATION PDF/CSV -> MATCH -> PREVIEW -> PUBLISH */}
              {tab === "upload_hall" && (
                <div style={{ display: "grid", gap: 16 }}>
                  <div>
                    <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Upload Hall Allocation PDF / CSV</h2>
                    <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                      Matches candidates by Register Number, flags unmatched/duplicate records, and publishes only after confirmation.
                    </div>
                  </div>

                  <form onSubmit={handleExtractHallAllocations} className="glass-panel" style={{ padding: 16, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="file"
                      accept=".pdf,.csv"
                      className="input"
                      style={{ flex: 1, minWidth: 240 }}
                      onChange={(e) => setHallAllocFile(e.target.files?.[0] || null)}
                      disabled={extractingHallAlloc || publishingHallAlloc}
                    />
                    <button type="submit" className="btn btn-primary" disabled={!hallAllocFile || extractingHallAlloc || publishingHallAlloc}>
                      {extractingHallAlloc ? <Loader2 size={15} className="spin-icon" /> : <Upload size={15} />}
                      {extractingHallAlloc ? "Extracting & Validating PDF..." : "Extract & Validate Records"}
                    </button>
                  </form>

                  {(extractingHallAlloc || publishingHallAlloc) && (
                    <div
                      className="glass-panel"
                      style={{
                        padding: "14px 18px",
                        borderColor: "rgba(56, 189, 248, 0.55)",
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        color: "#7dd3fc",
                        fontWeight: 600,
                        fontSize: "0.86rem",
                      }}
                    >
                      <Loader2 size={18} className="spin-icon" />
                      <span>
                        {extractingHallAlloc
                          ? `Extracting & validating ${hallAllocFile?.name || "hall allocation file"}... Matching candidates by register number.`
                          : "Publishing hall allocations and updating student dashboards..."}
                      </span>
                    </div>
                  )}

                  {hallAllocSummary && (
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <span className="badge badge-blue">Total: {hallAllocSummary.total}</span>
                      <span className="badge badge-green">Matched Students: {hallAllocSummary.matched}</span>
                      <span className="badge badge-amber">Unmatched: {hallAllocSummary.unmatched}</span>
                      {hallAllocSummary.duplicates > 0 && (
                        <span className="badge" style={{ background: "rgba(239,68,68,0.2)", color: "#fca5a5" }}>
                          Duplicates: {hallAllocSummary.duplicates}
                        </span>
                      )}
                    </div>
                  )}

                  {hallAllocPreview.length > 0 && (
                    <div className="glass-panel" style={{ padding: 16 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: "0.78rem" }}>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <input type="checkbox" checked={sendEmailOnPublish} disabled={publishingHallAlloc} onChange={(e) => setSendEmailOnPublish(e.target.checked)} />
                            Send Email Notifications on Publish
                          </label>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <input type="checkbox" checked={createMissingOnPublish} disabled={publishingHallAlloc} onChange={(e) => setCreateMissingOnPublish(e.target.checked)} />
                            Create Missing Student Accounts
                          </label>
                        </div>
                        <button type="button" className="btn btn-primary" disabled={publishingHallAlloc || extractingHallAlloc} onClick={handlePublishHallAllocations}>
                          {publishingHallAlloc ? <Loader2 size={15} className="spin-icon" /> : <CheckCircle2 size={15} />}
                          {publishingHallAlloc ? "Publishing Examination Info..." : "Publish Examination Information"}
                        </button>
                      </div>
                      <div style={{ overflowX: "auto" }}>
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Reg No</th>
                              <th>Match Status</th>
                              <th>Date / Session</th>
                              <th>Tower / Block</th>
                              <th>Floor</th>
                              <th>Hall</th>
                              <th>Seat</th>
                            </tr>
                          </thead>
                          <tbody>
                            {hallAllocPreview.map((r, i) => (
                              <tr key={i}>
                                <td><input className="input" value={r.register_number} onChange={(e) => updateHallAllocRow(i, "register_number", e.target.value)} /></td>
                                <td>
                                  {r.matched ? (
                                    <span className="badge badge-green">{r.matched_student_name}</span>
                                  ) : (
                                    <span className="badge badge-amber">Unmatched ({r.student_name || "New"})</span>
                                  )}
                                  {r.is_duplicate && <div style={{ color: "#fca5a5", fontSize: "0.68rem" }}>Duplicate Reg No</div>}
                                </td>
                                <td>
                                  <input className="input" value={r.exam_date} onChange={(e) => updateHallAllocRow(i, "exam_date", e.target.value)} style={{ marginBottom: 4 }} />
                                  <select className="select" value={r.session} onChange={(e) => updateHallAllocRow(i, "session", e.target.value)}>
                                    <option value="FN">FN</option>
                                    <option value="AN">AN</option>
                                  </select>
                                </td>
                                <td>
                                  <input className="input" value={r.tower} onChange={(e) => updateHallAllocRow(i, "tower", e.target.value)} style={{ marginBottom: 4 }} />
                                  <input className="input" value={r.block} onChange={(e) => updateHallAllocRow(i, "block", e.target.value)} />
                                </td>
                                <td>
                                  <select className="select" value={r.floor_index} onChange={(e) => updateHallAllocRow(i, "floor_index", Number(e.target.value))}>
                                    {FLOORS.map((f) => (
                                      <option key={f.index} value={f.index}>{f.label}</option>
                                    ))}
                                  </select>
                                </td>
                                <td><input className="input" value={r.hall_number} onChange={(e) => updateHallAllocRow(i, "hall_number", e.target.value)} /></td>
                                <td><input className="input" value={r.seat_number} onChange={(e) => updateHallAllocRow(i, "seat_number", e.target.value)} /></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. MANAGE STUDENTS (BULK ROSTER IMPORT + ADD + EDIT — NO MOCK FALLBACK) */}
              {tab === "students" && overview && (
                <div style={{ display: "grid", gap: 16 }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Manage Students ({overview.students.length})</h2>

                  {/* Bulk Import Pasted List or CSV */}
                  <form onSubmit={handleImportRoster} className="glass-panel" style={{ padding: 16, display: "grid", gap: 10 }}>
                    <strong style={{ fontSize: "0.92rem" }}>Import Active Student List (CSV File or Paste Rows)</strong>
                    <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                      Columns: <code>register_number, full_name, email [, department, semester, tower, hallNo, seatNumber]</code>
                    </div>
                    <input
                      type="file"
                      accept=".csv,.txt"
                      className="input"
                      disabled={importingRoster}
                      onChange={(e) => setRosterFile(e.target.files?.[0] || null)}
                    />
                    <textarea
                      className="input"
                      rows={4}
                      placeholder="Paste student rows here (e.g. 711725431001, Adheeswaran K, student@gmail.com)"
                      value={rosterText}
                      onChange={(e) => setRosterText(e.target.value)}
                    />
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.78rem", color: "#cbd5e1" }}>
                        <input
                          type="checkbox"
                          checked={replaceExistingRoster}
                          onChange={(e) => setReplaceExistingRoster(e.target.checked)}
                        />
                        Replace existing student records with this list (clears old/demo records)
                      </label>
                      <button type="submit" className="btn btn-primary" disabled={importingRoster || (!rosterFile && !rosterText.trim())}>
                        {importingRoster ? <Loader2 size={14} className="spin-icon" /> : <Upload size={14} />}
                        {importingRoster ? "Uploading & Importing Students..." : "Import Student List"}
                      </button>
                    </div>
                  </form>

                  <form onSubmit={handleCreateStudent} className="glass-panel" style={{ padding: 16 }}>
                    <strong style={{ display: "block", marginBottom: 10 }}>Add Single Student Record</strong>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
                      <input className="input" placeholder="Register No" value={studentForm.register_number} onChange={(e) => setStudentForm({ ...studentForm, register_number: e.target.value })} required />
                      <input className="input" placeholder="Full Name" value={studentForm.full_name} onChange={(e) => setStudentForm({ ...studentForm, full_name: e.target.value })} required />
                      <input className="input" type="email" placeholder="College / Student Email" value={studentForm.email} onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })} required />
                      <input className="input" placeholder="Department" value={studentForm.department} onChange={(e) => setStudentForm({ ...studentForm, department: e.target.value })} />
                      <input className="input" type="tel" maxLength={14} placeholder="Mobile (10-digit Indian)" value={studentForm.phone} onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })} />
                      <button type="submit" className="btn btn-primary" disabled={creatingStudent}>
                        {creatingStudent ? <Loader2 size={14} className="spin-icon" /> : <Plus size={14} />}
                        {creatingStudent ? "Adding..." : "Add Student"}
                      </button>
                    </div>
                  </form>

                  {editingStudent && (
                    <form
                      ref={editStudentFormRef}
                      onSubmit={handleSaveStudentEdit}
                      className="glass-panel"
                      style={{
                        padding: 16,
                        borderColor: "rgba(56,189,248,0.75)",
                        boxShadow: "0 0 28px rgba(56,189,248,0.2)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                        <strong>Edit Student: {editingStudent.register_number} — {editingStudent.full_name}</strong>
                        <button type="button" className="btn btn-sm" disabled={savingStudentEdit} onClick={() => setEditingStudent(null)}>Cancel</button>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
                        <input className="input" placeholder="Register No" value={editingStudent.register_number || ""} onChange={(e) => setEditingStudent({ ...editingStudent, register_number: e.target.value })} required disabled={savingStudentEdit} />
                        <input className="input" placeholder="Full Name" value={editingStudent.full_name || ""} onChange={(e) => setEditingStudent({ ...editingStudent, full_name: e.target.value })} required disabled={savingStudentEdit} />
                        <input className="input" type="email" placeholder="Email" value={editingStudent.email || ""} onChange={(e) => setEditingStudent({ ...editingStudent, email: e.target.value })} disabled={savingStudentEdit} />
                        <input className="input" type="tel" maxLength={14} placeholder="Mobile (10-digit Indian)" value={editingStudent.phone || ""} onChange={(e) => setEditingStudent({ ...editingStudent, phone: e.target.value })} disabled={savingStudentEdit} />
                        <input className="input" placeholder="Department" value={editingStudent.department || ""} onChange={(e) => setEditingStudent({ ...editingStudent, department: e.target.value })} disabled={savingStudentEdit} />
                        <input className="input" placeholder="New Password (optional)" type="password" value={editingStudent.password || ""} onChange={(e) => setEditingStudent({ ...editingStudent, password: e.target.value })} disabled={savingStudentEdit} />
                        <button type="submit" className="btn btn-primary" disabled={savingStudentEdit}>
                          {savingStudentEdit && <Loader2 size={14} className="spin-icon" />}
                          {savingStudentEdit ? "Saving Student..." : "Save Changes"}
                        </button>
                      </div>
                    </form>
                  )}

                  {confirmSingleFlagged && (
                    <div
                      className="glass-panel"
                      style={{
                        padding: 14,
                        borderColor: "rgba(245, 158, 11, 0.7)",
                        background: "rgba(245, 158, 11, 0.1)",
                        display: "grid",
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: "0.86rem", color: "#fcd34d", fontWeight: 700 }}>
                        <AlertTriangle size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                        Warning Flags Detected for {confirmSingleFlagged.student.register_number} ({confirmSingleFlagged.student.full_name})
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "#fde68a" }}>
                        {confirmSingleFlagged.warnings.join(" • ")}
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button type="button" className="btn btn-sm" onClick={() => setConfirmSingleFlagged(null)}>
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={sendingSingleStudentId === confirmSingleFlagged.student.id}
                          onClick={() => handleSendSingleStudentEmail(confirmSingleFlagged.student, true)}
                        >
                          {sendingSingleStudentId === confirmSingleFlagged.student.id ? (
                            <Loader2 size={13} className="spin-icon" />
                          ) : (
                            <Send size={13} />
                          )}
                          Confirm & Send Anyway
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="glass-panel" style={{ padding: 16, overflowX: "auto" }}>
                    {overview.students.length === 0 ? (
                      <div style={{ padding: 20, textAlign: "center", color: "#fcd34d", fontSize: "0.86rem" }}>
                        <AlertTriangle size={18} style={{ verticalAlign: "middle", marginRight: 8 }} />
                        No active students in the database. Import your student list above or add students manually (no demo/mock fallback data is loaded).
                      </div>
                    ) : (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Register No</th>
                            <th>Full Name</th>
                            <th>Email</th>
                            <th>Phone</th>
                            <th>Department</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {overview.students.map((s) => (
                            <tr key={s.id}>
                              <td><strong>{s.register_number}</strong></td>
                              <td>{s.full_name}</td>
                              <td>
                                {s.email || "—"}
                                {!s.has_valid_email && (
                                  <span className="badge badge-amber" style={{ marginLeft: 6 }}>Check Email</span>
                                )}
                              </td>
                              <td>{s.phone || "—"}</td>
                              <td>{s.department}</td>
                              <td>
                                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-primary"
                                    disabled={
                                      sendingSingleStudentId === s.id ||
                                      sendingBulkEmail ||
                                      retryingAllEmails ||
                                      !s.has_valid_email
                                    }
                                    title={
                                      !s.has_valid_email
                                        ? "Fix invalid/typo email before sending"
                                        : `Send email notification to ${s.email}`
                                    }
                                    onClick={() => handleSendSingleStudentEmail(s, false)}
                                  >
                                    {sendingSingleStudentId === s.id ? (
                                      <Loader2 size={13} className="spin-icon" />
                                    ) : (
                                      <Mail size={13} />
                                    )}
                                    {sendingSingleStudentId === s.id ? "Sending..." : "Send Email"}
                                  </button>
                                  <button type="button" className="btn btn-sm" onClick={() => setEditingStudent({ ...s, password: "" })}>
                                    <Edit3 size={13} /> Edit
                                  </button>
                                  <button type="button" className="btn btn-sm btn-danger" onClick={async () => { await api.deleteStudent(s.id); loadAll(); }}>
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* 5. MANAGE EXAMINATIONS */}
              {tab === "exams" && overview && (
                <div style={{ display: "grid", gap: 16 }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Manage Examinations & Timetable</h2>
                  <form onSubmit={handleSaveExam} className="glass-panel" style={{ padding: 16 }}>
                    <strong style={{ display: "block", marginBottom: 10 }}>
                      {examForm.id ? `Edit Examination (${examForm.subject_code})` : "Add / Update Examination"}
                    </strong>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
                      <input className="input" placeholder="Subject Code" value={examForm.subject_code} onChange={(e) => setExamForm({ ...examForm, subject_code: e.target.value })} required />
                      <input className="input" placeholder="Subject Name" value={examForm.subject_name} onChange={(e) => setExamForm({ ...examForm, subject_name: e.target.value })} required />
                      <input className="input" placeholder="Exam Date (YYYY-MM-DD)" value={examForm.exam_date} onChange={(e) => setExamForm({ ...examForm, exam_date: e.target.value })} required />
                      <select className="select" value={examForm.session} onChange={(e) => setExamForm({ ...examForm, session: e.target.value })}>
                        <option value="FN">FN</option>
                        <option value="AN">AN</option>
                      </select>
                      <input className="input" placeholder="Time" value={examForm.exam_time} onChange={(e) => setExamForm({ ...examForm, exam_time: e.target.value })} />
                      <input className="input" placeholder="Department" value={examForm.department} onChange={(e) => setExamForm({ ...examForm, department: e.target.value })} />
                      <button type="submit" className="btn btn-primary"><Plus size={14} /> {examForm.id ? "Update Exam" : "Save Exam"}</button>
                    </div>
                  </form>

                  <div className="glass-panel" style={{ padding: 16, overflowX: "auto" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Subject Name</th>
                          <th>Date & Session</th>
                          <th>Time</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.examinations.map((ex) => (
                          <tr key={ex.id}>
                            <td><strong>{ex.subject_code}</strong></td>
                            <td>{ex.subject_name}</td>
                            <td>{ex.exam_date} • <span className="badge badge-blue">{ex.session}</span></td>
                            <td>{ex.exam_time}</td>
                            <td><span className={`badge ${ex.is_published ? "badge-green" : "badge-amber"}`}>{ex.is_published ? "Published" : "Draft"}</span></td>
                            <td>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button type="button" className="btn btn-sm" onClick={() => setExamForm(ex)}><Edit3 size={13} /> Edit</button>
                                <button type="button" className="btn btn-sm btn-danger" onClick={async () => { await api.deleteExamination(ex.id); loadAll(); }}><Trash2 size={13} /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 6. MANAGE HALL ALLOCATION */}
              {tab === "halls" && overview && (
                <div style={{ display: "grid", gap: 16 }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Manage Hall Allocations</h2>
                  <form onSubmit={handleSaveAllotment} className="glass-panel" style={{ padding: 16 }}>
                    <strong style={{ display: "block", marginBottom: 10 }}>
                      {allotForm.id ? `Edit Hall Allocation (${allotForm.register_number})` : "Assign / Update Student Hall & Seat"}
                    </strong>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 8 }}>
                      <input className="input" placeholder="Register No" value={allotForm.register_number} onChange={(e) => setAllotForm({ ...allotForm, register_number: e.target.value })} required />
                      <input className="input" placeholder="Subject Code" value={allotForm.subject_code} onChange={(e) => setAllotForm({ ...allotForm, subject_code: e.target.value })} />
                      <input className="input" placeholder="Subject Name" value={allotForm.subject_name} onChange={(e) => setAllotForm({ ...allotForm, subject_name: e.target.value })} />
                      <input className="input" placeholder="Exam Date" value={allotForm.exam_date} onChange={(e) => setAllotForm({ ...allotForm, exam_date: e.target.value })} />
                      <select className="select" value={allotForm.session} onChange={(e) => setAllotForm({ ...allotForm, session: e.target.value })}>
                        <option value="FN">FN</option>
                        <option value="AN">AN</option>
                      </select>
                      <input className="input" placeholder="Tower" value={allotForm.tower} onChange={(e) => setAllotForm({ ...allotForm, tower: e.target.value })} />
                      <input className="input" placeholder="Block" value={allotForm.block} onChange={(e) => setAllotForm({ ...allotForm, block: e.target.value })} />
                      <select className="select" value={allotForm.hall_number} onChange={(e) => {
                        const h = overview.halls.find((x) => x.hall_number === e.target.value);
                        setAllotForm({ ...allotForm, hall_number: e.target.value, floor_index: h ? h.floor_index : allotForm.floor_index });
                      }}>
                        {overview.halls.map((h) => (
                          <option key={h.hall_number} value={h.hall_number}>{h.hall_number} ({h.floor_label})</option>
                        ))}
                      </select>
                      <input className="input" placeholder="Seat (e.g. C4)" value={allotForm.seat_number} onChange={(e) => setAllotForm({ ...allotForm, seat_number: e.target.value })} />
                      <button type="submit" className="btn btn-primary"><Plus size={14} /> {allotForm.id ? "Update Allocation" : "Save Allocation"}</button>
                    </div>
                  </form>

                  <div className="glass-panel" style={{ padding: 16, overflowX: "auto" }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Reg No</th>
                          <th>Student</th>
                          <th>Subject / Date</th>
                          <th>Tower / Block / Floor</th>
                          <th>Hall & Seat</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.allotments.map((a) => (
                          <tr key={a.id}>
                            <td><strong>{a.register_number}</strong></td>
                            <td>{a.student_name}</td>
                            <td>
                              <div>{a.subject_code} — {a.subject_name}</div>
                              <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>{a.exam_date} • {a.session}</div>
                            </td>
                            <td>{a.tower} • {a.block} • {a.floor_label}</td>
                            <td><strong>{a.hall_number}</strong> • <span className="badge badge-blue">{a.seat_number}</span></td>
                            <td>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button type="button" className="btn btn-sm" onClick={() => setAllotForm({ ...a, send_email: false })}><Edit3 size={13} /></button>
                                <button type="button" className="btn btn-sm" onClick={() => onPreviewHall3D(a.hall_number)}><Eye size={13} /> 3D</button>
                                <button type="button" className="btn btn-sm btn-danger" onClick={async () => { await api.deleteAllotment(a.id); loadAll(); }}><Trash2 size={13} /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 7. EMAIL NOTIFICATION CENTER (ONE-CLICK SEND TO ALL STUDENTS) */}
              {tab === "emails" && overview && (
                <div style={{ display: "grid", gap: 16 }}>
                  <div>
                    <div style={{ fontSize: "0.72rem", color: "#38bdf8", fontWeight: 700, letterSpacing: "0.08em" }}>
                      EMAIL NOTIFICATION CENTER
                    </div>
                    <h2 style={{ fontSize: "1.3rem", fontWeight: 800 }}>
                      One-Click Student Email Broadcast & Delivery Status
                    </h2>
                    <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                      Emails are dispatched securely from the Flask backend SMTP service (credentials never exposed to frontend).
                    </div>
                  </div>

                  {/* Summary Metrics */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 10 }}>
                    <div className="glass-panel" style={{ padding: 12 }}>
                      <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>TOTAL REGISTERED STUDENTS</div>
                      <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{overview.stats.total_students}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 12 }}>
                      <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>TOTAL VALID EMAIL ADDRESSES</div>
                      <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#38bdf8" }}>{overview.stats.valid_emails}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 12 }}>
                      <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>SUCCESSFUL EMAILS</div>
                      <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#4ade80" }}>{overview.stats.emails_sent}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 12 }}>
                      <div style={{ fontSize: "0.68rem", color: "#94a3b8" }}>FAILED / PENDING</div>
                      <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#fcd34d" }}>
                        {overview.stats.emails_failed} / {overview.stats.emails_pending}
                      </div>
                    </div>
                  </div>

                  {!overview.stats.smtp_configured && (
                    <div className="glass-panel" style={{ padding: 14, borderColor: "rgba(56, 189, 248, 0.45)", fontSize: "0.82rem", color: "#bae6fd" }}>
                      <strong>Backend SMTP Credentials Needed for Live Delivery:</strong> Configure{" "}
                      <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USERNAME</code>, <code>SMTP_PASSWORD</code>,{" "}
                      <code>SMTP_USE_TLS</code>, and <code>MAIL_FROM</code> inside <code>backend/.env</code> and restart Flask.
                    </div>
                  )}

                  {/* Pre-Send Review & Warnings List (Invalid/Typo Emails, Extra Spaces, Mismatched Links, Duplicate Names) */}
                  {overview.students.length === 0 ? (
                    <div className="glass-panel" style={{ padding: 18, color: "#fcd34d", fontSize: "0.86rem" }}>
                      <AlertTriangle size={16} style={{ verticalAlign: "middle", marginRight: 8 }} />
                      Student database is empty. Import your student list under <strong>Manage Students</strong> before sending emails (no mock/demo fallback is used).
                    </div>
                  ) : (
                    overview.email_audit?.warnings?.length > 0 && (
                      <div className="glass-panel" style={{ padding: 16, borderColor: "rgba(245, 158, 11, 0.55)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                          <strong style={{ color: "#fcd34d", fontSize: "0.92rem" }}>
                            <AlertTriangle size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                            Pre-Send Review Required ({overview.email_audit.warnings.length} flagged record(s))
                          </strong>
                          <span style={{ fontSize: "0.74rem", color: "#94a3b8" }}>
                            Fix typo emails, extra spaces, mismatched links, or duplicate names below before sending.
                          </span>
                        </div>
                        <div style={{ overflowX: "auto", maxHeight: 240 }}>
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>Reg No / Name</th>
                                <th>Email</th>
                                <th>Detected Warning(s)</th>
                                <th>Quick Fix</th>
                              </tr>
                            </thead>
                            <tbody>
                              {overview.email_audit.warnings.map((w) => (
                                <tr key={w.student_id}>
                                  <td>
                                    <strong>{w.register_number}</strong> • {w.full_name}
                                  </td>
                                  <td><code>{w.email || "—"}</code></td>
                                  <td>
                                    {w.issues.map((iss, idx) => (
                                      <div key={idx} style={{ fontSize: "0.74rem", color: "#fcd34d" }}>
                                        • {iss.message}
                                      </div>
                                    ))}
                                  </td>
                                  <td>
                                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                      {w.suggested_email && (
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-primary"
                                          disabled={savingQuickFixId === w.student_id}
                                          onClick={() =>
                                            handleQuickFixStudent(w.student_id, {
                                              email: w.suggested_email,
                                              full_name: w.full_name.replace(/\s+/g, " ").trim(),
                                            })
                                          }
                                        >
                                          {savingQuickFixId === w.student_id && <Loader2 size={12} className="spin-icon" />}
                                          {savingQuickFixId === w.student_id ? "Saving..." : `Fix → ${w.suggested_email}`}
                                        </button>
                                      )}
                                      {w.issues.some((i) => i.type === "extra_spaces") && !w.suggested_email && (
                                        <button
                                          type="button"
                                          className="btn btn-sm"
                                          disabled={savingQuickFixId === w.student_id}
                                          onClick={() =>
                                            handleQuickFixStudent(w.student_id, {
                                              full_name: w.full_name.replace(/\s+/g, " ").trim(),
                                              email: (w.email || "").trim(),
                                            })
                                          }
                                        >
                                          {savingQuickFixId === w.student_id && <Loader2 size={12} className="spin-icon" />}
                                          {savingQuickFixId === w.student_id ? "Trimming..." : "Trim Spaces"}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className="btn btn-sm"
                                        onClick={() => {
                                          const stu = overview.students.find((x) => x.id === w.student_id);
                                          if (stu) {
                                            setEditingStudent({ ...stu, password: "" });
                                            setTab("students");
                                          }
                                        }}
                                      >
                                        <Edit3 size={12} /> Edit
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )
                  )}

                  {/* Individual Student Email Sending */}
                  {overview.students.length > 0 && (() => {
                    const q = studentEmailSearch.trim().toLowerCase();
                    const filtered = q
                      ? overview.students.filter(
                          (s) =>
                            (s.register_number || "").toLowerCase().includes(q) ||
                            (s.full_name || "").toLowerCase().includes(q) ||
                            (s.email || "").toLowerCase().includes(q)
                        )
                      : overview.students;
                    const chosen =
                      filtered.find((s) => String(s.id) === String(selectedSingleStudentId)) ||
                      filtered[0] ||
                      null;
                    const chosenWarning = chosen
                      ? overview.email_audit?.warnings?.find((w) => w.student_id === chosen.id)
                      : null;

                    return (
                      <div className="glass-panel" style={{ padding: 16, display: "grid", gap: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                          <strong style={{ fontSize: "0.95rem" }}>Send Email to Individual Student</strong>
                          <span style={{ fontSize: "0.74rem", color: "#94a3b8" }}>
                            Uses the subject and message template below for one student only.
                          </span>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8 }}>
                          <input
                            className="input"
                            placeholder="Search by Register No, Name, or Email..."
                            value={studentEmailSearch}
                            onChange={(e) => setStudentEmailSearch(e.target.value)}
                          />
                          <select
                            className="select"
                            value={chosen ? String(chosen.id) : ""}
                            onChange={(e) => {
                              setSelectedSingleStudentId(e.target.value);
                              setConfirmSingleFlagged(null);
                            }}
                          >
                            {filtered.length === 0 ? (
                              <option value="">No matching students</option>
                            ) : (
                              filtered.map((s) => {
                                const w = overview.email_audit?.warnings?.find((x) => x.student_id === s.id);
                                return (
                                  <option key={s.id} value={String(s.id)}>
                                    {s.register_number} — {s.full_name} ({s.email || "No Email"})
                                    {!s.has_valid_email ? " [Invalid Email]" : w ? " [Flagged]" : ""}
                                  </option>
                                );
                              })
                            )}
                          </select>
                        </div>

                        {chosen && (
                          <div
                            style={{
                              padding: 12,
                              borderRadius: 10,
                              background: "rgba(4,9,20,0.55)",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 10,
                            }}
                          >
                            <div style={{ display: "grid", gap: 4 }}>
                              <div style={{ fontSize: "0.84rem" }}>
                                <strong>{chosen.register_number}</strong> • {chosen.full_name} —{" "}
                                <code>{chosen.email || "Missing Email"}</code>
                              </div>
                              {!chosen.has_valid_email && (
                                <div style={{ fontSize: "0.75rem", color: "#fca5a5" }}>
                                  <AlertTriangle size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
                                  Invalid or typo email address — fix before sending.
                                  {chosenWarning?.suggested_email && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-primary"
                                      style={{ marginLeft: 8 }}
                                      disabled={savingQuickFixId === chosen.id}
                                      onClick={() =>
                                        handleQuickFixStudent(chosen.id, {
                                          email: chosenWarning.suggested_email,
                                          full_name: chosen.full_name.replace(/\s+/g, " ").trim(),
                                        })
                                      }
                                    >
                                      {savingQuickFixId === chosen.id && <Loader2 size={12} className="spin-icon" />}
                                      {savingQuickFixId === chosen.id
                                        ? "Fixing..."
                                        : `Fix → ${chosenWarning.suggested_email}`}
                                    </button>
                                  )}
                                </div>
                              )}
                              {chosenWarning &&
                                chosenWarning.issues
                                  .filter((i) => ["mismatched_link", "duplicate_name", "duplicate_email"].includes(i.type))
                                  .map((iss, idx) => (
                                    <div key={idx} style={{ fontSize: "0.74rem", color: "#fcd34d" }}>
                                      <AlertTriangle size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                                      {iss.message}
                                    </div>
                                  ))}
                            </div>

                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={
                                !chosen ||
                                !chosen.has_valid_email ||
                                sendingSingleStudentId === chosen.id ||
                                sendingBulkEmail ||
                                retryingAllEmails
                              }
                              onClick={() => handleSendSingleStudentEmail(chosen, false)}
                            >
                              {sendingSingleStudentId === chosen.id ? (
                                <Loader2 size={14} className="spin-icon" />
                              ) : (
                                <Send size={14} />
                              )}
                              {sendingSingleStudentId === chosen.id ? "Sending..." : "Send to Selected Student"}
                            </button>
                          </div>
                        )}

                        {confirmSingleFlagged && (
                          <div
                            style={{
                              padding: 12,
                              borderRadius: 10,
                              background: "rgba(245, 158, 11, 0.14)",
                              border: "1px solid rgba(245, 158, 11, 0.55)",
                              display: "grid",
                              gap: 8,
                            }}
                          >
                            <div style={{ fontSize: "0.82rem", color: "#fcd34d", fontWeight: 700 }}>
                              Confirm sending to flagged student {confirmSingleFlagged.student.register_number} (
                              {confirmSingleFlagged.student.full_name})?
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "#fde68a" }}>
                              {confirmSingleFlagged.warnings.join(" • ")}
                            </div>
                            <div style={{ display: "flex", gap: 8 }}>
                              <button type="button" className="btn btn-sm" onClick={() => setConfirmSingleFlagged(null)}>
                                Cancel
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                disabled={sendingSingleStudentId === confirmSingleFlagged.student.id}
                                onClick={() => handleSendSingleStudentEmail(confirmSingleFlagged.student, true)}
                              >
                                {sendingSingleStudentId === confirmSingleFlagged.student.id && (
                                  <Loader2 size={12} className="spin-icon" />
                                )}
                                Confirm & Send Anyway
                              </button>
                            </div>
                          </div>
                        )}

                        {singleSendResult && (
                          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: "0.78rem" }}>
                            <span
                              className={`badge ${
                                singleSendResult.status === "sent"
                                  ? "badge-green"
                                  : singleSendResult.status === "failed"
                                  ? "badge-amber"
                                  : "badge-blue"
                              }`}
                            >
                              {singleSendResult.register_number}: {singleSendResult.status}
                            </span>
                            <span style={{ color: "#94a3b8" }}>
                              {singleSendResult.email} {singleSendResult.reason ? `— ${singleSendResult.reason}` : ""}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Email Composer & Student Selection */}
                  <div className="glass-panel" style={{ padding: 16, display: "grid", gap: 12 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Email Subject</label>
                      <input
                        className="input"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        required
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Email Message (Student name, Tower, Hall No, Seat Number & portal link are included automatically)</label>
                      <textarea
                        className="input"
                        rows={6}
                        value={emailBody}
                        onChange={(e) => setEmailBody(e.target.value)}
                        style={{ resize: "vertical", fontFamily: "inherit" }}
                      />
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.82rem", color: "#cbd5e1", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={validEmailsOnly}
                          disabled={sendingBulkEmail || retryingAllEmails}
                          onChange={(e) => setValidEmailsOnly(e.target.checked)}
                        />
                        Valid emails only (skip empty, malformed, or typo domains like <code>@gmai.com</code>)
                      </label>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.82rem", color: "#cbd5e1", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={skipFlaggedRecords}
                          disabled={sendingBulkEmail || retryingAllEmails}
                          onChange={(e) => setSkipFlaggedRecords(e.target.checked)}
                        />
                        Skip flagged records (duplicate names/emails or admin-matched links)
                      </label>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.84rem", fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={selectAllStudents}
                          disabled={sendingBulkEmail || retryingAllEmails}
                          onChange={(e) => setSelectAllStudents(e.target.checked)}
                        />
                        Select All Registered Students ({overview.students.length})
                      </label>

                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                          overview.students.length === 0 ||
                          sendingBulkEmail ||
                          retryingAllEmails ||
                          (!selectAllStudents && selectedStudentIds.length === 0)
                        }
                        onClick={() => {
                          setWarningsReviewed(false);
                          setConfirmSendOpen(true);
                        }}
                      >
                        {sendingBulkEmail ? <Loader2 size={15} className="spin-icon" /> : <Send size={15} />}
                        {sendingBulkEmail
                          ? bulkProgress?.label || "Sending Emails..."
                          : "SEND EMAIL TO ALL STUDENTS"}
                      </button>
                    </div>

                    {!selectAllStudents && (
                      <div style={{ maxHeight: 160, overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 6, padding: 10, borderRadius: 10, background: "rgba(4,9,20,0.55)" }}>
                        {overview.students.map((s) => {
                          const checked = selectedStudentIds.includes(s.id);
                          return (
                            <label key={s.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.76rem", cursor: "pointer" }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setSelectedStudentIds((prev) =>
                                    e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)
                                  )
                                }
                              />
                              <span>
                                <strong>{s.register_number}</strong> ({s.email || "No Email"})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Confirmation Prompt to Prevent Accidental Duplicate Sending */}
                    {confirmSendOpen && (
                      <div
                        style={{
                          padding: 14,
                          borderRadius: 12,
                          background: "rgba(37, 99, 235, 0.18)",
                          border: "1px solid rgba(56, 189, 248, 0.55)",
                          display: "grid",
                          gap: 10,
                        }}
                      >
                        <div style={{ fontSize: "0.84rem" }}>
                          Confirm sending <strong>"{emailSubject}"</strong> to{" "}
                          <strong>
                            {selectAllStudents ? overview.students.length : selectedStudentIds.length}
                          </strong>{" "}
                          student(s)?
                        </div>
                        {overview.email_audit?.warnings?.length > 0 && (!validEmailsOnly || !skipFlaggedRecords) && (
                          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.78rem", color: "#fcd34d" }}>
                            <input
                              type="checkbox"
                              checked={warningsReviewed}
                              onChange={(e) => setWarningsReviewed(e.target.checked)}
                            />
                            I explicitly confirm including {overview.email_audit.warnings.length} flagged/invalid record(s) (invalid emails will fail).
                          </label>
                        )}
                        {validEmailsOnly && skipFlaggedRecords && overview.email_audit?.warnings?.length > 0 && (
                          <div style={{ fontSize: "0.78rem", color: "#7dd3fc" }}>
                            Auto-filter active: invalid emails and flagged duplicate/admin-matched records will be skipped cleanly.
                          </div>
                        )}
                        <div style={{ display: "flex", gap: 8 }}>
                          <button type="button" className="btn btn-sm" disabled={sendingBulkEmail} onClick={() => setConfirmSendOpen(false)}>
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={
                              sendingBulkEmail ||
                              (overview.email_audit?.warnings?.length > 0 &&
                                (!validEmailsOnly || !skipFlaggedRecords) &&
                                !warningsReviewed)
                            }
                            onClick={handleConfirmSendBulkEmail}
                          >
                            Confirm & Send Now
                          </button>
                        </div>
                      </div>
                    )}

                    {(sendingBulkEmail || retryingAllEmails) && (
                      <div
                        className="badge badge-blue"
                        style={{ padding: "10px 14px", borderRadius: 10, display: "flex", alignItems: "center", gap: 10 }}
                      >
                        <Loader2 size={15} className="spin-icon" />
                        <span>
                          {bulkProgress?.label || "Processing personalized emails..."}
                          {bulkProgress?.total ? ` (${bulkProgress.current}/${bulkProgress.total})` : ""}
                        </span>
                      </div>
                    )}

                    {bulkResult && (
                      <div style={{ display: "grid", gap: 10 }}>
                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                          <span className="badge badge-green">Sent: {bulkResult.sent || 0}</span>
                          <span className="badge badge-blue">Skipped (Invalid Email): {bulkResult.skipped_invalid_email || 0}</span>
                          <span className="badge badge-blue">Skipped (Flagged): {bulkResult.skipped_flagged || 0}</span>
                          <span className="badge badge-amber">Failed: {bulkResult.failed || 0}</span>
                          <span className="badge badge-blue">Pending SMTP: {bulkResult.pending || 0}</span>
                        </div>
                        {Array.isArray(bulkResult.results) && bulkResult.results.length > 0 && (
                          <div style={{ maxHeight: 190, overflowY: "auto", borderRadius: 10, background: "rgba(4,9,20,0.55)", padding: 8 }}>
                            <table className="data-table">
                              <thead>
                                <tr>
                                  <th>Student</th>
                                  <th>Email</th>
                                  <th>Dispatch Status</th>
                                  <th>Details</th>
                                </tr>
                              </thead>
                              <tbody>
                                {bulkResult.results.map((item, idx) => (
                                  <tr key={`${item.student_id}-${idx}`}>
                                    <td><strong>{item.register_number}</strong> • {item.student_name}</td>
                                    <td>{item.email || "—"}</td>
                                    <td>
                                      <span
                                        className={`badge ${
                                          item.status === "sent"
                                            ? "badge-green"
                                            : item.status === "failed"
                                            ? "badge-amber"
                                            : "badge-blue"
                                        }`}
                                      >
                                        {item.status}
                                      </span>
                                    </td>
                                    <td style={{ fontSize: "0.72rem", color: "#94a3b8" }}>{item.reason || "Delivered"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Notification History */}
                  <div className="glass-panel" style={{ padding: 16, overflowX: "auto" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                      <strong>Notification History</strong>
                      {(overview.stats.emails_failed > 0 || overview.stats.emails_pending > 0) && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={retryingAllEmails || sendingBulkEmail}
                          onClick={handleRetryAllEmails}
                        >
                          {retryingAllEmails ? <Loader2 size={12} className="spin-icon" /> : <RefreshCw size={12} />}
                          {retryingAllEmails
                            ? bulkProgress?.label || "Retrying Queued Emails..."
                            : `Retry All Failed / Pending (${overview.stats.emails_failed + overview.stats.emails_pending})`}
                        </button>
                      )}
                    </div>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Recipient Email</th>
                          <th>Subject</th>
                          <th>Status</th>
                          <th>Details</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.email_logs.length === 0 ? (
                          <tr><td colSpan={6} style={{ color: "#94a3b8" }}>No email notifications dispatched yet.</td></tr>
                        ) : (
                          overview.email_logs.map((log) => (
                            <tr key={log.id}>
                              <td><strong>{log.register_number}</strong> • {log.student_name}</td>
                              <td>{log.recipient_email}</td>
                              <td>{log.subject}</td>
                              <td>
                                <span className={`badge ${log.status === "sent" ? "badge-green" : log.status === "failed" ? "badge-amber" : "badge-blue"}`}>
                                  {log.status}
                                </span>
                              </td>
                              <td style={{ fontSize: "0.72rem", color: "#94a3b8" }}>{log.error_message || log.sent_at || "Queued"}</td>
                              <td>
                                {log.status !== "sent" && (
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    disabled={retryingLogId === log.id || retryingAllEmails}
                                    onClick={() => handleRetrySingleLog(log)}
                                  >
                                    {retryingLogId === log.id ? <Loader2 size={12} className="spin-icon" /> : <RefreshCw size={12} />}
                                    {retryingLogId === log.id ? "Retrying..." : "Retry"}
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 8. REPORTS */}
              {tab === "reports" && overview && (
                <div style={{ display: "grid", gap: 16 }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Examination & Delivery Reports</h2>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
                    <div className="glass-panel" style={{ padding: 14 }}>
                      <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>PUBLISHED EXAMS / PDFs</div>
                      <div style={{ fontSize: "1.5rem", fontWeight: 800 }}>
                        {overview.stats.published_examinations} / {overview.stats.published_pdfs || 0}
                      </div>
                    </div>
                    <div className="glass-panel" style={{ padding: 14 }}>
                      <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>EMAILS SENT</div>
                      <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#4ade80" }}>{overview.stats.emails_sent}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 14 }}>
                      <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>EMAILS PENDING</div>
                      <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#38bdf8" }}>{overview.stats.emails_pending}</div>
                    </div>
                    <div className="glass-panel" style={{ padding: 14 }}>
                      <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>EMAILS FAILED</div>
                      <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#fcd34d" }}>{overview.stats.emails_failed}</div>
                    </div>
                  </div>

                  {/* Published Examination PDFs Management */}
                  <div className="glass-panel" style={{ padding: 16, overflowX: "auto" }}>
                    <strong style={{ display: "block", marginBottom: 10 }}>Uploaded Examination PDFs (Publish Control)</strong>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Title</th>
                          <th>Type</th>
                          <th>Filename</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(overview.documents || []).length === 0 ? (
                          <tr><td colSpan={5} style={{ color: "#94a3b8" }}>No PDFs uploaded yet.</td></tr>
                        ) : (
                          overview.documents.map((doc) => (
                            <tr key={doc.id}>
                              <td><strong>{doc.title}</strong></td>
                              <td>{doc.doc_type}</td>
                              <td>{doc.original_filename}</td>
                              <td>
                                <span className={`badge ${doc.is_published ? "badge-green" : "badge-amber"}`}>
                                  {doc.is_published ? "Published to Students" : "Draft Only"}
                                </span>
                              </td>
                              <td>
                                <div style={{ display: "flex", gap: 6 }}>
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={async () => {
                                      await api.togglePdfPublish(doc.id, !doc.is_published);
                                      loadAll();
                                    }}
                                  >
                                    {doc.is_published ? "Unpublish" : "Publish"}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger"
                                    onClick={async () => {
                                      await api.deleteAdminPdf(doc.id);
                                      loadAll();
                                    }}
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 9. SETTINGS (CONFIGURABLE 3D HALLS + WHATSAPP WEBHOOK PRESERVED) */}
              {tab === "settings" && overview && (
                <div style={{ display: "grid", gap: 16 }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800 }}>Campus 3D Halls & Webhook Settings</h2>
                  <form onSubmit={handleSaveHall} className="glass-panel" style={{ padding: 16 }}>
                    <strong style={{ display: "block", marginBottom: 10 }}>Configure 3D Examination Hall</strong>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
                      <input className="input" placeholder="Hall Code (e.g. 2F-H2)" value={hallForm.hall_number} onChange={(e) => setHallForm({ ...hallForm, hall_number: e.target.value })} required />
                      <select className="select" value={hallForm.floor_index} onChange={(e) => setHallForm({ ...hallForm, floor_index: Number(e.target.value) })}>
                        {FLOORS.map((f) => <option key={f.index} value={f.index}>{f.label}</option>)}
                      </select>
                      <input className="input" placeholder="Wing" value={hallForm.wing} onChange={(e) => setHallForm({ ...hallForm, wing: e.target.value })} />
                      <input className="input" type="number" min={2} max={10} value={hallForm.rows} onChange={(e) => setHallForm({ ...hallForm, rows: Number(e.target.value) })} />
                      <input className="input" type="number" min={2} max={10} value={hallForm.cols} onChange={(e) => setHallForm({ ...hallForm, cols: Number(e.target.value) })} />
                      <button type="submit" className="btn btn-primary"><Plus size={14} /> Save Hall</button>
                    </div>
                  </form>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await api.updateWhatsAppConfig(waForm);
                      setBanner("WhatsApp webhook settings saved.");
                      loadAll();
                    }}
                    className="glass-panel"
                    style={{ padding: 16 }}
                  >
                    <strong style={{ display: "block", marginBottom: 10 }}>WhatsApp Webhook Configuration ({waLogs.length} logs)</strong>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginBottom: 10 }}>
                      <input className="input" placeholder="Verify Token" value={waForm.verify_token} onChange={(e) => setWaForm({ ...waForm, verify_token: e.target.value })} />
                      <input className="input" placeholder="Phone Number ID" value={waForm.phone_number_id} onChange={(e) => setWaForm({ ...waForm, phone_number_id: e.target.value })} />
                    </div>
                    <button type="submit" className="btn btn-primary">Save Webhook Settings</button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
