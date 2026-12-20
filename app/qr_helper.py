"""Pure-Python ISO/IEC 18004 QR Code SVG generator (Versions 1-4, ECC Level L, Byte Mode)."""

from typing import List, Tuple

# Capacity (data codewords) and ECC codewords for QR Versions 1..4 at Level L
_VERSION_SPECS = {
    1: (21, 19, 7, []),
    2: (25, 34, 10, [6, 18]),
    3: (29, 55, 15, [6, 22]),
    4: (33, 80, 20, [6, 26]),
}

# Precomputed Format Information 15-bit strings for Level L (01) across masks 0..7
_FORMAT_BITS_L = [
    0x77C4,
    0x72F3,
    0x7DAA,
    0x789D,
    0x662F,
    0x6318,
    0x6C41,
    0x6976,
]


def _gf_mul(a: int, b: int) -> int:
    """Multiply two bytes in GF(256) with primitive polynomial 0x11D."""
    res = 0
    for _ in range(8):
        if b & 1:
            res ^= a
        hi = a & 0x80
        a = (a << 1) & 0xFF
        if hi:
            a ^= 0x1D
        b >>= 1
    return res


def _rs_generator_poly(degree: int) -> List[int]:
    """Compute Reed-Solomon generator polynomial coefficients for given ECC degree."""
    poly = [1]
    root = 1
    for _ in range(degree):
        next_poly = [0] * (len(poly) + 1)
        for i, coeff in enumerate(poly):
            next_poly[i] ^= coeff
            next_poly[i + 1] ^= _gf_mul(coeff, root)
        poly = next_poly
        root = _gf_mul(root, 2)
    return poly


def _rs_remainder(data: List[int], ecc_len: int) -> List[int]:
    """Compute Reed-Solomon error-correction bytes for a data codeword block."""
    gen = _rs_generator_poly(ecc_len)
    rem = [0] * ecc_len
    for byte in data:
        factor = byte ^ rem[0]
        rem = rem[1:] + [0]
        for i in range(ecc_len):
            rem[i] ^= _gf_mul(gen[i + 1], factor)
    return rem


def _encode_codewords(payload: bytes) -> Tuple[int, List[int]]:
    """Select smallest QR version (1..4) and build data + Reed-Solomon ECC codewords."""
    length = len(payload)
    version = 0
    for ver, (_, data_cap, _, _) in _VERSION_SPECS.items():
        if length + 2 <= data_cap:
            version = ver
            break
    if version == 0:
        raise ValueError("URL too long for compact QR versions 1-4.")

    _, data_cap, ecc_len, _ = _VERSION_SPECS[version]
    bits: List[int] = []

    def push_bits(val: int, count: int) -> None:
        for shift in range(count - 1, -1, -1):
            bits.append((val >> shift) & 1)

    # Byte mode indicator (0100) + 8-bit character count
    push_bits(0b0100, 4)
    push_bits(length, 8)
    for b in payload:
        push_bits(b, 8)

    # Terminator (up to 4 zeros) + byte alignment
    max_bits = data_cap * 8
    push_bits(0, min(4, max_bits - len(bits)))
    while len(bits) % 8 != 0:
        bits.append(0)

    codewords = [
        int("".join(str(b) for b in bits[i : i + 8]), 2)
        for i in range(0, len(bits), 8)
    ]

    pad_bytes = [0xEC, 0x11]
    pad_idx = 0
    while len(codewords) < data_cap:
        codewords.append(pad_bytes[pad_idx % 2])
        pad_idx += 1

    ecc = _rs_remainder(codewords, ecc_len)
    return version, codewords + ecc


def _place_finder(grid: List[List[int]], reserved: List[List[bool]], r0: int, c0: int) -> None:
    """Draw a 7x7 QR finder pattern and surrounding white separator."""
    size = len(grid)
    for dr in range(-1, 8):
        for dc in range(-1, 8):
            r, c = r0 + dr, c0 + dc
            if 0 <= r < size and 0 <= c < size:
                in_outer = 0 <= dr <= 6 and 0 <= dc <= 6
                on_border = dr in (0, 6) or dc in (0, 6)
                in_core = 2 <= dr <= 4 and 2 <= dc <= 4
                grid[r][c] = 1 if (in_outer and (on_border or in_core)) else 0
                reserved[r][c] = True


