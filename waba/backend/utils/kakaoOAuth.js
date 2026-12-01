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

export const getKakaoConfig = ({ origin = null } = {}) => {
    const clientId = String(
        process.env.KAKAO_CLIENT_ID || process.env.kakao_rest_key || ''
    ).trim();
    const clientSecret = String(
        process.env.KAKAO_CLIENT_SECRET || process.env.kakao_client_secret || ''
    ).trim();
    const clientUrl = String(process.env.CLIENT_URL || 'http://localhost:3000')
        .trim()
        .replace(/\/$/, '');

    const cleanOrigin = origin ? String(origin).trim().replace(/\/$/, '') : '';
    const allowedOrigins = getAllowedOAuthOrigins();
    const resolvedBaseUrl =
        cleanOrigin && allowedOrigins.has(cleanOrigin) ? cleanOrigin : clientUrl;

    const redirectUri = String(
        process.env.KAKAO_REDIRECT_URI || `${resolvedBaseUrl}/auth/kakao/callback`
    ).trim();

    if (!clientId) {
        const error = new Error('카카오 REST API 키(kakao_rest_key)가 설정되지 않았습니다.');
        error.status = 500;
        error.code = 'KAKAO_NOT_CONFIGURED';
        throw error;
    }

    return { clientId, clientSecret, redirectUri };
};

export const buildKakaoAuthorizeUrl = ({ state, forceLogin = false, origin = null } = {}) => {
    const { clientId, redirectUri } = getKakaoConfig({ origin });
    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
    });
    if (state) {
        params.set('state', String(state));
    }
    if (forceLogin) {
        params.set('prompt', 'login');
    }
    return {
        authorizeUrl: `https://kauth.kakao.com/oauth/authorize?${params.toString()}`,
        redirectUri,
    };
};

export const exchangeKakaoCodeForProfile = async (code, redirectUriOverride = null) => {
    const cleanCode = String(code || '').trim();
    if (!cleanCode) {
        const error = new Error('카카오 인가 코드가 전달되지 않았습니다.');
        error.status = 400;
        error.code = 'KAKAO_CODE_REQUIRED';
        throw error;
    }

    const { clientId, clientSecret, redirectUri: defaultRedirectUri } = getKakaoConfig();
    const redirectUri = String(redirectUriOverride || defaultRedirectUri).trim();

    const bodyParams = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: redirectUri,
        code: cleanCode,
    });
    if (clientSecret) {
        bodyParams.set('client_secret', clientSecret);
    }

    const tokenRes = await fetch('https://kauth.kakao.com/oauth/token', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
        },
        body: bodyParams.toString(),
    });

    const tokenJson = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenJson?.access_token) {
        const errCode = String(tokenJson?.error_code || tokenJson?.error || '').trim();
        console.error(
            `[Kakao OAuth] /oauth/token 실패 (${tokenRes.status}) code=${errCode || 'UNKNOWN'} desc=${tokenJson?.error_description || ''} hasSecret=${Boolean(clientSecret)} redirectUri=${redirectUri}`
        );
        let friendlyMessage = '카카오 인증 토큰 발급에 실패했습니다.';
        if (errCode === 'KOE006') {
            friendlyMessage = `카카오 Redirect URI(${redirectUri})가 등록되지 않았습니다. 카카오디벨로퍼스 설정을 확인해주세요.`;
        } else if (errCode === 'KOE010' || errCode === 'invalid_client') {
            friendlyMessage = '카카오 Client Secret 또는 REST API 키 설정을 확인해주세요.';
        } else if (errCode === 'KOE320') {
            friendlyMessage = '이미 사용되었거나 만료된 카카오 인증 코드입니다. 다시 로그인해주세요.';
        } else if (tokenJson?.error_description) {
            friendlyMessage = `카카오 인증 실패: ${tokenJson.error_description}`;
        }
        const error = new Error(friendlyMessage);
        error.status = 400;
        error.code = errCode ? `KAKAO_${errCode}` : 'KAKAO_TOKEN_ERROR';
        throw error;
    }

    const meRes = await fetch('https://kapi.kakao.com/v2/user/me', {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
            'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
        },
    });

    const meJson = await meRes.json().catch(() => ({}));
    if (!meRes.ok || !meJson?.id) {
        const error = new Error('카카오 사용자 정보를 조회하지 못했습니다.');
        error.status = 400;
        error.code = 'KAKAO_PROFILE_ERROR';
        throw error;
    }

    const rawEmail = meJson?.kakao_account?.email;
    const email = rawEmail ? String(rawEmail).toLowerCase().trim() : null;

    return {
        providerUid: String(meJson.id),
        email,
    };
};
