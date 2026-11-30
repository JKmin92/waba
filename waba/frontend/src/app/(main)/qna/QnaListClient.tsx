'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Box,
    Button,
    CloseButton,
    Dialog,
    Flex,
    HStack,
    Input,
    Portal,
    Spinner,
    Text,
    Textarea,
    VStack,
} from '@chakra-ui/react';
import { LuMessageSquare, LuPlus } from 'react-icons/lu';
import { useRouter } from 'next/navigation';
import axiosInstance from '@/utils/api';
import { isAuthenticated } from '@/utils/authUtils';
import { toaster } from '@/components/ui/toaster';
import {
    QNA_STATUS_META,
    QnaItem,
    QnaStatus,
    SUPPORT_CATEGORY_LABELS,
    SUPPORT_CATEGORY_OPTIONS,
    SupportCategory,
} from '../common/supportConstants';

export default function QnaListClient() {
    const router = useRouter();
    const [authed, setAuthed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [items, setItems] = useState<QnaItem[]>([]);
    const [statusFilter, setStatusFilter] = useState<'ALL' | QnaStatus>('ALL');

    // Create dialog
    const [createOpen, setCreateOpen] = useState(false);
    const [category, setCategory] = useState<SupportCategory>('GENERAL');
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const fetchMyQna = useCallback(async () => {
        if (!isAuthenticated()) {
            setAuthed(false);
            setItems([]);
            setLoading(false);
            return;
        }
        setAuthed(true);
        setLoading(true);
        try {
            const res = await axiosInstance.get('/qna');
            const list: QnaItem[] = Array.isArray(res.data)
                ? res.data
                : Array.isArray(res.data?.items)
                    ? res.data.items
                    : [];
            setItems(list);
        } catch {
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchMyQna();
        const onAuthChange = () => fetchMyQna();
        window.addEventListener('auth-change', onAuthChange);
        return () => window.removeEventListener('auth-change', onAuthChange);
    }, [fetchMyQna]);

    const statusCounts = useMemo(() => {
        const counts: Record<'ALL' | QnaStatus, number> = {
            ALL: items.length,
            WAITING: 0,
            IN_REVIEW: 0,
            ANSWERED: 0,
        };
        items.forEach((it) => {
            if (it.status in counts) counts[it.status] += 1;
        });
        return counts;
    }, [items]);

    const filteredItems = useMemo(() => {
        if (statusFilter === 'ALL') return items;
        return items.filter((it) => it.status === statusFilter);
    }, [items, statusFilter]);

    const handleCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim() || !content.trim()) {
            toaster.create({ title: '제목과 내용을 모두 입력해 주세요.', type: 'warning' });
            return;
        }
        setSubmitting(true);
        try {
            await axiosInstance.post('/qna', {
                category,
                title: title.trim(),
                content: content.trim(),
            });
            toaster.create({ title: '1:1 문의가 등록되었습니다.', type: 'success' });
            setCreateOpen(false);
            setTitle('');
            setContent('');
            setCategory('GENERAL');
            fetchMyQna();
        } catch {
            toaster.create({ title: '문의 등록에 실패했습니다.', type: 'error' });
        } finally {
            setSubmitting(false);
        }
    };

    if (!authed && !loading) {
        return (
            <Flex minH="60vh" align="center" justify="center" px={4}>
                <VStack
                    gap={4}
                    textAlign="center"
                    maxW="380px"
                    p={8}
                    borderRadius="24px"
                    bg="var(--waba-card)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                >
                    <Flex
                        w="56px"
                        h="56px"
                        borderRadius="full"
                        bg="var(--waba-purple-soft)"
                        color="var(--waba-purple-text)"
                        align="center"
                        justify="center"
                    >
                        <LuMessageSquare size={26} />
                    </Flex>
                    <Text fontSize="18px" fontWeight="800" color="var(--waba-ink)">
                        1:1 문의는 로그인 후 이용할 수 있습니다.
                    </Text>
                    <Text fontSize="13.5px" color="var(--waba-ink-3)">
                        로그인하시면 내 문의 내역 확인 및 새 문의를 등록할 수 있습니다.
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

    return (
        <Box w="100%" maxW="860px" mx="auto" px={{ base: 4, md: 6 }} py={{ base: 6, md: 9 }}>
            {/* 상단 헤더 */}
            <Flex
                direction={{ base: 'column', sm: 'row' }}
                justify="space-between"
                align={{ base: 'flex-start', sm: 'center' }}
                gap={3}
                mb={5}
            >
                <Box>
                    <Text fontSize={{ base: '22px', md: '26px' }} fontWeight="800" color="var(--waba-ink)">
                        1:1 문의 (Q&A)
                    </Text>
                    <Text fontSize="13.5px" color="var(--waba-ink-3)" mt={0.5}>
                        궁금한 점이나 불편 사항을 남겨주시면 빠르게 답변해 드립니다.
                    </Text>
                </Box>

                <Button
                    size="sm"
                    h="38px"
                    px={4}
                    borderRadius="full"
                    bg="#6338A9"
                    color="#FFFFFF"
                    _hover={{ bg: '#522B8F' }}
                    gap={1.5}
                    onClick={() => setCreateOpen(true)}
                >
                    <LuPlus size={16} />
                    새 문의 작성
                </Button>
            </Flex>

            {/* 상태 필터 칩 */}
            <HStack gap={2} mb={6} flexWrap="wrap">
                {[
                    { key: 'ALL' as const, label: '전체' },
                    { key: 'WAITING' as const, label: '답변 대기' },
                    { key: 'IN_REVIEW' as const, label: '확인중' },
                    { key: 'ANSWERED' as const, label: '답변완료' },
                ].map((chip) => {
                    const active = statusFilter === chip.key;
                    return (
                        <Button
                            key={chip.key}
                            size="sm"
                            h="34px"
                            px={3.5}
                            borderRadius="full"
                            fontSize="12.5px"
                            fontWeight={active ? '700' : '600'}
                            bg={active ? '#6338A9' : 'var(--waba-card)'}
                            color={active ? '#FFFFFF' : 'var(--waba-ink-2)'}
                            border="1px solid"
                            borderColor={active ? '#6338A9' : 'var(--waba-line)'}
                            _hover={{ bg: active ? '#522B8F' : 'var(--waba-surface)' }}
                            onClick={() => setStatusFilter(chip.key)}
                        >
                            {chip.label} ({statusCounts[chip.key] ?? 0})
                        </Button>
                    );
                })}
            </HStack>

            {/* 문의 리스트 */}
            {loading ? (
                <Flex py={16} justify="center">
                    <Spinner size="md" color="#6338A9" />
                </Flex>
            ) : filteredItems.length === 0 ? (
                <VStack
                    py={16}
                    gap={3}
                    borderRadius="20px"
                    bg="var(--waba-card)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                    color="var(--waba-ink-3)"
                >
                    <LuMessageSquare size={30} />
                    <Text fontSize="14px" fontWeight="600">
                        등록된 1:1 문의가 없습니다.
                    </Text>
                </VStack>
            ) : (
                <VStack align="stretch" gap={3}>
                    {filteredItems.map((item) => {
                        const statusMeta = QNA_STATUS_META[item.status] || QNA_STATUS_META.WAITING;
                        return (
                            <Box
                                key={item.id}
                                p={{ base: 4, md: 5 }}
                                borderRadius="18px"
                                bg="var(--waba-card)"
                                border="1px solid"
                                borderColor="var(--waba-line)"
                                cursor="pointer"
                                _hover={{ borderColor: 'var(--waba-purple-border)', bg: 'var(--waba-surface)' }}
                                transition="all 0.15s ease"
                                onClick={() => router.push(`/qna/${item.id}`)}
                            >
                                <Flex justify="space-between" align="center" gap={2} mb={2} flexWrap="wrap">
                                    <HStack gap={2}>
                                        <Box
                                            px={2.5}
                                            py="2px"
                                            borderRadius="full"
                                            fontSize="11px"
                                            fontWeight="700"
                                            bg={statusMeta.bg}
                                            color={statusMeta.color}
                                            border="1px solid"
                                            borderColor={statusMeta.borderColor}
                                        >
                                            {statusMeta.label}
                                        </Box>
                                        <Box
                                            px={2.5}
                                            py="2px"
                                            borderRadius="full"
                                            fontSize="11px"
                                            fontWeight="600"
                                            bg="var(--waba-surface)"
                                            color="var(--waba-ink-2)"
                                            border="1px solid"
                                            borderColor="var(--waba-line)"
                                        >
                                            {SUPPORT_CATEGORY_LABELS[item.category] || item.category}
                                        </Box>
                                    </HStack>
                                    <Text fontSize="12px" color="var(--waba-ink-3)">
                                        {new Date(item.created_at).toLocaleDateString('ko-KR')}
                                    </Text>
                                </Flex>

                                <Text fontSize="15px" fontWeight="700" color="var(--waba-ink)" lineClamp={1}>
                                    {item.title}
                                </Text>
                                <Text fontSize="13px" color="var(--waba-ink-3)" lineClamp={1} mt={1}>
                                    {item.content}
                                </Text>
                            </Box>
                        );
                    })}
                </VStack>
            )}

            {/* 새 문의 작성 다이얼로그 */}
            <Dialog.Root open={createOpen} onOpenChange={(e) => setCreateOpen(e.open)}>
                <Portal>
                    <Dialog.Backdrop bg="blackAlpha.500" backdropFilter="blur(4px)" />
                    <Dialog.Positioner p={4}>
                        <Dialog.Content
                            borderRadius="24px"
                            p={6}
                            maxW="520px"
                            w="100%"
                            bg="var(--waba-card)"
                            color="var(--waba-ink)"
                            border="1px solid"
                            borderColor="var(--waba-line)"
                        >
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="18px" fontWeight="800">
                                    새 1:1 문의 작성
                                </Text>
                                <Dialog.CloseTrigger asChild>
                                    <CloseButton size="sm" borderRadius="full" />
                                </Dialog.CloseTrigger>
                            </Flex>

                            <Box as="form" onSubmit={handleCreateSubmit}>
                                <VStack align="stretch" gap={4}>
                                    <Box>
                                        <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)" mb={1.5}>
                                            카테고리
                                        </Text>
                                        <HStack gap={2} flexWrap="wrap">
                                            {SUPPORT_CATEGORY_OPTIONS.map((opt) => {
                                                const active = category === opt.value;
                                                return (
                                                    <Button
                                                        key={opt.value}
                                                        type="button"
                                                        size="xs"
                                                        h="30px"
                                                        px={3}
                                                        borderRadius="full"
                                                        fontWeight={active ? '700' : '600'}
                                                        bg={active ? '#6338A9' : 'var(--waba-surface)'}
                                                        color={active ? '#FFFFFF' : 'var(--waba-ink-2)'}
                                                        border="1px solid"
                                                        borderColor={active ? '#6338A9' : 'var(--waba-line)'}
                                                        onClick={() => setCategory(opt.value)}
                                                    >
                                                        {opt.label}
                                                    </Button>
                                                );
                                            })}
                                        </HStack>
                                    </Box>

                                    <Box>
                                        <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)" mb={1.5}>
                                            제목
                                        </Text>
                                        <Input
                                            value={title}
                                            onChange={(e) => setTitle(e.target.value)}
                                            placeholder="문의 제목을 입력해 주세요"
                                            bg="var(--waba-surface)"
                                            borderColor="var(--waba-line)"
                                            borderRadius="12px"
                                            fontSize="13.5px"
                                        />
                                    </Box>

                                    <Box>
                                        <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)" mb={1.5}>
                                            문의 내용
                                        </Text>
                                        <Textarea
                                            value={content}
                                            onChange={(e) => setContent(e.target.value)}
                                            placeholder="상세한 문의 내용을 입력해 주세요"
                                            rows={5}
                                            bg="var(--waba-surface)"
                                            borderColor="var(--waba-line)"
                                            borderRadius="12px"
                                            fontSize="13.5px"
                                        />
                                    </Box>

                                    <HStack justify="flex-end" gap={2} pt={2}>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            borderRadius="full"
                                            borderColor="var(--waba-line)"
                                            onClick={() => setCreateOpen(false)}
                                        >
                                            취소
                                        </Button>
                                        <Button
                                            type="submit"
                                            borderRadius="full"
                                            bg="#6338A9"
                                            color="#FFFFFF"
                                            _hover={{ bg: '#522B8F' }}
                                            loading={submitting}
                                        >
                                            문의 등록
                                        </Button>
                                    </HStack>
                                </VStack>
                            </Box>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
        </Box>
    );
}
