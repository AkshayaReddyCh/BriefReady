# BriefReady — Branded Email Templates

## 1. Supabase Auth — Confirm Signup
**Subject**: `Confirm your BriefReady account`

```html
<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#FFF8F1;font-family:Arial,Helvetica,sans-serif;color:#361D19;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #FFD1B5;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background:#361D19;color:#FFF8F1;padding:24px 28px;">
        <div style="font-size:22px;font-weight:700;">BriefReady</div>
        <div style="font-size:13px;color:#FFD1B5;margin-top:4px;">Make sure you both mean the same thing.</div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:20px;color:#361D19;">Confirm your email address</h1>
        <p style="margin:0 0 18px;font-size:15px;line-height:1.55;color:#4A2E29;">
          Welcome to BriefReady. Confirm your email address to activate your freelancer workspace.
        </p>
        <p style="margin:24px 0;">
          <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#361D19;color:#FFF8F1;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:999px;">
            Confirm Email
          </a>
        </p>
        <p style="margin:0;font-size:13px;color:#6E514A;">
          If you did not create a BriefReady account, you can safely ignore this email.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
```

## 2. Supabase Auth — Reset Password
**Subject**: `Reset your BriefReady password`

```html
<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#FFF8F1;font-family:Arial,Helvetica,sans-serif;color:#361D19;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #FFD1B5;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background:#361D19;color:#FFF8F1;padding:24px 28px;">
        <div style="font-size:22px;font-weight:700;">BriefReady</div>
        <div style="font-size:13px;color:#FFD1B5;margin-top:4px;">Make sure you both mean the same thing.</div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:20px;color:#361D19;">Reset your password</h1>
        <p style="margin:0 0 18px;font-size:15px;line-height:1.55;color:#4A2E29;">
          Click the button below in the same browser where you requested the reset to choose a new password.
        </p>
        <p style="margin:24px 0;">
          <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#361D19;color:#FFF8F1;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:999px;">
            Reset Password
          </a>
        </p>
        <p style="margin:0;font-size:13px;color:#6E514A;">
          If you did not request a password reset, you can safely ignore this email.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
```

## 3. Backend Client Alignment Invitation
Implemented directly in `backend/app/api/v1/alignment.py` (`multipart/alternative` with plain-text fallback + branded HTML). Uses `APP_ORIGIN + "/alignment#token=" + <opaque_token>` (48h expiry, zero private project details leaked).
