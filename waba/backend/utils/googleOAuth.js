const getAllowedOAuthOrigins = () =>
    new Set(
        [
            process.env.CLIENT_URL,
            'http://localhost:3000',
            'http://127.0.0.1:3000',
            'http://localhost',
            'http://127.0.0.1',
            'https://wabalog.com',
            'https://www.wabalog.com',
        ]
            .filter(Boolean)
            .map((v) => String(v).trim().replace(/\/$/, ''))
    );

export const getGoogleConfig = ({ origin = null } = {}) => {
    const clientId = String(
        process.env.GOOGLE_CLIENT_ID || process.env.google_client_id || ''
    ).trim();
    const clientSecret = String(
        process.env.GOOGLE_CLIENT_SECRET || process.env.google_client_secret || ''
    ).trim();
    const clientUrl = String(process.env.CLIENT_URL || 'http://localhost:3000')
        .trim()
        .replace(/\/$/, '');

    const cleanOrigin = origin ? String(origin).trim().replace(/\/$/, '') : '';
    const allowedOrigins = getAllowedOAuthOrigins();
    const resolvedBaseUrl =
        cleanOrigin && allowedOrigins.has(cleanOrigin) ? cleanOrigin : clientUrl;

    const redirectUri = String(
        process.env.GOOGLE_REDIRECT_URI || `${resolvedBaseUrl}/auth/google/callback`
    ).trim();

    if (!clientId || !clientSecret) {
        const error = new Error('Google 로그인 Client ID 또는 Client Secret 설정이 구성되어 있지 않습니다.');
        error.status = 500;
        error.code = 'GOOGLE_NOT_CONFIGURED';
        throw error;
    }

    return { clientId, clientSecret, redirectUri };
};

export const buildGoogleAuthorizeUrl = ({ state, forceAccountSelect = false, origin = null } = {}) => {
    const { clientId, redirectUri } = getGoogleConfig({ origin });
    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email',
        state: String(state || ''),
    });
    if (forceAccountSelect) {
        params.set('prompt', 'select_account');
    }
    return {
        authorizeUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
        redirectUri,
    };
};

export const exchangeGoogleCodeForProfile = async (code, redirectUriOverride = null) => {
    const cleanCode = String(code || '').trim();
    if (!cleanCode) {
        const error = new Error('Google 인가 코드가 전달되지 않았습니다.');
        error.status = 400;
        error.code = 'GOOGLE_CODE_REQUIRED';
        throw error;
    }

    const { clientId, clientSecret, redirectUri: defaultRedirectUri } = getGoogleConfig();
    const redirectUri = String(redirectUriOverride || defaultRedirectUri).trim();

    const bodyParams = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code: cleanCode,
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
        },
        body: bodyParams.toString(),
    });

    const tokenJson = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenJson?.access_token || tokenJson?.error) {
        const errCode = String(tokenJson?.error || '').trim();
        console.error(
            `[Google OAuth] /token 실패 (${tokenRes.status}) error=${errCode || 'UNKNOWN'} desc=${tokenJson?.error_description || ''} redirectUri=${redirectUri}`
        );
        let friendlyMessage = 'Google 인증 토큰 발급에 실패했습니다.';
        if (errCode === 'redirect_uri_mismatch') {
            friendlyMessage = `Google 리디렉션 URI(${redirectUri})가 등록되지 않았습니다. Google Cloud Console 설정을 확인해주세요.`;
        } else if (errCode === 'invalid_client') {
            friendlyMessage = 'Google Client ID 또는 Client Secret 설정을 확인해주세요.';
        } else if (errCode === 'invalid_grant') {
            friendlyMessage = '이미 사용되었거나 만료된 Google 인증 코드입니다. 다시 로그인해주세요.';
        } else if (tokenJson?.error_description) {
            friendlyMessage = `Google 인증 실패: ${tokenJson.error_description}`;
        }
        const error = new Error(friendlyMessage);
        error.status = 400;
        error.code = errCode ? `GOOGLE_${errCode}` : 'GOOGLE_TOKEN_ERROR';
        throw error;
    }

    const meRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
        },
    });

    const meJson = await meRes.json().catch(() => ({}));
    if (!meRes.ok || !meJson?.sub) {
        const error = new Error('Google 사용자 정보를 조회하지 못했습니다.');
        error.status = 400;
        error.code = 'GOOGLE_PROFILE_ERROR';
        throw error;
    }

    const rawEmail = meJson?.email;
    const email = rawEmail ? String(rawEmail).toLowerCase().trim() : null;

    return {
        providerUid: String(meJson.sub),
        email,
    };
};
