"""HTML and plain-text bodies for notification emails."""

import html as html_lib
from typing import Optional

from app.common.config.settings import get_settings


def _e(value: object) -> str:
    """Escapes a user-written value (ticket titles, names, ...) so nobody can
    put links or markup into mail this app sends."""
    return html_lib.escape(str(value), quote=True)


def render_email(
    *,
    recipient_name: str,
    headline: str,
    intro: str,
    details: list[tuple[str, str]],
    action_url: str,
    action_text: str,
    quote: Optional[str] = None,
) -> tuple[str, str]:
    """(html, text). Every argument is plain text; escaping happens here."""
    app_name = get_settings().app_name
    rows = "".join(
        f'<tr><td style="padding:6px 16px 6px 0;color:#64748b;white-space:nowrap;vertical-align:top">{_e(label)}</td>'
        f'<td style="padding:6px 0;color:#0f172a;font-weight:600">{_e(value)}</td></tr>'
        for label, value in details
    )
    quote_html = (
        '<div style="margin:0 0 20px;padding:12px 14px;border-left:3px solid #0d9488;background:#f1f5f9;color:#0f172a">'
        + _e(quote).replace("\n", "<br>")
        + "</div>"
        if quote
        else ""
    )
    html = f"""<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:32px 16px;background:#f1f5f9;font-family:'Segoe UI',system-ui,sans-serif;font-size:14px;line-height:1.5">
  <table role="presentation" align="center" width="520" cellspacing="0" cellpadding="0" style="width:100%;max-width:520px;background:#ffffff;border:1px solid #e2e8f0">
    <tr><td style="padding:28px">
      <p style="margin:0 0 20px;color:#0f766e;font-weight:700">{_e(app_name)}</p>
      <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#0f172a">{_e(headline)}</h1>
      <p style="margin:0 0 20px;color:#334155">Hi {_e(recipient_name)}, {_e(intro)}</p>
      {quote_html}
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;font-size:14px">{rows}</table>
      <a href="{_e(action_url)}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#ffffff;font-weight:600;text-decoration:none">{_e(action_text)}</a>
    </td></tr>
  </table>
</body>
</html>"""
    lines = [f"Hi {recipient_name},", "", intro[:1].upper() + intro[1:], ""]
    if quote:
        lines += [quote, ""]
    lines += [f"- {label}: {value}" for label, value in details]
    lines += ["", f"{action_text}: {action_url}", "", f"-- {app_name}"]
    return html, "\n".join(lines)
