//! SymCad mesh kernel (WebAssembly).
//!
//! The TypeScript code in `src/renderer/features/mesh/repair.ts` is the
//! reference implementation and stays as the fallback. This crate mirrors its
//! vertex welding loop so both paths produce the same vertex remap.

use std::alloc::{alloc, dealloc, Layout};
use std::collections::{HashMap, HashSet};

#[no_mangle]
pub extern "C" fn symcad_alloc(bytes: usize) -> *mut u8 {
    if bytes == 0 {
        return std::ptr::null_mut();
    }
    match Layout::from_size_align(bytes, 8) {
        Ok(layout) => unsafe { alloc(layout) },
        Err(_) => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub extern "C" fn symcad_free(pointer: *mut u8, bytes: usize) {
    if pointer.is_null() || bytes == 0 {
        return;
    }
    if let Ok(layout) = Layout::from_size_align(bytes, 8) {
        unsafe { dealloc(pointer, layout) };
    }
}

/// Weld vertices that share a position, using a spatial hash (no grid-edge splits).
///
/// * `positions`: 3 f32 values per vertex.
/// * `remap`: `count` i32 values, written here.
/// * `reps`: up to `reps_capacity` representative vertices (3 f64 each).
///
/// Returns the number of representatives, or -1 on invalid input.
#[no_mangle]
pub extern "C" fn symcad_weld_vertices(
    positions_ptr: *const f32,
    count: usize,
    weld: f64,
    remap_ptr: *mut i32,
    reps_ptr: *mut f64,
    reps_capacity: usize,
) -> i32 {
    if positions_ptr.is_null() || remap_ptr.is_null() || reps_ptr.is_null() || count == 0 || reps_capacity == 0 {
        return -1;
    }
    let positions = unsafe { std::slice::from_raw_parts(positions_ptr, count * 3) };
    let remap = unsafe { std::slice::from_raw_parts_mut(remap_ptr, count) };
    let reps = unsafe { std::slice::from_raw_parts_mut(reps_ptr, reps_capacity * 3) };
    let cell = weld.max(1e-9);
    let tolerance_sq = weld * weld;
    let mut grid: HashMap<(i64, i64, i64), Vec<u32>> = HashMap::new();
    let mut rep_count = 0usize;
    for index in 0..count {
        let x = positions[index * 3] as f64;
        let y = positions[index * 3 + 1] as f64;
        let z = positions[index * 3 + 2] as f64;
        let cx = (x / cell).floor() as i64;
        let cy = (y / cell).floor() as i64;
        let cz = (z / cell).floor() as i64;
        let mut found: i64 = -1;
        'search: for dx in -1..=1 {
            for dy in -1..=1 {
                for dz in -1..=1 {
                    if let Some(bucket) = grid.get(&(cx + dx, cy + dy, cz + dz)) {
                        for &candidate in bucket {
                            let position = candidate as usize;
                            let ox = reps[position * 3] - x;
                            let oy = reps[position * 3 + 1] - y;
                            let oz = reps[position * 3 + 2] - z;
                            if ox * ox + oy * oy + oz * oz <= tolerance_sq {
                                found = candidate as i64;
                                break 'search;
                            }
                        }
                    }
                }
            }
        }
        if found < 0 {
            if rep_count >= reps_capacity {
                return -1;
            }
            found = rep_count as i64;
            reps[rep_count * 3] = x;
            reps[rep_count * 3 + 1] = y;
            reps[rep_count * 3 + 2] = z;
            rep_count += 1;
            grid.entry((cx, cy, cz)).or_default().push(found as u32);
        }
        remap[index] = found as i32;
    }
    rep_count as i32
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
struct VertexKey([u32; 3]);

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
struct TriKey([VertexKey; 3]);

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
struct EdgeKey([VertexKey; 2]);

/// Map one float32 coordinate to the value the TypeScript string key compares.
/// JS prints -0 as "0" and every NaN as "NaN", so those collapse here too.
fn coord_key(value: f32) -> u32 {
    if value.is_nan() {
        0x7fc0_0000
    } else if value == 0.0 {
        0
    } else {
        value.to_bits()
    }
}

/// Fast check for an already clean mesh: exact position keys, no repair needed.
///
/// Mirrors `isClean` in `repair.ts`. Positions are 3 f32 values per vertex; when
/// `has_index` is non-zero, `index` holds the triangle vertex indices.
/// Returns 1 when clean, 0 when repair is needed, -1 on invalid input.
#[no_mangle]
pub extern "C" fn symcad_is_clean(
    positions_ptr: *const f32,
    vertex_count: usize,
    index_ptr: *const u32,
    index_count: usize,
    has_index: i32,
) -> i32 {
    if positions_ptr.is_null() || vertex_count == 0 {
        return 0;
    }
    let positions = unsafe { std::slice::from_raw_parts(positions_ptr, vertex_count * 3) };
    let indexed = has_index != 0;
    if indexed && index_ptr.is_null() {
        return -1;
    }
    if indexed {
        if index_count == 0 || index_count % 3 != 0 {
            return 0;
        }
    } else if vertex_count % 3 != 0 {
        return 0;
    }
    let indices = if indexed {
        Some(unsafe { std::slice::from_raw_parts(index_ptr, index_count) })
    } else {
        None
    };
    let slot_count = if indexed { index_count } else { vertex_count };
    let triangle_count = slot_count / 3;
    let mut edges: HashMap<EdgeKey, u8> = HashMap::with_capacity(triangle_count * 2);
    let mut triangles: HashSet<TriKey> = HashSet::with_capacity(triangle_count);
    for triangle in 0..triangle_count {
        let mut keys = [VertexKey([0; 3]); 3];
        for corner in 0..3 {
            let slot = triangle * 3 + corner;
            let vertex = match indices {
                Some(list) => list[slot] as usize,
                None => slot,
            };
            if vertex >= vertex_count {
                return 0;
            }
            let base = vertex * 3;
            keys[corner] = VertexKey([
                coord_key(positions[base]),
                coord_key(positions[base + 1]),
                coord_key(positions[base + 2]),
            ]);
        }
        if keys[0] == keys[1] || keys[1] == keys[2] || keys[0] == keys[2] {
            return 0;
        }
        let mut sorted = keys;
        sorted.sort();
        if !triangles.insert(TriKey(sorted)) {
            return 0;
        }
        for edge in 0..3 {
            let a = keys[edge];
            let b = keys[(edge + 1) % 3];
            let pair = if a < b { [a, b] } else { [b, a] };
            let uses = edges.entry(EdgeKey(pair)).or_insert(0);
            *uses += 1;
            if *uses > 2 {
                return 0;
            }
        }
    }
    for uses in edges.values() {
        if *uses != 2 {
            return 0;
        }
    }
    1
}

struct Cut {
    vertex: u32,
    at: f64,
}

fn area_of(coords: &[f64], a: u32, b: u32, c: u32) -> f64 {
    let a = a as usize * 3;
    let b = b as usize * 3;
    let c = c as usize * 3;
    let ux = coords[b] - coords[a];
    let uy = coords[b + 1] - coords[a + 1];
    let uz = coords[b + 2] - coords[a + 2];
    let vx = coords[c] - coords[a];
    let vy = coords[c + 1] - coords[a + 1];
    let vz = coords[c + 2] - coords[a + 2];
    let x = uy * vz - uz * vy;
    let y = uz * vx - ux * vz;
    let z = ux * vy - uy * vx;
    (x * x + y * y + z * z).sqrt() / 2.0
}

/// Copy flat i32 indices into triangle triples; negative indices mean invalid input.
fn read_triangles(raw: &[i32]) -> Option<Vec<[u32; 3]>> {
    let mut triangles = Vec::with_capacity(raw.len() / 3);
    for tri in raw.chunks_exact(3) {
        if tri[0] < 0 || tri[1] < 0 || tri[2] < 0 {
            return None;
        }
        triangles.push([tri[0] as u32, tri[1] as u32, tri[2] as u32]);
    }
    Some(triangles)
}

/// Write triangle triples back as flat i32 indices.
fn write_triangles(out_ptr: *mut i32, triangles: &[[u32; 3]]) {
    let out = unsafe { std::slice::from_raw_parts_mut(out_ptr, triangles.len() * 3) };
    for (index, tri) in triangles.iter().enumerate() {
        out[index * 3] = tri[0] as i32;
        out[index * 3 + 1] = tri[1] as i32;
        out[index * 3 + 2] = tri[2] as i32;
    }
}

fn edge_key(a: u32, b: u32, count: usize) -> i64 {
    let count = count as i64;
    let (a, b) = (a as i64, b as i64);
    if a < b {
        a * count + b
    } else {
        b * count + a
    }
}

fn edge_uses(triangles: &[[u32; 3]], count: usize) -> HashMap<i64, u32> {
    let mut uses: HashMap<i64, u32> = HashMap::new();
    for tri in triangles {
        for edge in 0..3 {
            let key = edge_key(tri[edge], tri[(edge + 1) % 3], count);
            *uses.entry(key).or_insert(0) += 1;
        }
    }
    uses
}

struct VertexGrid {
    cell: f64,
    diagonal: f64,
    buckets: HashMap<(i64, i64, i64), Vec<u32>>,
}

fn build_vertex_grid(coords: &[f64], weld: f64) -> VertexGrid {
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut min_z = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    let mut max_z = f64::NEG_INFINITY;
    for point in coords.chunks_exact(3) {
        min_x = min_x.min(point[0]);
        max_x = max_x.max(point[0]);
        min_y = min_y.min(point[1]);
        max_y = max_y.max(point[1]);
        min_z = min_z.min(point[2]);
        max_z = max_z.max(point[2]);
    }
    let dx = max_x - min_x;
    let dy = max_y - min_y;
    let dz = max_z - min_z;
    let diagonal = (dx * dx + dy * dy + dz * dz).sqrt();
    let diagonal = if diagonal == 0.0 { 1.0 } else { diagonal };
    let cell = (weld * 4.0).max(diagonal / 32.0);
    let mut buckets: HashMap<(i64, i64, i64), Vec<u32>> = HashMap::new();
    for (index, point) in coords.chunks_exact(3).enumerate() {
        let key = (
            (point[0] / cell).floor() as i64,
            (point[1] / cell).floor() as i64,
            (point[2] / cell).floor() as i64,
        );
        buckets.entry(key).or_default().push(index as u32);
    }
    VertexGrid { cell, diagonal, buckets }
}

/// Vertices strictly inside segment a-b, sorted from a to b.
fn vertices_on_segment(
    coords: &[f64],
    grid: &VertexGrid,
    weld: f64,
    a: u32,
    b: u32,
    skip: [u32; 3],
) -> Vec<Cut> {
    let a_index = a as usize * 3;
    let b_index = b as usize * 3;
    let ax = coords[a_index];
    let ay = coords[a_index + 1];
    let az = coords[a_index + 2];
    let bx = coords[b_index];
    let by = coords[b_index + 1];
    let bz = coords[b_index + 2];
    let abx = bx - ax;
    let aby = by - ay;
    let abz = bz - az;
    let length_sq = abx * abx + aby * aby + abz * abz;
    if length_sq < 1e-18 {
        return Vec::new();
    }
    let length = length_sq.sqrt();
    let tolerance = (weld * 0.05).max(grid.diagonal * 3e-6);
    let tolerance_sq = tolerance * tolerance;
    let steps = ((length / (grid.cell * 0.75)).ceil() as i64).max(1);
    let mut visited: HashSet<(i64, i64, i64)> = HashSet::new();
    let mut seen: HashSet<u32> = HashSet::new();
    let mut cuts: Vec<Cut> = Vec::new();
    for step in 0..=steps {
        let t = step as f64 / steps as f64;
        let x = ax + abx * t;
        let y = ay + aby * t;
        let z = az + abz * t;
        let cx = (x / grid.cell).floor() as i64;
        let cy = (y / grid.cell).floor() as i64;
        let cz = (z / grid.cell).floor() as i64;
        for dx in -1..=1 {
            for dy in -1..=1 {
                for dz in -1..=1 {
                    let key = (cx + dx, cy + dy, cz + dz);
                    if !visited.insert(key) {
                        continue;
                    }
                    let Some(bucket) = grid.buckets.get(&key) else {
                        continue;
                    };
                    for &candidate in bucket {
                        if candidate == a
                            || candidate == b
                            || seen.contains(&candidate)
                            || skip.contains(&candidate)
                        {
                            continue;
                        }
                        let point = candidate as usize * 3;
                        let px = coords[point] - ax;
                        let py = coords[point + 1] - ay;
                        let pz = coords[point + 2] - az;
                        let at = (px * abx + py * aby + pz * abz) / length_sq;
                        if at <= 0.0 || at >= 1.0 {
                            continue;
                        }
                        let rx = px - abx * at;
                        let ry = py - aby * at;
                        let rz = pz - abz * at;
                        if rx * rx + ry * ry + rz * rz > tolerance_sq {
                            continue;
                        }
                        seen.insert(candidate);
                        cuts.push(Cut { vertex: candidate, at });
                    }
                }
            }
        }
    }
    cuts.sort_by(|left, right| left.at.partial_cmp(&right.at).unwrap_or(std::cmp::Ordering::Equal));
    cuts
}

/// Split one triangle along the cuts on all of its edges, without slivers.
fn triangulate_with_cuts(coords: &[f64], tri: [u32; 3], cuts: &HashMap<usize, Vec<Cut>>) -> Vec<[u32; 3]> {
    let mut pieces: Vec<[u32; 3]> = vec![tri];
    for edge_index in 0..3 {
        let Some(list) = cuts.get(&edge_index) else {
            continue;
        };
        if list.is_empty() {
            continue;
        }
        let u = tri[edge_index];
        let v = tri[(edge_index + 1) % 3];
        let Some(index) = pieces.iter().position(|piece| piece.contains(&u) && piece.contains(&v)) else {
            continue;
        };
        let piece = pieces[index];
        let Some(w) = piece.iter().copied().find(|vertex| *vertex != u && *vertex != v) else {
            continue;
        };
        let mut chain = Vec::with_capacity(list.len() + 2);
        chain.push(u);
        for cut in list {
            chain.push(cut.vertex);
        }
        chain.push(v);
        let mut fan: Vec<[u32; 3]> = Vec::new();
        for step in 0..chain.len() - 1 {
            let first = chain[step];
            let second = chain[step + 1];
            if first == second || first == w || second == w {
                continue;
            }
            if area_of(coords, first, second, w) > 1e-18 {
                fan.push([first, second, w]);
            }
        }
        if !fan.is_empty() {
            pieces.splice(index..=index, fan);
        }
    }
    pieces
}

/// Split every boundary long edge at the vertices that sit on it, up to six passes.
///
/// `out` receives `out_capacity` triangles (3 i32 each). Returns the number of
/// written triangles, -1 on invalid input, or -2 when `out_capacity` is too small.
#[no_mangle]
pub extern "C" fn symcad_split_tjunctions(
    coords_ptr: *const f32,
    vertex_count: usize,
    triangles_ptr: *const i32,
    triangle_count: usize,
    weld: f64,
    out_ptr: *mut i32,
    out_capacity: usize,
) -> i32 {
    if coords_ptr.is_null() || triangles_ptr.is_null() || out_ptr.is_null() || vertex_count == 0 || triangle_count == 0 {
        return -1;
    }
    let raw_coords = unsafe { std::slice::from_raw_parts(coords_ptr, vertex_count * 3) };
    let raw_triangles = unsafe { std::slice::from_raw_parts(triangles_ptr, triangle_count * 3) };
    let coords: Vec<f64> = raw_coords.iter().map(|value| *value as f64).collect();
    let Some(mut current) = read_triangles(raw_triangles) else {
        return -1;
    };
    let grid = build_vertex_grid(&coords, weld);
    for _pass in 0..6 {
        let uses = edge_uses(&current, vertex_count);
        let mut plans: HashMap<usize, HashMap<usize, Vec<Cut>>> = HashMap::new();
        let mut changed = false;
        for (ti, tri) in current.iter().enumerate() {
            for edge in 0..3 {
                let a = tri[edge];
                let b = tri[(edge + 1) % 3];
                if uses.get(&edge_key(a, b, vertex_count)).copied() != Some(1) {
                    continue;
                }
                let cuts = vertices_on_segment(&coords, &grid, weld, a, b, *tri);
                if cuts.is_empty() {
                    continue;
                }
                plans.entry(ti).or_default().insert(edge, cuts);
                changed = true;
            }
        }
        if !changed {
            break;
        }
        let mut next: Vec<[u32; 3]> = Vec::with_capacity(current.len());
        for (ti, tri) in current.iter().enumerate() {
            match plans.get(&ti) {
                None => next.push(*tri),
                Some(plan) => {
                    let pieces = triangulate_with_cuts(&coords, *tri, plan);
                    if pieces.is_empty() {
                        next.push(*tri);
                    } else {
                        next.extend(pieces);
                    }
                }
            }
        }
        current = next;
    }
    if current.len() > out_capacity {
        return -2;
    }
    write_triangles(out_ptr, &current);
    current.len() as i32
}

/// Give every connected shell one consistent winding, then point its closed
/// volume outward. Writes exactly `triangle_count` triangles to `out`.
#[no_mangle]
pub extern "C" fn symcad_orient_triangles(
    coords_ptr: *const f32,
    vertex_count: usize,
    triangles_ptr: *const i32,
    triangle_count: usize,
    out_ptr: *mut i32,
) -> i32 {
    if coords_ptr.is_null() || triangles_ptr.is_null() || out_ptr.is_null() || vertex_count == 0 || triangle_count == 0 {
        return -1;
    }
    let raw_coords = unsafe { std::slice::from_raw_parts(coords_ptr, vertex_count * 3) };
    let raw_triangles = unsafe { std::slice::from_raw_parts(triangles_ptr, triangle_count * 3) };
    let coords: Vec<f64> = raw_coords.iter().map(|value| *value as f64).collect();
    let Some(oriented) = read_triangles(raw_triangles) else {
        return -1;
    };
    let mut edges: HashMap<i64, Vec<(u32, bool)>> = HashMap::new();
    for (index, tri) in oriented.iter().enumerate() {
        for edge in 0..3 {
            let from = tri[edge];
            let to = tri[(edge + 1) % 3];
            edges.entry(edge_key(from, to, vertex_count)).or_default().push((index as u32, from < to));
        }
    }
    let mut flip = vec![false; oriented.len()];
    let mut visited = vec![false; oriented.len()];
    for seed in 0..oriented.len() {
        if visited[seed] {
            continue;
        }
        visited[seed] = true;
        let mut queue = vec![seed as u32];
        let mut head = 0usize;
        while head < queue.len() {
            let current = queue[head] as usize;
            head += 1;
            let tri = oriented[current];
            for edge in 0..3 {
                let from = tri[edge];
                let to = tri[(edge + 1) % 3];
                let Some(uses) = edges.get(&edge_key(from, to, vertex_count)) else {
                    continue;
                };
                if uses.len() != 2 {
                    continue;
                }
                let (here, other) = if uses[0].0 as usize == current {
                    (uses[0], uses[1])
                } else {
                    (uses[1], uses[0])
                };
                if visited[other.0 as usize] {
                    continue;
                }
                visited[other.0 as usize] = true;
                flip[other.0 as usize] = flip[current] ^ (here.1 == other.1);
                queue.push(other.0);
            }
        }
    }
    // Flip the whole mesh only when its total signed volume is inward. Do not
    // flip individual nested components: the wall of a cavity is a separate
    // closed shell whose correct winding is intentionally opposite to the outer
    // skin of the same hollow solid.
    let mut volume = 0.0f64;
    for (index, tri) in oriented.iter().enumerate() {
        let a = tri[0] as usize * 3;
        let (b, c) = if flip[index] {
            (tri[2] as usize * 3, tri[1] as usize * 3)
        } else {
            (tri[1] as usize * 3, tri[2] as usize * 3)
        };
        let ax = coords[a];
        let ay = coords[a + 1];
        let az = coords[a + 2];
        let bx = coords[b];
        let by = coords[b + 1];
        let bz = coords[b + 2];
        let cx = coords[c];
        let cy = coords[c + 1];
        let cz = coords[c + 2];
        volume += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    }
    if volume < 0.0 {
        for value in flip.iter_mut() {
            *value = !*value;
        }
    }
    let result: Vec<[u32; 3]> = oriented.iter().enumerate().map(|(index, tri)| {
        if flip[index] { [tri[0], tri[2], tri[1]] } else { *tri }
    }).collect();
    write_triangles(out_ptr, &result);
    oriented.len() as i32
}

/// Winding sign of one triangle: +1 for an even permutation to sorted order.
fn face_sign(tri: [u32; 3]) -> i32 {
    let inversions = (tri[0] > tri[1]) as u8 + (tri[0] > tri[2]) as u8 + (tri[1] > tri[2]) as u8;
    if inversions % 2 == 0 {
        1
    } else {
        -1
    }
}

struct FaceGroup {
    count: u32,
    net: i32,
    first: [u32; 3],
    positive: [u32; 3],
    has_positive: bool,
    negative: [u32; 3],
    has_negative: bool,
}

/// Cancel coincident duplicate faces: opposite-winding copies annihilate,
/// same-winding copies leave one. Mirrors `cancelDuplicateFaces` in `repair.ts`.
///
/// `triangles` holds 3 i32 vertex indices per triangle. `out` receives the kept
/// triangles in the order of the first occurrence of each face. Returns the
/// number of kept triangles, -1 on invalid input, or -2 when `out` is too small.
#[no_mangle]
pub extern "C" fn symcad_cancel_duplicate_faces(
    triangles_ptr: *const i32,
    triangle_count: usize,
    out_ptr: *mut i32,
    out_capacity: usize,
) -> i32 {
    if triangle_count == 0 {
        return 0;
    }
    if triangles_ptr.is_null() || out_ptr.is_null() {
        return -1;
    }
    let raw = unsafe { std::slice::from_raw_parts(triangles_ptr, triangle_count * 3) };
    let Some(raw_triangles) = read_triangles(raw) else {
        return -1;
    };
    let mut groups: HashMap<[u32; 3], FaceGroup> = HashMap::with_capacity(triangle_count);
    let mut order: Vec<[u32; 3]> = Vec::with_capacity(triangle_count);
    for face in raw_triangles {
        if face[0] == face[1] || face[1] == face[2] || face[0] == face[2] {
            continue;
        }
        let mut sorted = face;
        sorted.sort();
        let sign = face_sign(face);
        match groups.get_mut(&sorted) {
            Some(group) => {
                group.count += 1;
                group.net += sign;
                if sign > 0 && !group.has_positive {
                    group.positive = face;
                    group.has_positive = true;
                }
                if sign < 0 && !group.has_negative {
                    group.negative = face;
                    group.has_negative = true;
                }
            }
            None => {
                order.push(sorted);
                groups.insert(
                    sorted,
                    FaceGroup {
                        count: 1,
                        net: sign,
                        first: face,
                        positive: if sign > 0 { face } else { [0; 3] },
                        has_positive: sign > 0,
                        negative: if sign < 0 { face } else { [0; 3] },
                        has_negative: sign < 0,
                    },
                );
            }
        }
    }
    let mut kept: Vec<[u32; 3]> = Vec::with_capacity(triangle_count);
    for key in order {
        let Some(group) = groups.get(&key) else {
            continue;
        };
        if group.count == 1 {
            kept.push(group.first);
            continue;
        }
        if group.net == 0 {
            continue;
        }
        let wanted = if group.net > 0 {
            if group.has_positive {
                Some(group.positive)
            } else {
                None
            }
        } else if group.has_negative {
            Some(group.negative)
        } else {
            None
        };
        if let Some(tri) = wanted {
            kept.push(tri);
        }
    }
    if kept.len() > out_capacity {
        return -2;
    }
    write_triangles(out_ptr, &kept);
    kept.len() as i32
}

fn directed_key(from: u32, to: u32, count: usize) -> i64 {
    from as i64 * count as i64 + to as i64
}

fn area2d(a: (f64, f64), b: (f64, f64), c: (f64, f64)) -> f64 {
    (b.0 - a.0) * (c.1 - a.1) - (b.1 - a.1) * (c.0 - a.0)
}

/// Ear-clip one closed boundary loop in 3D with the winding opposite the loop.
fn triangulate_loop(coords: &[f64], loop_vertices: &[u32]) -> Vec<[u32; 3]> {
    let n = loop_vertices.len();
    if n < 3 {
        return Vec::new();
    }
    let mut nx = 0.0f64;
    let mut ny = 0.0f64;
    let mut nz = 0.0f64;
    for i in 0..n {
        let a = loop_vertices[i] as usize * 3;
        let b = loop_vertices[(i + 1) % n] as usize * 3;
        nx += (coords[a + 1] - coords[b + 1]) * (coords[a + 2] + coords[b + 2]);
        ny += (coords[a + 2] - coords[b + 2]) * (coords[a] + coords[b]);
        nz += (coords[a] - coords[b]) * (coords[a + 1] + coords[b + 1]);
    }
    if (nx * nx + ny * ny + nz * nz).sqrt() < 1e-18 {
        return Vec::new();
    }
    let ax = nx.abs();
    let ay = ny.abs();
    let az = nz.abs();
    let project = |vertex: u32| -> (f64, f64) {
        let i = vertex as usize * 3;
        if ax >= ay && ax >= az {
            (coords[i + 1], coords[i + 2])
        } else if ay >= az {
            (coords[i], coords[i + 2])
        } else {
            (coords[i], coords[i + 1])
        }
    };
    let pts: Vec<(f64, f64)> = loop_vertices.iter().map(|vertex| project(*vertex)).collect();
    let mut signed = 0.0f64;
    for i in 0..n {
        let p = pts[i];
        let q = pts[(i + 1) % n];
        signed += p.0 * q.1 - q.0 * p.1;
    }
    let mut order: Vec<usize> = (0..n).collect();
    if signed < 0.0 {
        order.reverse();
    }
    let inside = |q: (f64, f64), a: (f64, f64), b: (f64, f64), c: (f64, f64)| -> bool {
        let eps = 1e-12;
        area2d(a, b, q) > eps && area2d(b, c, q) > eps && area2d(c, a, q) > eps
    };
    let mut out: Vec<[u32; 3]> = Vec::new();
    let mut emit = |ia: usize, ib: usize, ic: usize| {
        let a = loop_vertices[ia];
        let b = loop_vertices[ib];
        let c = loop_vertices[ic];
        if a == b || b == c || a == c {
            return;
        }
        if area_of(coords, a, b, c) < 1e-18 {
            return;
        }
        let pa = a as usize * 3;
        let pb = b as usize * 3;
        let pc = c as usize * 3;
        let ux = coords[pb] - coords[pa];
        let uy = coords[pb + 1] - coords[pa + 1];
        let uz = coords[pb + 2] - coords[pa + 2];
        let vx = coords[pc] - coords[pa];
        let vy = coords[pc + 1] - coords[pa + 1];
        let vz = coords[pc + 2] - coords[pa + 2];
        let tx = uy * vz - uz * vy;
        let ty = uz * vx - ux * vz;
        let tz = ux * vy - uy * vx;
        if tx * nx + ty * ny + tz * nz > 0.0 {
            out.push([a, c, b]);
        } else {
            out.push([a, b, c]);
        }
    };
    let mut remaining = order;
    let mut guard = 0usize;
    while remaining.len() > 3 && guard < n * n + 16 {
        guard += 1;
        let mut clipped = false;
        for i in 0..remaining.len() {
            let len = remaining.len();
            let ia = remaining[(i + len - 1) % len];
            let ib = remaining[i];
            let ic = remaining[(i + 1) % len];
            let a2 = pts[ia];
            let b2 = pts[ib];
            let c2 = pts[ic];
            if area2d(a2, b2, c2) <= 1e-14 {
                continue;
            }
            let mut blocked = false;
            for &ij in &remaining {
                if ij == ia || ij == ib || ij == ic {
                    continue;
                }
                if inside(pts[ij], a2, b2, c2) {
                    blocked = true;
                    break;
                }
            }
            if blocked {
                continue;
            }
            emit(ia, ib, ic);
            remaining.remove(i);
            clipped = true;
            break;
        }
        if !clipped {
            break;
        }
    }
    if remaining.len() == 3 {
        emit(remaining[0], remaining[1], remaining[2]);
    }
    out
}

/// Close small boundary loops left behind; the fill uses the opposite winding.
/// Writes the input triangles plus the fill triangles to `out`.
/// Returns the total number of triangles, -1 on invalid input, -2 when `out` is too small.
#[no_mangle]
pub extern "C" fn symcad_fill_small_holes(
    coords_ptr: *const f32,
    vertex_count: usize,
    triangles_ptr: *const i32,
    triangle_count: usize,
    out_ptr: *mut i32,
    out_capacity: usize,
) -> i32 {
    if coords_ptr.is_null() || triangles_ptr.is_null() || out_ptr.is_null() || vertex_count == 0 || triangle_count == 0 {
        return -1;
    }
    let raw_coords = unsafe { std::slice::from_raw_parts(coords_ptr, vertex_count * 3) };
    let raw_triangles = unsafe { std::slice::from_raw_parts(triangles_ptr, triangle_count * 3) };
    let coords: Vec<f64> = raw_coords.iter().map(|value| *value as f64).collect();
    let Some(mut current) = read_triangles(raw_triangles) else {
        return -1;
    };
    let uses = edge_uses(&current, vertex_count);
    let mut outgoing: HashMap<u32, Vec<u32>> = HashMap::new();
    let mut vertex_order: Vec<u32> = Vec::new();
    for tri in &current {
        for edge in 0..3 {
            let a = tri[edge];
            let b = tri[(edge + 1) % 3];
            if uses.get(&edge_key(a, b, vertex_count)).copied() != Some(1) {
                continue;
            }
            if !outgoing.contains_key(&a) {
                vertex_order.push(a);
            }
            outgoing.entry(a).or_default().push(b);
        }
    }
    if !outgoing.is_empty() {
        let mut used: HashSet<i64> = HashSet::new();
        let mut added: Vec<[u32; 3]> = Vec::new();
        for start in vertex_order {
            let endpoints = match outgoing.get(&start) {
                Some(list) => list.clone(),
                None => continue,
            };
            for second in endpoints {
                if used.contains(&directed_key(start, second, vertex_count)) {
                    continue;
                }
                let mut loop_vertices: Vec<u32> = vec![start];
                let mut a = start;
                let mut b = second;
                let mut guard = 0usize;
                let mut seen: HashSet<u32> = HashSet::new();
                seen.insert(start);
                while guard < 8192 {
                    used.insert(directed_key(a, b, vertex_count));
                    loop_vertices.push(b);
                    if b == start {
                        break;
                    }
                    if seen.contains(&b) {
                        break;
                    }
                    seen.insert(b);
                    let options: Vec<u32> = match outgoing.get(&b) {
                        Some(list) => list
                            .iter()
                            .copied()
                            .filter(|next| !used.contains(&directed_key(b, *next, vertex_count)))
                            .collect(),
                        None => Vec::new(),
                    };
                    if options.is_empty() {
                        break;
                    }
                    let mut best = options[0];
                    if options.len() > 1 {
                        let a_index = a as usize * 3;
                        let b_index = b as usize * 3;
                        let direction = [
                            coords[b_index] - coords[a_index],
                            coords[b_index + 1] - coords[a_index + 1],
                            coords[b_index + 2] - coords[a_index + 2],
                        ];
                        let mut best_dot = f64::NEG_INFINITY;
                        for next in options {
                            let c_index = next as usize * 3;
                            let step = [
                                coords[c_index] - coords[b_index],
                                coords[c_index + 1] - coords[b_index + 1],
                                coords[c_index + 2] - coords[b_index + 2],
                            ];
                            let dot = direction[0] * step[0] + direction[1] * step[1] + direction[2] * step[2];
                            if dot > best_dot {
                                best_dot = dot;
                                best = next;
                            }
                        }
                    }
                    a = b;
                    b = best;
                    guard += 1;
                }
                if loop_vertices.last().copied() == Some(start) {
                    loop_vertices.pop();
                }
                if loop_vertices.len() < 3 || loop_vertices.len() > 1024 {
                    continue;
                }
                added.extend(triangulate_loop(&coords, &loop_vertices));
            }
        }
        current.extend(added);
    }
    if current.len() > out_capacity {
        return -2;
    }
    write_triangles(out_ptr, &current);
    current.len() as i32
}

/// Close a slit made of two boundary edges that meet at one vertex and whose
/// other two vertices already share a manifold edge. Writes input plus new faces.
/// Returns the total number of triangles, -1 on invalid input, -2 when `out` is too small.
#[no_mangle]
pub extern "C" fn symcad_close_two_edge_slits(
    coords_ptr: *const f32,
    vertex_count: usize,
    triangles_ptr: *const i32,
    triangle_count: usize,
    out_ptr: *mut i32,
    out_capacity: usize,
) -> i32 {
    if coords_ptr.is_null() || triangles_ptr.is_null() || out_ptr.is_null() || vertex_count == 0 || triangle_count == 0 {
        return -1;
    }
    let raw_coords = unsafe { std::slice::from_raw_parts(coords_ptr, vertex_count * 3) };
    let raw_triangles = unsafe { std::slice::from_raw_parts(triangles_ptr, triangle_count * 3) };
    let coords: Vec<f64> = raw_coords.iter().map(|value| *value as f64).collect();
    let Some(mut current) = read_triangles(raw_triangles) else {
        return -1;
    };
    let uses = edge_uses(&current, vertex_count);
    let mut boundary: Vec<(u32, u32)> = Vec::new();
    for tri in &current {
        for edge in 0..3 {
            let a = tri[edge];
            let b = tri[(edge + 1) % 3];
            if uses.get(&edge_key(a, b, vertex_count)).copied() == Some(1) {
                boundary.push((a, b));
            }
        }
    }
    let mut by_vertex: HashMap<u32, Vec<usize>> = HashMap::new();
    let mut vertex_order: Vec<u32> = Vec::new();
    for (index, edge) in boundary.iter().enumerate() {
        for vertex in [edge.0, edge.1] {
            if !by_vertex.contains_key(&vertex) {
                vertex_order.push(vertex);
            }
            by_vertex.entry(vertex).or_default().push(index);
        }
    }
    let mut face_keys: HashSet<[u32; 3]> = HashSet::with_capacity(current.len());
    for tri in &current {
        let mut sorted = *tri;
        sorted.sort();
        face_keys.insert(sorted);
    }
    let mut added: Vec<[u32; 3]> = Vec::new();
    let mut used: HashSet<usize> = HashSet::new();
    for joint in vertex_order {
        let near = match by_vertex.get(&joint) {
            Some(list) => list.clone(),
            None => continue,
        };
        if near.len() < 2 || near.len() > 8 {
            continue;
        }
        for i in 0..near.len() {
            for j in (i + 1)..near.len() {
                if used.contains(&near[i]) || used.contains(&near[j]) {
                    continue;
                }
                let first = boundary[near[i]];
                let second = boundary[near[j]];
                let a = if first.0 == joint { first.1 } else { first.0 };
                let c = if second.0 == joint { second.1 } else { second.0 };
                if a == c || a == joint || c == joint {
                    continue;
                }
                let third_uses = uses.get(&edge_key(a, c, vertex_count)).copied().unwrap_or(0);
                if third_uses < 2 {
                    continue;
                }
                let mut key = [a, joint, c];
                key.sort();
                if face_keys.contains(&key) {
                    continue;
                }
                let reverse_first = directed_key(first.1, first.0, vertex_count);
                let reverse_second = directed_key(second.1, second.0, vertex_count);
                let candidates = [[joint, a, c], [joint, c, a]];
                let mut fill: Option<[u32; 3]> = None;
                for tri in candidates {
                    let directed = [
                        directed_key(tri[0], tri[1], vertex_count),
                        directed_key(tri[1], tri[2], vertex_count),
                        directed_key(tri[2], tri[0], vertex_count),
                    ];
                    if directed.contains(&reverse_first)
                        && directed.contains(&reverse_second)
                        && area_of(&coords, tri[0], tri[1], tri[2]) > 1e-10
                    {
                        fill = Some(tri);
                        break;
                    }
                }
                let Some(fill) = fill else {
                    continue;
                };
                added.push(fill);
                face_keys.insert(key);
                used.insert(near[i]);
                used.insert(near[j]);
            }
        }
    }
    current.extend(added);
    if current.len() > out_capacity {
        return -2;
    }
    write_triangles(out_ptr, &current);
    current.len() as i32
}
