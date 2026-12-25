"""Lesson materials: the teacher's own folder in the file panel, read by the LMS.

The file panel owns ``/srv/files/teachers/<teacher>/<class>-<subject>`` and the
LMS mounts that same tree read-only. Teachers upload once (web or FTP) and the
folder is the lesson's folder for the whole year, so there is nothing to upload
again for session 2, 3, …

Pupils reach the same files through the lesson's permanent guest link. A file is
addressed by its relative path plus an HMAC signature, so a hand-edited URL
cannot read another lesson's folder.
"""

import hashlib
import hmac
import logging
import os
from pathlib import Path

from django.conf import settings
from django.http import FileResponse

from apps.core.exceptions import DomainError
from apps.core.text import to_persian_digits

logger = logging.getLogger(__name__)

MAX_ITEMS = 300
MAX_DEPTH = 4

KIND_BY_EXT = {
    "jpg": "image", "jpeg": "image", "png": "image", "gif": "image", "webp": "image", "svg": "image",
    "bmp": "image", "avif": "image", "heic": "image",
    "mp4": "video", "mkv": "video", "mov": "video", "avi": "video", "webm": "video", "m4v": "video",
    "mp3": "audio", "wav": "audio", "ogg": "audio", "m4a": "audio", "flac": "audio", "aac": "audio",
    "pdf": "pdf",
    "doc": "doc", "docx": "doc", "odt": "doc", "rtf": "doc", "txt": "doc", "md": "doc",
    "xls": "sheet", "xlsx": "sheet", "csv": "sheet", "ods": "sheet",
    "ppt": "slide", "pptx": "slide", "odp": "slide",
    "zip": "archive", "rar": "archive", "7z": "archive", "tar": "archive", "gz": "archive",
}

MIME_BY_EXT = {
    "mp4": "video/mp4", "m4v": "video/mp4", "webm": "video/webm", "mkv": "video/x-matroska",
    "mov": "video/quicktime", "avi": "video/x-msvideo",
    "mp3": "audio/mpeg", "wav": "audio/wav", "ogg": "audio/ogg", "m4a": "audio/mp4",
    "flac": "audio/flac",
    "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif",
    "webp": "image/webp", "bmp": "image/bmp", "avif": "image/avif",
    "pdf": "application/pdf", "txt": "text/plain; charset=utf-8", "csv": "text/csv; charset=utf-8",
    "json": "application/json; charset=utf-8",
    "doc": "application/msword",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xls": "application/vnd.ms-excel",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "ppt": "application/vnd.ms-powerpoint",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "zip": "application/zip", "rar": "application/vnd.rar", "7z": "application/x-7z-compressed",
}

# Only these may be shown inside the browser tab. Anything that can run script
# (html, svg, xml) is forced to download, never rendered on our origin.
INLINE_EXT = {
    "pdf", "txt", "md", "jpg", "jpeg", "png", "gif", "webp", "bmp", "avif",
    "mp3", "wav", "ogg", "m4a", "mp4", "webm", "mkv", "mov",
}


def _ext(name):
    index = str(name).rfind(".")
    return str(name)[index + 1 :].lower() if index > 0 else ""


def kind_of(name):
    return KIND_BY_EXT.get(_ext(name), "other")


def _root():
    return Path(settings.FILES_ROOT).resolve()


def _inside(root, candidate):
    """Resolve ``candidate`` under ``root`` and refuse anything that escapes it."""
    try:
        base = (root / candidate).resolve()
    except OSError:
        return None
    if base == root or root not in base.parents:
        return None
    return base


def lesson_folder(offering):
    """Which folder to show for this lesson, or None when there is nothing to show.

    The intended layout is ``<teacher>/<class>-<subject>``, but teachers keep
    uploading straight into their own home folder, so that sub-folder often does
    not exist. Falling back to the home folder means a lesson still shows the
    teacher's files instead of an empty list.
    """
    root = _root()
    for candidate in (offering.files_path, offering.teacher.username):
        base = _inside(root, candidate) if candidate else None
        if base is None:
            continue
        try:
            if base.is_dir():
                return base
        except OSError:
            continue
    return None


def offering_dir(offering):
    """The folder that belongs to this lesson, or None when it is missing."""
    return lesson_folder(offering)


def signature(offering, relpath):
    raw = f"materials:{offering.pk}:{relpath}".encode("utf-8")
    return hmac.new(settings.SECRET_KEY.encode("utf-8"), raw, hashlib.sha256).hexdigest()[:40]


def verify(offering, relpath, token):
    if not relpath:
        return False
    return hmac.compare_digest(signature(offering, relpath), str(token or ""))


def list_files(offering):
    """Every file in the lesson folder, bounded so a huge tree cannot stall a request."""
    base = offering_dir(offering)
    if base is None:
        return []

    depth_of_base = len(base.parts)
    items = []
    for current, dirs, files in os.walk(base, followlinks=False):
        here = Path(current)
        if len(here.parts) - depth_of_base >= MAX_DEPTH:
            dirs[:] = []
        dirs[:] = sorted(
            d for d in dirs
            if not d.startswith(".") and d != "_deleted" and not os.path.islink(os.path.join(current, d))
        )
        for name in sorted(files):
            if name.startswith("."):
                continue
            full = here / name
            if full.is_symlink():
                continue
            try:
                stat = full.stat()
            except OSError:
                continue
            rel = full.relative_to(base).as_posix()
            items.append(
                {
                    "path": rel,
                    "name": name,
                    "folder": os.path.dirname(rel).replace("\\", "/"),
                    "size": stat.st_size,
                    "modified": stat.st_mtime,
                    "kind": kind_of(name),
                }
            )
            if len(items) >= MAX_ITEMS:
                return sorted(items, key=lambda item: item["path"])
    return sorted(items, key=lambda item: item["path"])


def resolve_file(offering, relpath):
    """Map a signed relative path to a real file, or None if it escapes the folder."""
    base = offering_dir(offering)
    rel = str(relpath or "").replace("\\", "/").strip("/")
    if base is None or not rel or ".." in rel.split("/"):
        return None
    target = (base / rel).resolve()
    if target == base or base not in target.parents:
        return None
    try:
        if target.is_symlink() or not target.is_file():
            return None
    except OSError:
        return None
    return target


def file_response(path):
    """Stream one lesson file with a safe content type and no script execution."""
    name = path.name
    ext = _ext(name)
    inline = ext in INLINE_EXT
    response = FileResponse(
        open(path, "rb"),
        as_attachment=not inline,
        filename=name,
        content_type=MIME_BY_EXT.get(ext, "application/octet-stream"),
    )
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "private, max-age=0, must-revalidate"
    if not inline:
        response["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return response


def file_entry(offering, item, url_builder):
    return {
        "name": item["name"],
        "folder": item["folder"],
        "path": item["path"],
        "size": item["size"],
        "sizeLabel": human_size(item["size"]),
        "kind": item["kind"],
        "url": url_builder(offering, item["path"]),
    }


def human_size(size):
    size = int(size or 0)
    if size < 1024:
        return f"{to_persian_digits(size)} بایت"
    if size < 1024 * 1024:
        return f"{to_persian_digits(round(size / 1024))} کیلوبایت"
    if size < 1024 * 1024 * 1024:
        return f"{to_persian_digits(round(size / 1024 / 1024, 1))} مگابایت"
    return f"{to_persian_digits(round(size / 1024 / 1024 / 1024, 1))} گیگابایت"


def bad_link():
    return DomainError("این فایل در دسترس نیست.", code="invalid_file", status_code=404)
