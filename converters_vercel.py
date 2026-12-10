import io
import zipfile
from pathlib import Path

import markdown as md_lib
import pandas as pd
import requests
from bs4 import BeautifulSoup
from docx import Document
from fpdf import FPDF
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from pypdf import PdfReader, PdfWriter


IMAGE_EXTS = {"jpg", "jpeg", "png", "webp", "bmp", "gif", "ico", "tiff", "tif"}
TEXT_EXTS = {"txt", "md", "html", "htm", "csv", "json", "xml", "log"}


def _text_to_pdf_bytes(text: str) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font("Helvetica", size=11)
    safe_text = text.encode("latin-1", "replace").decode("latin-1")
    for line in safe_text.splitlines():
        if not line.strip():
            pdf.ln(5)
        else:
            pdf.multi_cell(0, 6, line)
    raw = pdf.output()
    return bytes(raw) if isinstance(raw, (bytes, bytearray)) else raw.encode("latin-1")


def _extract_pdf_text_bytes(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    chunks = []
    for idx, page in enumerate(reader.pages, start=1):
        txt = page.extract_text() or ""
        chunks.append(f"--- Página {idx} ---\n{txt}")
    return "\n\n".join(chunks).strip()


def _convert_image_bytes(img_bytes: bytes, target_ext: str) -> bytes:
    buf = io.BytesIO()
    if target_ext == "pdf":
        with Image.open(io.BytesIO(img_bytes)) as img:
            rgb = img.convert("RGB")
            rgb.save(buf, "PDF", resolution=150.0)
        return buf.getvalue()

    fmt_map = {
        "jpg": "JPEG",
        "jpeg": "JPEG",
        "png": "PNG",
        "webp": "WEBP",
        "bmp": "BMP",
        "gif": "GIF",
        "ico": "ICO",
        "tiff": "TIFF",
    }
    pil_fmt = fmt_map.get(target_ext)
    if not pil_fmt:
        raise ValueError(f"Formato de imagen no soportado en Vercel: {target_ext}")

    with Image.open(io.BytesIO(img_bytes)) as img:
        if pil_fmt in {"JPEG", "BMP"} and img.mode in {"RGBA", "LA", "P"}:
            bg = Image.new("RGB", img.size, (255, 255, 255))
            if img.mode == "P":
                img = img.convert("RGBA")
            bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
            img = bg
        elif pil_fmt != "PNG" and img.mode == "P":
            img = img.convert("RGB")

        if pil_fmt == "ICO":
            img.save(buf, format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (32, 32)])
        elif pil_fmt == "JPEG":
            img.save(buf, format="JPEG", quality=92, optimize=True)
        else:
            img.save(buf, format=pil_fmt)
    return buf.getvalue()


