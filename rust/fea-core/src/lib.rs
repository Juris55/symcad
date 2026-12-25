//! SymCad FEA core (WebAssembly).
//!
//! Assembles the voxel-hexahedron stiffness matrix and solves it with a
//! Jacobi-preconditioned conjugate gradient. The TypeScript solver in
//! `src/renderer/features/analysis/fea.ts` is the reference implementation and
//! stays as the fallback. This crate mirrors its arithmetic so both paths give
//! the same numbers.
//!
//! There are no external crates and no glue code. JavaScript allocates buffers
//! with `symcad_alloc`, writes them into linear memory and calls
//! `symcad_solve_static`. All indices are flat arrays in row-major order.

use std::alloc::{alloc, dealloc, Layout};

const NODES_PER_ELEMENT: usize = 8;
const ELEMENT_DOF: usize = 24;

/// Allocate `bytes` of 8-byte aligned memory inside the WASM linear memory.
/// Returns null when the size is not valid.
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

/// Free memory that `symcad_alloc` returned. `bytes` must be the same size.
#[no_mangle]
pub extern "C" fn symcad_free(pointer: *mut u8, bytes: usize) {
    if pointer.is_null() || bytes == 0 {
        return;
    }
    if let Ok(layout) = Layout::from_size_align(bytes, 8) {
        unsafe { dealloc(pointer, layout) };
    }
}

fn d_matrix(modulus: f64, nu: f64) -> [[f64; 6]; 6] {
    let scale = modulus / ((1.0 + nu) * (1.0 - 2.0 * nu));
    let shear = (1.0 - 2.0 * nu) / 2.0;
    [
        [1.0 - nu, nu, nu, 0.0, 0.0, 0.0],
        [nu, 1.0 - nu, nu, 0.0, 0.0, 0.0],
        [nu, nu, 1.0 - nu, 0.0, 0.0, 0.0],
        [0.0, 0.0, 0.0, shear, 0.0, 0.0],
        [0.0, 0.0, 0.0, 0.0, shear, 0.0],
        [0.0, 0.0, 0.0, 0.0, 0.0, shear],
    ]
    .map(|row| row.map(|value| value * scale))
}

/// Stiffness matrix of one cube-shaped 8-node hexahedron (2x2x2 Gauss points).
/// Every element in the voxel grid has the same size `h`, so it is computed once.
fn element_stiffness(h: f64, modulus: f64, nu: f64) -> Vec<f64> {
    let d = d_matrix(modulus, nu);
    let signs: [[f64; 3]; 8] = [
        [-1.0, -1.0, -1.0],
        [1.0, -1.0, -1.0],
        [1.0, 1.0, -1.0],
        [-1.0, 1.0, -1.0],
        [-1.0, -1.0, 1.0],
        [1.0, -1.0, 1.0],
        [1.0, 1.0, 1.0],
        [-1.0, 1.0, 1.0],
    ];
    let det_j = (h * h * h) / 8.0;
    let g = 1.0 / 3.0_f64.sqrt();
    let gauss = [-g, g];
    let mut ke = vec![0.0_f64; ELEMENT_DOF * ELEMENT_DOF];
    for &xi in &gauss {
        for &eta in &gauss {
            for &zeta in &gauss {
                let mut b = [[0.0_f64; ELEMENT_DOF]; 6];
                for node in 0..NODES_PER_ELEMENT {
                    let sx = signs[node][0];
                    let sy = signs[node][1];
                    let sz = signs[node][2];
                    let d_xi = (sx * (1.0 + sy * eta) * (1.0 + sz * zeta)) / 8.0;
                    let d_eta = (sy * (1.0 + sx * xi) * (1.0 + sz * zeta)) / 8.0;
                    let d_zeta = (sz * (1.0 + sx * xi) * (1.0 + sy * eta)) / 8.0;
                    let dx = d_xi * (2.0 / h);
                    let dy = d_eta * (2.0 / h);
                    let dz = d_zeta * (2.0 / h);
                    let column = node * 3;
                    b[0][column] = dx;
                    b[1][column + 1] = dy;
                    b[2][column + 2] = dz;
                    b[3][column] = dy;
                    b[3][column + 1] = dx;
                    b[4][column + 1] = dz;
                    b[4][column + 2] = dy;
                    b[5][column] = dz;
                    b[5][column + 2] = dx;
                }
                let mut db = [[0.0_f64; ELEMENT_DOF]; 6];
                for row in 0..6 {
                    for column in 0..ELEMENT_DOF {
                        let mut sum = 0.0;
                        for inner in 0..6 {
                            sum += d[row][inner] * b[inner][column];
                        }
                        db[row][column] = sum;
                    }
                }
                for row in 0..ELEMENT_DOF {
                    for column in 0..ELEMENT_DOF {
                        let mut sum = 0.0;
                        for inner in 0..6 {
                            sum += b[inner][row] * db[inner][column];
                        }
                        ke[row * ELEMENT_DOF + column] += sum * det_j;
                    }
                }
            }
        }
    }
    ke
}

