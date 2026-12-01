import nodemailer from 'nodemailer';

let cachedTransporter = null;

const getMailConfig = () => {
    const user = String(process.env.EMAIL_USER || '').trim();
    const pass = String(process.env.EMAIL_PASS || '').trim();

    if (!user || !pass) {
        const error = new Error('이메일 발송 설정이 구성되어 있지 않습니다.');
        error.status = 500;
        error.code = 'EMAIL_NOT_CONFIGURED';
        throw error;
    }

    const host = String(process.env.EMAIL_HOST || '').trim();
    if (host) {
        const port = Number(process.env.EMAIL_PORT || 587);
        const secure =
            String(process.env.EMAIL_SECURE || '').toLowerCase() === 'true' || port === 465;
        return {
            user,
            transportOptions: {
                host,
                port,
                secure,
                auth: { user, pass },
            },
        };
    }

    const domain = user.includes('@') ? user.split('@')[1].toLowerCase() : '';
    let transportOptions;

    if (domain === 'gmail.com') {
        transportOptions = { service: 'gmail', auth: { user, pass } };
    } else if (domain === 'naver.com') {
        transportOptions = { host: 'smtp.naver.com', port: 465, secure: true, auth: { user, pass } };
    } else if (domain === 'daum.net' || domain === 'hanmail.net') {
        transportOptions = { host: 'smtp.daum.net', port: 465, secure: true, auth: { user, pass } };
    } else {
        transportOptions = { service: 'gmail', auth: { user, pass } };
    }

    return { user, transportOptions };
};

const getTransporter = () => {
    const { user, transportOptions } = getMailConfig();
    if (!cachedTransporter) {
        cachedTransporter = nodemailer.createTransport(transportOptions);
    }
    return { user, transporter: cachedTransporter };
};

export const verifyEmailTransport = async () => {
    const { transporter } = getTransporter();
    await transporter.verify();
    return true;
};

const escapeHtml = (str) =>
    String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

export const sendSignupOtpEmail = async ({ to, code, expiresMinutes = 5 }) => {
    const { user, transporter } = getTransporter();
    const safeCode = escapeHtml(code);
    const digitCells = safeCode
        .split('')
        .map(
            (digit) =>
                `<td style="padding:0 4px;">
                    <div style="width:42px;height:52px;line-height:52px;text-align:center;background:#F5F5F7;border:1px solid #EAEAEF;border-radius:12px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:24px;font-weight:800;color:#111115;">${digit}</div>
                </td>`
        )
        .join('');

    const html = `
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>[와바로그] 회원가입 이메일 인증번호</title>
</head>
<body style="margin:0;padding:0;background-color:#FAFBFD;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Segoe UI',sans-serif;color:#111115;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#FFFFFF;border:1px solid #EAEAEF;border-radius:24px;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 20px 28px;border-bottom:1px solid #EAEAEF;">
              <div style="display:inline-block;padding:5px 12px;border-radius:999px;background:#F6EBFB;color:#6338A9;font-size:11px;font-weight:800;letter-spacing:0.06em;">
                WABALOG · 와바로그
              </div>
              <h1 style="margin:14px 0 6px 0;font-size:21px;font-weight:800;line-height:1.35;color:#111115;">
                이메일 인증번호를 입력해주세요
              </h1>
              <p style="margin:0;font-size:13.5px;line-height:1.6;color:#4E4E58;">
                와바로그(WABALOG) 일반 회원가입을 완료하려면 아래 6자리 인증번호를 입력창에 입력해주세요.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px 24px 24px;" align="center">
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto;">
                <tr>${digitCells}</tr>
              </table>
              <p style="margin:18px 0 0 0;font-size:12.5px;font-weight:700;color:#6338A9;">
                인증번호 유효시간: ${expiresMinutes}분
              </p>
              <p style="margin:12px 0 0 0;font-size:12px;color:#8E8E98;letter-spacing:4px;">
                ${safeCode}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px 24px 28px;background:#FAFBFD;border-top:1px solid #EAEAEF;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#8E8E98;">
                본인이 요청하지 않았다면 이 메일을 무시해 주세요.<br />
                타인에게 인증번호를 공유하지 마세요.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

    const text = [
        '[와바로그 WABALOG] 회원가입 이메일 인증번호 안내',
        '',
        `인증번호: ${code}`,
        `유효시간: ${expiresMinutes}분`,
        '',
        '와바로그 회원가입 화면에 위 6자리 숫자를 입력해주세요.',
        '본인이 요청하지 않았다면 이 메일을 무시해 주세요.',
    ].join('\n');

    await transporter.sendMail({
        from: `"와바로그 WABALOG" <${user}>`,
        to,
        subject: `[와바로그] 회원가입 이메일 인증번호: ${code}`,
        text,
        html,
    });
};