def convert_bytes(file_bytes: bytes, filename: str, target_format: str) -> tuple[bytes, str]:
    src_ext = Path(filename).suffix.lstrip(".").lower()
    dst_ext = target_format.lstrip(".").lower()
    stem = Path(filename).stem or "convertido"
    out_name = f"{stem}.{dst_ext}"

    if dst_ext == "zip":
        zbuf = io.BytesIO()
        with zipfile.ZipFile(zbuf, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr(filename or "archivo", file_bytes)
        return zbuf.getvalue(), f"{stem}.zip"

    if src_ext == dst_ext:
        return file_bytes, out_name

    if src_ext in IMAGE_EXTS and (dst_ext in IMAGE_EXTS or dst_ext == "pdf"):
        return _convert_image_bytes(file_bytes, dst_ext), out_name

    if src_ext == "pdf":
        if dst_ext == "docx":
            text = _extract_pdf_text_bytes(file_bytes)
            doc = Document()
            for line in text.splitlines():
                doc.add_paragraph(line)
            dbuf = io.BytesIO()
            doc.save(dbuf)
            return dbuf.getvalue(), out_name
        if dst_ext == "txt":
            return _extract_pdf_text_bytes(file_bytes).encode("utf-8"), out_name
        if dst_ext == "html":
            text = _extract_pdf_text_bytes(file_bytes)
            escaped = "\n".join(f"<p>{line}</p>" for line in text.splitlines() if line.strip())
            html = f"<!doctype html><html><head><meta charset='utf-8'><title>{stem}</title></head><body>{escaped}</body></html>"
            return html.encode("utf-8"), out_name
        if dst_ext in {"xlsx", "csv"}:
            text = _extract_pdf_text_bytes(file_bytes)
            rows = [[line] for line in text.splitlines() if line.strip()]
            df = pd.DataFrame(rows, columns=["Contenido"])
            if dst_ext == "csv":
                return df.to_csv(index=False).encode("utf-8-sig"), out_name
            xbuf = io.BytesIO()
            df.to_excel(xbuf, index=False)
            return xbuf.getvalue(), out_name

    if src_ext == "docx":
        doc = Document(io.BytesIO(file_bytes))
        full_text = "\n".join(p.text for p in doc.paragraphs)
        if dst_ext == "pdf":
            return _text_to_pdf_bytes(full_text), out_name
        if dst_ext == "txt":
            return full_text.encode("utf-8"), out_name
        if dst_ext == "html":
            body = "\n".join(f"<p>{p.text}</p>" for p in doc.paragraphs if p.text.strip())
            return f"<!doctype html><html><meta charset='utf-8'><body>{body}</body></html>".encode("utf-8"), out_name

    if src_ext in {"xlsx", "xls", "csv"}:
        df = pd.read_csv(io.BytesIO(file_bytes)) if src_ext == "csv" else pd.read_excel(io.BytesIO(file_bytes))
        if dst_ext == "csv":
            return df.to_csv(index=False).encode("utf-8-sig"), out_name
        if dst_ext == "xlsx":
            xbuf = io.BytesIO()
            df.to_excel(xbuf, index=False)
            return xbuf.getvalue(), out_name
        if dst_ext == "json":
            return df.to_json(orient="records", force_ascii=False, indent=2).encode("utf-8"), out_name
        if dst_ext == "html":
            return f"<!doctype html><html><meta charset='utf-8'><body>{df.to_html(index=False, border=1)}</body></html>".encode("utf-8"), out_name
        if dst_ext == "txt":
            return df.to_string(index=False).encode("utf-8"), out_name
        if dst_ext == "pdf":
            return _text_to_pdf_bytes(df.to_string(index=False)), out_name

    if src_ext in TEXT_EXTS or not src_ext:
        raw_text = file_bytes.decode("utf-8", errors="replace")
        if dst_ext == "txt":
            clean = BeautifulSoup(raw_text, "html.parser").get_text("\n") if src_ext in {"html", "htm"} else raw_text
            return clean.encode("utf-8"), out_name
        if dst_ext == "html":
            if src_ext == "md":
                rendered = md_lib.markdown(raw_text, extensions=["tables", "fenced_code"])
                return f"<!doctype html><html><meta charset='utf-8'><body>{rendered}</body></html>".encode("utf-8"), out_name
            return f"<!doctype html><html><meta charset='utf-8'><body><pre>{raw_text}</pre></body></html>".encode("utf-8"), out_name
        if dst_ext == "docx":
            doc = Document()
            clean = BeautifulSoup(raw_text, "html.parser").get_text("\n") if src_ext in {"html", "htm"} else raw_text
            for line in clean.splitlines():
                doc.add_paragraph(line)
            dbuf = io.BytesIO()
            doc.save(dbuf)
            return dbuf.getvalue(), out_name
        if dst_ext == "pdf":
            clean = BeautifulSoup(raw_text, "html.parser").get_text("\n") if src_ext in {"html", "htm"} else raw_text
            return _text_to_pdf_bytes(clean), out_name

    raise ValueError(
        f"Conversión .{src_ext} → .{dst_ext} no disponible en entorno serverless de Vercel. "
        "Usa imágenes, PDF, DOCX, XLSX/CSV, TXT/MD/HTML/JSON o ZIP."
    )


def remove_watermark_bytes(img_bytes: bytes, filename: str, strength: int = 24) -> tuple[bytes, str]:
    with Image.open(io.BytesIO(img_bytes)) as img:
        orig_mode = img.mode
        rgb = img.convert("RGB")
        w, h = rgb.size
        blurred = rgb.filter(ImageFilter.GaussianBlur(radius=max(1.0, strength / 12.0)))
        px_orig = rgb.load()
        px_blur = blurred.load()
        out = Image.new("RGB", (w, h))
        px_out = out.load()

        threshold = max(8, min(90, strength))
        for y in range(h):
            for x in range(w):
                r1, g1, b1 = px_orig[x, y]
                r2, g2, b2 = px_blur[x, y]
                lum = (r1 + g1 + b1) / 3.0
                if lum > 175 and abs(r1 - r2) < threshold and abs(g1 - g2) < threshold:
                    px_out[x, y] = (r2, g2, b2)
                else:
                    px_out[x, y] = (r1, g1, b1)

        out = ImageOps.autocontrast(out, cutoff=0.3)
        ext = Path(filename).suffix.lstrip(".").lower()
        if ext not in {"jpg", "jpeg", "png", "webp"}:
            ext = "png"
        buf = io.BytesIO()
        if ext in {"jpg", "jpeg"}:
            out.save(buf, format="JPEG", quality=94)
            out_ext = "jpg"
        else:
            if orig_mode == "RGBA":
                out = out.convert("RGBA")
            out.save(buf, format=ext.upper())
            out_ext = ext
        return buf.getvalue(), f"{Path(filename).stem}_sin_marca.{out_ext}"


def remove_background_bytes(img_bytes: bytes, filename: str, bg_color: str = "transparent") -> tuple[bytes, str]:
    with Image.open(io.BytesIO(img_bytes)) as img:
        rgba = img.convert("RGBA")
        w, h = rgba.size
        work = rgba.copy()
        px = work.load()
        bg_ref = px[0, 0][:3]
        tol = 36

        def similar(c1, c2):
            return abs(c1[0] - c2[0]) <= tol and abs(c1[1] - c2[1]) <= tol and abs(c1[2] - c2[2]) <= tol

        visited = bytearray(w * h)
        stack = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
        while stack:
            x, y = stack.pop()
            if x < 0 or y < 0 or x >= w or y >= h:
                continue
            idx = y * w + x
            if visited[idx]:
                continue
            visited[idx] = 1
            r, g, b, a = px[x, y]
            if similar((r, g, b), bg_ref):
                px[x, y] = (r, g, b, 0)
                stack.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])

        buf = io.BytesIO()
        stem = Path(filename).stem or "imagen"
        if bg_color == "white":
            canvas = Image.new("RGBA", work.size, (255, 255, 255, 255))
            canvas.alpha_composite(work)
            canvas.convert("RGB").save(buf, format="JPEG", quality=94)
            return buf.getvalue(), f"{stem}_fondo_blanco.jpg"

        work.save(buf, format="PNG")
        return buf.getvalue(), f"{stem}_sin_fondo.png"