/// Multiply the reduced (free DOF only) matrix by `vector`.
fn apply_matrix(row_start: &[usize], columns: &[u32], values: &[f64], vector: &[f64], out: &mut [f64]) {
    for row in 0..row_start.len() - 1 {
        let mut sum = 0.0;
        for entry in row_start[row]..row_start[row + 1] {
            sum += values[entry] * vector[columns[entry] as usize];
        }
        out[row] = sum;
    }
}

#[inline]
fn js_round(value: f64) -> f64 {
    // JavaScript Math.round: halves go towards +infinity.
    (value + 0.5).floor()
}

fn measure_cells(size: &[f64; 3], cell: f64) -> [usize; 3] {
    [
        (((size[0] / cell).ceil() as i64).max(3)) as usize,
        (((size[1] / cell).ceil() as i64).max(3)) as usize,
        (((size[2] / cell).ceil() as i64).max(3)) as usize,
    ]
}

/// Voxelise a triangle mesh with the same rules as `voxelize` in `fea.ts`:
/// the part is sliced along Y in the XZ grid, and every column is filled
/// between crossing pairs.
///
/// * `triangles`: 9 f64 values per triangle (three corners).
/// * `occupied`: at least `24000` bytes, zeroed here.
/// * `meta`: 9 f64 values: cell size, origin x/y/z, min layer, max layer,
///   cells x/y/z.
///
/// Returns 0 on success, 1 on bad input, 2 when the capacity is too small.
#[no_mangle]
pub extern "C" fn symcad_voxelize(
    triangles_ptr: *const f64,
    triangle_count: usize,
    resolution: f64,
    occupied_ptr: *mut u8,
    occupied_capacity: usize,
    meta_ptr: *mut f64,
) -> i32 {
    if triangles_ptr.is_null() || occupied_ptr.is_null() || meta_ptr.is_null() || triangle_count == 0 {
        return 1;
    }
    let data = unsafe { std::slice::from_raw_parts(triangles_ptr, triangle_count * 9) };
    let meta = unsafe { std::slice::from_raw_parts_mut(meta_ptr, 9) };

    let mut min = [f64::INFINITY; 3];
    let mut max = [f64::NEG_INFINITY; 3];
    for triangle in 0..triangle_count {
        let base = triangle * 9;
        for corner in 0..3 {
            let offset = base + corner * 3;
            for axis in 0..3 {
                let value = data[offset + axis];
                if value < min[axis] {
                    min[axis] = value;
                }
                if value > max[axis] {
                    max[axis] = value;
                }
            }
        }
    }
    if !min[0].is_finite() {
        return 1;
    }
    let size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    let longest = size[0].max(size[1]).max(size[2]).max(0.001);
    let steps = js_round(resolution).max(6.0).min(16.0);
    let mut thinnest = longest;
    for axis in 0..3 {
        if size[axis] > 1e-6 && size[axis] < thinnest {
            thinnest = size[axis];
        }
    }
    let mut cell = (longest / steps).min(thinnest / 2.5).max(0.2);
    let mut cells = measure_cells(&size, cell);
    while cells[0] * cells[1] * cells[2] > 24000 && cell < longest {
        cell *= 1.2;
        cells = measure_cells(&size, cell);
    }
    let [nx, ny, nz] = cells;
    let total = nx * ny * nz;
    if total > occupied_capacity {
        return 2;
    }
    let origin = [min[0] - 0.001, min[1] - 0.001, min[2] - 0.001];
    let occupied = unsafe { std::slice::from_raw_parts_mut(occupied_ptr, total) };
    for value in occupied.iter_mut() {
        *value = 0;
    }

    let mut crossings: Vec<Vec<f64>> = vec![Vec::new(); nx * nz];
    for triangle in 0..triangle_count {
        let base = triangle * 9;
        let a = [data[base], data[base + 1], data[base + 2]];
        let b = [data[base + 3], data[base + 4], data[base + 5]];
        let c = [data[base + 6], data[base + 7], data[base + 8]];
        let normal = [
            (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
            (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
            (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
        ];
        if normal[1].abs() < 1e-9 {
            continue;
        }
        let min_x = a[0].min(b[0]).min(c[0]);
        let max_x = a[0].max(b[0]).max(c[0]);
        let min_z = a[2].min(b[2]).min(c[2]);
        let max_z = a[2].max(b[2]).max(c[2]);
        let from_x = ((min_x - origin[0]) / cell).floor().max(0.0) as i64;
        let to_x = ((max_x - origin[0]) / cell).floor() as i64;
        let to_x = to_x.min(nx as i64 - 1);
        let from_z = ((min_z - origin[2]) / cell).floor().max(0.0) as i64;
        let to_z = ((max_z - origin[2]) / cell).floor() as i64;
        let to_z = to_z.min(nz as i64 - 1);
        if from_x > to_x || from_z > to_z {
            continue;
        }
        for ix in from_x..=to_x {
            for iz in from_z..=to_z {
                let x = origin[0] + (ix as f64 + 0.5) * cell;
                let z = origin[2] + (iz as f64 + 0.5) * cell;
                let det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
                if det.abs() < 1e-12 {
                    continue;
                }
                let l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det;
                let l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det;
                let l3 = 1.0 - l1 - l2;
                if l1 < 0.0 || l2 < 0.0 || l3 < 0.0 {
                    continue;
                }
                let y = a[1] - (normal[0] * (x - a[0]) + normal[2] * (z - a[2])) / normal[1];
                crossings[ix as usize * nz + iz as usize].push(y);
            }
        }
    }

    let mut min_layer = ny as i64;
    let mut max_layer: i64 = -1;
    for ix in 0..nx {
        for iz in 0..nz {
            let list = &mut crossings[ix * nz + iz];
            list.sort_by(|first, second| first.partial_cmp(second).unwrap_or(std::cmp::Ordering::Equal));
            let mut index = 0usize;
            while index + 1 < list.len() {
                let from_y = ((((list[index] - origin[1]) / cell - 0.5).ceil()) as i64).max(0);
                let to_y = ((((list[index + 1] - origin[1]) / cell - 0.5).floor()) as i64).min(ny as i64 - 1);
                if from_y > to_y {
                    // The wall is thinner than one voxel: keep its middle layer.
                    let middle = js_round(((list[index] + list[index + 1]) / 2.0 - origin[1]) / cell - 0.5)
                        .max(0.0)
                        .min(ny as f64 - 1.0) as i64;
                    occupied[(middle as usize * nz + iz) * nx + ix] = 1;
                    if middle < min_layer {
                        min_layer = middle;
                    }
                    if middle > max_layer {
                        max_layer = middle;
                    }
                    index += 2;
                    continue;
                }
                let mut iy = from_y;
                while iy <= to_y {
                    occupied[(iy as usize * nz + iz) * nx + ix] = 1;
                    if iy < min_layer {
                        min_layer = iy;
                    }
                    if iy > max_layer {
                        max_layer = iy;
                    }
                    iy += 1;
                }
                index += 2;
            }
        }
    }

    meta[0] = cell;
    meta[1] = origin[0];
    meta[2] = origin[1];
    meta[3] = origin[2];
    meta[4] = min_layer.max(0) as f64;
    meta[5] = max_layer.max(0) as f64;
    meta[6] = nx as f64;
    meta[7] = ny as f64;
    meta[8] = nz as f64;
    0
}

/// Assemble the global stiffness matrix from 8-node hexahedra and solve
/// `K u = f` with a Jacobi-preconditioned conjugate gradient.
///
/// * `elements`: 8 node indices per element.
/// * `free`: global degrees of freedom that are not fixed.
/// * `forces`: length `dof`, newtons.
/// * `displacement`: length `dof`, written by this function (`mm`).
/// * `stats`: 2 f64 values: iterations, then 1.0 for converged or 0.0.
///
/// Returns 0 on success and 1 on invalid input.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn symcad_solve_static(
    elements_ptr: *const u32,
    element_count: usize,
    node_count: usize,
    h: f64,
    modulus: f64,
    poisson: f64,
    free_ptr: *const u32,
    free_count: usize,
    forces_ptr: *const f64,
    dof: usize,
    tolerance: f64,
    max_iterations: usize,
    displacement_ptr: *mut f64,
    stats_ptr: *mut f64,
) -> i32 {
    if displacement_ptr.is_null() || stats_ptr.is_null() {
        return 1;
    }
    if dof != node_count * 3 || forces_ptr.is_null() {
        return 1;
    }
    if element_count == 0 || elements_ptr.is_null() || !(h > 0.0) {
        return 1;
    }
    if !modulus.is_finite() || !poisson.is_finite() || !(tolerance > 0.0) {
        return 1;
    }
    if free_count > 0 && free_ptr.is_null() {
        return 1;
    }

    let elements = unsafe { std::slice::from_raw_parts(elements_ptr, element_count * NODES_PER_ELEMENT) };
    let free: &[u32] = if free_count > 0 {
        unsafe { std::slice::from_raw_parts(free_ptr, free_count) }
    } else {
        &[]
    };
    let forces = unsafe { std::slice::from_raw_parts(forces_ptr, dof) };
    let displacement_out = unsafe { std::slice::from_raw_parts_mut(displacement_ptr, dof) };
    let stats = unsafe { std::slice::from_raw_parts_mut(stats_ptr, 2) };

    for &global in free {
        if global as usize >= dof {
            return 1;
        }
    }

    for value in displacement_out.iter_mut() {
        *value = 0.0;
    }
    if free_count == 0 {
        stats[0] = 0.0;
        stats[1] = 0.0;
        return 0;
    }

    let count = free_count;
    let mut index = vec![-1i32; dof];
    for (position, &global) in free.iter().enumerate() {
        index[global as usize] = position as i32;
    }

    // Reduced stiffness matrix on the free degrees of freedom only: fixed rows
    // and columns never take part in the solve, so they are skipped here.
    let ke = element_stiffness(h, modulus, poisson);
    let mut rows: Vec<Vec<(u32, f64)>> = vec![Vec::new(); count];
    for element in 0..element_count {
        let base = element * NODES_PER_ELEMENT;
        let mut global = [0u32; ELEMENT_DOF];
        for local in 0..ELEMENT_DOF {
            let node = elements[base + local / 3] as usize;
            if node >= node_count {
                return 1;
            }
            global[local] = (node * 3 + local % 3) as u32;
        }
        for row in 0..ELEMENT_DOF {
            let row_position = index[global[row] as usize];
            if row_position < 0 {
                continue;
            }
            let target = &mut rows[row_position as usize];
            for column in 0..ELEMENT_DOF {
                let column_position = index[global[column] as usize];
                if column_position < 0 {
                    continue;
                }
                let value = ke[row * ELEMENT_DOF + column];
                if value.abs() < 1e-12 {
                    continue;
                }
                target.push((column_position as u32, value));
            }
        }
    }

    let mut values: Vec<f64> = Vec::new();
    let mut columns: Vec<u32> = Vec::new();
    let mut row_start: Vec<usize> = vec![0; count + 1];
    let mut cursor = 0usize;
    for row in 0..count {
        row_start[row] = cursor;
        // Stable sort keeps the element order, so the sums match the TypeScript path.
        rows[row].sort_by_key(|entry| entry.0);
        let list = &rows[row];
        let mut entry_index = 0usize;
        while entry_index < list.len() {
            let column = list[entry_index].0;
            let mut sum = 0.0;
            while entry_index < list.len() && list[entry_index].0 == column {
                sum += list[entry_index].1;
                entry_index += 1;
            }
            columns.push(column);
            values.push(sum);
            cursor += 1;
        }
    }
    row_start[count] = cursor;
    drop(rows);

    let mut b = vec![0.0_f64; count];
    let mut diagonal = vec![0.0_f64; count];
    for row in 0..count {
        b[row] = forces[free[row] as usize];
        for entry in row_start[row]..row_start[row + 1] {
            if columns[entry] as usize == row {
                diagonal[row] = values[entry];
            }
        }
        if diagonal[row] == 0.0 {
            diagonal[row] = 1.0;
        }
    }

    let mut x = vec![0.0_f64; count];
    let mut r = b.clone();
    let mut z = vec![0.0_f64; count];
    let mut p = vec![0.0_f64; count];
    let mut ap = vec![0.0_f64; count];
    for row in 0..count {
        z[row] = r[row] / diagonal[row];
        p[row] = z[row];
    }
    let mut rz = 0.0;
    for row in 0..count {
        rz += r[row] * z[row];
    }
    let mut norm = 0.0;
    for row in 0..count {
        norm += b[row] * b[row];
    }
    norm = norm.sqrt();
    if norm == 0.0 {
        norm = 1.0;
    }

    let mut iterations = 0usize;
    let mut converged = false;
    while iterations < max_iterations {
        apply_matrix(&row_start, &columns, &values, &p, &mut ap);
        let mut p_ap = 0.0;
        for row in 0..count {
            p_ap += p[row] * ap[row];
        }
        if !p_ap.is_finite() || p_ap.abs() < 1e-20 {
            break;
        }
        let alpha = rz / p_ap;
        let mut residual = 0.0;
        for row in 0..count {
            x[row] += alpha * p[row];
            r[row] -= alpha * ap[row];
            residual += r[row] * r[row];
        }
        if residual.sqrt() / norm < tolerance {
            converged = true;
            iterations += 1;
            break;
        }
        for row in 0..count {
            z[row] = r[row] / diagonal[row];
        }
        let mut next = 0.0;
        for row in 0..count {
            next += r[row] * z[row];
        }
        let beta = next / rz;
        rz = next;
        for row in 0..count {
            p[row] = z[row] + beta * p[row];
        }
        iterations += 1;
    }

    for (position, &global) in free.iter().enumerate() {
        displacement_out[global as usize] = x[position];
    }
    stats[0] = iterations as f64;
    stats[1] = if converged { 1.0 } else { 0.0 };
    0
}
