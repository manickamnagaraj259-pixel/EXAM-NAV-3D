import zlib
from datetime import datetime


def _pdf_escape(text: str) -> str:
    """Escapes ASCII text for PDF literal strings."""
    ascii_text = (text or "").encode("latin-1", errors="replace").decode("latin-1")
    return (
        ascii_text.replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
    )


def _truncate(text: str, max_len: int) -> str:
    val = " ".join((text or "").split())
    if len(val) <= max_len:
        return val
    return val[: max(0, max_len - 3)] + "..."


class _PdfCanvas:
    """Lightweight pure-Python multi-page A4 PDF builder (no external packages required)."""

    PAGE_W = 595.28
    PAGE_H = 841.89

    def __init__(self):
        self.pages: list[list[str]] = [[]]
        self.y = self.PAGE_H - 42

    def _ops(self) -> list[str]:
        return self.pages[-1]

    def ensure_space(self, needed: float) -> None:
        if self.y - needed < 48:
            self.pages.append([])
            self.y = self.PAGE_H - 48

    def rect(self, x: float, y: float, w: float, h: float, fill_rgb: tuple | None = None, stroke_rgb: tuple | None = None, line_w: float = 0.7) -> None:
        ops = self._ops()
        ops.append("q")
        ops.append(f"{line_w:.2f} w")
        if fill_rgb:
            ops.append(f"{fill_rgb[0]:.3f} {fill_rgb[1]:.3f} {fill_rgb[2]:.3f} rg")
        if stroke_rgb:
            ops.append(f"{stroke_rgb[0]:.3f} {stroke_rgb[1]:.3f} {stroke_rgb[2]:.3f} RG")
        op = "B" if (fill_rgb and stroke_rgb) else ("f" if fill_rgb else "S")
        ops.append(f"{x:.2f} {y:.2f} {w:.2f} {h:.2f} re {op}")
        ops.append("Q")

    def text(self, x: float, y: float, txt: str, size: float = 9.5, bold: bool = False, rgb: tuple = (0.06, 0.09, 0.16)) -> None:
        font = "/F2" if bold else "/F1"
        ops = self._ops()
        ops.append(
            f"BT {font} {size:.2f} Tf {rgb[0]:.3f} {rgb[1]:.3f} {rgb[2]:.3f} rg "
            f"1 0 0 1 {x:.2f} {y:.2f} Tm ({_pdf_escape(txt)}) Tj ET"
        )

    def build_bytes(self) -> bytes:
        # Objects: 1=Catalog, 2=Pages, 3=Font F1(Helvetica), 4=Font F2(Helvetica-Bold), then per-page [Page, Content]
        objects: list[bytes] = []

        # Placeholder indices 1..4 filled after page count known
        page_ids = []
        content_streams = []
        next_id = 5
        for ops in self.pages:
            page_ids.append(next_id)
            content_streams.append((next_id + 1, "\n".join(ops).encode("latin-1", errors="replace")))
            next_id += 2

        kids_str = " ".join(f"{pid} 0 R" for pid in page_ids)
        objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
        objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids_str}] /Count {len(page_ids)} >>\nendobj\n".encode("ascii"))
        objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")
        objects.append(b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n")

        for pid, (cid, raw_stream) in zip(page_ids, content_streams):
            compressed = zlib.compress(raw_stream)
            page_obj = (
                f"{pid} 0 obj\n"
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {self.PAGE_W:.2f} {self.PAGE_H:.2f}] "
                f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {cid} 0 R >>\n"
                "endobj\n"
            ).encode("ascii")
            stream_header = f"{cid} 0 obj\n<< /Length {len(compressed)} /Filter /FlateDecode >>\nstream\n".encode("ascii")
            stream_obj = stream_header + compressed + b"\nendstream\nendobj\n"
            objects.append(page_obj)
            objects.append(stream_obj)

        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = [0]
        for obj in objects:
            offsets.append(len(out))
            out.extend(obj)

        xref_pos = len(out)
        out.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
        out.extend(b"0000000000 65535 f \n")
        for off in offsets[1:]:
            out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
        out.extend(
            (
                f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\n"
                f"startxref\n{xref_pos}\n%%EOF\n"
            ).encode("ascii")
        )
        return bytes(out)


