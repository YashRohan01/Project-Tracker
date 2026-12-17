from app.common.errors.exceptions import ValidationError


def data_url_byte_size(data_url: str, max_bytes: int) -> int:
    """Validates an uploaded file sent as a `data:` URL (what the browser's
    FileReader.readAsDataURL produces) and returns its real decoded size.

    The size is measured here rather than taken from the client, whose claimed
    size can't be trusted. Anything that isn't a `data:` URL (e.g. a
    `javascript:` link smuggled in as a "file") is rejected.
    """
    if not data_url.startswith("data:"):
        raise ValidationError("Attachments must be uploaded as a data URL.")
    header, sep, payload = data_url.partition(",")
    if not sep:
        size = 0  # "data:" alone is what the browser produces for an empty file
    elif header.endswith(";base64"):
        size = len(payload) * 3 // 4 - payload[-2:].count("=")
    else:
        size = len(payload.encode("utf-8"))
    if size > max_bytes:
        raise ValidationError(f"Attachment exceeds the {max_bytes // (1024 * 1024)}MB limit.")
    return size
