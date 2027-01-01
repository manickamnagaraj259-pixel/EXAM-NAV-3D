const API_BASE =
  "https://exam-nav-31d-backend.onrender.com/api";

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: isFormData
      ? options.headers
      : {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    ...options,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  // Auth
  me: () => request("/auth/me"),
  login: (email, password, portalRole) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, portal_role: portalRole }),
    }),
  googleLogin: (idToken, portalRole) =>
    request("/auth/google", {
      method: "POST",
      body: JSON.stringify({ id_token: idToken, portal_role: portalRole }),
    }),
  forgotPassword: (email) =>
    request("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (email, resetCode, newPassword) =>
    request("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({
        email,
        reset_code: resetCode,
        new_password: newPassword,
      }),
    }),
  logout: () => request("/auth/logout", { method: "POST" }),

  // Campus 3D structure (no PII)
  getCampusStructure: () => request("/campus/structure"),
  getPublicHallLayout: (hallNumber) =>
    request(`/campus/hall/${encodeURIComponent(hallNumber)}/layout`),

  // Student (read-only own records)
  getStudentDashboard: () => request("/student/dashboard"),
  getStudentPdfs: () => request("/student/pdfs"),
  getStudentPdfUrl: (docId, download = false) =>
    `${API_BASE}/student/pdfs/${docId}/file${download ? "?download=1" : ""}`,
  getPersonalPdfUrl: (download = false) =>
    `${API_BASE}/student/personal-pdf${download ? "?download=1" : ""}`,
  markNotificationRead: (id) =>
    request(`/student/notifications/${id}/read`, { method: "POST" }),
  getStudentHallLayout: (hallNumber) =>
    request(`/student/hall-layout/${encodeURIComponent(hallNumber)}`),

  // Admin
  getAdminOverview: () => request("/admin/overview"),
  createStudent: (payload) =>
    request("/admin/students", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  importStudentsRoster: (rawText, replaceExisting = true) =>
    request("/admin/students/import", {
      method: "POST",
      body: JSON.stringify({ raw_text: rawText, replace_existing: replaceExisting }),
    }),
  importStudentsCsvFile: (file, replaceExisting = true) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("replace_existing", String(replaceExisting));
    return request("/admin/students/import", { method: "POST", body: formData });
  },
  updateStudent: (id, payload) =>
    request(`/admin/students/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteStudent: (id) =>
    request(`/admin/students/${id}`, { method: "DELETE" }),

  // Timetable PDF extraction & schedule CRUD
  extractTimetablePdf: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return request("/admin/timetable/extract", {
      method: "POST",
      body: formData,
    });
  },
  publishTimetable: (records, publish = true, documentId = null) =>
    request("/admin/timetable/publish", {
      method: "POST",
      body: JSON.stringify({ records, publish, document_id: documentId }),
    }),
  upsertExamination: (payload) =>
    request("/admin/examinations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteExamination: (id) =>
    request(`/admin/examinations/${id}`, { method: "DELETE" }),

  // Hall allocation PDF/CSV extraction & publication
  extractAllotmentsPreview: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return request("/admin/allotments/extract", {
      method: "POST",
      body: formData,
    });
  },
  publishAllotments: (
    records,
    { sendEmails = true, createMissingStudents = false, documentId = null } = {}
  ) =>
    request("/admin/allotments/publish", {
      method: "POST",
      body: JSON.stringify({
        records,
        send_emails: sendEmails,
        create_missing_students: createMissingStudents,
        document_id: documentId,
      }),
    }),
  uploadAdminPdf: (file, docType, title, isPublished = true) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("doc_type", docType);
    formData.append("title", title);
    formData.append("is_published", String(isPublished));
    return request("/admin/pdfs", { method: "POST", body: formData });
  },
  togglePdfPublish: (docId, isPublished) =>
    request(`/admin/pdfs/${docId}/publish`, {
      method: "PUT",
      body: JSON.stringify({ is_published: isPublished }),
    }),
  deleteAdminPdf: (docId) =>
    request(`/admin/pdfs/${docId}`, { method: "DELETE" }),
  upsertAllotment: (payload) =>
    request("/admin/allotments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteAllotment: (id) =>
    request(`/admin/allotments/${id}`, { method: "DELETE" }),
  uploadAllotments: (file, notify = false) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("notify", String(notify));
    return request("/admin/allotments/upload", {
      method: "POST",
      body: formData,
    });
  },

  // Email notifications & delivery reports
  getEmailLogs: () => request("/admin/emails"),
  validateStudentEmails: () => request("/admin/emails/validate"),
  sendEmailsBulk: (allotmentIds = null) =>
    request("/admin/emails/send", {
      method: "POST",
      body: JSON.stringify({ allotment_ids: allotmentIds }),
    }),
  sendBulkCustomEmails: (payload) =>
    request("/admin/emails/send-bulk-custom", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  sendSingleStudentEmail: (payload) =>
    request("/admin/emails/send-single", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  retryEmailLog: (logId) =>
    request(`/admin/emails/retry/${logId}`, { method: "POST" }),
  retryAllEmailLogs: (payload = {}) =>
    request("/admin/emails/retry-all", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  sendNotifications: (allotmentIds = null) =>
    request("/admin/notify", {
      method: "POST",
      body: JSON.stringify({ allotment_ids: allotmentIds }),
    }),
  saveHallConfig: (payload) =>
    request("/admin/halls", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteHallConfig: (id) =>
    request(`/admin/halls/${id}`, { method: "DELETE" }),
  previewHallAllocation: (hallNumber) =>
    request(`/admin/halls/${encodeURIComponent(hallNumber)}/preview`),

  // WhatsApp
  getWhatsAppConfig: () => request("/whatsapp/config"),
  updateWhatsAppConfig: (payload) =>
    request("/whatsapp/config", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  testWhatsAppSend: (allotmentId) =>
    request(`/whatsapp/test-send/${allotmentId}`, { method: "POST" }),
};