def merge_pdfs_bytes(pdf_list: list[bytes]) -> tuple[bytes, str]:
    writer = PdfWriter()
    for pbytes in pdf_list:
        reader = PdfReader(io.BytesIO(pbytes))
        for page in reader.pages:
            writer.add_page(page)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue(), "PDF_Combinado.pdf"


def cut_pdf_bytes(pdf_bytes: bytes, filename: str, pages_spec: str) -> tuple[bytes, str]:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    num_pages = len(reader.pages)
    selected = set()
    for token in (pages_spec or "").split(","):
        token = token.strip()
        if not token:
            continue
        if "-" in token:
            a, b = token.split("-", 1)
            try:
                start = max(1, int(a))
                end = min(num_pages, int(b))
                for pg in range(start, end + 1):
                    selected.add(pg - 1)
            except ValueError:
                continue
        else:
            try:
                pg = int(token)
                if 1 <= pg <= num_pages:
                    selected.add(pg - 1)
            except ValueError:
                continue
    if not selected:
        selected.add(0)

    writer = PdfWriter()
    for idx in sorted(selected):
        writer.add_page(reader.pages[idx])
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue(), f"{Path(filename).stem}_cortado.pdf"


def crop_image_bytes(img_bytes: bytes, filename: str, left_pct: float, top_pct: float, right_pct: float, bottom_pct: float) -> tuple[bytes, str]:
    with Image.open(io.BytesIO(img_bytes)) as img:
        w, h = img.size
        x1 = max(0, min(w - 1, int(w * (left_pct / 100.0))))
        y1 = max(0, min(h - 1, int(h * (top_pct / 100.0))))
        x2 = max(x1 + 1, min(w, int(w * (right_pct / 100.0))))
        y2 = max(y1 + 1, min(h, int(h * (bottom_pct / 100.0))))
        cropped = img.crop((x1, y1, x2, y2))
        ext = Path(filename).suffix.lstrip(".").lower()
        if ext not in {"jpg", "jpeg", "png", "webp"}:
            ext = "png"
        buf = io.BytesIO()
        pil_fmt = "JPEG" if ext in {"jpg", "jpeg"} else ext.upper()
        if pil_fmt == "JPEG" and cropped.mode in {"RGBA", "P"}:
            cropped = cropped.convert("RGB")
        cropped.save(buf, format=pil_fmt)
        out_ext = "jpg" if ext in {"jpg", "jpeg"} else ext
        return buf.getvalue(), f"{Path(filename).stem}_recortado.{out_ext}"


