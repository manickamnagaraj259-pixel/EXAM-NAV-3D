import React, { useMemo } from "react";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import {
  BAY_COUNT,
  BAY_STRIP_PATTERN,
  BAY_WIDTH,
  BUILDING_DEPTH,
  BUILDING_WIDTH,
  ENTRANCE_X,
  FLOORS,
  FLOOR_HEIGHT,
  RATHINAM_PALETTE,
  START_X,
} from "./campusConstants";
import {
  createLateriteGroundTexture,
  createRathinamSignTexture,
  createReliefPanelTexture,
  createStackedStoneTexture,
} from "./proceduralTextures";
import CampusWaterfall from "./CampusWaterfall";
import WalkingStudents from "./WalkingStudents";

function WindowUnit({ position, rotation = [0, 0, 0], scale = [1, 1, 1], transparentFacade }) {
  const glassOpacity = transparentFacade ? 0.25 : 0.88;
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* White outer window frame */}
      <mesh castShadow>
        <boxGeometry args={[2.05, 1.95, 0.16]} />
        <meshStandardMaterial
          color={RATHINAM_PALETTE.windowFrameWhite}
          roughness={0.45}
          transparent={transparentFacade}
          opacity={transparentFacade ? 0.35 : 1}
        />
      </mesh>
      {/* Sky-blue reflective window glass */}
      <mesh position={[0, 0, 0.04]}>
        <planeGeometry args={[1.78, 1.68]} />
        <meshStandardMaterial
          color={RATHINAM_PALETTE.windowGlassBlue}
          metalness={0.42}
          roughness={0.14}
          transparent
          opacity={glassOpacity}
        />
      </mesh>
      {/* Vertical mullions (3-pane casement layout matching photos) */}
      <mesh position={[-0.3, 0, 0.07]}>
        <boxGeometry args={[0.055, 1.72, 0.06]} />
        <meshStandardMaterial color={RATHINAM_PALETTE.windowFrameWhite} roughness={0.4} />
      </mesh>
      <mesh position={[0.3, 0, 0.07]}>
        <boxGeometry args={[0.055, 1.72, 0.06]} />
        <meshStandardMaterial color={RATHINAM_PALETTE.windowFrameWhite} roughness={0.4} />
      </mesh>
      {/* Top transom bar */}
      <mesh position={[0, 0.42, 0.07]}>
        <boxGeometry args={[1.8, 0.055, 0.06]} />
        <meshStandardMaterial color={RATHINAM_PALETTE.windowFrameWhite} roughness={0.4} />
      </mesh>
    </group>
  );
}

