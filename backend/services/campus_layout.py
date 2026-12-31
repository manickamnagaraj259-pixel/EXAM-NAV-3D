FLOOR_DEFINITIONS = [
    {"index": 0, "label": "Ground Floor", "short": "GF", "elevation": 0.4},
    {"index": 1, "label": "First Floor", "short": "1F", "elevation": 3.95},
    {"index": 2, "label": "Second Floor", "short": "2F", "elevation": 7.5},
    {"index": 3, "label": "Third Floor", "short": "3F", "elevation": 11.05},
    {"index": 4, "label": "Fourth Floor", "short": "4F", "elevation": 14.6},
    {"index": 5, "label": "Fifth Floor", "short": "5F", "elevation": 18.15},
]

FLOOR_HEIGHT = 3.55
BAY_COUNT = 20
BAY_WIDTH = 3.25
START_X = -30.875  # Centered across 20 bays (~65m) inside 68m building
ENTRANCE_X = 5.2   # Matches the center-right entrance canopy in the Rathinam photos


def get_floor_meta(floor_index: int) -> dict:
    for f in FLOOR_DEFINITIONS:
        if f["index"] == floor_index:
            return f
    return FLOOR_DEFINITIONS[0]


def get_hall_3d_coords(bay_index: int, floor_index: int, corridor_side: str = "front") -> dict:
    clamped_bay = max(0, min(BAY_COUNT - 1, int(bay_index)))
    floor_meta = get_floor_meta(int(floor_index))
    hall_x = round(START_X + clamped_bay * BAY_WIDTH, 2)
    floor_y = round(floor_meta["elevation"] + 0.15, 2)
    is_front = (corridor_side or "front").lower() != "rear"
    door_z = 1.65 if is_front else -1.65
    room_center_z = 5.2 if is_front else -5.2
    return {
        "x": hall_x,
        "y": floor_y,
        "z": room_center_z,
        "door_z": door_z,
        "corridor_z": 0.0,
    }


def build_navigation_route(hall_config) -> dict:
    """Build 3D waypoints and human-readable navigation steps from Main Entrance to Hall Door."""
    coords = get_hall_3d_coords(
        hall_config.bay_index, hall_config.floor_index, hall_config.corridor_side
    )
    ground_y = 0.55
    floor_y = coords["y"] + 0.75
    hall_x = coords["x"]
    door_z = coords["door_z"]

    waypoints = [
        {"pos": [ENTRANCE_X, 0.35, 21.0], "label": "Rathinam Main Campus Plaza", "stage": "exterior"},
        {"pos": [ENTRANCE_X, ground_y, 13.8], "label": "Main Entrance Steps & Portico", "stage": "entrance"},
        {"pos": [ENTRANCE_X, ground_y + 0.25, 8.2], "label": "Main Reception Lobby", "stage": "lobby"},
        {"pos": [ENTRANCE_X, ground_y + 0.35, 0.0], "label": "Central Staircase & Lift Core", "stage": "core"},
    ]

    if hall_config.floor_index > 0:
        waypoints.append(
            {
                "pos": [ENTRANCE_X, floor_y, 0.0],
                "label": f"Arrive at {hall_config.floor_label} Landing",
                "stage": "ascend",
            }
        )

    if abs(hall_x - ENTRANCE_X) > 1.2:
        waypoints.append(
            {
                "pos": [hall_x, floor_y, 0.0],
                "label": f"Walk along {hall_config.floor_label} Corridor",
                "stage": "corridor",
            }
        )

    waypoints.append(
        {
            "pos": [hall_x, floor_y, door_z],
            "label": f"Exam Hall {hall_config.hall_number} Entrance",
            "stage": "door",
        }
    )

    direction = "left" if hall_x < ENTRANCE_X else "right"
    steps = [
        "Walk across the main campus forecourt toward the RATHINAM entrance canopy.",
        "Ascend the black granite steps under the columned portico into the Main Lobby.",
        "Proceed straight to the Central Staircase & Elevator Core.",
    ]
    if hall_config.floor_index > 0:
        steps.append(f"Take the stairs or elevator up to {hall_config.floor_label}.")
    else:
        steps.append("Remain on the Ground Floor level and enter the main corridor.")

    if abs(hall_x - ENTRANCE_X) > 1.2:
        steps.append(
            f"Turn {direction} along the {hall_config.floor_label} corridor toward the {hall_config.wing} Wing."
        )
    steps.append(
        f"Stop at Exam Hall {hall_config.hall_number} entrance door and click 'Enter Exam Hall'."
    )

    return {
        "waypoints": waypoints,
        "steps": steps,
        "hall_coords": coords,
    }


def seat_code_from_coords(row: int, col: int) -> str:
    row_letter = chr(ord("A") + max(0, row - 1))
    return f"{row_letter}{col}"


def coords_from_seat_code(seat_code: str, max_rows: int = 5, max_cols: int = 6) -> tuple[int, int]:
    code = (seat_code or "A1").strip().upper()
    if len(code) >= 2 and code[0].isalpha():
        r = ord(code[0]) - ord("A") + 1
        digits = "".join(ch for ch in code[1:] if ch.isdigit())
        c = int(digits) if digits else 1
        return (max(1, min(max_rows, r)), max(1, min(max_cols, c)))
    digits = "".join(ch for ch in code if ch.isdigit())
    if digits:
        idx = max(0, int(digits) - 1)
        r = (idx // max_cols) + 1
        c = (idx % max_cols) + 1
        return (max(1, min(max_rows, r)), max(1, min(max_cols, c)))
    return (1, 1)
