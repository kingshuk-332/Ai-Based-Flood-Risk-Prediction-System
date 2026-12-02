"""Transactional email service for password reset and notifications."""
from __future__ import annotations

import html
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from urllib.parse import quote as url_quote

import anyio

from backend.config import get_settings

logger = logging.getLogger("services.email")


def _sanitize_single_line(value: str) -> str:
    """Strip CR/LF/NUL and other control characters to prevent header/log injection."""
    return "".join(ch for ch in value if ch >= " " and ch != "\x7f").strip()


def _send_smtp_sync(to_email: str, subject: str, text_body: str, html_body: str) -> bool:
    settings = get_settings()
    safe_to_email = _sanitize_single_line(to_email)
    safe_subject = _sanitize_single_line(subject)

    if not settings.SMTP_HOST:
        # Never log text_body or reset URLs containing secret reset tokens.
        logger.info(
            "[EMAIL SIMULATION] SMTP not configured. Simulated email generated for To: %s | Subject: %s (reset token redacted)",
            safe_to_email,
            safe_subject,
        )
        return True

    msg = MIMEMultipart("alternative")
    msg["Subject"] = safe_subject
    msg["From"] = f"{_sanitize_single_line(settings.EMAILS_FROM_NAME)} <{_sanitize_single_line(settings.EMAILS_FROM_EMAIL)}>"
    msg["To"] = safe_to_email

    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        if settings.SMTP_PORT == 465:
            server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10)
        else:
            server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10)
            if settings.SMTP_TLS:
                server.starttls()

        if settings.SMTP_USER and settings.SMTP_PASSWORD:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)

        server.send_message(msg)
        server.quit()
        logger.info("Email successfully sent to %s via %s:%d", safe_to_email, settings.SMTP_HOST, settings.SMTP_PORT)
        return True
    except (smtplib.SMTPException, OSError) as exc:
        logger.error("Failed to send email to %s via SMTP: %s", safe_to_email, exc)
        return False


async def send_password_reset_email(to_email: str, username: str, reset_token: str) -> bool:
    """Send a transactional password reset email with HTML-escaped values and redacted logs."""
    settings = get_settings()
    safe_to_email = _sanitize_single_line(to_email)
    safe_username_text = _sanitize_single_line(username)
    safe_token = url_quote(_sanitize_single_line(reset_token), safe="._-")

    frontend_base = _sanitize_single_line(settings.FRONTEND_URL).rstrip("/")
    reset_url = f"{frontend_base}/reset-password?token={safe_token}"

    escaped_username = html.escape(safe_username_text, quote=True)
    escaped_reset_url = html.escape(reset_url, quote=True)

    subject = "FloodGuard Assam — Password Reset Request"

    text_body = f"""Hello {safe_username_text},

You recently requested to reset your password for FloodGuard Assam AI Flood Risk Platform.

Please use the following link to reset your password (valid for 15 minutes):
{reset_url}

If you did not request a password reset, you can safely ignore this email.

— FloodGuard Assam Disaster Response Administration
"""

    html_body = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #061B16; color: #E5ECE9; padding: 20px; }}
    .container {{ max-width: 540px; margin: 0 auto; background: #0B2922; border: 1px solid #14473B; border-radius: 12px; padding: 28px; }}
    .header {{ font-size: 20px; font-weight: bold; color: #06B6D4; margin-bottom: 16px; }}
    .button {{ display: inline-block; background: linear-gradient(135deg, #06B6D4, #059669); color: #FFFFFF !important; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; margin: 20px 0; }}
    .footer {{ font-size: 11px; color: #7E9E95; border-top: 1px solid #14473B; margin-top: 24px; padding-top: 12px; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">FloodGuard Assam</div>
    <p>Hello <strong>{escaped_username}</strong>,</p>
    <p>You requested a password reset for your FloodGuard Assam account.</p>
    <p>Click the button below to choose a new password. This link will expire in 15 minutes.</p>
    <div>
      <a href="{escaped_reset_url}" class="button">Reset Your Password</a>
    </div>
    <p style="font-size: 12px; color: #7E9E95;">If the button above does not work, copy and paste this link into your browser:<br>
    <a href="{escaped_reset_url}" style="color: #06B6D4; word-break: break-all;">{escaped_reset_url}</a></p>
    <div class="footer">
      If you did not make this request, please disregard this email. Your password will remain unchanged.
    </div>
  </div>
</body>
</html>"""

    return await anyio.to_thread.run_sync(_send_smtp_sync, safe_to_email, subject, text_body, html_body)
