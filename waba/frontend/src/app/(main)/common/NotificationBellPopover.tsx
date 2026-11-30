'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Box,
    Button,
    Flex,
    HStack,
    IconButton,
    Portal,
    Spinner,
    Text,
    VStack,
} from '@chakra-ui/react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    LuBell,
    LuBookmark,
    LuHeart,
    LuMessageCircle,
    LuRefreshCw,
    LuReply,
    LuSparkles,
    LuX,
} from 'react-icons/lu';
import { useRouter } from 'next/navigation';
import axiosInstance from '@/utils/api';
import { isAuthenticated } from '@/utils/authUtils';
import UserAvatar from './UserAvatar';

export interface NotificationActor {
    id: string;
    nickname: string;
    profile_image_url?: string | null;
}

export interface NotificationItem {
    id: number;
    type:
        | 'POST_COMMENT'
        | 'COMMENT_REPLY'
        | 'POST_LIKE'
        | 'COMMENT_LIKE'
        | 'NOTEBOOK_COMMENT'
        | 'NOTEBOOK_SCRAP'
        | 'SYSTEM';
    title: string;
    body?: string | null;
    target_title?: string | null;
    link_url: string;
    is_read: boolean;
    created_at: string;
    actor?: NotificationActor | null;
}

export function formatRelativeTime(dateStr: string): string {
    const time = new Date(dateStr).getTime();
    if (Number.isNaN(time)) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
    if (diffSec < 60) return '방금 전';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}분 전`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}시간 전`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 7) return `${diffDay}일 전`;
    const d = new Date(time);
    return `${d.getMonth() + 1}.${d.getDate()}`;
}

export function getNotificationBadgeMeta(type: NotificationItem['type']) {
    switch (type) {
        case 'POST_COMMENT':
        case 'NOTEBOOK_COMMENT':
            return { bg: '#6338A9', Icon: LuMessageCircle };
        case 'COMMENT_REPLY':
            return { bg: '#0EA5E9', Icon: LuReply };
        case 'POST_LIKE':
        case 'COMMENT_LIKE':
            return { bg: '#EF4444', Icon: LuHeart };
        case 'NOTEBOOK_SCRAP':
            return { bg: '#F59E0B', Icon: LuBookmark };
        default:
            return { bg: '#6338A9', Icon: LuSparkles };
    }
}

const PULL_THRESHOLD = 64;

