'use client';

import axiosInstance from '@/utils/api';

const GOOGLE_MODE_STORAGE_KEY = 'waba_google_oauth_mode';

export type GoogleOAuthMode = 'login' | 'link';

export const startGoogleOAuth = async (
    mode: GoogleOAuthMode = 'login',
    returnTo?: string
): Promise<void> => {
    const safeReturnTo =
        returnTo && returnTo.startsWith('/') && !returnTo.startsWith('/auth/')
            ? returnTo
            : '/';

    const currentOrigin =
        typeof window !== 'undefined' && window.location?.origin
            ? window.location.origin
            : undefined;

    const res = await axiosInstance.get('/user/oauth/google/url', {
        params: { mode, returnTo: safeReturnTo, origin: currentOrigin },
    });

    const authorizeUrl = res.data?.authorizeUrl;
    if (!authorizeUrl) {
        throw new Error('Google 로그인 주소를 가져오지 못했습니다.');
    }

    if (typeof window !== 'undefined') {
        try {
            sessionStorage.setItem(GOOGLE_MODE_STORAGE_KEY, mode);
        } catch {
            // ignore storage errors
        }
        window.location.href = authorizeUrl;
    }
};

export const consumeGoogleOAuthMode = (): GoogleOAuthMode => {
    if (typeof window === 'undefined') return 'login';
    try {
        const stored = sessionStorage.getItem(GOOGLE_MODE_STORAGE_KEY);
        sessionStorage.removeItem(GOOGLE_MODE_STORAGE_KEY);
        return stored === 'link' ? 'link' : 'login';
    } catch {
        return 'login';
    }
};
