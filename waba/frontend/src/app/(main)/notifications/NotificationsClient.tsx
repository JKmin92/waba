'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Box,
    Button,
    Flex,
    HStack,
    IconButton,
    Spinner,
    Text,
    VStack,
} from '@chakra-ui/react';
import { AnimatePresence, motion } from 'framer-motion';
import { LuBell, LuCheckCheck, LuRefreshCw, LuTrash2, LuX } from 'react-icons/lu';
import { useRouter } from 'next/navigation';
import axiosInstance from '@/utils/api';
import { isAuthenticated } from '@/utils/authUtils';
import UserAvatar from '../common/UserAvatar';
import {
    formatRelativeTime,
    getNotificationBadgeMeta,
    NotificationItem,
} from '../common/NotificationBellPopover';

type FilterType = 'all' | 'unread' | 'comment' | 'reaction';

const FILTER_OPTIONS: { key: FilterType; label: string }[] = [
    { key: 'all', label: '전체' },
    { key: 'unread', label: '읽지 않음' },
    { key: 'comment', label: '댓글 · 답글' },
    { key: 'reaction', label: '반응 · 수첩' },
];

const PULL_THRESHOLD = 64;

function getDateGroupLabel(dateStr: string): '오늘' | '이번 주' | '이전' {
    const time = new Date(dateStr).getTime();
    if (Number.isNaN(time)) return '이전';
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (time >= startOfToday) return '오늘';
    if (time >= startOfToday - 6 * 24 * 60 * 60 * 1000) return '이번 주';
    return '이전';
}

