'use client'

import { toaster } from "@/components/ui/toaster"
import axiosInstance from "@/utils/api"
import { Box, Button, Dialog, Field, Flex, Heading, HStack, Image, Input, Span, Text, VStack } from "@chakra-ui/react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowRight } from "lucide-react"
import { useEffect, useState } from "react"
import OtpCodeInput, { OtpInputStatus } from "../../common/OtpCodeInput"
import PasswordStrengthInput from "../../common/PasswordStrengthInput"
import { evaluatePasswordStrength } from "@/utils/passwordPolicy"
import { startKakaoOAuth } from "@/utils/kakaoAuth"
import { startNaverOAuth } from "@/utils/naverAuth"
import { startGoogleOAuth } from "@/utils/googleAuth"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Apple Developer 등록 및 HTTPS 도메인 적용 후 true로 전환
const SHOW_APPLE_LOGIN = false;

export default function JoinClient({ setModalType, setOpen }: { setModalType: (modalType: 'login' | 'join' | 'resetPassword') => void, setOpen: (open: boolean) => void }) {
    const [email, setEmail] = useState("")
    const [otpSent, setOtpSent] = useState(false)
    const [otpSending, setOtpSending] = useState(false)
    const [otpCode, setOtpCode] = useState("")
    const [otpStatus, setOtpStatus] = useState<OtpInputStatus>('idle')
    const [otpErrorMessage, setOtpErrorMessage] = useState("")
    const [otpErrorKey, setOtpErrorKey] = useState(0)
    const [otpExpiresLeft, setOtpExpiresLeft] = useState(0)
    const [otpCooldownLeft, setOtpCooldownLeft] = useState(0)
    const [emailVerificationToken, setEmailVerificationToken] = useState<string | null>(null)

    const [password, setPassword] = useState("")
    const [passwordConfirm, setPasswordConfirm] = useState("")
    const [nickname, setNickname] = useState("")
    const [checkedNickname, setCheckedNickname] = useState(false);
    const [isKakaoLoading, setIsKakaoLoading] = useState(false);
    const [isNaverLoading, setIsNaverLoading] = useState(false);
    const [isGoogleLoading, setIsGoogleLoading] = useState(false);

    const handleKakaoJoin = async () => {
        if (isKakaoLoading) return;
        setIsKakaoLoading(true);
        try {
            const returnTo = typeof window !== 'undefined' ? window.location.pathname : '/';
            await startKakaoOAuth('login', returnTo);
        } catch (e: any) {
            const msg = e.response?.data?.message || e.message || '카카오 로그인을 시작하지 못했습니다.';
            toaster.create({ title: msg, type: 'error' });
            setIsKakaoLoading(false);
        }
    };

    const handleNaverJoin = async () => {
        if (isNaverLoading) return;
        setIsNaverLoading(true);
        try {
            const returnTo = typeof window !== 'undefined' ? window.location.pathname : '/';
            await startNaverOAuth('login', returnTo);
        } catch (e: any) {
            const msg = e.response?.data?.message || e.message || '네이버 로그인을 시작하지 못했습니다.';
            toaster.create({ title: msg, type: 'error' });
            setIsNaverLoading(false);
        }
    };

    const handleGoogleJoin = async () => {
        if (isGoogleLoading) return;
        setIsGoogleLoading(true);
        try {
            const returnTo = typeof window !== 'undefined' ? window.location.pathname : '/';
            await startGoogleOAuth('login', returnTo);
        } catch (e: any) {
            const msg = e.response?.data?.message || e.message || 'Google 로그인을 시작하지 못했습니다.';
            toaster.create({ title: msg, type: 'error' });
            setIsGoogleLoading(false);
        }
    };

    // 약관 동의 상태
    const [agreeAge, setAgreeAge] = useState(false)
    const [agreeTerms, setAgreeTerms] = useState(false)
    const [agreeMarketing, setAgreeMarketing] = useState(false)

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

    useEffect(() => {
        if (otpStatus !== 'verified' || !otpSent) return;
        const timer = setTimeout(() => {
            setOtpSent(false);
        }, 1000);
        return () => clearTimeout(timer);
    }, [otpStatus, otpSent]);

    const resetOtpState = () => {
        setOtpSent(false);
        setOtpCode("");
        setOtpStatus('idle');
        setOtpErrorMessage("");
        setOtpExpiresLeft(0);
        setOtpCooldownLeft(0);
        setEmailVerificationToken(null);
    };

    const handleSendOtp = async () => {
        const trimmedEmail = email.trim();
        if (!EMAIL_REGEX.test(trimmedEmail)) {
            toaster.create({ title: '올바른 이메일 주소를 입력해주세요.', type: 'error' });
            return;
        }
        setOtpSending(true);
        try {
            const res = await axiosInstance.post("/user/email-otp/send", { email: trimmedEmail });
            setOtpSent(true);
            setOtpCode("");
            setOtpStatus('idle');
            setOtpErrorMessage("");
            setEmailVerificationToken(null);
            setOtpExpiresLeft(res.data?.expiresIn ?? 300);
            setOtpCooldownLeft(res.data?.cooldownSeconds ?? 60);
            toaster.create({
                title: '인증번호를 발송했습니다.',
                description: `${trimmedEmail} 메일함에서 6자리 숫자를 확인해주세요.`,
                type: 'success',
            });
        } catch (e: any) {
            if (e.response?.status === 429 && e.response?.data?.retryAfter) {
                setOtpCooldownLeft(Number(e.response.data.retryAfter));
            }
            const msg = e.response?.data?.message || '인증번호 발송에 실패했습니다.';
            toaster.create({ title: msg, type: 'error' });
        } finally {
            setOtpSending(false);
        }
    };

    const handleVerifyOtp = async (code: string) => {
        const trimmedEmail = email.trim();
        setOtpStatus('verifying');
        setOtpErrorMessage("");
        try {
            const res = await axiosInstance.post("/user/email-otp/verify", {
                email: trimmedEmail,
                code,
            });
            setEmailVerificationToken(res.data?.verificationToken || null);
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
                    setOtpCode("");
                }, 450);
            }
        }
    };

    const isAllChecked = agreeAge && agreeTerms && agreeMarketing
    const handleAgreeAll = (checked: boolean) => {
        setAgreeAge(checked)
        setAgreeTerms(checked)
        setAgreeMarketing(checked)
    }

    const handleJoinSubmit = async () => {
        try {
            if (!agreeAge || !agreeTerms) {
                toaster.create({ title: '필수 이용약관에 동의해주세요.', type: 'error' });
                return;
            }
            if (!emailVerificationToken) {
                toaster.create({ title: '이메일 인증을 완료해주세요.', type: 'error' });
                return;
            }
            const pwEval = evaluatePasswordStrength(password, email);
            if (!pwEval.isValid) {
                toaster.create({ title: pwEval.errorMessage || '비밀번호 정책을 확인해주세요.', type: 'error' });
                return;
            }
            if (password !== passwordConfirm) {
                toaster.create({ title: '비밀번호가 일치하지 않습니다.', type: 'error' });
                return;
            }

            if (!checkedNickname) {
                toaster.create({ title: '닉네임 중복확인을 해주세요.', type: 'error' });
                return;
            }

            const userData = {
                email: email.trim(),
                password,
                nickname,
                agreeMarketing,
                emailVerificationToken,
            };
            const res = await axiosInstance.post("/user/join", userData);
            if (res.data?.user?.email || res.data?.email) {
                toaster.create({ title: '가입완료!', description: '와바로그에 가입해주셔서 감사합니다.', type: 'success' });
                setOpen(false);
            }

        } catch (e: any) {
            if (e.response?.status === 400 || e.response?.status === 409 || e.response?.status === 429) {
                const errorMessage = e.response.data?.message || '오류가 발생했습니다.';
                toaster.create({ title: errorMessage, type: 'error' });
                return;
            }
            toaster.create({ title: '오류가 발생했습니다.', type: 'error' });
        }

    }

    const checkNickname = async () => {
        try {
            const res = await axiosInstance.get(`/user/checkNickname?nickname=${nickname}`);
            const result = res.data.isAvailable;

            if (!result) {
                toaster.create({ title: '이미 사용 중인 닉네임입니다.', type: 'error' });
            } else {
                setCheckedNickname(true);
                toaster.create({ title: '사용 가능한 닉네임입니다.', type: 'success' });
            }
        } catch {
            toaster.create({ title: '오류가 발생했습니다.', type: 'error' });
        }
    }

    const inputStyle = {
        h: "48px",
        borderRadius: "16px",
        bg: "var(--waba-surface)",
        color: "var(--waba-ink)",
        _placeholder: { color: "var(--waba-ink-3)" },
        border: "1px solid",
        borderColor: "var(--waba-line)",
        px: 5,
        fontSize: "14px",
        _focus: { borderColor: "#6338A9", bg: "var(--waba-card)", outline: "none" },
    }

    return (
        <Flex flex="1" direction="column" justify="center" px={{ base: 6, md: 9 }} py={{ base: 8, md: 8 }}>
            <Box maxW="520px" mx="auto" w="full">

                {/* 1. Header Block */}
                <Box mb={6}>
                    <HStack
                        display="inline-flex"
                        alignItems="center"
                        gap={2}
                        px={3}
                        py={1}
                        borderRadius="full"
                        bg="var(--waba-purple-soft)"
                        color="var(--waba-purple-text)"
                        fontSize="11px"
                        fontWeight="700"
                        letterSpacing="0.05em"
                        mb={3}
                    >
                        <Box w="6px" h="6px" borderRadius="full" bg="#6338A9" />
                        <Text>WELCOME TO WABALOG</Text>
                    </HStack>

                    <Dialog.Title asChild>
                        <Heading fontSize={{ base: "26px", md: "28px" }} fontWeight="900" mb={1.5} color="var(--waba-ink)">
                            함께해서 반가워요, 집사님!
                        </Heading>
                    </Dialog.Title>
                    <Dialog.Description fontSize="13px" color="var(--waba-ink-3)">
                        간편 계정 연동으로 3초 만에 시작하거나 이메일로 가입하세요.
                    </Dialog.Description>
                </Box>

                {/* 2. Social Quick Sign-in Section (스티치 구조: 카카오 전체 폭 + 네이버/애플 2열) */}
                <VStack gap={2.5} align="stretch" mb={6}>
                    <HStack>
                        <Button
                            type="button"
                            flex="1"
                            h="48px"
                            borderRadius="full"
                            bg="#FEE500"
                            color="#191919"
                            fontSize="14px"
                            fontWeight="700"
                            boxShadow="xs"
                            loading={isKakaoLoading}
                            onClick={handleKakaoJoin}
                        >
                            <Image src="/image/member/login/kakao.svg" w="4" h="4" />
                            카카오로 시작하기
                        </Button>
                        <Button
                            type="button"
                            flex="1"
                            h="48px"
                            rounded="full"
                            bg="#03C75A"
                            color="white"
                            fontSize="13px"
                            fontWeight="700"
                            boxShadow="xs"
                            loading={isNaverLoading}
                            onClick={handleNaverJoin}
                        >
                            <Image src="/image/member/login/naver.svg" w="3.5" h="3.5" />
                            네이버로 시작하기
                        </Button>
                    </HStack>
                    {/* Naver & Apple Grid */}
                    <HStack gap={2.5}>
                        <Button
                            type="button"
                            flex="1"
                            h="48px"
                            rounded="full"
                            bg="#FFFFFF"
                            color="#141416"
                            border="1px solid"
                            borderColor="var(--waba-line)"
                            fontSize="13px"
                            fontWeight="700"
                            boxShadow="xs"
                            loading={isGoogleLoading}
                            onClick={handleGoogleJoin}
                        >
                            <Image src="/image/member/login/google.svg" w="3.5" h="3.5" />
                            Google로 시작하기
                        </Button>
                        {SHOW_APPLE_LOGIN && (
                            <Button
                                flex="1"
                                h="48px"
                                rounded="full"
                                bg="#FFFFFF"
                                color="#141416"
                                border="1px solid"
                                borderColor="var(--waba-line)"
                                fontSize="13px"
                                fontWeight="700"
                                boxShadow="xs"
                            >
                                <Image src="/image/member/login/apple.svg" w="3.5" h="3.5" />
                                Apple로 시작하기
                            </Button>
                        )}
                    </HStack>
                </VStack>

                {/* 3. Divider */}
                <Flex align="center" justify="center" position="relative" my={6}>
                    <Box w="full" h="1px" bg="var(--waba-line)" />
                    <Text
                        position="absolute"
                        bg="var(--waba-card)"
                        px={3}
                        fontSize="12px"
                        color="var(--waba-ink-3)"
                        fontWeight="600"
                    >
                        또는 이메일로 직접 가입
                    </Text>
                </Flex>

                {/* 4. Structured Form (이메일, 비밀번호, 비밀번호 확인, 닉네임) */}
                <VStack
                    gap={3.5}
                    align="stretch"
                    as="form"
                    onSubmit={(e: React.FormEvent) => {
                        e.preventDefault()
                        handleJoinSubmit()
                    }}
                >
                    {/* 이메일 계정 & 6자리 OTP 인증 */}
                    <Field.Root>
                        <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">이메일 계정</Field.Label>
                        <HStack gap={2} w="full">
                            <Input
                                type="email"
                                placeholder="name@wabalog.com"
                                value={email}
                                disabled={Boolean(emailVerificationToken)}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    if (otpSent || emailVerificationToken) {
                                        resetOtpState();
                                    }
                                }}
                                required
                                {...inputStyle}
                            />
                            {emailVerificationToken ? (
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
                                    _hover={{ bg: "var(--waba-line)", color: "var(--waba-ink)" }}
                                    flexShrink={0}
                                    onClick={() => resetOtpState()}
                                >
                                    변경
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    h="48px"
                                    px={4}
                                    borderRadius="16px"
                                    bg={otpSent ? "var(--waba-surface)" : "#6338A9"}
                                    border="1px solid"
                                    borderColor={otpSent ? "var(--waba-line)" : "#6338A9"}
                                    color={otpSent ? "var(--waba-ink)" : "#FFFFFF"}
                                    fontSize="13px"
                                    fontWeight="700"
                                    _hover={
                                        otpSent
                                            ? { bg: "var(--waba-line)" }
                                            : { bg: "#522C8E", borderColor: "#522C8E" }
                                    }
                                    flexShrink={0}
                                    disabled={otpSending || otpCooldownLeft > 0}
                                    onClick={handleSendOtp}
                                >
                                    {otpSending
                                        ? "발송 중..."
                                        : otpCooldownLeft > 0
                                            ? `재발송 (${otpCooldownLeft}s)`
                                            : otpSent
                                                ? "재발송"
                                                : "인증번호 발송"}
                                </Button>
                            )}
                        </HStack>

                        <AnimatePresence initial={false}>
                            {otpSent && (
                                <motion.div
                                    key="email-otp-panel"
                                    initial={{ opacity: 0, height: 0, marginTop: 0 }}
                                    animate={{ opacity: 1, height: "auto", marginTop: 10 }}
                                    exit={{ opacity: 0, height: 0, marginTop: 0 }}
                                    transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                                    style={{ width: "100%", overflow: "hidden" }}
                                >
                                    <OtpCodeInput
                                        email={email.trim()}
                                        value={otpCode}
                                        onChange={(next) => {
                                            setOtpCode(next);
                                            if (otpStatus === 'error') {
                                                setOtpStatus('idle');
                                                setOtpErrorMessage("");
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

                        {emailVerificationToken && !otpSent && (
                            <Text
                                fontSize="11.5px"
                                fontWeight="600"
                                color="#16A34A"
                                mt={1}
                                pl={1}
                            >
                                ✓ 이메일 인증이 완료되었습니다.
                            </Text>
                        )}
                    </Field.Root>

                    {/* 비밀번호 */}
                    <Field.Root>
                        <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">비밀번호</Field.Label>
                        <PasswordStrengthInput
                            value={password}
                            onChange={setPassword}
                            email={email}
                            inputVariant="join"
                            required
                            autoComplete="new-password"
                        />
                    </Field.Root>

                    {/* 비밀번호 확인 */}
                    <Field.Root>
                        <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">비밀번호 확인</Field.Label>
                        <Input
                            type="password"
                            placeholder="비밀번호를 한 번 더 입력해주세요"
                            value={passwordConfirm}
                            onChange={(e) => setPasswordConfirm(e.target.value)}
                            required
                            {...inputStyle}
                        />
                        {passwordConfirm.length > 0 && (
                            <Text
                                fontSize="11.5px"
                                fontWeight="600"
                                color={password === passwordConfirm ? '#16A34A' : 'red.500'}
                                mt={1}
                                pl={1}
                            >
                                {password === passwordConfirm ? '✓ 비밀번호가 일치합니다.' : '비밀번호가 일치하지 않습니다.'}
                            </Text>
                        )}
                    </Field.Root>

                    {/* 닉네임 & 중복확인 버튼 */}
                    <Field.Root>
                        <Field.Label fontSize="12px" fontWeight="700" color="var(--waba-ink)">닉네임</Field.Label>
                        <HStack gap={2} w="full">
                            <Input
                                type="text"
                                placeholder="활동할 닉네임 입력 (예: 몽실이네)"
                                value={nickname}
                                onChange={(e) => setNickname(e.target.value)}
                                disabled={checkedNickname ? true : false}
                                required
                                {...inputStyle}
                            />
                            {!checkedNickname && (
                                <Button
                                    type="button"
                                    h="48px"
                                    px={5}
                                    borderRadius="16px"
                                    bg="var(--waba-surface)"
                                    border="1px solid"
                                    borderColor="var(--waba-line)"
                                    color="var(--waba-ink)"
                                    fontSize="13px"
                                    fontWeight="700"
                                    _hover={{ bg: "var(--waba-line)" }}
                                    flexShrink={0}
                                    onClick={checkNickname}
                                >
                                    중복확인
                                </Button>
                            )}

                        </HStack>
                    </Field.Root>

                    {/* 5. Terms Agreement Bento Module (약관 동의 벤토 박스) */}
                    <Box
                        p={4}
                        borderRadius="20px"
                        bg="var(--waba-surface)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                        mt={1}
                    >
                        {/* 전체 동의 마스터 체크 */}
                        <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", paddingBottom: 10, borderBottom: "1px solid var(--waba-line)", fontWeight: 700, fontSize: "14px", color: "var(--waba-ink)" }}>
                            <input
                                type="checkbox"
                                checked={isAllChecked}
                                onChange={(e) => handleAgreeAll(e.target.checked)}
                                style={{ width: 18, height: 18, accentColor: "#6338A9", cursor: "pointer" }}
                            />
                            전체 약관에 동의합니다
                        </label>

                        {/* 개별 세부 체크 항목들 */}
                        <VStack gap={2.5} pt={3} align="stretch" fontSize="12.5px" color="var(--waba-ink-2)">
                            <Flex justify="space-between" align="center">
                                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                    <input
                                        type="checkbox"
                                        checked={agreeAge}
                                        onChange={(e) => setAgreeAge(e.target.checked)}
                                        required
                                        style={{ width: 15, height: 15, accentColor: "#6338A9", cursor: "pointer" }}
                                    />
                                    <span><Span color="var(--waba-purple-text)" fontWeight="700">[필수]</Span> 만 14세 이상입니다</span>
                                </label>
                            </Flex>

                            <Flex justify="space-between" align="center" gap={2}>
                                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                    <input
                                        type="checkbox"
                                        checked={agreeTerms}
                                        onChange={(e) => setAgreeTerms(e.target.checked)}
                                        required
                                        style={{ width: 15, height: 15, accentColor: "#6338A9", cursor: "pointer" }}
                                    />
                                    <span><Span color="var(--waba-purple-text)" fontWeight="700">[필수]</Span> 서비스 이용약관 및 개인정보 처리방침 동의</span>
                                </label>
                                <HStack gap={2} flexShrink={0} fontSize="11px" color="var(--waba-ink-3)">
                                    <a
                                        href="/terms"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ textDecoration: "underline", color: "inherit" }}
                                    >
                                        약관
                                    </a>
                                    <Span opacity={0.5}>·</Span>
                                    <a
                                        href="/privacy"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ textDecoration: "underline", color: "inherit" }}
                                    >
                                        개인정보
                                    </a>
                                </HStack>
                            </Flex>

                            <Flex justify="space-between" align="center">
                                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                                    <input
                                        type="checkbox"
                                        checked={agreeMarketing}
                                        onChange={(e) => setAgreeMarketing(e.target.checked)}
                                        style={{ width: 15, height: 15, accentColor: "#6338A9", cursor: "pointer" }}
                                    />
                                    <Span color="var(--waba-ink-3)"><Span color="var(--waba-ink-3)" fontWeight="500">[선택]</Span> 마케팅 정보 수신 동의</Span>
                                </label>
                            </Flex>
                        </VStack>
                    </Box>

                    {/* 6. Primary Signup CTA Button */}
                    <Button
                        type="submit"
                        w="full"
                        h="52px"
                        borderRadius="full"
                        bg="var(--waba-ink)"
                        color="var(--waba-bg)"
                        fontSize="15px"
                        fontWeight="700"
                        _hover={{ bg: "#6338A9", color: "#FFFFFF" }}
                        mt={2}
                        gap={2}
                        boxShadow="md"
                    >
                        <span>동의하고 회원가입 완료</span>
                        <ArrowRight size={17} />
                    </Button>
                </VStack>

                {/* 7. Login Direction Footer Link */}
                <Box textAlign="center" pt={4}>
                    <Text fontSize="12.5px" color="var(--waba-ink-3)">
                        이미 WABALOG 계정이 있으신가요?{" "}
                        <Span
                            color="var(--waba-purple-text)"
                            fontWeight="700"
                            textDecoration="underline"
                            cursor="pointer"
                            ml={1}
                            onClick={() => setModalType('login')}
                        >
                            로그인하기 →
                        </Span>
                    </Text>
                </Box>

            </Box>
        </Flex>
    )
}