def _place_alignment(grid: List[List[int]], reserved: List[List[bool]], cr: int, cc: int) -> None:
    """Draw a 5x5 QR alignment pattern if it does not overlap finder patterns."""
    if reserved[cr][cc]:
        return
    for dr in range(-2, 3):
        for dc in range(-2, 3):
            dist = max(abs(dr), abs(dc))
            grid[cr + dr][cc + dc] = 1 if dist in (0, 2) else 0
            reserved[cr + dr][cc + dc] = True


def _write_format_bits(grid: List[List[int]], mask_id: int) -> None:
    """Write the 15 BCH-protected format bits around the three finder patterns."""
    size = len(grid)
    fmt = _FORMAT_BITS_L[mask_id]
    bits = [(fmt >> i) & 1 for i in range(15)]

    # Top-left horizontal & vertical strips (bits 14 down to 0)
    coords_tl = [
        (8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8),
        (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8),
    ]
    for idx, (r, c) in enumerate(coords_tl):
        grid[r][c] = bits[14 - idx]

    # Bottom-left vertical + top-right horizontal strips
    for i in range(7):
        grid[size - 1 - i][8] = bits[14 - i]
    for i in range(8):
        grid[8][size - 8 + i] = bits[7 - i]


def build_qr_matrix(text: str, mask_id: int = 0) -> List[List[int]]:
    """Build a complete scannable 2D binary QR matrix (1 = dark module, 0 = light module)."""
    version, codewords = _encode_codewords(text.encode("utf-8"))
    size, _, _, align_coords = _VERSION_SPECS[version]

    grid = [[0] * size for _ in range(size)]
    reserved = [[False] * size for _ in range(size)]

    _place_finder(grid, reserved, 0, 0)
    _place_finder(grid, reserved, 0, size - 7)
    _place_finder(grid, reserved, size - 7, 0)

    for ar in align_coords:
        for ac in align_coords:
            _place_alignment(grid, reserved, ar, ac)

    # Timing patterns on row 6 and col 6
    for i in range(8, size - 8):
        if not reserved[6][i]:
            grid[6][i] = 1 if i % 2 == 0 else 0
            reserved[6][i] = True
        if not reserved[i][6]:
            grid[i][6] = 1 if i % 2 == 0 else 0
            reserved[i][6] = True

    # Dark module and reserved format information areas
    grid[size - 8][8] = 1
    reserved[size - 8][8] = True
    for i in range(9):
        reserved[8][i] = True
        reserved[i][8] = True
    for i in range(8):
        reserved[8][size - 1 - i] = True
        reserved[size - 1 - i][8] = True

    # Convert all codewords to bit stream and place in upward/downward 2-column zig-zag
    bit_stream: List[int] = []
    for cw in codewords:
        for shift in range(7, -1, -1):
            bit_stream.append((cw >> shift) & 1)

    bit_idx = 0
    upward = True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if upward else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not reserved[r][c]:
                    val = bit_stream[bit_idx] if bit_idx < len(bit_stream) else 0
                    bit_idx += 1
                    if mask_id == 0 and (r + c) % 2 == 0:
                        val ^= 1
                    grid[r][c] = val
        upward = not upward
        col -= 2

    _write_format_bits(grid, mask_id=mask_id)
    return grid


def generate_qr_svg(text: str, quiet_zone: int = 3) -> str:
    """Render a crisp vector SVG QR code string suitable for dark or light modals."""
    matrix = build_qr_matrix(text, mask_id=0)
    n = len(matrix)
    total = n + quiet_zone * 2
    rects: List[str] = []
    for r in range(n):
        for c in range(n):
            if matrix[r][c]:
                rects.append(f'<rect x="{c + quiet_zone}" y="{r + quiet_zone}" width="1" height="1"/>')

    body = "".join(rects)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'shape-rendering="crispEdges">'
        f'<rect width="{total}" height="{total}" rx="2" fill="#ffffff"/>'
        f'<g fill="#090d16">{body}</g></svg>'
    )
