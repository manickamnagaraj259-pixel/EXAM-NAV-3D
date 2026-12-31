import csv
import io
import re
from pypdf import PdfReader


FLOOR_MAP = {
    "0": (0, "Ground Floor"),
    "gf": (0, "Ground Floor"),
    "ground": (0, "Ground Floor"),
    "ground floor": (0, "Ground Floor"),
    "1": (1, "First Floor"),
    "1f": (1, "First Floor"),
    "first": (1, "First Floor"),
    "first floor": (1, "First Floor"),
    "2": (2, "Second Floor"),
    "2f": (2, "Second Floor"),
    "second": (2, "Second Floor"),
    "second floor": (2, "Second Floor"),
    "3": (3, "Third Floor"),
    "3f": (3, "Third Floor"),
    "third": (3, "Third Floor"),
    "third floor": (3, "Third Floor"),
    "4": (4, "Fourth Floor"),
    "4f": (4, "Fourth Floor"),
    "fourth": (4, "Fourth Floor"),
    "fourth floor": (4, "Fourth Floor"),
    "5": (5, "Fifth Floor"),
    "5f": (5, "Fifth Floor"),
    "fifth": (5, "Fifth Floor"),
    "fifth floor": (5, "Fifth Floor"),
}


def normalize_floor(value: str | int | None) -> tuple[int, str]:
    if value is None:
        return (0, "Ground Floor")
    key = str(value).strip().lower()
    if key in FLOOR_MAP:
        return FLOOR_MAP[key]
    for k, v in FLOOR_MAP.items():
        if k in key:
            return v
    return (0, "Ground Floor")


def normalize_tower(value: str | None) -> str:
    raw = (value or "").strip()
    upper = raw.upper()
    if upper in ("A", "TOWER A", "BLOCK A"):
        return "Tower A"
    if upper in ("B", "TOWER B", "BLOCK B"):
        return "Tower B"
    if upper in ("C", "TOWER C", "BLOCK C"):
        return "Tower C"
    return raw or "Tower A"


def normalize_session(value: str | None, time_str: str | None = "") -> str:
    raw = (value or "").strip().upper()
    if raw in ("FN", "AN"):
        return raw
    if "AN" in raw or "AFTERNOON" in raw:
        return "AN"
    if "FN" in raw or "FORENOON" in raw or "MORNING" in raw:
        return "FN"
    t = (time_str or "").upper()
    if "02:" in t or "03:" in t or "2:" in t or "3:" in t or "14:" in t or "01:" in t:
        return "AN"
    return "FN"


def extract_pdf_text_with_ocr_fallback(file_bytes: bytes) -> tuple[str, dict]:
    """Reads all PDF pages using pypdf and falls back to OCR if available and text is empty."""
    reader = PdfReader(io.BytesIO(file_bytes))
    page_texts = [(page.extract_text() or "").strip() for page in reader.pages]
    combined = "\n".join(t for t in page_texts if t)
    meta = {
        "page_count": len(reader.pages),
        "ocr_used": False,
        "ocr_available": False,
        "warning": None,
    }

    if combined.strip():
        return combined, meta

    try:
        import pytesseract
        from pdf2image import convert_from_bytes

        meta["ocr_available"] = True
        images = convert_from_bytes(file_bytes)
        ocr_pages = [pytesseract.image_to_string(img) for img in images]
        combined = "\n".join(ocr_pages)
        meta["ocr_used"] = True
    except Exception:
        meta["warning"] = (
            "PDF appears to contain scanned images with no selectable text, and OCR binaries "
            "(Tesseract/Poppler) are not installed on this server."
        )

    return combined, meta


