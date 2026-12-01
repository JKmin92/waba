'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Box, Flex, HStack, Text } from '@chakra-ui/react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';

export type OtpInputStatus = 'idle' | 'verifying' | 'verified' | 'error';

interface OtpCodeInputProps {
    email: string;
    value: string;
    onChange: (code: string) => void;
    onComplete?: (code: string) => void;
    status: OtpInputStatus;
    errorMessage?: string;
    errorKey?: number;
    expiresLeftSeconds?: number | null;
    disabled?: boolean;
}

const SLOT_COUNT = 6;
const SLOT_GAP = 7;
const SLOT_HEIGHT = 56;
const VERIFIED_GREEN = '#34D17A';
const VERIFIED_TEXT = '#04140A';

const formatCountdown = (seconds: number) => {
    const clamped = Math.max(0, Math.floor(seconds));
    const min = Math.floor(clamped / 60);
    const sec = clamped % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

export default function OtpCodeInput({
    email,
    value,
    onChange,
    onComplete,
    status,
    errorMessage,
    errorKey = 0,
    expiresLeftSeconds = null,
    disabled = false,
}: OtpCodeInputProps) {
    const prefersReducedMotion = useReducedMotion();
    const trackRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const shakeControls = useAnimationControls();

    const [trackWidth, setTrackWidth] = useState(320);
    const [isFocused, setIsFocused] = useState(false);

    const isVerified = status === 'verified';
    const isVerifying = status === 'verifying';
    const isError = status === 'error';
    const isInputDisabled = disabled || isVerified || isVerifying;

    // 트랙 너비 측정 (Responsive spring layout 계산용)
    useEffect(() => {
        const el = trackRef.current;
        if (!el) return;

        const measure = () => {
            const w = el.getBoundingClientRect().width;
            if (w > 0) setTrackWidth(w);
        };
        measure();

        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                if (entry.contentRect.width > 0) {
                    setTrackWidth(entry.contentRect.width);
                }
            }
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    // 최초 마운트 시 입력창 포커스
    useEffect(() => {
        if (!isInputDisabled) {
            const timer = setTimeout(() => {
                inputRef.current?.focus();
            }, 120);
            return () => clearTimeout(timer);
        }
    }, []);

    // 오류 발생 시 수평 shake (focus 유지)
    useEffect(() => {
        if (isError && errorKey > 0 && !prefersReducedMotion) {
            shakeControls.start({
                x: [0, -7, 7, -5, 5, -2, 2, 0],
                transition: { duration: 0.36, ease: 'easeInOut' },
            });
        }
    }, [isError, errorKey, prefersReducedMotion, shakeControls]);

    const cleanDigits = value.replace(/\D/g, '').slice(0, SLOT_COUNT);
    const activeIndex = Math.min(cleanDigits.length, SLOT_COUNT - 1);

    const handleRawChange = (raw: string) => {
        if (isInputDisabled) return;
        const next = raw.replace(/\D/g, '').slice(0, SLOT_COUNT);
        onChange(next);
        if (next.length === SLOT_COUNT && next !== cleanDigits) {
            onComplete?.(next);
        }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        if (isInputDisabled) return;
        const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, SLOT_COUNT);
        if (!pasted) return;
        e.preventDefault();
        onChange(pasted);
        if (pasted.length === SLOT_COUNT) {
            onComplete?.(pasted);
        }
    };

    // 타일 기하학 계산 (일반 6칸 <-> 인증완료 그린 필 병합)
    const tileW = Math.max(24, (trackWidth - SLOT_GAP * (SLOT_COUNT - 1)) / SLOT_COUNT);
    const mergeInset = Math.min(16, trackWidth * 0.05);
    const mergedTotalW = Math.max(120, trackWidth - mergeInset * 2);
    const mergedSlotW = mergedTotalW / SLOT_COUNT;

    const getCornerRadii = (index: number) => {
        if (!isVerified) {
            return {
                borderTopLeftRadius: 14,
                borderTopRightRadius: 14,
                borderBottomRightRadius: 14,
                borderBottomLeftRadius: 14,
            };
        }
        if (index === 0) {
            return {
                borderTopLeftRadius: 14,
                borderTopRightRadius: 0,
                borderBottomRightRadius: 0,
                borderBottomLeftRadius: 14,
            };
        }
        if (index === SLOT_COUNT - 1) {
            return {
                borderTopLeftRadius: 0,
                borderTopRightRadius: 14,
                borderBottomRightRadius: 14,
                borderBottomLeftRadius: 0,
            };
        }
        return {
            borderTopLeftRadius: 0,
            borderTopRightRadius: 0,
            borderBottomRightRadius: 0,
            borderBottomLeftRadius: 0,
        };
    };

    const isExpired = expiresLeftSeconds !== null && expiresLeftSeconds <= 0;
    const isExpiringSoon = expiresLeftSeconds !== null && expiresLeftSeconds > 0 && expiresLeftSeconds < 60;

    return (
        <Box
            p={4}
            borderRadius="20px"
            bg="var(--waba-otp-stage)"
            border="1px solid"
            borderColor="var(--waba-line)"
            transition="background-color 0.2s ease, border-color 0.2s ease"
        >
            {/* 상단 안내 + 남은 시간 */}
            <Flex justify="space-between" align="center" gap={2} mb={3.5} flexWrap="wrap">
                <Text fontSize="12.5px" color="var(--waba-ink-3)" lineHeight="1.4">
                    <Text as="span" color="var(--waba-ink)" fontWeight="700">
                        {email}
                    </Text>
                    {' '}으로 보낸 6자리 번호
                </Text>

                {!isVerified && expiresLeftSeconds !== null && (
                    <Box
                        px={2.5}
                        py={0.5}
                        borderRadius="full"
                        fontSize="11px"
                        fontWeight="700"
                        fontVariantNumeric="tabular-nums"
                        bg={isExpired || isExpiringSoon ? 'var(--waba-otp-slot-error)' : 'var(--waba-otp-slot)'}
                        color={isExpired || isExpiringSoon ? '#EF4444' : 'var(--waba-ink-2)'}
                    >
                        {isExpired ? '00:00 만료' : formatCountdown(expiresLeftSeconds)}
                    </Box>
                )}
            </Flex>

            {/* 6자리 OTP 타일 트랙 */}
            <motion.div
                animate={shakeControls}
                style={{ width: '100%', maxWidth: '320px', margin: '0 auto' }}
            >
                <Box
                    ref={trackRef}
                    position="relative"
                    w="full"
                    h={`${SLOT_HEIGHT}px`}
                    cursor={isInputDisabled ? 'default' : 'text'}
                    onClick={() => {
                        if (!isInputDisabled) inputRef.current?.focus();
                    }}
                >
                    {Array.from({ length: SLOT_COUNT }).map((_, i) => {
                        const digit = cleanDigits[i] || '';
                        const isActiveSlot = isFocused && !isVerified && !isInputDisabled && i === activeIndex;
                        const showCaret = isActiveSlot && !digit;
                        const cornerRadii = getCornerRadii(i);

                        const targetLeft = isVerified
                            ? mergeInset + i * mergedSlotW
                            : i * (tileW + SLOT_GAP);
                        const targetWidth = isVerified
                            ? i < SLOT_COUNT - 1
                                ? mergedSlotW + 1.5
                                : mergedSlotW
                            : tileW;

                        const slotBg = isVerified
                            ? VERIFIED_GREEN
                            : isError
                                ? 'var(--waba-otp-slot-error)'
                                : isActiveSlot
                                    ? 'var(--waba-otp-slot-active)'
                                    : 'var(--waba-otp-slot)';

                        return (
                            <motion.div
                                key={i}
                                initial={false}
                                animate={{
                                    left: targetLeft,
                                    width: targetWidth,
                                    opacity: isVerifying ? 0.72 : 1,
                                    ...cornerRadii,
                                }}
                                transition={
                                    prefersReducedMotion
                                        ? { duration: 0.01 }
                                        : {
                                              type: 'spring',
                                              stiffness: 380,
                                              damping: 30,
                                              mass: 0.85,
                                          }
                                }
                                style={{
                                    position: 'absolute',
                                    top: 0,
                                    height: `${SLOT_HEIGHT}px`,
                                    backgroundColor: slotBg,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    userSelect: 'none',
                                    overflow: 'hidden',
                                    transition: 'background-color 220ms ease',
                                    willChange: 'left, width, border-radius',
                                }}
                            >
                                {/* 숫자 팝인 애니메이션 */}
                                <AnimatePresence mode="popLayout" initial={false}>
                                    {digit && !isVerified && (
                                        <motion.span
                                            key={`${i}-${digit}`}
                                            initial={
                                                prefersReducedMotion
                                                    ? { opacity: 0 }
                                                    : { opacity: 0, y: 10, scale: 0.88 }
                                            }
                                            animate={
                                                prefersReducedMotion
                                                    ? { opacity: 1 }
                                                    : { opacity: 1, y: 0, scale: 1 }
                                            }
                                            exit={
                                                prefersReducedMotion
                                                    ? { opacity: 0 }
                                                    : { opacity: 0, y: -4, scale: 0.86 }
                                            }
                                            transition={
                                                prefersReducedMotion
                                                    ? { duration: 0.05 }
                                                    : {
                                                          type: 'spring',
                                                          stiffness: 520,
                                                          damping: 24,
                                                          mass: 0.8,
                                                      }
                                            }
                                            style={{
                                                fontSize: '24px',
                                                fontWeight: 600,
                                                fontVariantNumeric: 'tabular-nums',
                                                lineHeight: 1,
                                                color: 'var(--waba-ink)',
                                            }}
                                        >
                                            {digit}
                                        </motion.span>
                                    )}
                                </AnimatePresence>

                                {/* 활성 빈 슬롯 커서 캐럿 */}
                                {showCaret && (
                                    <motion.span
                                        animate={
                                            prefersReducedMotion
                                                ? { opacity: 1 }
                                                : { opacity: [1, 1, 0, 0] }
                                        }
                                        transition={
                                            prefersReducedMotion
                                                ? undefined
                                                : {
                                                      duration: 1.0,
                                                      repeat: Infinity,
                                                      ease: 'linear',
                                                      times: [0, 0.49, 0.5, 1],
                                                  }
                                        }
                                        style={{
                                            position: 'absolute',
                                            left: '50%',
                                            top: '16px',
                                            marginLeft: '-1px',
                                            width: '2px',
                                            height: '24px',
                                            borderRadius: '1px',
                                            backgroundColor: 'var(--waba-ink)',
                                        }}
                                    />
                                )}
                            </motion.div>
                        );
                    })}

                    {/* 인증 완료 그린 필 오버레이 */}
                    <AnimatePresence>
                        {isVerified && (
                            <motion.div
                                key="otp-verified-pill"
                                initial={
                                    prefersReducedMotion
                                        ? { opacity: 0 }
                                        : { opacity: 0, y: 6 }
                                }
                                animate={
                                    prefersReducedMotion
                                        ? { opacity: 1 }
                                        : { opacity: 1, y: 0 }
                                }
                                exit={{ opacity: 0 }}
                                transition={
                                    prefersReducedMotion
                                        ? { duration: 0.1 }
                                        : { duration: 0.28, delay: 0.14, ease: [0.22, 1, 0.36, 1] }
                                }
                                style={{
                                    position: 'absolute',
                                    inset: 0,
                                    zIndex: 3,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '8px',
                                    pointerEvents: 'none',
                                }}
                            >
                                <svg
                                    width="18"
                                    height="18"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke={VERIFIED_TEXT}
                                    strokeWidth="2.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <motion.path
                                        d="M5 13l4 4L19 7"
                                        initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                                        animate={{ pathLength: 1 }}
                                        transition={
                                            prefersReducedMotion
                                                ? { duration: 0 }
                                                : { duration: 0.32, delay: 0.18, ease: 'easeOut' }
                                        }
                                    />
                                </svg>
                                <span
                                    style={{
                                        fontSize: '15px',
                                        fontWeight: 700,
                                        color: VERIFIED_TEXT,
                                        letterSpacing: '-0.01em',
                                    }}
                                >
                                    이메일 인증 완료
                                </span>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* 전체 영역을 덮는 투명 숫자 입력 */}
                    <input
                        ref={inputRef}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="one-time-code"
                        maxLength={SLOT_COUNT}
                        value={cleanDigits}
                        disabled={isInputDisabled}
                        aria-label="이메일 인증번호 6자리"
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => setIsFocused(false)}
                        onChange={(e) => handleRawChange(e.target.value)}
                        onPaste={handlePaste}
                        style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            opacity: 0,
                            zIndex: 2,
                            caretColor: 'transparent',
                            border: 'none',
                            outline: 'none',
                            background: 'transparent',
                            cursor: isInputDisabled ? 'default' : 'text',
                        }}
                    />
                </Box>
            </motion.div>

            {/* 상태 메시지 */}
            {(isVerifying || (isError && errorMessage)) && (
                <HStack justify="center" mt={2.5}>
                    {isVerifying && (
                        <Text fontSize="11.5px" fontWeight="600" color="var(--waba-ink-2)">
                            인증번호를 확인하고 있습니다...
                        </Text>
                    )}
                    {isError && errorMessage && (
                        <Text fontSize="12px" fontWeight="600" color="red.500" textAlign="center">
                            {errorMessage}
                        </Text>
                    )}
                </HStack>
            )}
        </Box>
    );
}
