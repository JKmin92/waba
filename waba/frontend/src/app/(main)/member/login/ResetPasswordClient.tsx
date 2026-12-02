'use client';

import React, { useEffect, useState } from 'react';
import {
    Box,
    Button,
    Dialog,
    Field,
    Flex,
    Heading,
    HStack,
    Image,
    Input,
    Text,
    VStack,
} from '@chakra-ui/react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import axiosInstance from '@/utils/api';
import { toaster } from '@/components/ui/toaster';
import { evaluatePasswordStrength } from '@/utils/passwordPolicy';
import { startKakaoOAuth } from '@/utils/kakaoAuth';
import { startNaverOAuth } from '@/utils/naverAuth';
import { startGoogleOAuth } from '@/utils/googleAuth';
import OtpCodeInput, { OtpInputStatus } from '../../common/OtpCodeInput';
import PasswordStrengthInput from '../../common/PasswordStrengthInput';

type SocialProvider = 'KAKAO' | 'NAVER' | 'GOOGLE' | 'APPLE';
type ModalTabType = 'login' | 'join' | 'resetPassword';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const SOCIAL_CHANNEL_UI: Record<
    SocialProvider,
    {
        name: string;
        buttonLabel: string;
        iconSrc: string;
        bg: string;
        color: string;
        borderColor?: string;
        hoverBg?: string;
    }
> = {
    KAKAO: {
        name: '카카오',
        buttonLabel: '카카오로 바로 로그인',
        iconSrc: '/image/member/login/kakao.svg',
        bg: '#FEE500',
        color: '#191919',
    },
    NAVER: {
        name: '네이버',
        buttonLabel: '네이버로 바로 로그인',
        iconSrc: '/image/member/login/naver.svg',
        bg: '#03C75A',
        color: '#FFFFFF',
    },
    GOOGLE: {
        name: 'Google',
        buttonLabel: 'Google로 바로 로그인',
        iconSrc: '/image/member/login/google.svg',
        bg: '#FFFFFF',
        color: '#141416',
        borderColor: 'var(--waba-line)',
        hoverBg: '#F7F7FA',
    },
    APPLE: {
        name: 'Apple',
        buttonLabel: 'Apple로 계속하기',
        iconSrc: '/image/member/login/apple.svg',
        bg: '#FFFFFF',
        color: '#141416',
        borderColor: 'var(--waba-line)',
        hoverBg: '#F7F7FA',
    },
};

