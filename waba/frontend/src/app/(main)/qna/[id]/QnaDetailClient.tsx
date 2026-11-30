'use client'

import React, { useCallback, useEffect, useState } from 'react';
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
import { LuArrowLeft, LuMessageSquare, LuPencil, LuTrash2 } from 'react-icons/lu';
import { useParams, useRouter } from 'next/navigation';
import axiosInstance from '@/utils/api';
import { isAuthenticated } from '@/utils/authUtils';
import { toaster } from '@/components/ui/toaster';
import {
    QNA_STATUS_META,
    QnaItem,
    SUPPORT_CATEGORY_LABELS,
    SUPPORT_CATEGORY_OPTIONS,
    SupportCategory,
} from '../../common/supportConstants';

export default function QnaDetailClient() {
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const id = params?.id;

    const [authed, setAuthed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [item, setItem] = useState<QnaItem | null>(null);

    const [editOpen, setEditOpen] = useState(false);
    const [editCategory, setEditCategory] = useState<SupportCategory>('GENERAL');
    const [editTitle, setEditTitle] = useState('');
    const [editContent, setEditContent] = useState('');
    const [saving, setSaving] = useState(false);

    const fetchDetail = useCallback(async () => {
        if (!isAuthenticated()) {
            setAuthed(false);
            setLoading(false);
            return;
        }
        setAuthed(true);
        setLoading(true);
        try {
            const res = await axiosInstance.get(`/qna/${id}`);
            const data: QnaItem = res.data?.inquiry || res.data?.item || res.data?.qna || res.data;
            setItem(data);
        } catch {
            setItem(null);
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        fetchDetail();
        const onAuthChange = () => fetchDetail();
        window.addEventListener('auth-change', onAuthChange);
        return () => window.removeEventListener('auth-change', onAuthChange);
    }, [fetchDetail]);

    const openEditDialog = () => {
        if (!item) return;
        setEditCategory(item.category);
        setEditTitle(item.title);
        setEditContent(item.content);
        setEditOpen(true);
    };

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!item || !editTitle.trim() || !editContent.trim()) return;
        setSaving(true);
        try {
            await axiosInstance.patch(`/qna/${item.id}`, {
                category: editCategory,
                title: editTitle.trim(),
                content: editContent.trim(),
            });
            toaster.create({ title: '문의가 수정되었습니다.', type: 'success' });
            setEditOpen(false);
            fetchDetail();
        } catch (err: any) {
            toaster.create({ title: err?.response?.data?.message || '문의 수정에 실패했습니다.', type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!item) return;
        if (!window.confirm('이 문의를 삭제하시겠습니까?')) return;
        try {
            await axiosInstance.delete(`/qna/${item.id}`);
            toaster.create({ title: '문의가 삭제되었습니다.', type: 'success' });
            router.replace('/qna');
        } catch (err: any) {
            toaster.create({ title: err?.response?.data?.message || '문의 삭제에 실패했습니다.', type: 'error' });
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

    if (loading) {
        return (
            <Flex minH="50vh" align="center" justify="center">
                <Spinner size="md" color="#6338A9" />
            </Flex>
        );
    }

    if (!item) {
        return (
            <Box w="100%" maxW="820px" mx="auto" px={{ base: 4, md: 6 }} py={10}>
                <Button variant="ghost" gap={1.5} mb={4} onClick={() => router.push('/qna')}>
                    <LuArrowLeft size={16} />
                    문의 목록으로
                </Button>
                <Box
                    p={10}
                    textAlign="center"
                    borderRadius="20px"
                    bg="var(--waba-card)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                >
                    <Text fontSize="15px" fontWeight="700" color="var(--waba-ink-2)">
                        문의를 찾을 수 없습니다.
                    </Text>
                </Box>
            </Box>
        );
    }

    const statusMeta = QNA_STATUS_META[item.status] || QNA_STATUS_META.WAITING;
    const canEdit = item.status === 'WAITING';
    const canDelete = item.status === 'WAITING' || item.status === 'ANSWERED';

    return (
        <Box w="100%" maxW="820px" mx="auto" px={{ base: 4, md: 6 }} py={{ base: 6, md: 9 }}>
            <Button
                variant="ghost"
                size="sm"
                color="var(--waba-ink-2)"
                gap={1.5}
                mb={4}
                px={2}
                onClick={() => router.push('/qna')}
            >
                <LuArrowLeft size={16} />
                문의 목록으로
            </Button>

            {/* 상태별 안내 배너 */}
            {item.status === 'IN_REVIEW' && (
                <Box
                    mb={4}
                    px={4}
                    py={3}
                    borderRadius="14px"
                    bg="rgba(245, 158, 11, 0.12)"
                    border="1px solid"
                    borderColor="rgba(245, 158, 11, 0.35)"
                >
                    <Text fontSize="13px" fontWeight="600" color="#D97706">
                        담당자가 문의를 확인하고 있어 수정 및 삭제가 제한됩니다.
                    </Text>
                </Box>
            )}

            {/* 질문 카드 */}
            <Box
                p={{ base: 5, md: 6 }}
                borderRadius="22px"
                bg="var(--waba-card)"
                border="1px solid"
                borderColor="var(--waba-line)"
                mb={5}
            >
                <Flex justify="space-between" align="center" gap={2} mb={3} flexWrap="wrap">
                    <HStack gap={2}>
                        <Box
                            px={2.5}
                            py="2px"
                            borderRadius="full"
                            fontSize="11.5px"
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
                            fontSize="11.5px"
                            fontWeight="600"
                            bg="var(--waba-surface)"
                            color="var(--waba-ink-2)"
                            border="1px solid"
                            borderColor="var(--waba-line)"
                        >
                            {SUPPORT_CATEGORY_LABELS[item.category] || item.category}
                        </Box>
                    </HStack>

                    <Text fontSize="12.5px" color="var(--waba-ink-3)">
                        {new Date(item.created_at).toLocaleString('ko-KR')}
                    </Text>
                </Flex>

                <Text fontSize={{ base: '18px', md: '20px' }} fontWeight="800" color="var(--waba-ink)" mb={4}>
                    {item.title}
                </Text>

                <Box
                    p={4}
                    borderRadius="14px"
                    bg="var(--waba-surface)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                >
                    <Text fontSize="14px" color="var(--waba-ink-2)" lineHeight="1.75" whiteSpace="pre-wrap">
                        {item.content}
                    </Text>
                </Box>

                {/* 액션 버튼 */}
                {(canEdit || canDelete || item.status === 'ANSWERED') && (
                    <Flex justify="space-between" align="center" mt={5} pt={4} borderTop="1px solid" borderColor="var(--waba-line)">
                        <Text fontSize="12px" color="var(--waba-ink-3)">
                            {item.status === 'ANSWERED' ? '답변이 완료된 문의는 수정할 수 없습니다.' : ''}
                        </Text>
                        <HStack gap={2}>
                            {canEdit && (
                                <Button
                                    size="xs"
                                    variant="outline"
                                    borderRadius="full"
                                    borderColor="var(--waba-line)"
                                    color="var(--waba-ink)"
                                    gap={1}
                                    onClick={openEditDialog}
                                >
                                    <LuPencil size={13} />
                                    수정
                                </Button>
                            )}
                            {canDelete && (
                                <Button
                                    size="xs"
                                    variant="outline"
                                    borderRadius="full"
                                    borderColor="red.300"
                                    color="red.500"
                                    _hover={{ bg: 'rgba(239, 68, 68, 0.10)' }}
                                    gap={1}
                                    onClick={handleDelete}
                                >
                                    <LuTrash2 size={13} />
                                    삭제
                                </Button>
                            )}
                        </HStack>
                    </Flex>
                )}
            </Box>

            {/* 관리자 답변 카드 */}
            {item.status === 'ANSWERED' && item.answer_content && (
                <Box
                    p={{ base: 5, md: 6 }}
                    borderRadius="22px"
                    bg="var(--waba-purple-soft)"
                    border="1px solid"
                    borderColor="var(--waba-purple-border)"
                >
                    <Flex justify="space-between" align="center" mb={3} flexWrap="wrap" gap={2}>
                        <Text fontSize="15px" fontWeight="800" color="var(--waba-purple-text)">
                            관리자 답변
                        </Text>
                        <Text fontSize="12px" color="var(--waba-ink-3)">
                            {item.answered_by ? `${item.answered_by} · ` : ''}
                            {item.answered_at ? new Date(item.answered_at).toLocaleString('ko-KR') : ''}
                        </Text>
                    </Flex>
                    <Text fontSize="14px" color="var(--waba-ink)" lineHeight="1.75" whiteSpace="pre-wrap">
                        {item.answer_content}
                    </Text>
                </Box>
            )}

            {/* 수정 다이얼로그 */}
            <Dialog.Root open={editOpen} onOpenChange={(e) => setEditOpen(e.open)}>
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
                                    문의 수정
                                </Text>
                                <Dialog.CloseTrigger asChild>
                                    <CloseButton size="sm" borderRadius="full" />
                                </Dialog.CloseTrigger>
                            </Flex>

                            <Box as="form" onSubmit={handleEditSubmit}>
                                <VStack align="stretch" gap={4}>
                                    <Box>
                                        <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)" mb={1.5}>
                                            카테고리
                                        </Text>
                                        <HStack gap={2} flexWrap="wrap">
                                            {SUPPORT_CATEGORY_OPTIONS.map((opt) => {
                                                const active = editCategory === opt.value;
                                                return (
                                                    <Button
                                                        key={opt.value}
                                                        type="button"
                                                        size="xs"
                                                        h="30px"
                                                        px={3}
                                                        borderRadius="full"
                                                        bg={active ? '#6338A9' : 'var(--waba-surface)'}
                                                        color={active ? '#FFFFFF' : 'var(--waba-ink-2)'}
                                                        border="1px solid"
                                                        borderColor={active ? '#6338A9' : 'var(--waba-line)'}
                                                        onClick={() => setEditCategory(opt.value)}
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
                                            value={editTitle}
                                            onChange={(e) => setEditTitle(e.target.value)}
                                            bg="var(--waba-surface)"
                                            borderColor="var(--waba-line)"
                                            borderRadius="12px"
                                        />
                                    </Box>

                                    <Box>
                                        <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)" mb={1.5}>
                                            내용
                                        </Text>
                                        <Textarea
                                            value={editContent}
                                            onChange={(e) => setEditContent(e.target.value)}
                                            rows={5}
                                            bg="var(--waba-surface)"
                                            borderColor="var(--waba-line)"
                                            borderRadius="12px"
                                        />
                                    </Box>

                                    <HStack justify="flex-end" gap={2} pt={2}>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            borderRadius="full"
                                            borderColor="var(--waba-line)"
                                            onClick={() => setEditOpen(false)}
                                        >
                                            취소
                                        </Button>
                                        <Button
                                            type="submit"
                                            borderRadius="full"
                                            bg="#6338A9"
                                            color="#FFFFFF"
                                            _hover={{ bg: '#522B8F' }}
                                            loading={saving}
                                        >
                                            저장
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
