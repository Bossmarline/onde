// Supabase Edge Function: report-notifications
// Securely dispatches CrowdSolve-branded transactional emails for:
//   1. reporter_confirmation
//   2. reporter_status_update (NEVER exposes internal admin notes)
//   3. reported_user_decision (NEVER exposes reporter identity)
//
// Required Supabase Function Secrets:
//   RESEND_API_KEY       - Transactional email API key (https://resend.com)
//   REPORT_FROM_EMAIL    - Verified sender, e.g. "CrowdSolve Safety <safety@yourdomain.com>"
//   APP_BASE_URL         - Public app origin, e.g. "https://crowdsolve-alpha.vercel.app"
// Automatically provided by Supabase runtime:
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const OWNER_EMAIL = 'ekanshtwr@gmail.com';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface EmailLogRow {
  id: string;
  report_id: string;
  recipient_user_id: string | null;
  event_type: 'reporter_confirmation' | 'reporter_status_update' | 'reported_user_decision';
  status: string;
  attempts: number;
  payload: Record<string, unknown>;
  created_at: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function humanizeLabel(raw: unknown): string {
  const s = String(raw ?? '').replaceAll('_', ' ').trim();
  if (!s) return 'N/A';
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

function wrapEmailLayout(title: string, badge: string, bodyHtml: string, ctaLabel: string, ctaUrl: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F8FC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#192B40;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E4EDF5;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;background:linear-gradient(135deg,#2D7EFF 0%,#1D6BFF 100%);color:#FFFFFF;">
              <div style="font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">CrowdSolve Trust &amp; Safety</div>
              <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;font-weight:700;">${escapeHtml(title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;">
              <div style="display:inline-block;margin-bottom:16px;padding:4px 12px;border-radius:999px;background-color:#EFF7FF;color:#1D6BFF;font-size:12px;font-weight:600;">
                ${escapeHtml(badge)}
              </div>
              ${bodyHtml}
              <div style="margin-top:24px;">
                <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background-color:#1D6BFF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;">
                  ${escapeHtml(ctaLabel)}
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background-color:#FAFCFF;border-top:1px solid #E4EDF5;font-size:12px;color:#66788A;">
              CrowdSolve — Solve Together • Grow Together<br />
              This is an automated safety notification. Please do not reply directly to this message.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildEmailContent(
  log: EmailLogRow,
  appBaseUrl: string,
): { subject: string; html: string; text: string } {
  const p = log.payload ?? {};
  const reportCode = String(p.report_code ?? 'Unknown');
  const trackUrl = `${appBaseUrl.replace(/\/$/, '')}/my-reports?code=${encodeURIComponent(reportCode)}`;
  const helpUrl = `${appBaseUrl.replace(/\/$/, '')}/help`;

  if (log.event_type === 'reporter_confirmation') {
    const reportedUser = String(p.reported_username || 'Community content');
    const reason = String(p.reason ?? 'Policy concern');
    const details = String(p.details ?? '').trim();
    const submittedAt = p.submitted_at ? new Date(String(p.submitted_at)).toUTCString() : new Date().toUTCString();

    const bodyHtml = `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
        Thank you for helping keep <strong>CrowdSolve</strong> safe and respectful. We have received your report and our moderation team will review it carefully.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8FBFF;border:1px solid #E4EDF5;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.6;">
        <tr><td><strong>Report ID:</strong> ${escapeHtml(reportCode)}</td></tr>
        <tr><td><strong>Reported User / Target:</strong> ${escapeHtml(reportedUser)}</td></tr>
        <tr><td><strong>Reason:</strong> ${escapeHtml(reason)}</td></tr>
        <tr><td><strong>Submitted At:</strong> ${escapeHtml(submittedAt)}</td></tr>
        ${details ? `<tr><td><strong>Details Submitted:</strong> ${escapeHtml(details)}</td></tr>` : ''}
      </table>
      <p style="margin:14px 0 0;font-size:13px;color:#66788A;">
        You can check the review status anytime using your Report ID. We will notify you automatically when there is an update.
      </p>`;

    const text = [
      'Thank you for helping keep CrowdSolve safe.',
      `Report ID: ${reportCode}`,
      `Reported User / Target: ${reportedUser}`,
      `Reason: ${reason}`,
      `Submitted At: ${submittedAt}`,
      details ? `Details: ${details}` : '',
      `Track Report: ${trackUrl}`,
    ].filter(Boolean).join('\n');

    return {
      subject: `[CrowdSolve] Report Received (${reportCode})`,
      html: wrapEmailLayout('Thank you for your report', 'Status: Submitted', bodyHtml, 'Track Report', trackUrl),
      text,
    };
  }

  if (log.event_type === 'reporter_status_update') {
    const statusLabel = humanizeLabel(p.status);
    const actionTaken = Boolean(p.action_taken);
    const explanation = String(p.explanation ?? 'Your report status has been updated by the moderation team.');

    const bodyHtml = `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
        Thank you for your report on <strong>CrowdSolve</strong>. Here is the latest update from our moderation team:
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8FBFF;border:1px solid #E4EDF5;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.6;">
        <tr><td><strong>Report ID:</strong> ${escapeHtml(reportCode)}</td></tr>
        <tr><td><strong>Status:</strong> ${escapeHtml(statusLabel)}</td></tr>
        <tr><td><strong>Action Taken:</strong> ${actionTaken ? 'Yes' : 'No'}</td></tr>
        <tr><td><strong>Outcome Summary:</strong> ${escapeHtml(explanation)}</td></tr>
      </table>
      <p style="margin:14px 0 0;font-size:13px;color:#66788A;">
        For privacy and safety, we do not share confidential moderation notes or private details about other accounts.
      </p>`;

    const text = [
      'Thank you for your report on CrowdSolve.',
      `Report ID: ${reportCode}`,
      `Status: ${statusLabel}`,
      `Action Taken: ${actionTaken ? 'Yes' : 'No'}`,
      `Outcome Summary: ${explanation}`,
      `Track Report: ${trackUrl}`,
    ].join('\n');

    return {
      subject: `[CrowdSolve] Report Update (${reportCode}) — ${statusLabel}`,
      html: wrapEmailLayout('Report Status Update', statusLabel, bodyHtml, 'Track Report', trackUrl),
      text,
    };
  }

  // reported_user_decision (NEVER reveals reporter identity)
  const policyViolated = String(p.policy_violated ?? 'Community Guidelines');
  const actionLabel = humanizeLabel(p.action);
  const reason = String(p.reason ?? 'Violation of CrowdSolve community guidelines.');
  const durationDays = typeof p.duration_days === 'number' && p.duration_days > 0 ? p.duration_days : null;
  const targetType = humanizeLabel(p.target_type ?? 'Account');

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">
      Our moderation team has reviewed a report and made a decision regarding your CrowdSolve account or content.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FFF8F6;border:1px solid #F7D4CE;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.6;">
      <tr><td><strong>Reference ID:</strong> ${escapeHtml(reportCode)}</td></tr>
      <tr><td><strong>Content / Area:</strong> ${escapeHtml(targetType)}</td></tr>
      <tr><td><strong>Policy Violated:</strong> ${escapeHtml(policyViolated)}</td></tr>
      <tr><td><strong>Action Taken:</strong> ${escapeHtml(actionLabel)}</td></tr>
      ${durationDays ? `<tr><td><strong>Duration:</strong> ${durationDays} day(s)</td></tr>` : ''}
      <tr><td><strong>Reason:</strong> ${escapeHtml(reason)}</td></tr>
    </table>
    <p style="margin:14px 0 0;font-size:13px;color:#66788A;">
      If you believe this decision was made in error, you may submit a review or appeal request through the CrowdSolve Help Center.
    </p>`;

  const text = [
    'Moderation Decision Notice — CrowdSolve',
    `Reference ID: ${reportCode}`,
    `Content / Area: ${targetType}`,
    `Policy Violated: ${policyViolated}`,
    `Action Taken: ${actionLabel}`,
    durationDays ? `Duration: ${durationDays} day(s)` : '',
    `Reason: ${reason}`,
    `Appeal or Help: ${helpUrl}`,
  ].filter(Boolean).join('\n');

  return {
    subject: `[CrowdSolve] Moderation Notice (${reportCode})`,
    html: wrapEmailLayout('Moderation Decision Notice', actionLabel, bodyHtml, 'Review Guidelines / Appeal', helpUrl),
    text,
  };
}

async function sendViaResendWithRetry(
  apiKey: string,
  from: string,
  to: string,
  subject: string,
  html: string,
  text: string,
  maxAttempts = 3,
): Promise<{ ok: boolean; id?: string; error?: string; attempts: number }> {
  let lastError = 'Unknown provider error';

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, html, text }),
      });

      if (res.ok) {
        const json = await res.json().catch(() => ({})) as { id?: string };
        return { ok: true, id: json.id, attempts: attempt };
      }

      const errText = await res.text();
      lastError = `HTTP ${res.status}: ${errText.slice(0, 300)}`;
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        return { ok: false, error: lastError, attempts: attempt };
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }

    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }

  return { ok: false, error: lastError, attempts: maxAttempts };
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const adminKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? '';
    const fromEmail = Deno.env.get('REPORT_FROM_EMAIL') ?? 'CrowdSolve Safety <onboarding@resend.dev>';
    const appBaseUrl = Deno.env.get('APP_BASE_URL') ?? 'https://crowdsolve-alpha.vercel.app';

    if (!supabaseUrl || !anonKey || !adminKey) {
      return jsonResponse({ error: 'Supabase runtime environment is incomplete.' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Missing Authorization header.' }, 401);
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: authErr } = await callerClient.auth.getUser();
    if (authErr || !userData.user) {
      return jsonResponse({ error: 'Invalid session.' }, 401);
    }

    const isOwner = userData.user.email?.toLowerCase() === OWNER_EMAIL;
    const body = (await req.json().catch(() => ({}))) as {
      email_log_ids?: string[];
      direct_admin_action?: {
        target_user_id: string;
        action: string;
        reason?: string;
        suspend_days?: number;
      };
    };

    const adminClient = createClient(supabaseUrl, adminKey);

    // Direct Admin Panel action email (owner super admin only)
    if (body.direct_admin_action) {
      if (!isOwner) {
        return jsonResponse({ error: 'Owner super admin access required.' }, 403);
      }
      const { target_user_id, action, reason = '', suspend_days } = body.direct_admin_action;
      if (!target_user_id || !action) {
        return jsonResponse({ error: 'target_user_id and action are required.' }, 400);
      }
      if (!resendApiKey) {
        return jsonResponse({ ok: false, error: 'RESEND_API_KEY secret is not configured.' }, 500);
      }

      const { data: recipientAuth, error: recErr } = await adminClient.auth.admin.getUserById(target_user_id);
      const toEmail = recipientAuth?.user?.email;
      if (recErr || !toEmail) {
        return jsonResponse({ ok: false, error: 'Recipient email address unavailable.' }, 404);
      }

      const actionLabel = humanizeLabel(action);
      const isPositive = action === 'verify' || action === 'unban';
      const subject = `CrowdSolve Account Notice: ${actionLabel}`;
      const durationLine =
        action === 'suspend' && suspend_days
          ? `<p style="margin:8px 0 0;font-size:14px;color:#334155;"><strong>Duration:</strong> ${escapeHtml(suspend_days)} days</p>`
          : '';
      const reasonLine = reason.trim()
        ? `<p style="margin:8px 0 0;font-size:14px;color:#334155;"><strong>Reason:</strong> ${escapeHtml(reason.trim())}</p>`
        : '';

      const bodyHtml = `
        <p style="margin:0;font-size:15px;line-height:1.6;color:#192B40;">
          ${isPositive
            ? `Good news! An administrator updated your CrowdSolve account status: <strong>${escapeHtml(actionLabel)}</strong>.`
            : `An administrator took an action on your CrowdSolve account: <strong>${escapeHtml(actionLabel)}</strong>.`}
        </p>
        ${durationLine}
        ${reasonLine}
        <p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#64748B;">
          If you believe this was a mistake, please review our Community Guidelines or contact support.
        </p>`;

      const html = wrapEmailLayout(
        `Account Update: ${actionLabel}`,
        isPositive ? 'Account Update' : 'Moderation Notice',
        bodyHtml,
        'Open CrowdSolve',
        appBaseUrl,
      );
      const text = `CrowdSolve Account Notice: ${actionLabel}${action === 'suspend' && suspend_days ? ` (${suspend_days} days)` : ''}${reason.trim() ? `\nReason: ${reason.trim()}` : ''}\n\n${appBaseUrl}`;

      const delivery = await sendViaResendWithRetry(resendApiKey, fromEmail, toEmail, subject, html, text);
      return jsonResponse({
        ok: delivery.ok,
        status: delivery.ok ? 'sent' : 'failed',
        provider_message_id: delivery.id ?? null,
        error: delivery.ok ? undefined : delivery.error,
      }, delivery.ok ? 200 : 502);
    }

    const logIds = Array.isArray(body.email_log_ids)
      ? body.email_log_ids.filter((id) => typeof id === 'string' && id.length > 0).slice(0, 10)
      : [];

    if (logIds.length === 0) {
      return jsonResponse({ error: 'email_log_ids or direct_admin_action is required.' }, 400);
    }

    const results: Array<{ id: string; status: string; error?: string }> = [];

    for (const logId of logIds) {
      const { data: log, error: logErr } = await adminClient
        .from('report_email_logs')
        .select('*')
        .eq('id', logId)
        .maybeSingle<EmailLogRow>();

      if (logErr || !log) {
        results.push({ id: logId, status: 'not_found' });
        continue;
      }

      // Authorization check: reporters can only trigger their own confirmation email
      const isOwnConfirmation =
        log.event_type === 'reporter_confirmation' && log.recipient_user_id === userData.user.id;
      if (!isOwner && !isOwnConfirmation) {
        results.push({ id: logId, status: 'forbidden' });
        continue;
      }

      // Duplicate prevention
      if (log.status === 'sent') {
        results.push({ id: logId, status: 'already_sent' });
        continue;
      }

      if (!log.recipient_user_id) {
        await adminClient
          .from('report_email_logs')
          .update({ status: 'skipped', last_error: 'No recipient user ID.', updated_at: new Date().toISOString() })
          .eq('id', log.id);
        results.push({ id: logId, status: 'skipped' });
        continue;
      }

      if (!resendApiKey) {
        await adminClient
          .from('report_email_logs')
          .update({
            status: 'skipped',
            last_error: 'RESEND_API_KEY secret is not configured in Supabase Edge Functions.',
            updated_at: new Date().toISOString(),
          })
          .eq('id', log.id);
        results.push({ id: logId, status: 'skipped', error: 'RESEND_API_KEY not configured' });
        continue;
      }

      const { data: recipientAuth, error: recErr } = await adminClient.auth.admin.getUserById(
        log.recipient_user_id,
      );
      const toEmail = recipientAuth?.user?.email;
      if (recErr || !toEmail) {
        await adminClient
          .from('report_email_logs')
          .update({
            status: 'failed',
            attempts: log.attempts + 1,
            last_error: 'Recipient email address unavailable.',
            updated_at: new Date().toISOString(),
          })
          .eq('id', log.id);
        results.push({ id: logId, status: 'failed', error: 'Recipient email unavailable' });
        continue;
      }

      const { subject, html, text } = buildEmailContent(log, appBaseUrl);
      const delivery = await sendViaResendWithRetry(resendApiKey, fromEmail, toEmail, subject, html, text);

      await adminClient
        .from('report_email_logs')
        .update({
          status: delivery.ok ? 'sent' : 'failed',
          attempts: log.attempts + delivery.attempts,
          provider_message_id: delivery.id ?? null,
          last_error: delivery.ok ? null : (delivery.error ?? 'Delivery failed'),
          sent_at: delivery.ok ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', log.id);

      results.push({
        id: logId,
        status: delivery.ok ? 'sent' : 'failed',
        error: delivery.ok ? undefined : delivery.error,
      });
    }

    return jsonResponse({ ok: true, results });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
  }
});