def parse_timetable_pdf(file_bytes: bytes) -> tuple[list[dict], dict]:
    """
    Extracts examination timetable rows from both single-line and multi-line table PDFs
    (such as MCA_CIA1_timetable_tower.pdf).
    """
    text, meta = extract_pdf_text_with_ocr_fallback(file_bytes)
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    rows = []

    date_re = re.compile(r"(\d{4}[-/.]\d{2}[-/.]\d{2}|\d{2}[-/.]\d{2}[-/.]\d{4})")
    session_re = re.compile(r"\b(FN|AN)\b", re.IGNORECASE)
    time_re = re.compile(
        r"(\d{1,2}[:.]\d{2}\s*(?:AM|PM)?\s*[-–to]+\s*\d{1,2}[:.]\d{2}\s*(?:AM|PM)?)",
        re.IGNORECASE,
    )
    code_re = re.compile(r"^(\d{2}[A-Z]{2,4}\d{2,4}[A-Z]?|[A-Z]{2,5}\d{2,4}[A-Z]?)$")
    inline_code_re = re.compile(r"\b(\d{2}[A-Z]{2,4}\d{2,4}[A-Z]?|[A-Z]{2,5}\d{2,4}[A-Z]?)\b")

    # Pass 1: Detect vertical/multi-line table layout (Subject Code on its own line)
    i = 0
    while i < len(lines):
        m = code_re.match(lines[i])
        if m and i + 3 < len(lines) and date_re.search(lines[i + 2]):
            subject_code = m.group(1)
            subject_name = lines[i + 1]
            date_line = lines[i + 2]
            time_line = lines[i + 3]
            tower_line = lines[i + 4] if i + 4 < len(lines) else "A / B / C"

            dm = date_re.search(date_line)
            exam_date = dm.group(1).replace("/", "-") if dm else date_line
            sess_m = session_re.search(time_line)
            time_m = time_re.search(time_line)
            exam_time = time_m.group(1) if time_m else time_line
            session = normalize_session(sess_m.group(1) if sess_m else "", exam_time)

            rows.append(
                {
                    "subject_code": subject_code,
                    "subject_name": subject_name,
                    "exam_date": exam_date,
                    "session": session,
                    "exam_time": exam_time,
                    "tower": tower_line,
                    "block": tower_line,
                    "exam_title": f"{subject_code} — {subject_name}",
                    "issues": [],
                    "is_valid": True,
                }
            )
            i += 5
            continue
        i += 1

    if rows:
        return rows, meta

    # Pass 2: Single-line CSV / Pipe / Space-delimited PDF fallback
    for clean in lines:
        low = clean.lower()
        if any(h in low for h in ("subject code", "timetable", "controller of", "rathinam technical")):
            if not date_re.search(clean):
                continue

        parts = (
            [p.strip() for p in clean.split(",")]
            if "," in clean
            else [p.strip() for p in clean.split("|")]
            if "|" in clean
            else re.split(r"\s{2,}|\t+", clean)
        )

        date_m = date_re.search(clean)
        code_m = inline_code_re.search(clean)
        if not date_m and not code_m and len(parts) < 3:
            continue

        subject_code = code_m.group(1) if code_m else (parts[0] if len(parts) > 0 else "")
        exam_date = date_m.group(1).replace("/", "-") if date_m else ""
        sess_m = session_re.search(clean)
        time_m = time_re.search(clean)
        exam_time = time_m.group(1) if time_m else ""
        session = normalize_session(sess_m.group(1) if sess_m else "", exam_time)

        subject_name = ""
        tower = "Tower A"
        block = "Block A"
        for p in parts:
            if not p or p == subject_code or p == exam_time:
                continue
            if exam_date and exam_date in p.replace("/", "-"):
                continue
            if sess_m and p.upper() == sess_m.group(1).upper():
                continue
            if "tower" in p.lower() or "academic" in p.lower():
                tower = p
            elif "block" in p.lower():
                block = p
            elif not subject_name and len(p) >= 3:
                subject_name = p

        issues = []
        if not subject_code:
            issues.append("Missing subject code")
        if not subject_name:
            issues.append("Missing subject name")
        if not exam_date:
            issues.append("Missing exam date")

        rows.append(
            {
                "subject_code": subject_code,
                "subject_name": subject_name,
                "exam_date": exam_date,
                "session": session,
                "exam_time": exam_time or ("09:30 AM - 12:30 PM" if session == "FN" else "02:00 PM - 05:00 PM"),
                "tower": tower,
                "block": block,
                "exam_title": f"{subject_code} — {subject_name}".strip(" —"),
                "issues": issues,
                "is_valid": len(issues) == 0,
            }
        )

    return rows, meta


