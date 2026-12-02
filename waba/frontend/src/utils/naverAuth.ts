'use client';

import axiosInstance from '@/utils/api';

const NAVER_MODE_STORAGE_KEY = 'waba_naver_oauth_mode';

export type NaverOAuthMode = 'login' | 'link';

export const startNaverOAuth = async (
    mode: NaverOAuthMode = 'login',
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

    const res = await axiosInstance.get('/user/oauth/naver/url', {
        params: { mode, returnTo: safeReturnTo, origin: currentOrigin },
    });

    const authorizeUrl = res.data?.authorizeUrl;
    if (!authorizeUrl) {
        throw new Error('네이버 로그인 주소를 가져오지 못했습니다.');
    }

    if (typeof window !== 'undefined') {
        try {
            sessionStorage.setItem(NAVER_MODE_STORAGE_KEY, mode);
        } catch {
            // ignore storage errors
        }
        window.location.href = authorizeUrl;
    }
};

export const consumeNaverOAuthMode = (): NaverOAuthMode => {
    if (typeof window === 'undefined') return 'login';
    try {
        const stored = sessionStorage.getItem(NAVER_MODE_STORAGE_KEY);
        sessionStorage.removeItem(NAVER_MODE_STORAGE_KEY);
        return stored === 'link' ? 'link' : 'login';
    } catch {
        return 'login';
    }
};
