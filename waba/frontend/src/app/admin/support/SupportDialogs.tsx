'use client'

import React, { useEffect, useState } from 'react';
import {
    Box,
    Button,
    CloseButton,
    Dialog,
    Flex,
    HStack,
    Input,
    Portal,
    Switch,
    Text,
    Textarea,
    VStack,
} from '@chakra-ui/react';
import axiosInstance from '@/utils/api';
import { toaster } from '@/components/ui/toaster';
import {
    FaqItem,
    QNA_STATUS_META,
    QnaItem,
    QnaStatus,
    SUPPORT_CATEGORY_LABELS,
    SUPPORT_CATEGORY_OPTIONS,
    SupportCategory,
} from '../../(main)/common/supportConstants';

interface QnaAnswerDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    qna: QnaItem | null;
    onSaved: () => void;
}

export function QnaAnswerDialog({ open, onOpenChange, qna, onSaved }: QnaAnswerDialogProps) {
    const [answer, setAnswer] = useState('');
    const [currentStatus, setCurrentStatus] = useState<QnaStatus>('WAITING');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (qna) {
            setAnswer(qna.answer_content || '');
            setCurrentStatus(qna.status);
        }
    }, [qna]);

    if (!qna) return null;

    const statusMeta = QNA_STATUS_META[currentStatus] || QNA_STATUS_META.WAITING;

    const handleStatusChange = async (status: QnaStatus) => {
        try {
            await axiosInstance.patch(`/admin/qna/${qna.id}/status`, { status });
            setCurrentStatus(status);
            toaster.create({ title: `상태가 '${QNA_STATUS_META[status].label}'로 변경되었습니다.`, type: 'success' });
            onSaved();
        } catch {
            toaster.create({ title: '상태 변경에 실패했습니다.', type: 'error' });
        }
    };

    const handleSaveAnswer = async () => {
        if (!answer.trim()) {
            toaster.create({ title: '답변 내용을 입력해 주세요.', type: 'warning' });
            return;
        }
        setSaving(true);
        try {
            await axiosInstance.patch(`/admin/qna/${qna.id}/answer`, {
                answer_content: answer.trim(),
            });
            toaster.create({ title: '답변이 저장되고 완료 처리되었습니다.', type: 'success' });
            onOpenChange(false);
            onSaved();
        } catch {
            toaster.create({ title: '답변 저장에 실패했습니다.', type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={(e) => onOpenChange(e.open)}>
            <Portal>
                <Dialog.Backdrop bg="blackAlpha.500" backdropFilter="blur(4px)" />
                <Dialog.Positioner p={4}>
                    <Dialog.Content
                        borderRadius="24px"
                        p={6}
                        maxW="620px"
                        w="100%"
                        bg="var(--waba-card)"
                        color="var(--waba-ink)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                    >
                        <Flex justify="space-between" align="center" mb={4}>
                            <HStack gap={2}>
                                <Text fontSize="18px" fontWeight="800">
                                    문의 상세 · 답변
                                </Text>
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
                            </HStack>
                            <Dialog.CloseTrigger asChild>
                                <CloseButton size="sm" borderRadius="full" />
                            </Dialog.CloseTrigger>
                        </Flex>

                        <VStack align="stretch" gap={4}>
                            <Box
                                p={4}
                                borderRadius="14px"
                                bg="var(--waba-surface)"
                                border="1px solid"
                                borderColor="var(--waba-line)"
                            >
                                <HStack justify="space-between" mb={2} flexWrap="wrap" gap={2}>
                                    <Text fontSize="12px" fontWeight="700" color="var(--waba-purple-text)">
                                        {SUPPORT_CATEGORY_LABELS[qna.category] || qna.category}
                                    </Text>
                                    <Text fontSize="12px" color="var(--waba-ink-3)">
                                        {qna.user?.nickname || qna.author_nickname || '회원'} ·{' '}
                                        {new Date(qna.created_at).toLocaleString('ko-KR')}
                                    </Text>
                                </HStack>
                                <Text fontSize="15px" fontWeight="700" color="var(--waba-ink)" mb={2}>
                                    {qna.title}
                                </Text>
                                <Text fontSize="13.5px" color="var(--waba-ink-2)" whiteSpace="pre-wrap" lineHeight="1.65">
                                    {qna.content}
                                </Text>
                            </Box>

                            <HStack gap={2}>
                                <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)">
                                    상태 전환:
                                </Text>
                                <Button
                                    size="xs"
                                    variant="outline"
                                    borderRadius="full"
                                    borderColor="var(--waba-line)"
                                    onClick={() => handleStatusChange('WAITING')}
                                >
                                    답변 대기
                                </Button>
                                <Button
                                    size="xs"
                                    variant="outline"
                                    borderRadius="full"
                                    borderColor="rgba(245, 158, 11, 0.4)"
                                    color="#D97706"
                                    onClick={() => handleStatusChange('IN_REVIEW')}
                                >
                                    확인중
                                </Button>
                            </HStack>

                            <Box>
                                <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)" mb={1.5}>
                                    관리자 답변
                                </Text>
                                <Textarea
                                    value={answer}
                                    onChange={(e) => setAnswer(e.target.value)}
                                    placeholder="답변 내용을 입력해 주세요"
                                    rows={5}
                                    bg="var(--waba-surface)"
                                    borderColor="var(--waba-line)"
                                    borderRadius="12px"
                                />
                            </Box>

                            <HStack justify="flex-end" gap={2}>
                                <Button
                                    variant="outline"
                                    borderRadius="full"
                                    borderColor="var(--waba-line)"
                                    onClick={() => onOpenChange(false)}
                                >
                                    닫기
                                </Button>
                                <Button
                                    borderRadius="full"
                                    bg="#6338A9"
                                    color="#FFFFFF"
                                    _hover={{ bg: '#522B8F' }}
                                    loading={saving}
                                    onClick={handleSaveAnswer}
                                >
                                    답변 저장 및 완료 처리
                                </Button>
                            </HStack>
                        </VStack>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}

interface FaqFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    faq: FaqItem | null;
    onSaved: () => void;
}

