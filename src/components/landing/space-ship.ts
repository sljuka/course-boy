import { BufferAttribute, BufferGeometry, Color, type Mesh, MeshStandardMaterial, type Object3D } from "three";

// The ship's nose (the landing-scene prototype). As modelled in Blender it
// was a round half-dome stuck on the hull's square end, with the hull's
// corners showing round it, and the cockpit's glass a slice of a sphere
// poking out of it. Rebuilt here as one smooth shape: it starts as the
// hull's own cross-section (a rounded rectangle) and narrows, rounding as it
// goes, to a blunt tip a little low, like a shuttle's; and the cockpit's
// windows lie on it, three panes of dark glass across its top. Its
// underside is dark like the hull's belly, carried on to the tip.

// The hull's end, in the ship's own units: where it is along the ship, its
// half-width, and its top and bottom.
const HULL = { bottom: -1.2, end: 3, halfWidth: 1.41, top: 0.8 };
// How long the nose is, and how far its tip drops (both from the hull's end).
const LENGTH = 2.3;
const DROP = 0.18;
// How square its cross-section is at the hull (higher is squarer) and at the tip.
const SQUARE = [8, 2.2] as const;
// The cockpit's panes: how far along the nose (0 at the hull, 1 the tip),
// and each pane's span round the top (radians either side of straight up).
const PANES_ALONG: [number, number] = [0.1, 0.42];
const PANES_ROUND: [number, number][] = [
  [-0.95, -0.36],
  [-0.3, 0.3],
  [0.36, 0.95],
];
// How far the glass stands off the nose, so the two never flicker, and its
// colour.
const GLASS_LIFT = 0.012;
const GLASS = "#1c2430";
// Where the dark underside starts (a share of the way from the middle down:
// the belly's top edge), and how soft its edge is.
const BELLY = 0.6;
const BELLY_EDGE = 0.06;
// How finely it's divided: along, and round.
const ALONG = 32;
const ROUND = 96;

// A point on the nose: `along` from the hull (0) to the tip (1), `round` an
// angle round it (0 to the side, π/2 straight up), `lift` off its surface.
function point(along: number, round: number, lift = 0): [number, number, number] {
  // Blunt, rounding off towards the tip.
  const size = Math.sqrt(Math.max(1 - along * along, 0));
  const square = SQUARE[0] + (SQUARE[1] - SQUARE[0]) * along;
  const half = (HULL.top - HULL.bottom) / 2;
  const middle = (HULL.top + HULL.bottom) / 2 - DROP * along;
  const cos = Math.cos(round);
  const sin = Math.sin(round);
  const z = Math.sign(cos) * Math.abs(cos) ** (2 / square) * (HULL.halfWidth * size + lift);
  const y = Math.sign(sin) * Math.abs(sin) ** (2 / square) * (half * size + lift);
  return [along * LENGTH + lift * along, middle + y, z];
}

// A patch of the nose's surface as a mesh: along and round between the
// given limits, lifted off it.
// With `belly`, it's coloured: white, and that colour on its underside.
function patch(along: [number, number], round: [number, number], steps: [number, number], lift = 0, belly?: Color) {
  const [rows, columns] = steps;
  const positions = new Float32Array((rows + 1) * (columns + 1) * 3);
  const colours = new Float32Array(positions.length);
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const a = along[0] + ((along[1] - along[0]) * row) / rows;
      const r = round[0] + ((round[1] - round[0]) * column) / columns;
      const index = (row * (columns + 1) + column) * 3;
      positions.set(point(a, r, lift), index);
      // How far down it is, from the middle (0) to the bottom (1).
      const down = Math.max(-Math.sin(r), 0);
      const dark = Math.min(Math.max((down - BELLY + BELLY_EDGE) / (2 * BELLY_EDGE), 0), 1);
      if (belly) colours.set([1 + (belly.r - 1) * dark, 1 + (belly.g - 1) * dark, 1 + (belly.b - 1) * dark], index);
    }
  }
  const indices: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const corner = row * (columns + 1) + column;
      const next = corner + columns + 1;
      indices.push(corner, next, corner + 1, corner + 1, next, next + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  if (belly) geometry.setAttribute("color", new BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Swaps the modelled nose and cockpit glass for the smooth ones, in place,
// the nose in the hull's colour with the belly's beneath. Nothing for
// whichever the ship hasn't got.
export function reshapeNose(nose: Object3D | undefined, glass: Object3D | undefined, belly: Object3D | undefined) {
  const place = (mesh: Mesh, geometry: BufferGeometry) => {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
    mesh.position.set(HULL.end, 0, 0);
    mesh.quaternion.identity();
    mesh.scale.setScalar(1);
  };
  if ((nose as Mesh | undefined)?.isMesh) {
    const mesh = nose as Mesh;
    const hull = (mesh.material as MeshStandardMaterial).clone();
    const dark = ((belly as Mesh | undefined)?.material as MeshStandardMaterial | undefined)?.color ?? hull.color;
    // The belly's colour as a share of the hull's, so white is the hull.
    const under = new Color(dark.r / hull.color.r, dark.g / hull.color.g, dark.b / hull.color.b);
    hull.vertexColors = true;
    mesh.material = hull;
    place(mesh, patch([0, 1], [0, Math.PI * 2], [ALONG, ROUND], 0, under));
  }
  if ((glass as Mesh | undefined)?.isMesh) {
    const panes = PANES_ROUND.map(([from, to]) =>
      patch(PANES_ALONG, [Math.PI / 2 + from, Math.PI / 2 + to], [12, 12], GLASS_LIFT),
    );
    place(glass as Mesh, merge(panes));
    (glass as Mesh).material = new MeshStandardMaterial({ color: GLASS, metalness: 0.3, roughness: 0.15 });
  }
}

// Several meshes as one.
function merge(parts: BufferGeometry[]) {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const part of parts) {
    const offset = positions.length / 3;
    positions.push(...(part.getAttribute("position").array as Float32Array));
    normals.push(...(part.getAttribute("normal").array as Float32Array));
    indices.push(...(part.getIndex()?.array ?? []).map((index) => index + offset));
    part.dispose();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  geometry.setIndex(indices);
  return geometry;
}