export default function NotificationBellPopover({ compact = false }: { compact?: boolean }) {
    const router = useRouter();
    const triggerRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pullStartYRef = useRef<number | null>(null);

    const [isOpen, setIsOpen] = useState(false);
    const [items, setItems] = useState<NotificationItem[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [pullDistance, setPullDistance] = useState(0);
    const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');
    const [hoveredId, setHoveredId] = useState<number | null>(null);
    const [panelPos, setPanelPos] = useState<{ top: number; right: number }>({ top: 64, right: 24 });

    const fetchUnreadCount = useCallback(async () => {
        if (!isAuthenticated()) {
            setUnreadCount(0);
            return;
        }
        try {
            const res = await axiosInstance.get('/notifications/unread-count');
            if (typeof res.data?.unreadCount === 'number') {
                setUnreadCount(res.data.unreadCount);
            }
        } catch {
            // ignore
        }
    }, []);

    const fetchNotifications = useCallback(async (isPull = false) => {
        if (!isAuthenticated()) return;
        if (isPull) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        try {
            const res = await axiosInstance.get('/notifications?filter=all&page=1&limit=15');
            if (Array.isArray(res.data?.items)) {
                setItems(res.data.items);
            }
            if (typeof res.data?.unreadCount === 'number') {
                setUnreadCount(res.data.unreadCount);
            }
            setLastUpdatedLabel('방금 업데이트됨');
        } catch {
            // ignore
        } finally {
            setLoading(false);
            setRefreshing(false);
            setPullDistance(0);
        }
    }, []);

    useEffect(() => {
        fetchUnreadCount();
        const interval = setInterval(fetchUnreadCount, 60000);
        const onFocus = () => fetchUnreadCount();
        const onChanged = () => {
            fetchUnreadCount();
            if (isOpen) {
                fetchNotifications(true);
            }
        };
        window.addEventListener('focus', onFocus);
        window.addEventListener('notifications-changed', onChanged);
        return () => {
            clearInterval(interval);
            window.removeEventListener('focus', onFocus);
            window.removeEventListener('notifications-changed', onChanged);
        };
    }, [fetchUnreadCount, fetchNotifications, isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        fetchNotifications(false);

        const updatePos = () => {
            if (!triggerRef.current) return;
            const rect = triggerRef.current.getBoundingClientRect();
            setPanelPos({
                top: rect.bottom + 8,
                right: Math.max(12, window.innerWidth - rect.right),
            });
        };
        updatePos();
        window.addEventListener('resize', updatePos);

        const handleOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                panelRef.current &&
                !panelRef.current.contains(target) &&
                triggerRef.current &&
                !triggerRef.current.contains(target)
            ) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => {
            window.removeEventListener('resize', updatePos);
            document.removeEventListener('mousedown', handleOutside);
        };
    }, [isOpen, fetchNotifications]);

    const triggerPullRefresh = useCallback(() => {
        if (refreshing) return;
        setPullDistance(PULL_THRESHOLD);
        fetchNotifications(true);
    }, [refreshing, fetchNotifications]);

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        const el = scrollRef.current;
        if (!el || refreshing) return;
        if (el.scrollTop <= 0 && e.deltaY < 0) {
            const next = Math.min(PULL_THRESHOLD + 24, pullDistance + Math.abs(e.deltaY) * 0.45);
            setPullDistance(next);
            if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
            wheelTimerRef.current = setTimeout(() => {
                if (next >= PULL_THRESHOLD) {
                    triggerPullRefresh();
                } else {
                    setPullDistance(0);
                }
            }, 180);
        } else if (pullDistance > 0 && e.deltaY > 0) {
            setPullDistance(0);
        }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        const el = scrollRef.current;
        if (!el || el.scrollTop > 0 || refreshing) return;
        pullStartYRef.current = e.clientY;
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (pullStartYRef.current === null || refreshing) return;
        const delta = e.clientY - pullStartYRef.current;
        if (delta > 0) {
            setPullDistance(Math.min(PULL_THRESHOLD + 24, delta * 0.55));
        }
    };

    const handlePointerUp = () => {
        if (pullStartYRef.current === null) return;
        pullStartYRef.current = null;
        if (pullDistance >= PULL_THRESHOLD) {
            triggerPullRefresh();
        } else {
            setPullDistance(0);
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await axiosInstance.patch('/notifications/read-all');
            setItems((prev) => prev.map((it) => ({ ...it, is_read: true })));
            setUnreadCount(0);
            window.dispatchEvent(new CustomEvent('notifications-changed'));
        } catch {
            // ignore
        }
    };

    const handleItemClick = async (item: NotificationItem) => {
        if (!item.is_read) {
            try {
                const res = await axiosInstance.patch(`/notifications/${item.id}/read`);
                setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, is_read: true } : it)));
                if (typeof res.data?.unreadCount === 'number') {
                    setUnreadCount(res.data.unreadCount);
                } else {
                    setUnreadCount((c) => Math.max(0, c - 1));
                }
                window.dispatchEvent(new CustomEvent('notifications-changed'));
            } catch {
                // ignore
            }
        }
        setIsOpen(false);
        router.push(item.link_url || '/');
    };

    const handleDeleteItem = async (e: React.MouseEvent, id: number) => {
        e.stopPropagation();
        try {
            const res = await axiosInstance.delete(`/notifications/${id}`);
            setItems((prev) => prev.filter((it) => it.id !== id));
            if (typeof res.data?.unreadCount === 'number') {
                setUnreadCount(res.data.unreadCount);
            }
            window.dispatchEvent(new CustomEvent('notifications-changed'));
        } catch {
            // ignore
        }
    };

    const pullRatio = Math.min(1, pullDistance / PULL_THRESHOLD);

    return (
        <>
            <Box ref={triggerRef} position="relative" display="inline-flex">
                <IconButton
                    aria-label="알림"
                    w={compact ? '32px' : '36px'}
                    h={compact ? '32px' : '36px'}
                    minW={compact ? '32px' : '36px'}
                    borderRadius="full"
                    variant="outline"
                    borderColor={isOpen ? '#6338A9' : 'var(--waba-line)'}
                    bg={isOpen ? 'var(--waba-purple-soft)' : 'var(--waba-surface)'}
                    color={isOpen ? 'var(--waba-purple-text)' : 'var(--waba-ink-2)'}
                    _hover={{
                        bg: 'var(--waba-card)',
                        color: 'var(--waba-ink)',
                        borderColor: 'var(--waba-purple-border)',
                    }}
                    onClick={() => setIsOpen((prev) => !prev)}
                >
                    <LuBell size={compact ? 15 : 16} />
                </IconButton>

                {unreadCount > 0 && (
                    <Box
                        position="absolute"
                        top="-3px"
                        right="-4px"
                        minW="17px"
                        h="17px"
                        px="4px"
                        borderRadius="full"
                        bg="#6338A9"
                        color="#FFFFFF"
                        fontSize="10px"
                        fontWeight="800"
                        display="flex"
                        alignItems="center"
                        justifyContent="center"
                        border="2px solid var(--waba-bg)"
                        pointerEvents="none"
                    >
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </Box>
                )}
            </Box>

            {isOpen && (
                <Portal>
                    <Box
                        ref={panelRef}
                        position="fixed"
                        top={`${panelPos.top}px`}
                        right={`${panelPos.right}px`}
                        zIndex={60}
                        w={{ base: 'min(368px, calc(100vw - 24px))', md: '368px' }}
                        borderRadius="20px"
                        bg="var(--waba-card)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                        boxShadow="0 16px 40px rgba(0, 0, 0, 0.16)"
                        overflow="hidden"
                    >
                        {/* 헤더 */}
                        <Flex
                            h="52px"
                            px={4}
                            align="center"
                            justify="space-between"
                            borderBottom="1px solid"
                            borderColor="var(--waba-line)"
                        >
                            <HStack gap={2}>
                                <Text fontSize="15px" fontWeight="800" color="var(--waba-ink)">
                                    알림
                                </Text>
                                {unreadCount > 0 && (
                                    <Box
                                        px={2}
                                        py="2px"
                                        borderRadius="full"
                                        bg="var(--waba-purple-soft)"
                                        color="var(--waba-purple-text)"
                                        fontSize="11px"
                                        fontWeight="700"
                                    >
                                        미읽음 {unreadCount}
                                    </Box>
                                )}
                                {lastUpdatedLabel && !refreshing && (
                                    <Text fontSize="10.5px" color="var(--waba-ink-3)">
                                        {lastUpdatedLabel}
                                    </Text>
                                )}
                            </HStack>

                            <HStack gap={1}>
                                {unreadCount > 0 && (
                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        fontSize="11.5px"
                                        fontWeight="600"
                                        color="var(--waba-purple-text)"
                                        _hover={{ bg: 'var(--waba-purple-soft)' }}
                                        onClick={handleMarkAllRead}
                                    >
                                        모두 읽음
                                    </Button>
                                )}
                                <IconButton
                                    aria-label="새로고침"
                                    size="xs"
                                    variant="ghost"
                                    rounded="full"
                                    color="var(--waba-ink-3)"
                                    _hover={{ color: 'var(--waba-ink)', bg: 'var(--waba-surface)' }}
                                    onClick={() => fetchNotifications(true)}
                                >
                                    <Box
                                        display="inline-flex"
                                        style={{
                                            animation: refreshing ? 'spin 0.8s linear infinite' : undefined,
                                        }}
                                    >
                                        <LuRefreshCw size={13} />
                                    </Box>
                                </IconButton>
                            </HStack>
                        </Flex>

                        {/* Pull-to-refresh + 스크롤 리스트 */}
                        <Box
                            ref={scrollRef}
                            maxH="340px"
                            overflowY="auto"
                            overscrollBehavior="contain"
                            onWheel={handleWheel}
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                        >
                            {(pullDistance > 0 || refreshing) && (
                                <Flex
                                    align="center"
                                    justify="center"
                                    gap={2}
                                    h={refreshing ? '44px' : `${Math.max(24, pullDistance * 0.65)}px`}
                                    transition={refreshing ? 'height 0.2s ease' : undefined}
                                    overflow="hidden"
                                >
                                    {refreshing ? (
                                        <>
                                            <Spinner size="xs" color="#6338A9" />
                                            <Text fontSize="11.5px" fontWeight="600" color="var(--waba-purple-text)">
                                                업데이트 중...
                                            </Text>
                                        </>
                                    ) : (
                                        <HStack
                                            gap={1.5}
                                            px={3}
                                            py={1}
                                            borderRadius="full"
                                            bg="var(--waba-purple-soft)"
                                            color="var(--waba-purple-text)"
                                            style={{
                                                transform: `scale(${0.85 + pullRatio * 0.2})`,
                                                opacity: Math.max(0.4, pullRatio),
                                            }}
                                        >
                                            <Text fontSize="11px" fontWeight="700">
                                                {pullDistance >= PULL_THRESHOLD ? '놓으면 새로고침' : '위로 올려 새로고침'}
                                            </Text>
                                        </HStack>
                                    )}
                                </Flex>
                            )}

                            {loading && items.length === 0 ? (
                                <Flex py={12} justify="center" align="center">
                                    <Spinner size="sm" color="#6338A9" />
                                </Flex>
                            ) : items.length === 0 ? (
                                <VStack py={12} gap={2} color="var(--waba-ink-3)">
                                    <LuBell size={26} />
                                    <Text fontSize="13px" fontWeight="600">
                                        새로운 알림이 없습니다.
                                    </Text>
                                </VStack>
                            ) : (
                                <AnimatePresence initial={false}>
                                    {items.map((item) => {
                                        const badge = getNotificationBadgeMeta(item.type);
                                        const BadgeIcon = badge.Icon;
                                        return (
                                            <motion.div
                                                key={item.id}
                                                layout
                                                initial={{ opacity: 0, y: -12, scale: 0.97, filter: 'blur(3px)' }}
                                                animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                                                exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
                                                transition={{ duration: 0.2 }}
                                            >
                                                <Flex
                                                    px={4}
                                                    py={3}
                                                    gap={3}
                                                    align="flex-start"
                                                    cursor="pointer"
                                                    bg={!item.is_read ? 'rgba(99, 56, 169, 0.05)' : 'transparent'}
                                                    _hover={{ bg: 'var(--waba-surface)' }}
                                                    transition="background 0.15s ease"
                                                    borderBottom="1px solid"
                                                    borderColor="var(--waba-line)"
                                                    onMouseEnter={() => setHoveredId(item.id)}
                                                    onMouseLeave={() => setHoveredId(null)}
                                                    onClick={() => handleItemClick(item)}
                                                >
                                                    <Box position="relative" flexShrink={0}>
                                                        <UserAvatar
                                                            src={item.actor?.profile_image_url}
                                                            alt={item.actor?.nickname || '알림'}
                                                            size="sm"
                                                            fallbackType="user"
                                                        />
                                                        <Flex
                                                            position="absolute"
                                                            bottom="-2px"
                                                            right="-2px"
                                                            w="16px"
                                                            h="16px"
                                                            borderRadius="full"
                                                            bg={badge.bg}
                                                            color="#FFFFFF"
                                                            align="center"
                                                            justify="center"
                                                            border="1.5px solid var(--waba-card)"
                                                        >
                                                            <BadgeIcon size={9} />
                                                        </Flex>
                                                    </Box>

                                                    <Box flex={1} minW={0}>
                                                        <Text
                                                            fontSize="13px"
                                                            fontWeight={item.is_read ? '600' : '700'}
                                                            color="var(--waba-ink)"
                                                            lineClamp={1}
                                                        >
                                                            {item.title}
                                                        </Text>
                                                        {(item.body || item.target_title) && (
                                                            <Text
                                                                fontSize="12px"
                                                                color="var(--waba-ink-3)"
                                                                lineClamp={1}
                                                                mt="2px"
                                                            >
                                                                {item.body || item.target_title}
                                                            </Text>
                                                        )}
                                                    </Box>

                                                    <HStack gap={1.5} flexShrink={0} align="center" pt="2px">
                                                        <Text fontSize="11px" color="var(--waba-ink-3)">
                                                            {formatRelativeTime(item.created_at)}
                                                        </Text>
                                                        {!item.is_read && (
                                                            <Box w="7px" h="7px" borderRadius="full" bg="#6338A9" />
                                                        )}
                                                        {hoveredId === item.id && (
                                                            <IconButton
                                                                aria-label="알림 삭제"
                                                                size="2xs"
                                                                variant="ghost"
                                                                rounded="full"
                                                                color="var(--waba-ink-3)"
                                                                _hover={{ color: '#EF4444', bg: 'var(--waba-card)' }}
                                                                onClick={(e) => handleDeleteItem(e, item.id)}
                                                            >
                                                                <LuX size={12} />
                                                            </IconButton>
                                                        )}
                                                    </HStack>
                                                </Flex>
                                            </motion.div>
                                        );
                                    })}
                                </AnimatePresence>
                            )}
                        </Box>

                        {/* 푸터 */}
                        <Box p={2} borderTop="1px solid" borderColor="var(--waba-line)" bg="var(--waba-bg)">
                            <Button
                                w="100%"
                                size="sm"
                                variant="ghost"
                                borderRadius="12px"
                                fontSize="12.5px"
                                fontWeight="700"
                                color="var(--waba-ink-2)"
                                _hover={{ bg: 'var(--waba-surface)', color: 'var(--waba-purple-text)' }}
                                onClick={() => {
                                    setIsOpen(false);
                                    router.push('/notifications');
                                }}
                            >
                                전체 알림 보기 →
                            </Button>
                        </Box>
                    </Box>
                </Portal>
            )}
        </>
    );
}
