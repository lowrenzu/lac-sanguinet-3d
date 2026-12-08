"""Optimise les textures WebP embarquées d'un fichier GLB sans toucher à la géométrie Draco ni aux instances GPU."""
import io
import json
import os
import shutil
import struct
import sys
from PIL import Image


def shrink_glb_images(src_path: str, dst_path: str, max_dim: int = 512, quality: int = 76):
    with open(src_path, "rb") as f:
        data = f.read()

    magic, version, total_len = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, "Not a GLB file"

    json_len, json_type = struct.unpack_from("<II", data, 12)
    assert json_type == 0x4E4F534A
    gltf = json.loads(data[20 : 20 + json_len].decode("utf-8"))

    bin_off = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<II", data, bin_off)
    assert bin_type == 0x004E4942
    bin_data = data[bin_off + 8 : bin_off + 8 + bin_len]

    bvs = gltf.get("bufferViews", [])
    imgs = gltf.get("images", [])
    img_bv_indices = {im["bufferView"] for im in imgs if "bufferView" in im}

    # Reconstruct binary buffer preserving every non-image bufferView verbatim and replacing image bufferViews
    new_chunks = []
    cur_off = 0
    orig_img_bytes = 0
    new_img_bytes = 0

    for i, bv in enumerate(bvs):
        bo = bv.get("byteOffset", 0)
        bl = bv["byteLength"]
        raw = bin_data[bo : bo + bl]

        if i in img_bv_indices:
            orig_img_bytes += bl
            try:
                im = Image.open(io.BytesIO(raw))
                w, h = im.size
                if max(w, h) > max_dim:
                    scale = max_dim / float(max(w, h))
                    nw = max(16, int(round(w * scale)))
                    nh = max(16, int(round(h * scale)))
                    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                im.save(buf, format="WEBP", quality=quality, method=6)
                out_raw = buf.getvalue()
                # Only keep re-encoded if smaller (or resized)
                if len(out_raw) < len(raw) or max(w, h) > max_dim:
                    raw = out_raw
            except Exception as e:
                print(f"  [WARN] image bv {i}: {e}")
            new_img_bytes += len(raw)

        # 4-byte align
        pad = (4 - (cur_off % 4)) % 4
        if pad:
            new_chunks.append(b"\x00" * pad)
            cur_off += pad

        bv["byteOffset"] = cur_off
        bv["byteLength"] = len(raw)
        new_chunks.append(raw)
        cur_off += len(raw)

    pad = (4 - (cur_off % 4)) % 4
    if pad:
        new_chunks.append(b"\x00" * pad)
        cur_off += pad

    new_bin = b"".join(new_chunks)
    if gltf.get("buffers"):
        gltf["buffers"][0]["byteLength"] = len(new_bin)

    for im in imgs:
        if "bufferView" in im:
            im["mimeType"] = "image/webp"

    new_json = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    jpad = (4 - (len(new_json) % 4)) % 4
    new_json += b" " * jpad

    out_total = 12 + 8 + len(new_json) + 8 + len(new_bin)
    tmp_path = dst_path + ".tmp"
    with open(tmp_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, version, out_total))
        f.write(struct.pack("<II", len(new_json), 0x4E4F534A))
        f.write(new_json)
        f.write(struct.pack("<II", len(new_bin), 0x004E4942))
        f.write(new_bin)
    os.replace(tmp_path, dst_path)
    print(
        f"[OK] {os.path.basename(dst_path)}: {len(data)/1024:.1f} KB -> {out_total/1024:.1f} KB "
        f"(imgs {orig_img_bytes/1024:.1f} -> {new_img_bytes/1024:.1f} KB, max={max_dim}px q={quality})"
    )


if __name__ == "__main__":
    src = sys.argv[1]
    dst = sys.argv[2]
    max_dim = int(sys.argv[3]) if len(sys.argv) > 3 else 512
    quality = int(sys.argv[4]) if len(sys.argv) > 4 else 76
    shrink_glb_images(src, dst, max_dim=max_dim, quality=quality)