export default function ResetPasswordClient({
    initialEmail = '',
    setModalType,
    setIsEmailMode,
}: {
    initialEmail?: string;
    setModalType: (modalType: ModalTabType) => void;
    setIsEmailMode: (open: boolean) => void;
}) {
    const [email, setEmail] = useState(initialEmail);
    const [socialProviders, setSocialProviders] = useState<SocialProvider[]>([]);
    const [loadingSocialProvider, setLoadingSocialProvider] = useState<SocialProvider | null>(null);

    const [otpSent, setOtpSent] = useState(false);
    const [otpSending, setOtpSending] = useState(false);
    const [otpCode, setOtpCode] = useState('');
    const [otpStatus, setOtpStatus] = useState<OtpInputStatus>('idle');
    const [otpErrorMessage, setOtpErrorMessage] = useState('');
    const [otpErrorKey, setOtpErrorKey] = useState(0);
    const [otpExpiresLeft, setOtpExpiresLeft] = useState(0);
    const [otpCooldownLeft, setOtpCooldownLeft] = useState(0);
    const [resetToken, setResetToken] = useState<string | null>(null);

    const [newPassword, setNewPassword] = useState('');
    const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
    const [isConfirming, setIsConfirming] = useState(false);

    useEffect(() => {
        if (!otpSent || otpStatus === 'verified' || otpExpiresLeft <= 0) return;
        const timer = setInterval(() => {
            setOtpExpiresLeft((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [otpSent, otpStatus, otpExpiresLeft]);

    useEffect(() => {
        if (otpCooldownLeft <= 0) return;
        const timer = setInterval(() => {
            setOtpCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [otpCooldownLeft]);

    // 인증 완료 1초 뒤 OTP 영역 자동 접힘
    useEffect(() => {
        if (otpStatus !== 'verified' || !otpSent) return;
        const timer = setTimeout(() => {
            setOtpSent(false);
        }, 1000);
        return () => clearTimeout(timer);
    }, [otpStatus, otpSent]);

    const resetFlowState = () => {
        setSocialProviders([]);
        setOtpSent(false);
        setOtpCode('');
        setOtpStatus('idle');
        setOtpErrorMessage('');
        setOtpExpiresLeft(0);
        setOtpCooldownLeft(0);
        setResetToken(null);
        setNewPassword('');
        setNewPasswordConfirm('');
    };

    const handleSendOtp = async () => {
        const trimmedEmail = email.trim();
        if (!EMAIL_REGEX.test(trimmedEmail)) {
            toaster.create({ title: '올바른 이메일 주소를 입력해주세요.', type: 'error' });
            return;
        }
        setOtpSending(true);
        setSocialProviders([]);
        try {
            const res = await axiosInstance.post('/user/password-reset/send-otp', {
                email: trimmedEmail,
            });
            const data = res.data;

            if (data?.status === 'SOCIAL_ONLY' && Array.isArray(data?.providers)) {
                setOtpSent(false);
                setResetToken(null);
                setSocialProviders(data.providers);
                return;
            }

            setOtpSent(true);
            setOtpCode('');
            setOtpStatus('idle');
            setOtpErrorMessage('');
            setResetToken(null);
            setOtpExpiresLeft(data?.expiresIn ?? 300);
            setOtpCooldownLeft(data?.cooldownSeconds ?? 60);
            toaster.create({
                title: '인증번호를 발송했습니다.',
                description: `${trimmedEmail} 메일함에서 6자리 숫자를 확인해주세요.`,
                type: 'success',
            });
        } catch (e: any) {
            if (e.response?.status === 429 && e.response?.data?.retryAfter) {
                setOtpCooldownLeft(Number(e.response.data.retryAfter));
            }
            const msg = e.response?.data?.message || '계정 확인 중 오류가 발생했습니다.';
            toaster.create({ title: msg, type: 'error' });
        } finally {
            setOtpSending(false);
        }
    };

    const handleVerifyOtp = async (code: string) => {
        const trimmedEmail = email.trim();
        setOtpStatus('verifying');
        setOtpErrorMessage('');
        try {
            const res = await axiosInstance.post('/user/password-reset/verify-otp', {
                email: trimmedEmail,
                code,
            });
            setResetToken(res.data?.resetToken || null);
            setOtpStatus('verified');
            setOtpExpiresLeft(0);
            setOtpCooldownLeft(0);
            toaster.create({ title: '이메일 인증이 완료되었습니다.', type: 'success' });
        } catch (e: any) {
            const errCode = e.response?.data?.code;
            const msg = e.response?.data?.message || '인증번호 확인에 실패했습니다.';
            setOtpStatus('error');
            setOtpErrorMessage(msg);
            setOtpErrorKey((k) => k + 1);
            if (errCode === 'OTP_MISMATCH') {
                setTimeout(() => {
                    setOtpCode('');
                }, 450);
            }
        }
    };

    const handleSocialLogin = async (provider: SocialProvider) => {
        if (provider === 'APPLE') {
            toaster.create({
                title: 'Apple 로그인은 정식 도메인 오픈 시 지원 예정입니다.',
                type: 'info',
            });
            return;
        }
        if (loadingSocialProvider) return;
        setLoadingSocialProvider(provider);
        try {
            const returnTo = typeof window !== 'undefined' ? window.location.pathname : '/';
            if (provider === 'KAKAO') {
                await startKakaoOAuth('login', returnTo);
            } else if (provider === 'NAVER') {
                await startNaverOAuth('login', returnTo);
            } else if (provider === 'GOOGLE') {
                await startGoogleOAuth('login', returnTo);
            }
        } catch (e: any) {
            const msg = e.response?.data?.message || e.message || '소셜 로그인을 시작하지 못했습니다.';
            toaster.create({ title: msg, type: 'error' });
            setLoadingSocialProvider(null);
        }
    };

    const handleConfirmReset = async () => {
        if (!resetToken) {
            toaster.create({ title: '이메일 인증을 먼저 완료해주세요.', type: 'error' });
            return;
        }
        const trimmedEmail = email.trim();
        const pwEval = evaluatePasswordStrength(newPassword, trimmedEmail);
        if (!pwEval.isValid) {
            toaster.create({
                title: pwEval.errorMessage || '비밀번호 정책을 확인해주세요.',
                type: 'error',
            });
            return;
        }
        if (newPassword !== newPasswordConfirm) {
            toaster.create({ title: '비밀번호가 일치하지 않습니다.', type: 'error' });
            return;
        }

        setIsConfirming(true);
        try {
            await axiosInstance.post('/user/password-reset/confirm', {
                email: trimmedEmail,
                resetToken,
                newPassword,
            });
            toaster.create({
                title: '비밀번호가 변경되었습니다!',
                description: '새 비밀번호로 로그인해주세요.',
                type: 'success',
            });
            setIsEmailMode(true);
            setModalType('login');
        } catch (e: any) {
            const msg = e.response?.data?.message || '비밀번호 재설정에 실패했습니다.';
            toaster.create({ title: msg, type: 'error' });
        } finally {
            setIsConfirming(false);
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

    const isSocialOnlyFound = socialProviders.length > 0;

    return (
        <Flex flex="1" direction="column" justify="center" px={{ base: 6, md: 9 }} py={{ base: 9, md: 9 }}>
            <Box maxW="520px" mx="auto" w="full">
                <Box
                    display="inline-flex"
                    bg="var(--waba-purple-soft)"
                    color="var(--waba-purple-text)"
                    fontSize="11px"
                    fontWeight="800"
                    letterSpacing="0.06em"
                    px={3}
                    py={1}
                    borderRadius="full"
                    mb={3.5}
                >
                    PASSWORD RESET
                </Box>

                <Dialog.Title asChild>
                    <Heading fontSize={{ base: '24px', md: '26px' }} fontWeight="900" mb={1.5} color="var(--waba-ink)">
                        비밀번호를 잊으셨나요?
                    </Heading>
                </Dialog.Title>
                <Dialog.Description fontSize="13.5px" color="var(--waba-ink-3)" mb={6}>
                    가입하신 이메일을 입력하면 인증 후 새 비밀번호를 설정할 수 있습니다.
                </Dialog.Description>

                {isSocialOnlyFound ? (
                    <Box
                        p={5}
                        borderRadius="22px"
                        bg="var(--waba-surface)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                    >
                        <Text fontSize="12px" fontWeight="700" color="var(--waba-purple-text)" mb={1.5}>
                            간편 로그인 계정 안내
                        </Text>
                        <Text fontSize="14.5px" fontWeight="800" color="var(--waba-ink)" mb={1.5} wordBreak="break-all">
                            {email.trim()}
                        </Text>
                        <Text fontSize="13px" color="var(--waba-ink-2)" lineHeight="1.6" mb={4}>
                            이 이메일은 일반 회원가입이 아닌 아래 간편 로그인 채널로 가입되어 있어 별도 비밀번호를 재설정할 수 없습니다. 가입된 채널로 바로 로그인해주세요.
                        </Text>

                        {/* 가입된 채널 아이콘 배지 요약 */}
                        <HStack gap={2} mb={4} flexWrap="wrap">
                            {socialProviders.map((provider) => {
                                const info = SOCIAL_CHANNEL_UI[provider];
                                return (
                                    <HStack
                                        key={provider}
                                        px={3}
                                        py={1.5}
                                        borderRadius="full"
                                        bg={info.bg}
                                        color={info.color}
                                        border={info.borderColor ? '1px solid' : 'none'}
                                        borderColor={info.borderColor}
                                        fontSize="12px"
                                        fontWeight="700"
                                        gap={1.5}
                                    >
                                        <Image src={info.iconSrc} alt={info.name} w="3.5" h="3.5" />
                                        <Text>{info.name}</Text>
                                    </HStack>
                                );
                            })}
                        </HStack>

                        <VStack gap={2.5} align="stretch">
                            {socialProviders.map((provider) => {
                                const info = SOCIAL_CHANNEL_UI[provider];
                                return (
                                    <Button
                                        key={provider}
                                        type="button"
                                        h="48px"
                                        borderRadius="full"
                                        bg={info.bg}
                                        color={info.color}
                                        border={info.borderColor ? '1px solid' : 'none'}
                                        borderColor={info.borderColor}
                                        _hover={info.hoverBg ? { bg: info.hoverBg } : undefined}
                                        fontSize="14px"
                                        fontWeight="700"
                                        loading={loadingSocialProvider === provider}
                                        onClick={() => handleSocialLogin(provider)}
                                    >
                                        <Image src={info.iconSrc} alt={info.name} w="4" h="4" />
                                        {info.buttonLabel}
                                    </Button>
                                );
                            })}
                        </VStack>

                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            w="full"
                            mt={3}
                            color="var(--waba-ink-3)"
                            fontWeight="600"
                            onClick={() => resetFlowState()}
                        >
                            다른 이메일로 다시 찾기
                        </Button>
                    </Box>
                ) : (
                    <VStack
                        gap={4}
                        align="stretch"
                        as="form"
                        onSubmit={(e: React.FormEvent) => {
                            e.preventDefault();
                            handleConfirmReset();
                        }}
                    >
                        {/* 이메일 입력 + 인증번호 발송 */}
                        <Field.Root>
                            <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">
                                가입 이메일
                            </Field.Label>
                            <HStack gap={2} w="full">
                                <Input
                                    type="email"
                                    placeholder="name@wabalog.com"
                                    value={email}
                                    disabled={Boolean(resetToken)}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        if (otpSent || resetToken || socialProviders.length > 0) {
                                            resetFlowState();
                                        }
                                    }}
                                    required
                                    {...inputStyle}
                                />
                                {resetToken ? (
                                    <Button
                                        type="button"
                                        h="48px"
                                        px={4}
                                        borderRadius="16px"
                                        bg="var(--waba-surface)"
                                        border="1px solid"
                                        borderColor="var(--waba-line)"
                                        color="var(--waba-ink-2)"
                                        fontSize="13px"
                                        fontWeight="700"
                                        _hover={{ bg: 'var(--waba-line)', color: 'var(--waba-ink)' }}
                                        flexShrink={0}
                                        onClick={() => resetFlowState()}
                                    >
                                        변경
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        h="48px"
                                        px={4}
                                        borderRadius="16px"
                                        bg={otpSent ? 'var(--waba-surface)' : '#6338A9'}
                                        border="1px solid"
                                        borderColor={otpSent ? 'var(--waba-line)' : '#6338A9'}
                                        color={otpSent ? 'var(--waba-ink)' : '#FFFFFF'}
                                        fontSize="13px"
                                        fontWeight="700"
                                        _hover={
                                            otpSent
                                                ? { bg: 'var(--waba-line)' }
                                                : { bg: '#522C8E', borderColor: '#522C8E' }
                                        }
                                        flexShrink={0}
                                        disabled={otpSending || otpCooldownLeft > 0}
                                        onClick={handleSendOtp}
                                    >
                                        {otpSending
                                            ? '확인 중...'
                                            : otpCooldownLeft > 0
                                              ? `재발송 (${otpCooldownLeft}s)`
                                              : otpSent
                                                ? '재발송'
                                                : '인증번호 발송'}
                                    </Button>
                                )}
                            </HStack>

                            <AnimatePresence initial={false}>
                                {otpSent && (
                                    <motion.div
                                        key="reset-otp-panel"
                                        initial={{ opacity: 0, height: 0, marginTop: 0 }}
                                        animate={{ opacity: 1, height: 'auto', marginTop: 10 }}
                                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                                        style={{ width: '100%', overflow: 'hidden' }}
                                    >
                                        <OtpCodeInput
                                            email={email.trim()}
                                            value={otpCode}
                                            onChange={(next) => {
                                                setOtpCode(next);
                                                if (otpStatus === 'error') {
                                                    setOtpStatus('idle');
                                                    setOtpErrorMessage('');
                                                }
                                            }}
                                            onComplete={handleVerifyOtp}
                                            status={otpStatus}
                                            errorMessage={otpErrorMessage}
                                            errorKey={otpErrorKey}
                                            expiresLeftSeconds={otpExpiresLeft}
                                        />
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            {resetToken && !otpSent && (
                                <Text fontSize="11.5px" fontWeight="600" color="#16A34A" mt={1} pl={1}>
                                    ✓ 이메일 인증이 완료되었습니다.
                                </Text>
                            )}
                        </Field.Root>

                        {/* 인증 완료 후 새 비밀번호 입력 */}
                        {resetToken && (
                            <>
                                <Field.Root>
                                    <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">
                                        새 비밀번호
                                    </Field.Label>
                                    <PasswordStrengthInput
                                        value={newPassword}
                                        onChange={setNewPassword}
                                        email={email}
                                        inputVariant="join"
                                        placeholder="새 비밀번호를 입력해주세요"
                                        required
                                        autoComplete="new-password"
                                    />
                                </Field.Root>

                                <Field.Root>
                                    <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">
                                        새 비밀번호 확인
                                    </Field.Label>
                                    <Input
                                        type="password"
                                        placeholder="새 비밀번호를 한 번 더 입력해주세요"
                                        value={newPasswordConfirm}
                                        onChange={(e) => setNewPasswordConfirm(e.target.value)}
                                        required
                                        {...inputStyle}
                                    />
                                    {newPasswordConfirm.length > 0 && (
                                        <Text
                                            fontSize="11.5px"
                                            fontWeight="600"
                                            color={newPassword === newPasswordConfirm ? '#16A34A' : 'red.500'}
                                            mt={1}
                                            pl={1}
                                        >
                                            {newPassword === newPasswordConfirm
                                                ? '✓ 비밀번호가 일치합니다.'
                                                : '비밀번호가 일치하지 않습니다.'}
                                        </Text>
                                    )}
                                </Field.Root>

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
                                    loading={isConfirming}
                                    gap={2}
                                    mt={1}
                                    boxShadow="md"
                                >
                                    <span>비밀번호 재설정 완료</span>
                                    <ArrowRight size={17} />
                                </Button>
                            </>
                        )}
                    </VStack>
                )}

                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    w="full"
                    mt={5}
                    color="var(--waba-ink-3)"
                    fontWeight="600"
                    gap={1.5}
                    onClick={() => {
                        setIsEmailMode(true);
                        setModalType('login');
                    }}
                >
                    <ArrowLeft size={14} />
                    로그인으로 돌아가기
                </Button>
            </Box>
        </Flex>
    );
}