def generate_student_exam_pdf(student, examinations: list, allotments: list) -> bytes:
    """
    Generates an individual PDF containing ONLY the authenticated student's personal
    profile, latest active timetable, and allocated exam hall/seat details.
    """
    canvas = _PdfCanvas()
    left = 36.0
    width = canvas.PAGE_W - 72.0

    # Header Banner (Rathinam Navy + Electric Blue)
    canvas.rect(left, canvas.y - 54, width, 60, fill_rgb=(0.04, 0.09, 0.22), stroke_rgb=(0.22, 0.74, 0.97), line_w=1.2)
    canvas.text(left + 14, canvas.y - 18, "RATHINAM TECHNICAL CAMPUS", size=14, bold=True, rgb=(1, 1, 1))
    canvas.text(
        left + 14,
        canvas.y - 34,
        "PERSONALIZED EXAMINATION TIMETABLE & HALL ALLOTMENT",
        size=9.5,
        bold=True,
        rgb=(0.49, 0.83, 0.99),
    )
    canvas.text(
        left + 14,
        canvas.y - 47,
        f"Generated for Register No: {student.register_number or student.username}   |   Date: {datetime.now().strftime('%d-%b-%Y %I:%M %p')}",
        size=8,
        rgb=(0.78, 0.84, 0.92),
    )
    canvas.y -= 72

    # Candidate Profile Box (strictly this student only)
    canvas.rect(left, canvas.y - 68, width, 68, fill_rgb=(0.95, 0.97, 1.0), stroke_rgb=(0.75, 0.83, 0.93))
    canvas.text(left + 12, canvas.y - 16, "CANDIDATE DETAILS", size=9.5, bold=True, rgb=(0.07, 0.22, 0.45))
    canvas.text(left + 12, canvas.y - 32, f"Name: {_truncate(student.full_name, 34)}", size=9, bold=True)
    canvas.text(left + 290, canvas.y - 32, f"Register No: {_truncate(student.register_number or student.username, 22)}", size=9, bold=True)
    canvas.text(left + 12, canvas.y - 46, f"Department: {_truncate(student.department or 'N/A', 28)} ({_truncate(student.semester or 'Semester VI', 16)})", size=8.5)
    canvas.text(left + 290, canvas.y - 46, f"Mobile: {_truncate(student.phone or 'Not Provided', 18)}", size=8.5)
    canvas.text(left + 12, canvas.y - 60, f"Registered Email: {_truncate(student.email or 'N/A', 52)}", size=8.5)
    canvas.y -= 86

    # Section 1: Hall Allocation Details
    canvas.ensure_space(60)
    canvas.text(left, canvas.y, "ALLOCATED EXAMINATION HALL & SEAT", size=10.5, bold=True, rgb=(0.07, 0.22, 0.45))
    canvas.y -= 8

    if not allotments:
        canvas.rect(left, canvas.y - 26, width, 26, fill_rgb=(0.98, 0.98, 0.99), stroke_rgb=(0.82, 0.86, 0.91))
        canvas.text(left + 10, canvas.y - 16, "No active examination hall allocation has been published for you yet.", size=8.5, rgb=(0.38, 0.44, 0.52))
        canvas.y -= 42
    else:
        cols = [("Date", 62), ("Sess", 32), ("Subject", 150), ("Tower / Block", 112), ("Floor", 85), ("Hall", 44), ("Seat", 38)]
        # Table Header
        canvas.rect(left, canvas.y - 20, width, 20, fill_rgb=(0.11, 0.24, 0.48), stroke_rgb=(0.11, 0.24, 0.48))
        cx = left + 5
        for label, col_w in cols:
            canvas.text(cx, canvas.y - 13, label, size=8, bold=True, rgb=(1, 1, 1))
            cx += col_w
        canvas.y -= 20

        for idx, a in enumerate(allotments):
            canvas.ensure_space(22)
            bg = (0.96, 0.98, 1.0) if idx % 2 == 0 else (1.0, 1.0, 1.0)
            canvas.rect(left, canvas.y - 20, width, 20, fill_rgb=bg, stroke_rgb=(0.82, 0.86, 0.92), line_w=0.5)
            subj = f"{a.subject_code or ''} {a.subject_name or a.exam_title}".strip()
            vals = [
                _truncate(a.exam_date, 12),
                _truncate(a.session or "FN", 4),
                _truncate(subj, 28),
                _truncate(f"{a.tower} ({a.block or 'A'})", 20),
                _truncate(a.floor_label, 14),
                _truncate(a.hall_number, 8),
                _truncate(a.seat_number, 6),
            ]
            cx = left + 5
            for (val, (_, col_w)), col_i in zip(zip(vals, cols), range(len(cols))):
                canvas.text(cx, canvas.y - 13, val, size=8, bold=(col_i >= 5))
                cx += col_w
            canvas.y -= 20
        canvas.y -= 16

    # Section 2: Active Examination Timetable
    canvas.ensure_space(60)
    canvas.text(left, canvas.y, "ACTIVE EXAMINATION TIMETABLE", size=10.5, bold=True, rgb=(0.07, 0.22, 0.45))
    canvas.y -= 8

    if not examinations:
        canvas.rect(left, canvas.y - 26, width, 26, fill_rgb=(0.98, 0.98, 0.99), stroke_rgb=(0.82, 0.86, 0.91))
        canvas.text(left + 10, canvas.y - 16, "No active examination timetable published for your department yet.", size=8.5, rgb=(0.38, 0.44, 0.52))
        canvas.y -= 40
    else:
        t_cols = [("Date", 66), ("Sess", 34), ("Code", 60), ("Subject Name", 190), ("Time", 95), ("Tower", 78)]
        canvas.rect(left, canvas.y - 20, width, 20, fill_rgb=(0.11, 0.24, 0.48), stroke_rgb=(0.11, 0.24, 0.48))
        cx = left + 5
        for label, col_w in t_cols:
            canvas.text(cx, canvas.y - 13, label, size=8, bold=True, rgb=(1, 1, 1))
            cx += col_w
        canvas.y -= 20

        for idx, ex in enumerate(examinations):
            canvas.ensure_space(22)
            bg = (0.96, 0.98, 1.0) if idx % 2 == 0 else (1.0, 1.0, 1.0)
            canvas.rect(left, canvas.y - 20, width, 20, fill_rgb=bg, stroke_rgb=(0.82, 0.86, 0.92), line_w=0.5)
            vals = [
                _truncate(ex.exam_date, 12),
                _truncate(ex.session or "FN", 4),
                _truncate(ex.subject_code or "-", 11),
                _truncate(ex.subject_name or ex.exam_title, 36),
                _truncate(ex.exam_time, 19),
                _truncate(ex.tower or "Main Block", 14),
            ]
            cx = left + 5
            for val, (_, col_w) in zip(vals, t_cols):
                canvas.text(cx, canvas.y - 13, val, size=8)
                cx += col_w
            canvas.y -= 20

    # Footer
    canvas.y -= 18
    canvas.ensure_space(26)
    canvas.text(
        left,
        canvas.y,
        f"Confidential: Prepared exclusively for {student.full_name} ({student.register_number or student.username}). Please arrive 15 minutes before exam start.",
        size=7.5,
        rgb=(0.42, 0.48, 0.56),
    )
    return canvas.build_bytes()
