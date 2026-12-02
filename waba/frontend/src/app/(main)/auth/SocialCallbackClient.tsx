'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    Box,
    Button,
    Field,
    Flex,
    Heading,
    HStack,
    Input,
    Span,
    Spinner,
    Text,
    VStack,
} from '@chakra-ui/react';
import { ArrowRight } from 'lucide-react';
import axiosInstance from '@/utils/api';
import { setAuthSession } from '@/utils/authUtils';
import { consumeKakaoOAuthMode } from '@/utils/kakaoAuth';
import { consumeNaverOAuthMode } from '@/utils/naverAuth';
import { consumeGoogleOAuthMode } from '@/utils/googleAuth';
import { toaster } from '@/components/ui/toaster';

export type SocialCallbackProvider = 'KAKAO' | 'NAVER' | 'GOOGLE';

interface PendingSocialSignup {
    provider: SocialCallbackProvider;
    email: string | null;
    signupToken: string;
    returnTo: string;
}

const PROVIDER_UI: Record<
    SocialCallbackProvider,
    {
        label: string;
        badgeText: string;
        badgeBg: string;
        badgeColor: string;
        callbackPath: string;
        linkPath: string;
        consumeMode: () => 'login' | 'link';
    }
> = {
    KAKAO: {
        label: '카카오',
        badgeText: 'KAKAO 간편 가입',
        badgeBg: '#FEE500',
        badgeColor: '#191919',
        callbackPath: '/user/oauth/kakao/callback',
        linkPath: '/user/oauth/kakao/link',
        consumeMode: consumeKakaoOAuthMode,
    },
    NAVER: {
        label: '네이버',
        badgeText: 'NAVER 간편 가입',
        badgeBg: '#03C75A',
        badgeColor: '#FFFFFF',
        callbackPath: '/user/oauth/naver/callback',
        linkPath: '/user/oauth/naver/link',
        consumeMode: consumeNaverOAuthMode,
    },
    GOOGLE: {
        label: 'Google',
        badgeText: 'GOOGLE 간편 가입',
        badgeBg: 'var(--waba-surface)',
        badgeColor: 'var(--waba-ink)',
        callbackPath: '/user/oauth/google/callback',
        linkPath: '/user/oauth/google/link',
        consumeMode: consumeGoogleOAuthMode,
    },
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function SocialCallbackInner({ provider }: { provider: SocialCallbackProvider }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const processedCodeRef = useRef<string | null>(null);
    const meta = PROVIDER_UI[provider];

    const [phase, setPhase] = useState<'loading' | 'signup' | 'error'>('loading');
    const [statusMessage, setStatusMessage] = useState(`${meta.label} 계정 정보를 확인하고 있습니다...`);
    const [pendingSignup, setPendingSignup] = useState<PendingSocialSignup | null>(null);

    const [emailInput, setEmailInput] = useState('');
    const [nickname, setNickname] = useState('');
    const [checkedNickname, setCheckedNickname] = useState(false);
    const [isCheckingNickname, setIsCheckingNickname] = useState(false);
    const [agreeAge, setAgreeAge] = useState(false);
    const [agreeTerms, setAgreeTerms] = useState(false);
    const [agreeMarketing, setAgreeMarketing] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const isAllChecked = agreeAge && agreeTerms && agreeMarketing;
    const handleAgreeAll = (checked: boolean) => {
        setAgreeAge(checked);
        setAgreeTerms(checked);
        setAgreeMarketing(checked);
    };

    useEffect(() => {
        const oauthError = searchParams.get('error');
        const oauthErrorDesc = searchParams.get('error_description');
        const code = searchParams.get('code');
        const state = searchParams.get('state');

        if (oauthError) {
            const mode = meta.consumeMode();
            const msg = oauthErrorDesc || `${meta.label} 인증이 취소되었거나 실패했습니다.`;
            toaster.create({ title: msg, type: 'error' });
            router.replace(mode === 'link' ? '/member/mypage?tab=settings' : '/');
            return;
        }

        if (!code || !state) {
            setPhase('error');
            setStatusMessage(`${meta.label} 인증 파라미터가 올바르지 않습니다.`);
            return;
        }

        // React StrictMode 중복 호출 시 1회성 인가코드 2회 교환 방지
        if (processedCodeRef.current === code) return;
        processedCodeRef.current = code;

        const mode = meta.consumeMode();

        const run = async () => {
            if (mode === 'link') {
                setStatusMessage(`마이페이지 계정에 ${meta.label} 계정을 연결하고 있습니다...`);
                try {
                    const res = await axiosInstance.post(meta.linkPath, { code, state });
                    toaster.create({
                        title: `${meta.label} 계정이 연결되었습니다.`,
                        description: res.data?.providerEmail
                            ? `연결된 이메일: ${res.data.providerEmail}`
                            : undefined,
                        type: 'success',
                    });
                } catch (e: any) {
                    const msg = e.response?.data?.message || `${meta.label} 계정 연결에 실패했습니다.`;
                    toaster.create({ title: msg, type: 'error' });
                } finally {
                    router.replace('/member/mypage?tab=settings');
                }
                return;
            }

            try {
                const res = await axiosInstance.post(meta.callbackPath, { code, state });
                const data = res.data;

                if (data?.status === 'LOGGED_IN' && data?.accessToken) {
                    setAuthSession(data.accessToken, data.refreshToken, data.user);
                    toaster.create({
                        title: `반가워요, ${data.user?.nickname || '집사'}님!`,
                        description: `${meta.label} 계정으로 로그인되었습니다.`,
                        type: 'success',
                    });
                    router.replace(data.returnTo || '/');
                    return;
                }

                if (data?.status === 'NEEDS_SIGNUP' && data?.signupToken) {
                    setPendingSignup({
                        provider,
                        email: data.email || null,
                        signupToken: data.signupToken,
                        returnTo: data.returnTo || '/',
                    });
                    if (data.email) {
                        setEmailInput(data.email);
                    }
                    setPhase('signup');
                    return;
                }

                setPhase('error');
                setStatusMessage(`${meta.label} 로그인 응답을 처리할 수 없습니다.`);
            } catch (e: any) {
                const msg = e.response?.data?.message || `${meta.label} 로그인 처리 중 오류가 발생했습니다.`;
                setPhase('error');
                setStatusMessage(msg);
                toaster.create({ title: msg, type: 'error' });
            }
        };

        run();
    }, [searchParams, router, meta, provider]);

    const handleCheckNickname = async () => {
        const trimmed = nickname.trim();
        if (trimmed.length < 2 || trimmed.length > 20) {
            toaster.create({ title: '닉네임은 2자 이상 20자 이하로 입력해주세요.', type: 'error' });
            return;
        }
        setIsCheckingNickname(true);
        try {
            const res = await axiosInstance.get(`/user/checkNickname?nickname=${encodeURIComponent(trimmed)}`);
            if (!res.data?.isAvailable) {
                setCheckedNickname(false);
                toaster.create({ title: '이미 사용 중인 닉네임입니다.', type: 'error' });
            } else {
                setCheckedNickname(true);
                toaster.create({ title: '사용 가능한 닉네임입니다.', type: 'success' });
            }
        } catch {
            toaster.create({ title: '닉네임 확인 중 오류가 발생했습니다.', type: 'error' });
        } finally {
            setIsCheckingNickname(false);
        }
    };

    const handleCompleteSignup = async () => {
        if (!pendingSignup) return;

        const finalEmail = (pendingSignup.email || emailInput).trim();
        if (!EMAIL_REGEX.test(finalEmail)) {
            toaster.create({ title: '올바른 이메일 주소를 입력해주세요.', type: 'error' });
            return;
        }

        const trimmedNickname = nickname.trim();
        if (trimmedNickname.length < 2 || trimmedNickname.length > 20) {
            toaster.create({ title: '닉네임은 2자 이상 20자 이하로 입력해주세요.', type: 'error' });
            return;
        }
        if (!checkedNickname) {
            toaster.create({ title: '닉네임 중복확인을 해주세요.', type: 'error' });
            return;
        }
        if (!agreeAge || !agreeTerms) {
            toaster.create({ title: '필수 이용약관에 동의해주세요.', type: 'error' });
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await axiosInstance.post('/user/oauth/social/complete', {
                signupToken: pendingSignup.signupToken,
                nickname: trimmedNickname,
                email: finalEmail,
                agreeMarketing,
            });
            const data = res.data;
            if (data?.accessToken) {
                setAuthSession(data.accessToken, data.refreshToken, data.user);
                toaster.create({
                    title: '가입완료!',
                    description: '와바로그에 오신 것을 환영합니다.',
                    type: 'success',
                });
                router.replace(data.returnTo || pendingSignup.returnTo || '/');
            }
        } catch (e: any) {
            const msg = e.response?.data?.message || '회원가입 완료 처리 중 오류가 발생했습니다.';
            toaster.create({ title: msg, type: 'error' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const inputStyle = {
        h: '48px',
        borderRadius: '16px',
        bg: 'var(--waba-surface)',
        color: 'var(--waba-ink)',
        _placeholder: { color: 'var(--waba-ink-3)' },
        border: '1px solid',
        borderColor: 'var(--waba-line)',
        px: 5,
        fontSize: '14px',
        _focus: { borderColor: '#6338A9', bg: 'var(--waba-card)', outline: 'none' },
    };

    if (phase === 'loading') {
        return (
            <Flex minH="70vh" align="center" justify="center" px={4}>
                <VStack gap={4} textAlign="center">
                    <Spinner size="lg" color="#6338A9" />
                    <Text fontSize="15px" fontWeight="700" color="var(--waba-ink)">
                        {statusMessage}
                    </Text>
                </VStack>
            </Flex>
        );
    }

    if (phase === 'error') {
        return (
            <Flex minH="70vh" align="center" justify="center" px={4}>
                <Box
                    maxW="440px"
                    w="full"
                    p={8}
                    borderRadius="24px"
                    bg="var(--waba-card)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                    textAlign="center"
                >
                    <Heading fontSize="20px" fontWeight="900" color="var(--waba-ink)" mb={2}>
                        {meta.label} 인증에 실패했어요
                    </Heading>
                    <Text fontSize="13.5px" color="var(--waba-ink-2)" mb={6}>
                        {statusMessage}
                    </Text>
                    <Button
                        w="full"
                        h="48px"
                        borderRadius="full"
                        bg="var(--waba-ink)"
                        color="var(--waba-bg)"
                        fontWeight="700"
                        _hover={{ bg: '#6338A9', color: '#FFFFFF' }}
                        onClick={() => router.replace('/')}
                    >
                        홈으로 돌아가기
                    </Button>
                </Box>
            </Flex>
        );
    }

    return (
        <Flex minH="75vh" align="center" justify="center" px={4} py={10}>
            <Box
                maxW="480px"
                w="full"
                p={{ base: 6, md: 8 }}
                borderRadius="28px"
                bg="var(--waba-card)"
                border="1px solid"
                borderColor="var(--waba-line)"
            >
                <HStack
                    display="inline-flex"
                    alignItems="center"
                    gap={2}
                    px={3}
                    py={1}
                    borderRadius="full"
                    bg={meta.badgeBg}
                    color={meta.badgeColor}
                    fontSize="11px"
                    fontWeight="800"
                    mb={3}
                >
                    <Text>{meta.badgeText}</Text>
                </HStack>

                <Heading fontSize={{ base: '22px', md: '25px' }} fontWeight="900" color="var(--waba-ink)" mb={1.5}>
                    닉네임만 정하면 가입 완료!
                </Heading>
                <Text fontSize="13px" color="var(--waba-ink-3)" mb={6}>
                    와바로그에서 활동할 고유 닉네임과 필수 약관에 동의해주세요.
                </Text>

                <VStack
                    gap={4}
                    align="stretch"
                    as="form"
                    onSubmit={(e: React.FormEvent) => {
                        e.preventDefault();
                        handleCompleteSignup();
                    }}
                >
                    <Field.Root>
                        <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">
                            이메일 계정
                        </Field.Label>
                        {pendingSignup?.email ? (
                            <Input
                                type="email"
                                value={pendingSignup.email}
                                disabled
                                {...inputStyle}
                            />
                        ) : (
                            <>
                                <Input
                                    type="email"
                                    placeholder="name@wabalog.com"
                                    value={emailInput}
                                    onChange={(e) => setEmailInput(e.target.value)}
                                    required
                                    {...inputStyle}
                                />
                                <Text fontSize="11.5px" color="var(--waba-ink-3)" mt={1} pl={1}>
                                    {meta.label}에서 이메일 정보를 전달받지 못해 사용하실 이메일을 입력해주세요.
                                </Text>
                            </>
                        )}
                    </Field.Root>

                    <Field.Root>
                        <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">
                            닉네임
                        </Field.Label>
                        <HStack gap={2} w="full">
                            <Input
                                type="text"
                                placeholder="활동할 닉네임 입력 (2~20자)"
                                value={nickname}
                                onChange={(e) => {
                                    setNickname(e.target.value);
                                    if (checkedNickname) setCheckedNickname(false);
                                }}
                                required
                                {...inputStyle}
                            />
                            <Button
                                type="button"
                                h="48px"
                                px={5}
                                borderRadius="16px"
                                bg={checkedNickname ? 'var(--waba-purple-soft)' : 'var(--waba-surface)'}
                                border="1px solid"
                                borderColor={checkedNickname ? 'var(--waba-purple-border)' : 'var(--waba-line)'}
                                color={checkedNickname ? 'var(--waba-purple-text)' : 'var(--waba-ink)'}
                                fontSize="13px"
                                fontWeight="700"
                                _hover={{ bg: 'var(--waba-line)' }}
                                flexShrink={0}
                                disabled={isCheckingNickname}
                                onClick={handleCheckNickname}
                            >
                                {isCheckingNickname ? '확인 중...' : checkedNickname ? '확인완료' : '중복확인'}
                            </Button>
                        </HStack>
                        {checkedNickname && (
                            <Text fontSize="11.5px" fontWeight="600" color="#16A34A" mt={1} pl={1}>
                                ✓ 사용 가능한 닉네임입니다.
                            </Text>
                        )}
                    </Field.Root>

                    <Box
                        p={4}
                        borderRadius="20px"
                        bg="var(--waba-surface)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                        mt={1}
                    >
                        <label
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                cursor: 'pointer',
                                paddingBottom: 10,
                                borderBottom: '1px solid var(--waba-line)',
                                fontWeight: 700,
                                fontSize: '14px',
                                color: 'var(--waba-ink)',
                            }}
                        >
                            <input
                                type="checkbox"
                                checked={isAllChecked}
                                onChange={(e) => handleAgreeAll(e.target.checked)}
                                style={{ width: 18, height: 18, accentColor: '#6338A9', cursor: 'pointer' }}
                            />
                            전체 약관에 동의합니다
                        </label>

                        <VStack gap={2.5} pt={3} align="stretch" fontSize="12.5px" color="var(--waba-ink-2)">
                            <Flex justify="space-between" align="center">
                                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={agreeAge}
                                        onChange={(e) => setAgreeAge(e.target.checked)}
                                        required
                                        style={{ width: 15, height: 15, accentColor: '#6338A9', cursor: 'pointer' }}
                                    />
                                    <span>
                                        <Span color="var(--waba-purple-text)" fontWeight="700">[필수]</Span> 만 14세 이상입니다
                                    </span>
                                </label>
                            </Flex>

                            <Flex justify="space-between" align="center" gap={2}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={agreeTerms}
                                        onChange={(e) => setAgreeTerms(e.target.checked)}
                                        required
                                        style={{ width: 15, height: 15, accentColor: '#6338A9', cursor: 'pointer' }}
                                    />
                                    <span>
                                        <Span color="var(--waba-purple-text)" fontWeight="700">[필수]</Span> 서비스 이용약관 및 개인정보 처리방침 동의
                                    </span>
                                </label>
                                <HStack gap={2} flexShrink={0} fontSize="11px" color="var(--waba-ink-3)">
                                    <a
                                        href="/terms"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ textDecoration: 'underline', color: 'inherit' }}
                                    >
                                        약관
                                    </a>
                                    <Span opacity={0.5}>·</Span>
                                    <a
                                        href="/privacy"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ textDecoration: 'underline', color: 'inherit' }}
                                    >
                                        개인정보
                                    </a>
                                </HStack>
                            </Flex>

                            <Flex justify="space-between" align="center">
                                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={agreeMarketing}
                                        onChange={(e) => setAgreeMarketing(e.target.checked)}
                                        style={{ width: 15, height: 15, accentColor: '#6338A9', cursor: 'pointer' }}
                                    />
                                    <Span color="var(--waba-ink-3)">
                                        <Span color="var(--waba-ink-3)" fontWeight="500">[선택]</Span> 마케팅 정보 수신 동의
                                    </Span>
                                </label>
                            </Flex>
                        </VStack>
                    </Box>

                    <Button
                        type="submit"
                        w="full"
                        h="52px"
                        borderRadius="full"
                        bg="var(--waba-ink)"
                        color="var(--waba-bg)"
                        fontSize="15px"
                        fontWeight="700"
                        _hover={{ bg: '#6338A9', color: '#FFFFFF' }}
                        loading={isSubmitting}
                        gap={2}
                        boxShadow="md"
                    >
                        <span>동의하고 가입 완료</span>
                        <ArrowRight size={17} />
                    </Button>
                </VStack>
            </Box>
        </Flex>
    );
}

export default function SocialCallbackClient({ provider }: { provider: SocialCallbackProvider }) {
    return (
        <Suspense
            fallback={
                <Flex minH="70vh" align="center" justify="center">
                    <Spinner size="lg" color="#6338A9" />
                </Flex>
            }
        >
            <SocialCallbackInner provider={provider} />
        </Suspense>
    );
}
