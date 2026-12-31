import React, { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { api } from "../api/client";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export default function StudentPdfViewer({ documents = [] }) {
  const personalDoc = {
    id: "personal",
    doc_type: "personal",
    title: "My Personal Examination Timetable & Hall Allotment PDF",
    original_filename: "My_Exam_Timetable_Hall.pdf",
  };
  const allDocs = [personalDoc, ...documents];

  const [selectedDoc, setSelectedDoc] = useState(personalDoc);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!selectedDoc) {
      setSelectedDoc(personalDoc);
    }
  }, [documents, selectedDoc]);

  useEffect(() => {
    if (!selectedDoc) return;
    let cancelled = false;
    setLoadingPdf(true);
    setPdfError("");
    setPageNum(1);

    const url =
      selectedDoc.id === "personal"
        ? api.getPersonalPdfUrl(false)
        : api.getStudentPdfUrl(selectedDoc.id, false);
    fetch(url, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Unable to load published PDF.");
        return res.arrayBuffer();
      })
      .then((buf) => pdfjsLib.getDocument({ data: buf }).promise)
      .then((loaded) => {
        if (cancelled) return;
        setPdfDoc(loaded);
        setNumPages(loaded.numPages);
      })
      .catch((err) => {
        if (!cancelled) setPdfError(err.message || "Failed to render PDF.");
      })
      .finally(() => {
        if (!cancelled) setLoadingPdf(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDoc]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let renderTask = null;

    pdfDoc.getPage(pageNum).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      renderTask = page.render({ canvasContext: ctx, viewport });
    });

    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [pdfDoc, pageNum, scale]);

  const downloadUrl =
    selectedDoc?.id === "personal"
      ? api.getPersonalPdfUrl(true)
      : selectedDoc
      ? api.getStudentPdfUrl(selectedDoc.id, true)
      : "";

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* List of Personal & Active Shared Timetable PDFs (Read-Only) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 10 }}>
        {allDocs.map((doc) => {
          const active = selectedDoc?.id === doc.id;
          const itemDownloadUrl =
            doc.id === "personal" ? api.getPersonalPdfUrl(true) : api.getStudentPdfUrl(doc.id, true);
          return (
            <div
              key={doc.id}
              className="glass-panel"
              style={{
                padding: 14,
                borderColor: active ? "rgba(56, 189, 248, 0.75)" : undefined,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span className={`badge ${doc.doc_type === "personal" ? "badge-green" : "badge-blue"}`}>
                  <FileText size={11} />{" "}
                  {doc.doc_type === "personal"
                    ? "PERSONAL PDF"
                    : doc.doc_type === "timetable"
                    ? "ACTIVE TIMETABLE PDF"
                    : "HALL PDF"}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: "0.86rem" }}>{doc.title}</div>
              <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>{doc.original_filename}</div>
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${active ? "btn-primary" : ""}`}
                  onClick={() => setSelectedDoc(doc)}
                >
                  <Eye size={13} /> View PDF
                </button>
                <a
                  href={itemDownloadUrl}
                  download={doc.original_filename}
                  className="btn btn-sm"
                  style={{ textDecoration: "none" }}
                >
                  <Download size={13} /> Download
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive PDF Canvas Toolbar + Responsive Viewport */}
      {selectedDoc && (
        <div className="glass-panel" style={{ padding: 14 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
              paddingBottom: 12,
              borderBottom: "1px solid rgba(148,163,184,0.16)",
              marginBottom: 12,
            }}
          >
            <div style={{ fontSize: "0.85rem", fontWeight: 700 }}>{selectedDoc.title}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                disabled={pageNum <= 1}
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <span style={{ fontSize: "0.76rem", color: "#cbd5e1", padding: "0 6px" }}>
                Page {pageNum} of {numPages || 1}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
                disabled={pageNum >= numPages}
              >
                Next <ChevronRight size={14} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
                title="Zoom Out"
              >
                <ZoomOut size={14} />
              </button>
              <span style={{ fontSize: "0.74rem", color: "#7dd3fc" }}>{Math.round(scale * 100)}%</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.15).toFixed(2))))}
                title="Zoom In"
              >
                <ZoomIn size={14} />
              </button>
              <a
                href={downloadUrl}
                download={selectedDoc.original_filename}
                className="btn btn-sm btn-primary"
                style={{ textDecoration: "none" }}
              >
                <Download size={13} /> Download
              </a>
            </div>
          </div>

          <div
            style={{
              overflow: "auto",
              maxHeight: "58vh",
              background: "rgba(4, 9, 20, 0.85)",
              borderRadius: 12,
              padding: 14,
              display: "flex",
              justifyContent: "center",
            }}
          >
            {loadingPdf ? (
              <div style={{ padding: 40, color: "#94a3b8" }}>Rendering PDF document...</div>
            ) : pdfError ? (
              <div style={{ padding: 24, color: "#fca5a5" }}>{pdfError}</div>
            ) : (
              <canvas ref={canvasRef} style={{ maxWidth: "100%", height: "auto", borderRadius: 6 }} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