export function FaqFormDialog({ open, onOpenChange, faq, onSaved }: FaqFormDialogProps) {
    const [category, setCategory] = useState<SupportCategory>('GENERAL');
    const [question, setQuestion] = useState('');
    const [answer, setAnswer] = useState('');
    const [sortOrder, setSortOrder] = useState(0);
    const [isPublished, setIsPublished] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (faq) {
            setCategory(faq.category);
            setQuestion(faq.question);
            setAnswer(faq.answer);
            setSortOrder(faq.sort_order ?? 0);
            setIsPublished(Boolean(faq.is_published ?? true));
        } else {
            setCategory('GENERAL');
            setQuestion('');
            setAnswer('');
            setSortOrder(0);
            setIsPublished(true);
        }
    }, [faq, open]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!question.trim() || !answer.trim()) {
            toaster.create({ title: '질문과 답변을 모두 입력해 주세요.', type: 'warning' });
            return;
        }
        setSaving(true);
        try {
            const payload = {
                category,
                question: question.trim(),
                answer: answer.trim(),
                sort_order: Number(sortOrder) || 0,
                is_published: isPublished,
            };
            if (faq) {
                await axiosInstance.patch(`/admin/faqs/${faq.id}`, payload);
                toaster.create({ title: 'FAQ가 수정되었습니다.', type: 'success' });
            } else {
                await axiosInstance.post('/admin/faqs', payload);
                toaster.create({ title: 'FAQ가 추가되었습니다.', type: 'success' });
            }
            onOpenChange(false);
            onSaved();
        } catch {
            toaster.create({ title: 'FAQ 저장에 실패했습니다.', type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={(e) => onOpenChange(e.open)}>
            <Portal>
                <Dialog.Backdrop bg="blackAlpha.500" backdropFilter="blur(4px)" />
                <Dialog.Positioner p={4}>
                    <Dialog.Content
                        borderRadius="24px"
                        p={6}
                        maxW="560px"
                        w="100%"
                        bg="var(--waba-card)"
                        color="var(--waba-ink)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                    >
                        <Flex justify="space-between" align="center" mb={4}>
                            <Text fontSize="18px" fontWeight="800">
                                {faq ? 'FAQ 수정' : 'FAQ 추가'}
                            </Text>
                            <Dialog.CloseTrigger asChild>
                                <CloseButton size="sm" borderRadius="full" />
                            </Dialog.CloseTrigger>
                        </Flex>

                        <Box as="form" onSubmit={handleSubmit}>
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
                                        질문
                                    </Text>
                                    <Input
                                        value={question}
                                        onChange={(e) => setQuestion(e.target.value)}
                                        placeholder="질문을 입력하세요"
                                        bg="var(--waba-surface)"
                                        borderColor="var(--waba-line)"
                                        borderRadius="12px"
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)" mb={1.5}>
                                        답변
                                    </Text>
                                    <Textarea
                                        value={answer}
                                        onChange={(e) => setAnswer(e.target.value)}
                                        placeholder="답변을 입력하세요"
                                        rows={5}
                                        bg="var(--waba-surface)"
                                        borderColor="var(--waba-line)"
                                        borderRadius="12px"
                                    />
                                </Box>

                                <HStack justify="space-between" gap={4}>
                                    <Box w="120px">
                                        <Text fontSize="12.5px" fontWeight="700" color="var(--waba-ink-2)" mb={1.5}>
                                            노출 순서
                                        </Text>
                                        <Input
                                            type="number"
                                            value={sortOrder}
                                            onChange={(e) => setSortOrder(Number(e.target.value))}
                                            bg="var(--waba-surface)"
                                            borderColor="var(--waba-line)"
                                            borderRadius="12px"
                                        />
                                    </Box>

                                    <Switch.Root
                                        colorPalette="purple"
                                        checked={isPublished}
                                        onCheckedChange={(e) => setIsPublished(e.checked)}
                                    >
                                        <Switch.HiddenInput />
                                        <Switch.Control>
                                            <Switch.Thumb />
                                        </Switch.Control>
                                        <Switch.Label fontSize="13px" fontWeight="700">
                                            {isPublished ? '공개' : '비공개'}
                                        </Switch.Label>
                                    </Switch.Root>
                                </HStack>

                                <HStack justify="flex-end" gap={2} pt={2}>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        borderRadius="full"
                                        borderColor="var(--waba-line)"
                                        onClick={() => onOpenChange(false)}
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
    );
}
