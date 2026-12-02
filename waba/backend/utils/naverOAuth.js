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

export const getNaverConfig = ({ origin = null } = {}) => {
    const clientId = String(
        process.env.NAVER_CLIENT_ID || process.env.naver_client_id || ''
    ).trim();
    const clientSecret = String(
        process.env.NAVER_CLIENT_SECRET || process.env.naver_client_secret || ''
    ).trim();
    const clientUrl = String(process.env.CLIENT_URL || 'http://localhost:3000')
        .trim()
        .replace(/\/$/, '');

    const cleanOrigin = origin ? String(origin).trim().replace(/\/$/, '') : '';
    const allowedOrigins = getAllowedOAuthOrigins();
    const resolvedBaseUrl =
        cleanOrigin && allowedOrigins.has(cleanOrigin) ? cleanOrigin : clientUrl;

    const redirectUri = String(
        process.env.NAVER_REDIRECT_URI || `${resolvedBaseUrl}/auth/naver/callback`
    ).trim();

    if (!clientId || !clientSecret) {
        const error = new Error('네이버 로그인 Client ID 또는 Client Secret 설정이 구성되어 있지 않습니다.');
        error.status = 500;
        error.code = 'NAVER_NOT_CONFIGURED';
        throw error;
    }

    return { clientId, clientSecret, redirectUri };
};

export const buildNaverAuthorizeUrl = ({ state, forceReauth = false, origin = null } = {}) => {
    const { clientId, redirectUri } = getNaverConfig({ origin });
    const params = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        redirect_uri: redirectUri,
        state: String(state || ''),
    });
    if (forceReauth) {
        params.set('auth_type', 'reauthenticate');
    }
    return {
        authorizeUrl: `https://nid.naver.com/oauth2.0/authorize?${params.toString()}`,
        redirectUri,
    };
};

export const exchangeNaverCodeForProfile = async (code, state) => {
    const cleanCode = String(code || '').trim();
    const cleanState = String(state || '').trim();
    if (!cleanCode) {
        const error = new Error('네이버 인가 코드가 전달되지 않았습니다.');
        error.status = 400;
        error.code = 'NAVER_CODE_REQUIRED';
        throw error;
    }

    const { clientId, clientSecret } = getNaverConfig();

    const bodyParams = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code: cleanCode,
        state: cleanState,
    });

    const tokenRes = await fetch('https://nid.naver.com/oauth2.0/token', {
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
            `[Naver OAuth] /oauth2.0/token 실패 (${tokenRes.status}) error=${errCode || 'UNKNOWN'} desc=${tokenJson?.error_description || ''}`
        );
        const friendlyMessage = tokenJson?.error_description
            ? `네이버 인증 토큰 발급 실패: ${tokenJson.error_description}`
            : '네이버 인증 토큰 발급에 실패했습니다. Callback URL과 Client 키 설정을 확인해주세요.';
        const error = new Error(friendlyMessage);
        error.status = 400;
        error.code = errCode ? `NAVER_${errCode}` : 'NAVER_TOKEN_ERROR';
        throw error;
    }

    const meRes = await fetch('https://openapi.naver.com/v1/nid/me', {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
        },
    });

    const meJson = await meRes.json().catch(() => ({}));
    if (!meRes.ok || meJson?.resultcode !== '00' || !meJson?.response?.id) {
        const error = new Error('네이버 사용자 정보를 조회하지 못했습니다.');
        error.status = 400;
        error.code = 'NAVER_PROFILE_ERROR';
        throw error;
    }

    const rawEmail = meJson.response?.email;
    const email = rawEmail ? String(rawEmail).toLowerCase().trim() : null;

    return {
        providerUid: String(meJson.response.id),
        email,
    };
};