def parse_csv_allotments(file_bytes: bytes) -> list[dict]:
    text = file_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    rows = []
    for raw in reader:
        norm = {str(k).strip().lower().replace(" ", "_"): (v or "").strip() for k, v in raw.items() if k}
        reg = norm.get("register_number") or norm.get("reg_no") or norm.get("roll_no") or norm.get("regno")
        if not reg:
            continue
        floor_idx, floor_label = normalize_floor(norm.get("floor") or norm.get("floor_label") or norm.get("floor_index"))
        exam_time = norm.get("exam_time") or norm.get("time") or "11:00 AM - 12:30 PM"
        session = normalize_session(norm.get("session"), exam_time)
        rows.append(
            {
                "register_number": reg.upper(),
                "student_name": norm.get("student_name") or norm.get("name") or "",
                "phone": norm.get("phone") or norm.get("mobile") or "",
                "department": norm.get("department") or norm.get("dept") or "MCA",
                "exam_title": norm.get("exam_title") or norm.get("exam") or "",
                "subject_code": norm.get("subject_code") or norm.get("subject") or "",
                "subject_name": norm.get("subject_name") or norm.get("exam_title") or "",
                "exam_date": norm.get("exam_date") or norm.get("date") or "",
                "session": session,
                "exam_time": exam_time,
                "tower": normalize_tower(norm.get("tower")),
                "block": norm.get("block") or "",
                "floor_index": floor_idx,
                "floor_label": floor_label,
                "hall_number": norm.get("hall_number") or norm.get("hall") or norm.get("hallno") or norm.get("room") or "",
                "seat_number": (norm.get("seat_number") or norm.get("seat") or "").upper(),
            }
        )
    return rows


def parse_pdf_allotments(file_bytes: bytes) -> tuple[list[dict], dict]:
    """
    Extracts hall allocation rows from both multi-line table PDFs
    (e.g., SAMPLE_hall_allocation_25CA101.pdf: Register No, Student Name, Subject Code,
    Subject Name, Exam Date, Session, Tower, Block, Floor, Hall, Seat)
    and single-line delimited PDFs.
    """
    full_text, meta = extract_pdf_text_with_ocr_fallback(file_bytes)
    lines = [ln.strip() for ln in full_text.splitlines() if ln.strip()]
    rows = []

    reg_only_re = re.compile(r"^(\d{8,16}|[A-Z]{2,4}\d{4,12})$")

    # Pass 1: Vertical multi-line table (11 fields per student)
    i = 0
    while i < len(lines):
        if reg_only_re.match(lines[i].upper()) and i + 10 < len(lines):
            reg = lines[i].upper()
            student_name = lines[i + 1]
            subject_code = lines[i + 2].upper()
            subject_name = lines[i + 3]
            exam_date = lines[i + 4]
            session = normalize_session(lines[i + 5])
            tower = normalize_tower(lines[i + 6])
            block = lines[i + 7]
            floor_idx, floor_label = normalize_floor(lines[i + 8])
            hall_number = lines[i + 9].upper()
            seat_number = lines[i + 10].upper()

            rows.append(
                {
                    "register_number": reg,
                    "student_name": student_name,
                    "phone": "",
                    "department": "MCA",
                    "exam_title": f"{subject_code} — {subject_name}",
                    "subject_code": subject_code,
                    "subject_name": subject_name,
                    "exam_date": exam_date,
                    "session": session,
                    "exam_time": "11:00 AM - 12:30 PM" if session == "FN" else "03:00 PM - 04:30 PM",
                    "tower": tower,
                    "block": block,
                    "floor_index": floor_idx,
                    "floor_label": floor_label,
                    "hall_number": hall_number,
                    "seat_number": seat_number,
                }
            )
            i += 11
            continue
        i += 1

    if rows:
        return rows, meta

    # Pass 2: Single-line delimited rows fallback
    for line in lines:
        if any(hdr in line.lower() for hdr in ("register_number", "register no", "hall allocation")):
            continue

        if "," in line:
            parts = [p.strip() for p in line.split(",")]
        elif "|" in line:
            parts = [p.strip() for p in line.split("|")]
        else:
            parts = re.split(r"\s{2,}|\t+", line)

        if len(parts) < 4:
            continue

        reg = parts[0].upper()
        if not re.match(r"^[A-Z0-9\-]{4,24}$", reg):
            continue

        student_name = parts[1] if len(parts) > 1 else ""
        tower = normalize_tower(parts[2] if len(parts) > 2 else "Tower A")

        if len(parts) >= 10:
            block = parts[3]
            floor_idx, floor_label = normalize_floor(parts[4])
            hall_number = parts[5].upper()
            seat_number = parts[6].upper()
            exam_date = parts[7]
            session = normalize_session(parts[8], parts[9] if len(parts) > 9 else "")
            exam_time = parts[9] if len(parts) > 9 else ""
            subject_code = parts[10].upper() if len(parts) > 10 else ""
            exam_title = parts[11] if len(parts) > 11 else subject_code
        else:
            block = ""
            floor_idx, floor_label = normalize_floor(parts[3] if len(parts) > 3 else "First Floor")
            hall_number = (parts[4] if len(parts) > 4 else "").upper()
            seat_number = (parts[5] if len(parts) > 5 else "").upper()
            exam_date = parts[6] if len(parts) > 6 else ""
            exam_time = parts[7] if len(parts) > 7 else ""
            exam_title = parts[8] if len(parts) > 8 else ""
            session = normalize_session("", exam_time)
            subject_code = ""

        rows.append(
            {
                "register_number": reg,
                "student_name": student_name,
                "phone": "",
                "department": "MCA",
                "exam_title": exam_title,
                "subject_code": subject_code,
                "subject_name": exam_title,
                "exam_date": exam_date,
                "session": session,
                "exam_time": exam_time or ("11:00 AM - 12:30 PM" if session == "FN" else "03:00 PM - 04:30 PM"),
                "tower": tower,
                "block": block or tower,
                "floor_index": floor_idx,
                "floor_label": floor_label,
                "hall_number": hall_number,
                "seat_number": seat_number,
            }
        )
    return rows, meta