export default function NotificationsClient() {
    const router = useRouter();
    const containerRef = useRef<HTMLDivElement>(null);
    const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pullStartYRef = useRef<number | null>(null);

    const [authed, setAuthed] = useState(false);
    const [filter, setFilter] = useState<FilterType>('all');
    const [items, setItems] = useState<NotificationItem[]>([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [pullDistance, setPullDistance] = useState(0);
    const [hoveredId, setHoveredId] = useState<number | null>(null);

    const fetchPage = useCallback(
        async (targetPage: number, targetFilter: FilterType, mode: 'initial' | 'more' | 'refresh') => {
            if (!isAuthenticated()) {
                setAuthed(false);
                setLoading(false);
                return;
            }
            setAuthed(true);
            if (mode === 'initial') setLoading(true);
            if (mode === 'more') setLoadingMore(true);
            if (mode === 'refresh') setRefreshing(true);

            try {
                const res = await axiosInstance.get(
                    `/notifications?filter=${targetFilter}&page=${targetPage}&limit=20`
                );
                const fetched: NotificationItem[] = Array.isArray(res.data?.items) ? res.data.items : [];
                if (targetPage === 1) {
                    setItems(fetched);
                } else {
                    setItems((prev) => [...prev, ...fetched]);
                }
                setPage(targetPage);
                setHasMore(Boolean(res.data?.hasMore));
                if (typeof res.data?.unreadCount === 'number') {
                    setUnreadCount(res.data.unreadCount);
                }
            } catch {
                // ignore
            } finally {
                setLoading(false);
                setLoadingMore(false);
                setRefreshing(false);
                setPullDistance(0);
            }
        },
        []
    );

    useEffect(() => {
        fetchPage(1, filter, 'initial');
    }, [filter, fetchPage]);

    useEffect(() => {
        const onAuthChange = () => fetchPage(1, filter, 'initial');
        window.addEventListener('auth-change', onAuthChange);
        return () => window.removeEventListener('auth-change', onAuthChange);
    }, [filter, fetchPage]);

    const triggerPullRefresh = useCallback(() => {
        if (refreshing) return;
        setPullDistance(PULL_THRESHOLD);
        fetchPage(1, filter, 'refresh');
    }, [refreshing, filter, fetchPage]);

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        if (refreshing) return;
        if (window.scrollY <= 0 && e.deltaY < 0) {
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
        if (window.scrollY > 0 || refreshing) return;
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

    const handleDeleteRead = async () => {
        try {
            const res = await axiosInstance.delete('/notifications/read');
            setItems((prev) => prev.filter((it) => !it.is_read));
            if (typeof res.data?.unreadCount === 'number') {
                setUnreadCount(res.data.unreadCount);
            }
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

    const grouped = useMemo(() => {
        const groups: Record<'오늘' | '이번 주' | '이전', NotificationItem[]> = {
            오늘: [],
            '이번 주': [],
            이전: [],
        };
        items.forEach((item) => {
            groups[getDateGroupLabel(item.created_at)].push(item);
        });
        return groups;
    }, [items]);

    if (!authed && !loading) {
        return (
            <Flex minH="60vh" align="center" justify="center" px={4}>
                <VStack gap={4} textAlign="center" maxW="360px">
                    <Flex
                        w="56px"
                        h="56px"
                        borderRadius="full"
                        bg="var(--waba-purple-soft)"
                        color="var(--waba-purple-text)"
                        align="center"
                        justify="center"
                    >
                        <LuBell size={26} />
                    </Flex>
                    <Text fontSize="18px" fontWeight="800" color="var(--waba-ink)">
                        로그인이 필요한 서비스입니다
                    </Text>
                    <Text fontSize="13.5px" color="var(--waba-ink-3)">
                        내 게시글의 댓글, 답글, 반응 알림을 확인하려면 로그인해 주세요.
                    </Text>
                    <Button
                        borderRadius="full"
                        bg="#6338A9"
                        color="#FFFFFF"
                        px={6}
                        _hover={{ bg: '#522B8F' }}
                        onClick={() => window.dispatchEvent(new CustomEvent('open-login-modal'))}
                    >
                        로그인하기
                    </Button>
                </VStack>
            </Flex>
        );
    }

    const pullRatio = Math.min(1, pullDistance / PULL_THRESHOLD);

    return (
        <Box
            ref={containerRef}
            w="100%"
            maxW="820px"
            mx="auto"
            px={{ base: 4, md: 6 }}
            py={{ base: 5, md: 8 }}
            onWheel={handleWheel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
        >
            {/* Pull-to-refresh 인디케이터 */}
            {(pullDistance > 0 || refreshing) && (
                <Flex
                    align="center"
                    justify="center"
                    gap={2}
                    h={refreshing ? '44px' : `${Math.max(24, pullDistance * 0.65)}px`}
                    mb={2}
                    overflow="hidden"
                >
                    {refreshing ? (
                        <>
                            <Spinner size="xs" color="#6338A9" />
                            <Text fontSize="12px" fontWeight="600" color="var(--waba-purple-text)">
                                업데이트 중...
                            </Text>
                        </>
                    ) : (
                        <HStack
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
                            <Text fontSize="11.5px" fontWeight="700">
                                {pullDistance >= PULL_THRESHOLD ? '놓으면 새로고침' : '위로 올려 새로고침'}
                            </Text>
                        </HStack>
                    )}
                </Flex>
            )}

            {/* 상단 헤더 */}
            <Flex
                direction={{ base: 'column', sm: 'row' }}
                justify="space-between"
                align={{ base: 'flex-start', sm: 'center' }}
                gap={3}
                mb={5}
            >
                <Box>
                    <HStack gap={2}>
                        <Text fontSize="22px" fontWeight="800" color="var(--waba-ink)">
                            알림
                        </Text>
                        {unreadCount > 0 && (
                            <Box
                                px={2.5}
                                py="2px"
                                borderRadius="full"
                                bg="var(--waba-purple-soft)"
                                color="var(--waba-purple-text)"
                                fontSize="12px"
                                fontWeight="700"
                            >
                                미읽음 {unreadCount}
                            </Box>
                        )}
                    </HStack>
                    <Text fontSize="13px" color="var(--waba-ink-3)" mt={0.5}>
                        댓글, 답글, 좋아요 및 수첩 스크랩 소식을 한눈에 확인하세요.
                    </Text>
                </Box>

                <HStack gap={2} flexWrap="wrap">
                    <Button
                        size="xs"
                        variant="outline"
                        borderRadius="full"
                        borderColor="var(--waba-line)"
                        color="var(--waba-ink-2)"
                        onClick={handleMarkAllRead}
                        gap={1.5}
                    >
                        <LuCheckCheck size={13} />
                        모두 읽음
                    </Button>
                    <Button
                        size="xs"
                        variant="outline"
                        borderRadius="full"
                        borderColor="var(--waba-line)"
                        color="var(--waba-ink-2)"
                        onClick={handleDeleteRead}
                        gap={1.5}
                    >
                        <LuTrash2 size={13} />
                        읽은 알림 삭제
                    </Button>
                    <IconButton
                        aria-label="새로고침"
                        size="xs"
                        variant="outline"
                        borderRadius="full"
                        borderColor="var(--waba-line)"
                        color="var(--waba-ink-2)"
                        onClick={() => fetchPage(1, filter, 'refresh')}
                    >
                        <LuRefreshCw size={13} />
                    </IconButton>
                </HStack>
            </Flex>

            {/* 필터 칩 */}
            <HStack gap={2} mb={6} flexWrap="wrap">
                {FILTER_OPTIONS.map((opt) => {
                    const active = filter === opt.key;
                    return (
                        <Button
                            key={opt.key}
                            size="sm"
                            h="34px"
                            px={4}
                            borderRadius="full"
                            fontSize="13px"
                            fontWeight={active ? '700' : '600'}
                            bg={active ? '#6338A9' : 'var(--waba-surface)'}
                            color={active ? '#FFFFFF' : 'var(--waba-ink-2)'}
                            border="1px solid"
                            borderColor={active ? '#6338A9' : 'var(--waba-line)'}
                            _hover={{
                                bg: active ? '#522B8F' : 'var(--waba-card)',
                            }}
                            onClick={() => setFilter(opt.key)}
                        >
                            {opt.label}
                        </Button>
                    );
                })}
            </HStack>

            {/* 알림 리스트 */}
            {loading ? (
                <Flex py={16} justify="center">
                    <Spinner size="md" color="#6338A9" />
                </Flex>
            ) : items.length === 0 ? (
                <VStack
                    py={16}
                    gap={2.5}
                    borderRadius="20px"
                    bg="var(--waba-card)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                    color="var(--waba-ink-3)"
                >
                    <LuBell size={32} />
                    <Text fontSize="14px" fontWeight="600">
                        표시할 알림이 없습니다.
                    </Text>
                </VStack>
            ) : (
                <VStack align="stretch" gap={6}>
                    {(['오늘', '이번 주', '이전'] as const).map((groupName) => {
                        const groupItems = grouped[groupName];
                        if (groupItems.length === 0) return null;
                        return (
                            <Box key={groupName}>
                                <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-3)" mb={2.5} px={1}>
                                    {groupName}
                                </Text>
                                <Box
                                    borderRadius="20px"
                                    bg="var(--waba-card)"
                                    border="1px solid"
                                    borderColor="var(--waba-line)"
                                    overflow="hidden"
                                >
                                    <AnimatePresence initial={false}>
                                        {groupItems.map((item, idx) => {
                                            const badge = getNotificationBadgeMeta(item.type);
                                            const BadgeIcon = badge.Icon;
                                            return (
                                                <motion.div
                                                    key={item.id}
                                                    layout
                                                    initial={{ opacity: 0, y: -10, filter: 'blur(3px)' }}
                                                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                                                    exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
                                                    transition={{ duration: 0.2 }}
                                                >
                                                    <Flex
                                                        px={4}
                                                        py={3.5}
                                                        gap={3.5}
                                                        align="flex-start"
                                                        cursor="pointer"
                                                        bg={!item.is_read ? 'rgba(99, 56, 169, 0.05)' : 'transparent'}
                                                        _hover={{ bg: 'var(--waba-surface)' }}
                                                        borderBottom={idx < groupItems.length - 1 ? '1px solid' : 'none'}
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
                                                                w="17px"
                                                                h="17px"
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
                                                                fontSize="14px"
                                                                fontWeight={item.is_read ? '600' : '700'}
                                                                color="var(--waba-ink)"
                                                            >
                                                                {item.title}
                                                            </Text>
                                                            {(item.body || item.target_title) && (
                                                                <Text fontSize="13px" color="var(--waba-ink-3)" mt={0.5}>
                                                                    {item.body || item.target_title}
                                                                </Text>
                                                            )}
                                                        </Box>

                                                        <HStack gap={2} flexShrink={0} align="center">
                                                            <Text fontSize="12px" color="var(--waba-ink-3)">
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
                                                                    <LuX size={13} />
                                                                </IconButton>
                                                            )}
                                                        </HStack>
                                                    </Flex>
                                                </motion.div>
                                            );
                                        })}
                                    </AnimatePresence>
                                </Box>
                            </Box>
                        );
                    })}

                    {hasMore && (
                        <Flex justify="center" pt={2}>
                            <Button
                                size="sm"
                                variant="outline"
                                borderRadius="full"
                                borderColor="var(--waba-line)"
                                color="var(--waba-ink-2)"
                                loading={loadingMore}
                                onClick={() => fetchPage(page + 1, filter, 'more')}
                            >
                                더 보기
                            </Button>
                        </Flex>
                    )}
                </VStack>
            )}
        </Box>
    );
}