def build_dni_sheet_bytes(
    front_bytes: bytes,
    back_bytes: bytes | None,
    layout_mode: str,
    holder_name: str,
    dni_number: str,
) -> tuple[bytes, str]:
    sheet_w, sheet_h = 2480, 3508
    sheet = Image.new("RGB", (sheet_w, sheet_h), (255, 255, 255))
    draw = ImageDraw.Draw(sheet)

    if layout_mode == "side_by_side":
        card_w, card_h = 1080, 680
        front_pos = (110, 420)
        back_pos = (1290, 420)
    else:
        card_w, card_h = 1011, 638
        front_pos = (734, 420)
        back_pos = (734, 1220)

    def prepare_card(raw_b: bytes) -> Image.Image:
        with Image.open(io.BytesIO(raw_b)) as im:
            rgb = im.convert("RGB")
            fitted = ImageOps.contain(rgb, (card_w, card_h))
            box = Image.new("RGB", (card_w, card_h), (255, 255, 255))
            box.paste(fitted, ((card_w - fitted.width) // 2, (card_h - fitted.height) // 2))
            return box

    sheet.paste(prepare_card(front_bytes), front_pos)
    draw.rectangle(
        [front_pos[0] - 4, front_pos[1] - 4, front_pos[0] + card_w + 4, front_pos[1] + card_h + 4],
        outline=(148, 163, 184),
        width=3,
    )
    draw.text((front_pos[0], front_pos[1] - 34), "ANVERSO (FRENTE)", fill=(15, 23, 42))

    if back_bytes:
        sheet.paste(prepare_card(back_bytes), back_pos)
        draw.rectangle(
            [back_pos[0] - 4, back_pos[1] - 4, back_pos[0] + card_w + 4, back_pos[1] + card_h + 4],
            outline=(148, 163, 184),
            width=3,
        )
        draw.text((back_pos[0], back_pos[1] - 34), "REVERSO (DORSO)", fill=(15, 23, 42))

    header_info = "FORMATO DNI LISTO PARA IMPRESIÓN (A4)"
    if holder_name or dni_number:
        header_info += f"  |  {holder_name.strip()}  {dni_number.strip()}".strip()
    draw.text((160, 140), header_info, fill=(30, 41, 59))

    buf = io.BytesIO()
    sheet.save(buf, format="PDF", resolution=300.0)
    clean_dni = "".join(ch for ch in (dni_number or "") if ch.isalnum()) or "Documento"
    return buf.getvalue(), f"DNI_{clean_dni}.pdf"


def fetch_url_bytes(url: str) -> tuple[bytes, str]:
    resp = requests.get(url, timeout=25, headers={"User-Agent": "Mozilla/5.0"})
    resp.raise_for_status()
    parsed_name = Path(url.split("?")[0]).name or "descarga_web.html"
    if "." not in parsed_name:
        parsed_name += ".html"
    return resp.content, parsed_name