function FloorLevel({
  floor,
  isSelected,
  isAssignedFloor,
  cutawayMode,
  hallsOnFloor,
  assignedHallNumber,
  onSelectHall,
}) {
  const baseY = floor.elevation;
  const hideUpperFloor = cutawayMode && floor.index > 0 && floor.index > isSelectedFloorIndexFallback(floor, cutawayMode);
  const facadeOpacity = cutawayMode ? 0.16 : 1;
  const facadeTransparent = cutawayMode;

  return (
    <group position={[0, baseY, 0]}>
      {/* Floor concrete slab */}
      <mesh receiveShadow position={[0, 0, 0]}>
        <boxGeometry args={[BUILDING_WIDTH - 0.3, 0.24, BUILDING_DEPTH - 0.3]} />
        <meshStandardMaterial
          color={isAssignedFloor ? "#1e3a5f" : isSelected ? "#23324d" : "#cbc3b0"}
          roughness={0.8}
        />
      </mesh>

      {/* Assigned / Selected Floor Electric Blue Perimeter Glow */}
      {(isSelected || isAssignedFloor) && (
        <mesh position={[0, FLOOR_HEIGHT * 0.5, 0]}>
          <boxGeometry args={[BUILDING_WIDTH + 0.55, FLOOR_HEIGHT - 0.15, BUILDING_DEPTH + 0.55]} />
          <meshBasicMaterial
            color={isAssignedFloor ? "#38bdf8" : "#60a5fa"}
            transparent
            opacity={isAssignedFloor ? 0.14 : 0.09}
            wireframe={false}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Interior Corridor (visible in cutaway or through glass) */}
      <mesh receiveShadow position={[0, 0.14, 0]}>
        <boxGeometry args={[BUILDING_WIDTH - 2.5, 0.05, 3.3]} />
        <meshStandardMaterial color={isAssignedFloor ? "#1d3557" : "#9aa4b2"} roughness={0.7} />
      </mesh>

      {/* Central Staircase / Elevator Core */}
      <group position={[ENTRANCE_X, 0.15, 0]}>
        <mesh position={[0, FLOOR_HEIGHT * 0.48, -0.4]}>
          <boxGeometry args={[3.4, FLOOR_HEIGHT - 0.2, 2.8]} />
          <meshStandardMaterial
            color="#334155"
            transparent
            opacity={cutawayMode ? 0.55 : 0.9}
          />
        </mesh>
        {/* Stair steps indicator */}
        {[0, 1, 2, 3, 4, 5].map((s) => (
          <mesh key={s} position={[-0.7 + s * 0.26, 0.2 + s * 0.45, 0.4]}>
            <boxGeometry args={[0.35, 0.22, 1.3]} />
            <meshStandardMaterial color="#64748b" />
          </mesh>
        ))}
      </group>

      {/* Configurable Exam Halls on this floor */}
      {hallsOnFloor.map((hall) => {
        const hx = START_X + hall.bay_index * BAY_WIDTH;
        const isFront = (hall.corridor_side || "front").toLowerCase() !== "rear";
        const hz = isFront ? 5.2 : -5.2;
        const isMine = hall.hall_number === assignedHallNumber;
        return (
          <group
            key={hall.id || hall.hall_number}
            position={[hx, 0.16, hz]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectHall?.(hall);
            }}
          >
            <mesh receiveShadow castShadow position={[0, 1.45, 0]}>
              <boxGeometry args={[7.4, 2.85, 6.2]} />
              <meshStandardMaterial
                color={isMine ? "#0ea5e9" : "#334155"}
                emissive={isMine ? "#0284c7" : "#000000"}
                emissiveIntensity={isMine ? 0.45 : 0}
                transparent
                opacity={cutawayMode ? (isMine ? 0.62 : 0.34) : 0.08}
                depthWrite={false}
              />
            </mesh>
            {(cutawayMode || isSelected || isMine) && (
              <Html position={[0, 2.4, 0]} center distanceFactor={36} zIndexRange={[10, 0]}>
                <button
                  type="button"
                  onClick={() => onSelectHall?.(hall)}
                  style={{
                    background: isMine ? "rgba(14, 165, 233, 0.92)" : "rgba(8, 17, 36, 0.85)",
                    color: "#fff",
                    border: isMine ? "1px solid #bae6fd" : "1px solid rgba(56,189,248,0.45)",
                    padding: "4px 9px",
                    borderRadius: "8px",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    boxShadow: isMine ? "0 0 18px rgba(56,189,248,0.8)" : "0 4px 12px rgba(0,0,0,0.5)",
                  }}
                >
                  {isMine ? `★ ${hall.hall_number} (Your Hall)` : hall.hall_number}
                </button>
              </Html>
            )}
          </group>
        );
      })}

      {/* Exterior Bays — Front & Rear Facades */}
      {!hideUpperFloor &&
        BAY_STRIP_PATTERN.map((tone, bayIdx) => {
          const x = START_X + bayIdx * BAY_WIDTH;
          const wallColor =
            tone === "cream" ? RATHINAM_PALETTE.creamBeige : RATHINAM_PALETTE.khakiBeige;
          const isGroundEntranceBay = floor.index === 0 && bayIdx >= 9 && bayIdx <= 14;

          return (
            <group key={bayIdx}>
              {/* Front Facade Wall Bay */}
              {!isGroundEntranceBay && (
                <group position={[x, FLOOR_HEIGHT / 2, BUILDING_DEPTH / 2]}>
                  <mesh castShadow={!facadeTransparent} receiveShadow>
                    <boxGeometry args={[BAY_WIDTH - 0.16, FLOOR_HEIGHT, 0.36]} />
                    <meshStandardMaterial
                      color={wallColor}
                      roughness={0.82}
                      transparent={facadeTransparent}
                      opacity={facadeOpacity}
                      depthWrite={!facadeTransparent}
                    />
                  </mesh>
                  <WindowUnit
                    position={[0, 0.05, 0.16]}
                    transparentFacade={facadeTransparent}
                  />
                </group>
              )}

              {/* Rear Facade Wall Bay (complete 360° architecture) */}
              <group position={[x, FLOOR_HEIGHT / 2, -BUILDING_DEPTH / 2]}>
                <mesh castShadow={!facadeTransparent} receiveShadow>
                  <boxGeometry args={[BAY_WIDTH - 0.16, FLOOR_HEIGHT, 0.36]} />
                  <meshStandardMaterial
                    color={wallColor}
                    roughness={0.82}
                    transparent={facadeTransparent}
                    opacity={facadeOpacity}
                    depthWrite={!facadeTransparent}
                  />
                </mesh>
                <WindowUnit
                  position={[0, 0.05, -0.16]}
                  rotation={[0, Math.PI, 0]}
                  transparentFacade={facadeTransparent}
                />
              </group>

              {/* Thin vertical Dark Brown Pilaster between bays */}
              {bayIdx < BAY_COUNT - 1 && (
                <>
                  <mesh
                    castShadow={!facadeTransparent}
                    position={[x + BAY_WIDTH / 2, FLOOR_HEIGHT / 2, BUILDING_DEPTH / 2 + 0.06]}
                  >
                    <boxGeometry args={[0.24, FLOOR_HEIGHT, 0.28]} />
                    <meshStandardMaterial
                      color={RATHINAM_PALETTE.pilasterBrown}
                      roughness={0.78}
                      transparent={facadeTransparent}
                      opacity={facadeOpacity}
                      depthWrite={!facadeTransparent}
                    />
                  </mesh>
                  <mesh
                    castShadow={!facadeTransparent}
                    position={[x + BAY_WIDTH / 2, FLOOR_HEIGHT / 2, -BUILDING_DEPTH / 2 - 0.06]}
                  >
                    <boxGeometry args={[0.24, FLOOR_HEIGHT, 0.28]} />
                    <meshStandardMaterial
                      color={RATHINAM_PALETTE.pilasterBrown}
                      roughness={0.78}
                      transparent={facadeTransparent}
                      opacity={facadeOpacity}
                      depthWrite={!facadeTransparent}
                    />
                  </mesh>
                </>
              )}
            </group>
          );
        })}

      {/* Left & Right Side Walls (Right side has the dark brown corner frame from Photos 2 & 4) */}
      <group position={[-BUILDING_WIDTH / 2, FLOOR_HEIGHT / 2, 0]}>
        <mesh castShadow={!facadeTransparent} receiveShadow>
          <boxGeometry args={[0.4, FLOOR_HEIGHT, BUILDING_DEPTH]} />
          <meshStandardMaterial
            color={RATHINAM_PALETTE.khakiBeige}
            roughness={0.82}
            transparent={facadeTransparent}
            opacity={facadeOpacity}
            depthWrite={!facadeTransparent}
          />
        </mesh>
        {[-5, 0, 5].map((wz, idx) => (
          <WindowUnit
            key={idx}
            position={[-0.18, 0.05, wz]}
            rotation={[0, -Math.PI / 2, 0]}
            transparentFacade={facadeTransparent}
          />
        ))}
      </group>

      <group position={[BUILDING_WIDTH / 2, FLOOR_HEIGHT / 2, 0]}>
        <mesh castShadow={!facadeTransparent} receiveShadow>
          <boxGeometry args={[0.55, FLOOR_HEIGHT, BUILDING_DEPTH]} />
          <meshStandardMaterial
            color={RATHINAM_PALETTE.darkBrown}
            roughness={0.75}
            transparent={facadeTransparent}
            opacity={facadeOpacity}
            depthWrite={!facadeTransparent}
          />
        </mesh>
        {/* Recessed dark stairwell/balcony cutouts on right brown corner */}
        {[-4, 4].map((wz, idx) => (
          <mesh key={idx} position={[0.2, 0, wz]}>
            <boxGeometry args={[0.28, 1.8, 2.2]} />
            <meshStandardMaterial color="#1f1712" roughness={0.9} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function isSelectedFloorIndexFallback() {
  return 99;
}

export default function RathinamBuilding({
  selectedFloor = 0,
  assignedFloor = null,
  assignedHallNumber = null,
  cutawayMode = false,
  halls = [],
  onSelectHall,
}) {
  const groundTex = useMemo(() => createLateriteGroundTexture(), []);
  const stoneTex = useMemo(() => createStackedStoneTexture(), []);
  const reliefTex = useMemo(() => createReliefPanelTexture(), []);
  const signTex = useMemo(() => createRathinamSignTexture(), []);

  const totalHeight = FLOORS.length * FLOOR_HEIGHT + 0.4;

  return (
    <group>
      {/* Natural Laterite Sandy Campus Ground (matching photos) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 10]} receiveShadow>
        <planeGeometry args={[240, 220]} />
        <meshStandardMaterial map={groundTex} roughness={0.95} metalness={0.0} />
      </mesh>

      {/* Subtle Concrete Apron / Walkway right along the building front */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 13.5]} receiveShadow>
        <planeGeometry args={[76, 8]} />
        <meshStandardMaterial color="#7d7871" roughness={0.9} />
      </mesh>

      {/* Main Building Grey Plinth & Lower-Ground Vent Windows */}
      <mesh position={[0, 0.25, 0]} receiveShadow castShadow>
        <boxGeometry args={[BUILDING_WIDTH + 0.2, 0.55, BUILDING_DEPTH + 0.2]} />
        <meshStandardMaterial color={RATHINAM_PALETTE.plinthGrey} roughness={0.88} />
      </mesh>

      {/* Lower plinth ventilator windows along left bays (visible in Photos 2 & 4) */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <group
          key={i}
          position={[START_X + i * BAY_WIDTH, 0.26, BUILDING_DEPTH / 2 + 0.14]}
        >
          <mesh>
            <boxGeometry args={[1.65, 0.36, 0.08]} />
            <meshStandardMaterial color={RATHINAM_PALETTE.windowFrameWhite} />
          </mesh>
          <mesh position={[0, 0, 0.05]}>
            <planeGeometry args={[1.45, 0.22]} />
            <meshStandardMaterial color="#2b3f52" metalness={0.2} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Render All 6 Configurable Storeys (Ground Floor through Fifth Floor) */}
      {FLOORS.map((floor) => {
        const floorHalls = halls.filter((h) => Number(h.floor_index) === floor.index);
        const visibleInCutaway = !cutawayMode || floor.index <= selectedFloor;
        if (!visibleInCutaway) return null;

        return (
          <FloorLevel
            key={floor.index}
            floor={floor}
            isSelected={selectedFloor === floor.index}
            isAssignedFloor={assignedFloor === floor.index}
            cutawayMode={cutawayMode}
            hallsOnFloor={floorHalls}
            assignedHallNumber={assignedHallNumber}
            onSelectHall={onSelectHall}
          />
        );
      })}

      {/* Dark Brown Roof Parapet Band (Continuous along top of facade) */}
      {!cutawayMode && (
        <group position={[0, totalHeight + 0.45, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[BUILDING_WIDTH + 0.55, 1.05, BUILDING_DEPTH + 0.55]} />
            <meshStandardMaterial color={RATHINAM_PALETTE.darkBrown} roughness={0.75} />
          </mesh>
          {/* Roof terrace surface */}
          <mesh position={[0, 0.54, 0]} receiveShadow>
            <boxGeometry args={[BUILDING_WIDTH - 0.8, 0.08, BUILDING_DEPTH - 0.8]} />
            <meshStandardMaterial color="#8b857c" roughness={0.9} />
          </mesh>
          {/* Stair/Lift Headroom Penthouse */}
          <mesh position={[ENTRANCE_X, 1.4, 0]} castShadow>
            <boxGeometry args={[5.5, 1.9, 5.2]} />
            <meshStandardMaterial color={RATHINAM_PALETTE.creamBeige} roughness={0.8} />
          </mesh>
          <mesh position={[ENTRANCE_X, 2.42, 0]} castShadow>
            <boxGeometry args={[5.8, 0.28, 5.5]} />
            <meshStandardMaterial color={RATHINAM_PALETTE.darkBrown} roughness={0.75} />
          </mesh>
        </group>
      )}

      {/* Right End Dark Brown Vertical Corner Framing Pillar (as seen in Photos 2 & 4) */}
      {!cutawayMode && (
        <mesh position={[BUILDING_WIDTH / 2 - 1.1, totalHeight / 2 + 0.2, BUILDING_DEPTH / 2 + 0.08]} castShadow>
          <boxGeometry args={[2.3, totalHeight + 0.8, 0.38]} />
          <meshStandardMaterial color={RATHINAM_PALETTE.darkBrown} roughness={0.78} />
        </mesh>
      )}

      {/* Adjacent East Extension Wing (visible in upper-right behind main block in Photos 2, 3, 4) */}
      <group position={[BUILDING_WIDTH / 2 + 9.5, 0, -5.5]}>
        <mesh position={[0, 12.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[17, 24.4, 15]} />
          <meshStandardMaterial
            color={RATHINAM_PALETTE.creamBeige}
            roughness={0.85}
            transparent={cutawayMode}
            opacity={cutawayMode ? 0.22 : 1}
          />
        </mesh>
        <mesh position={[0, 24.7, 0]} castShadow>
          <boxGeometry args={[17.4, 0.9, 15.4]} />
          <meshStandardMaterial color={RATHINAM_PALETTE.darkBrown} roughness={0.78} />
        </mesh>
      </group>

      {/* ===================================================================== */}
      {/* ICONIC RATHINAM MAIN ENTRANCE: STONE WALL, SIGNAGE, CANOPY & STEPS     */}
      {/* ===================================================================== */}
      <group position={[0, 0, 0]}>
        {/* Stacked Slate-Stone Feature Wall Left of Canopy */}
        <group position={[-1.4, 2.35, BUILDING_DEPTH / 2 + 1.05]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[8.2, 4.7, 1.4]} />
            <meshStandardMaterial map={stoneTex} roughness={0.88} />
          </mesh>

          {/* RATHINAM Raised Illuminated Signboard */}
          <mesh position={[0, 1.58, 0.74]}>
            <planeGeometry args={[6.9, 1.45]} />
            <meshStandardMaterial
              map={signTex}
              transparent
              roughness={0.28}
              metalness={0.18}
              emissive="#ffffff"
              emissiveMap={signTex}
              emissiveIntensity={0.22}
            />
          </mesh>

          {/* Narrow Vertical Left Window inside Stone Wall */}
          <mesh position={[-2.95, -0.35, 0.73]}>
            <boxGeometry args={[0.72, 1.75, 0.1]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>

          {/* Sage-Green Textured Relief Panel (Photo 1-4) */}
          <mesh position={[0.45, -0.45, 0.74]} castShadow>
            <boxGeometry args={[4.4, 2.05, 0.16]} />
            <meshStandardMaterial map={reliefTex} roughness={0.8} />
          </mesh>
        </group>

        {/* Animated Waterfall & Fountain directly in front of the Rathinam Entrance */}
        <CampusWaterfall />

        {/* Groups of Students Walking Naturally & Entering the Main Portico */}
        <WalkingStudents />

        {/* Tropical Shrubs Flanking the Waterfall Basin */}
        {[-4.6, -4.1, 2.7, 3.2].map((sx, idx) => (
          <mesh key={idx} position={[sx, 0.55, BUILDING_DEPTH / 2 + 2.55]} castShadow>
            <dodecahedronGeometry args={[0.45, 1]} />
            <meshStandardMaterial color={idx % 2 === 0 ? "#2d5a27" : "#3a6e32"} roughness={0.9} />
          </mesh>
        ))}

        {/* Sloped Accessibility Ramp to the left of Stone Wall */}
        <mesh
          position={[-7.8, 0.24, BUILDING_DEPTH / 2 + 1.35]}
          rotation={[0, 0, -0.075]}
          receiveShadow
        >
          <boxGeometry args={[5.4, 0.22, 1.4]} />
          <meshStandardMaterial color="#8b867e" roughness={0.88} />
        </mesh>

        {/* Main White Entrance Canopy (Portico) */}
        <group position={[9.6, 0, BUILDING_DEPTH / 2 + 2.65]}>
          {/* Canopy Roof Slab */}
          <mesh position={[0, 4.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[14.2, 0.42, 5.6]} />
            <meshStandardMaterial color={RATHINAM_PALETTE.canopyWhite} roughness={0.45} />
          </mesh>

          {/* 5 Tall Cylindrical White Portico Columns */}
          {[-6.2, -3.1, 0, 3.1, 6.2].map((cx, i) => (
            <mesh key={i} position={[cx, 2.25, 2.2]} castShadow receiveShadow>
              <cylinderGeometry args={[0.24, 0.26, 3.65, 20]} />
              <meshStandardMaterial color={RATHINAM_PALETTE.canopyWhite} roughness={0.5} />
            </mesh>
          ))}

          {/* Wide Dark Charcoal Granite Steps (6 tiers) */}
          {[0, 1, 2, 3, 4, 5].map((step) => (
            <mesh
              key={step}
              position={[0, 0.08 + step * 0.11, 2.4 - step * 0.36]}
              receiveShadow
              castShadow
            >
              <boxGeometry args={[13.6, 0.12, 0.48 + step * 0.18]} />
              <meshStandardMaterial color={RATHINAM_PALETTE.graniteSteps} roughness={0.62} />
            </mesh>
          ))}

          {/* Recessed Glass & Dark Aluminum Main Entrance Doors */}
          <group position={[-4.4, 1.95, -2.55]}>
            <mesh>
              <boxGeometry args={[5.4, 3.2, 0.28]} />
              <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.5} />
            </mesh>
            <mesh position={[-1.1, 0, 0.16]}>
              <planeGeometry args={[1.9, 2.65]} />
              <meshStandardMaterial color="#38bdf8" metalness={0.55} roughness={0.12} transparent opacity={0.45} />
            </mesh>
            <mesh position={[1.1, 0, 0.16]}>
              <planeGeometry args={[1.9, 2.65]} />
              <meshStandardMaterial color="#38bdf8" metalness={0.55} roughness={0.12} transparent opacity={0.45} />
            </mesh>
          </group>
        </group>

        {/* Left Utility / Guard Cabin with Sloped Corrugated Roof (from Photos 2 & 4) */}
        <group position={[-38.5, 0, 14.5]}>
          <mesh position={[0, 1.6, 0]} castShadow receiveShadow>
            <boxGeometry args={[6.4, 3.2, 4.8]} />
            <meshStandardMaterial color="#e6e1d3" roughness={0.85} />
          </mesh>
          <mesh position={[0, 3.45, 0]} rotation={[0.12, 0, 0]} castShadow>
            <boxGeometry args={[7.2, 0.18, 5.6]} />
            <meshStandardMaterial color="#47524c" roughness={0.6} metalness={0.3} />
          </mesh>
          <mesh position={[1.2, 1.7, 2.42]}>
            <planeGeometry args={[1.1, 1.3]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        </group>

        {/* Right Utility / Pump Box + White Forecourt Bollard Post (Photos 1-4) */}
        <mesh position={[28.5, 1.1, 13.5]} castShadow receiveShadow>
          <boxGeometry args={[3.4, 2.2, 2.6]} />
          <meshStandardMaterial color="#ebe8e0" roughness={0.78} />
        </mesh>
        <mesh position={[14.2, 0.65, 22.5]} castShadow>
          <cylinderGeometry args={[0.1, 0.1, 1.3, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} />
        </mesh>

        {/* Campus Perimeter Trees for Architectural Depth */}
        {[
          [-38, 28],
          [-26, 36],
          [34, 32],
          [42, 18],
          [-44, -8],
          [48, -12],
        ].map(([tx, tz], idx) => (
          <group key={idx} position={[tx, 0, tz]}>
            <mesh position={[0, 1.6, 0]} castShadow>
              <cylinderGeometry args={[0.25, 0.35, 3.2, 10]} />
              <meshStandardMaterial color="#5c4033" roughness={0.92} />
            </mesh>
            <mesh position={[0, 4.2, 0]} castShadow>
              <dodecahedronGeometry args={[2.1, 1]} />
              <meshStandardMaterial color="#3b6e35" roughness={0.85} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
