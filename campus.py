from flask import Blueprint, jsonify
from models import ExamAllotment, ExamHallConfig
from services.campus_layout import FLOOR_DEFINITIONS, build_navigation_route, get_hall_3d_coords, seat_code_from_coords

campus_bp = Blueprint("campus", __name__, url_prefix="/api/campus")


@campus_bp.get("/structure")
def get_campus_structure():
    """Returns configurable towers, floors, and hall geometries (no student PII)."""
    halls = (
        ExamHallConfig.query.filter_by(is_active=True)
        .order_by(ExamHallConfig.floor_index.asc(), ExamHallConfig.bay_index.asc())
        .all()
    )
    hall_items = []
    for h in halls:
        item = h.to_dict()
        item["coords"] = get_hall_3d_coords(h.bay_index, h.floor_index, h.corridor_side)
        item["route"] = build_navigation_route(h)
        hall_items.append(item)

    return jsonify(
        {
            "campus_name": "Rathinam Technical Campus",
            "towers": ["Main Academic Block"],
            "floors": FLOOR_DEFINITIONS,
            "halls": hall_items,
        }
    )


@campus_bp.get("/hall/<string:hall_number>/layout")
def get_public_hall_layout(hall_number: str):
    """Returns anonymized seat layout for 3D exploration without exposing student PII."""
    hall = ExamHallConfig.query.filter_by(hall_number=hall_number).first_or_404()
    allotments = (
        ExamAllotment.query.filter_by(hall_number=hall_number)
        .filter((ExamAllotment.is_active == True) | (ExamAllotment.is_active.is_(None)))
        .all()
    )
    occupied = {a.seat_number.upper() for a in allotments}
    seats = []
    for r in range(1, hall.rows + 1):
        for c in range(1, hall.cols + 1):
            code = seat_code_from_coords(r, c)
            seats.append(
                {
                    "seat_number": code,
                    "row": r,
                    "col": c,
                    "occupied": code in occupied,
                    "is_my_seat": False,
                }
            )
    return jsonify({"hall": hall.to_dict(), "route": build_navigation_route(hall), "seats": seats})
