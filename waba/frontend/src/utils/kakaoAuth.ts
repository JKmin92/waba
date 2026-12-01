'use client';

import axiosInstance from '@/utils/api';

const KAKAO_MODE_STORAGE_KEY = 'waba_kakao_oauth_mode';

export type KakaoOAuthMode = 'login' | 'link';

export const startKakaoOAuth = async (
    mode: KakaoOAuthMode = 'login',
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

    const res = await axiosInstance.get('/user/oauth/kakao/url', {
        params: { mode, returnTo: safeReturnTo, origin: currentOrigin },
    });

    const authorizeUrl = res.data?.authorizeUrl;
    if (!authorizeUrl) {
        throw new Error('카카오 로그인 주소를 가져오지 못했습니다.');
    }

    if (typeof window !== 'undefined') {
        try {
            sessionStorage.setItem(KAKAO_MODE_STORAGE_KEY, mode);
        } catch {
            // ignore storage errors
        }
        window.location.href = authorizeUrl;
    }
};

export const consumeKakaoOAuthMode = (): KakaoOAuthMode => {
    if (typeof window === 'undefined') return 'login';
    try {
        const stored = sessionStorage.getItem(KAKAO_MODE_STORAGE_KEY);
        sessionStorage.removeItem(KAKAO_MODE_STORAGE_KEY);
        return stored === 'link' ? 'link' : 'login';
    } catch {
        return 'login';
    }
};