def parse_student_roster_text(raw_text: str) -> list[dict]:
    """
    Parses pasted or CSV student records preserving raw whitespace so the pre-send audit
    can detect extra spaces, invalid/typo emails, and duplicates without losing original values.
    Supports CSV headers or lines with comma/tab/pipe separated fields:
    register_number, full_name, email [, department, semester, tower, hallNo, seatNumber]
    """
    text = (raw_text or "").strip("\ufeff\r\n")
    if not text.strip():
        return []

    lines = [ln for ln in text.splitlines() if ln.strip()]
    first_low = lines[0].lower()
    has_header = any(k in first_low for k in ("register", "reg_no", "name", "email"))

    records = []
    if has_header and ("," in lines[0] or "\t" in lines[0]):
        delim = "\t" if "\t" in lines[0] and "," not in lines[0] else ","
        reader = csv.DictReader(io.StringIO(text), delimiter=delim)
        for row in reader:
            norm = {str(k).strip().lower().replace(" ", "_"): (v or "") for k, v in row.items() if k}
            reg = norm.get("register_number") or norm.get("reg_no") or norm.get("regno") or norm.get("roll_no") or ""
            name = norm.get("full_name") or norm.get("student_name") or norm.get("name") or ""
            email = norm.get("email") or norm.get("college_email") or norm.get("mail") or ""
            if not (reg.strip() or name.strip() or email.strip()):
                continue
            records.append(
                {
                    "register_number": reg,
                    "full_name": name,
                    "email": email,
                    "department": (norm.get("department") or norm.get("dept") or "MCA").strip(),
                    "semester": (norm.get("semester") or "Semester I").strip(),
                    "phone": (norm.get("phone") or norm.get("mobile") or "").strip(),
                    "tower": norm.get("tower") or "",
                    "hall_number": norm.get("hallno") or norm.get("hall_number") or norm.get("hall") or "",
                    "seat_number": norm.get("seatnumber") or norm.get("seat_number") or norm.get("seat") or "",
                }
            )
        return records

    for ln in lines:
        if "," in ln:
            parts = ln.split(",")
        elif "\t" in ln:
            parts = ln.split("\t")
        elif "|" in ln:
            parts = ln.split("|")
        else:
            parts = re.split(r"\s{2,}", ln)

        if len(parts) < 2:
            continue
        # Detect whether col 0 is register_number or full_name
        p0 = parts[0]
        p1 = parts[1] if len(parts) > 1 else ""
        p2 = parts[2] if len(parts) > 2 else ""
        if re.match(r"^\s*\d{6,}", p0) or re.match(r"^\s*[A-Za-z]{2,4}\d{3,}", p0):
            reg, name, email = p0, p1, p2
        else:
            name, email, reg = p0, p1, p2

        records.append(
            {
                "register_number": reg,
                "full_name": name,
                "email": email,
                "department": parts[3].strip() if len(parts) > 3 and parts[3].strip() else "MCA",
                "semester": parts[4].strip() if len(parts) > 4 and parts[4].strip() else "Semester I",
                "phone": "",
                "tower": parts[5].strip() if len(parts) > 5 else "",
                "hall_number": parts[6].strip() if len(parts) > 6 else "",
                "seat_number": parts[7].strip() if len(parts) > 7 else "",
            }
        )
    return records
