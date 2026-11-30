'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Box,
    Button,
    Flex,
    Grid,
    HStack,
    Input,
    Spinner,
    Switch,
    Text,
    VStack,
} from '@chakra-ui/react';
import { LuPlus, LuSearch } from 'react-icons/lu';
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
import { FaqFormDialog, QnaAnswerDialog } from './SupportDialogs';

export default function AdminSupportClient() {
    const [activeTab, setActiveTab] = useState<'qna' | 'faq'>('qna');

    // Q&A state
    const [qnaList, setQnaList] = useState<QnaItem[]>([]);
    const [qnaLoading, setQnaLoading] = useState(true);
    const [qnaStatusFilter, setQnaStatusFilter] = useState<'ALL' | QnaStatus>('ALL');
    const [qnaCategoryFilter, setQnaCategoryFilter] = useState<'ALL' | SupportCategory>('ALL');
    const [qnaSearch, setQnaSearch] = useState('');
    const [selectedQna, setSelectedQna] = useState<QnaItem | null>(null);
    const [answerDialogOpen, setAnswerDialogOpen] = useState(false);

    // FAQ state
    const [faqList, setFaqList] = useState<FaqItem[]>([]);
    const [faqLoading, setFaqLoading] = useState(true);
    const [faqCategoryFilter, setFaqCategoryFilter] = useState<'ALL' | SupportCategory>('ALL');
    const [faqPublishFilter, setFaqPublishFilter] = useState<'ALL' | 'PUBLISHED' | 'HIDDEN'>('ALL');
    const [faqSearch, setFaqSearch] = useState('');
    const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
    const [faqDialogOpen, setFaqDialogOpen] = useState(false);

    const fetchQna = useCallback(async () => {
        setQnaLoading(true);
        try {
            const res = await axiosInstance.get('/admin/qna');
            const list: QnaItem[] = Array.isArray(res.data)
                ? res.data
                : Array.isArray(res.data?.items)
                    ? res.data.items
                    : [];
            setQnaList(list);
        } catch {
            setQnaList([]);
        } finally {
            setQnaLoading(false);
        }
    }, []);

    const fetchFaqs = useCallback(async () => {
        setFaqLoading(true);
        try {
            const res = await axiosInstance.get('/admin/faqs');
            const list: FaqItem[] = Array.isArray(res.data)
                ? res.data
                : Array.isArray(res.data?.faqs)
                    ? res.data.faqs
                    : Array.isArray(res.data?.items)
                        ? res.data.items
                        : [];
            setFaqList(list);
        } catch {
            setFaqList([]);
        } finally {
            setFaqLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchQna();
        fetchFaqs();
    }, [fetchQna, fetchFaqs]);

    const qnaKpi = useMemo(() => {
        return {
            total: qnaList.length,
            waiting: qnaList.filter((q) => q.status === 'WAITING').length,
            inReview: qnaList.filter((q) => q.status === 'IN_REVIEW').length,
            answered: qnaList.filter((q) => q.status === 'ANSWERED').length,
        };
    }, [qnaList]);

    const filteredQna = useMemo(() => {
        const q = qnaSearch.trim().toLowerCase();
        return qnaList.filter((item) => {
            if (qnaStatusFilter !== 'ALL' && item.status !== qnaStatusFilter) return false;
            if (qnaCategoryFilter !== 'ALL' && item.category !== qnaCategoryFilter) return false;
            if (!q) return true;
            return (
                item.title.toLowerCase().includes(q) ||
                item.content.toLowerCase().includes(q) ||
                (item.user?.nickname || item.author_nickname || '').toLowerCase().includes(q)
            );
        });
    }, [qnaList, qnaStatusFilter, qnaCategoryFilter, qnaSearch]);

    const filteredFaqs = useMemo(() => {
        const q = faqSearch.trim().toLowerCase();
        return faqList.filter((item) => {
            if (faqCategoryFilter !== 'ALL' && item.category !== faqCategoryFilter) return false;
            const pub = Boolean(item.is_published ?? true);
            if (faqPublishFilter === 'PUBLISHED' && !pub) return false;
            if (faqPublishFilter === 'HIDDEN' && pub) return false;
            if (!q) return true;
            return item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
        });
    }, [faqList, faqCategoryFilter, faqPublishFilter, faqSearch]);

    const handleQuickStatusChange = async (id: number, status: QnaStatus) => {
        try {
            await axiosInstance.patch(`/admin/qna/${id}/status`, { status });
            setQnaList((prev) => prev.map((it) => (it.id === id ? { ...it, status } : it)));
            toaster.create({ title: '상태가 변경되었습니다.', type: 'success' });
        } catch {
            toaster.create({ title: '상태 변경에 실패했습니다.', type: 'error' });
        }
    };

    const handleToggleFaqPublish = async (faq: FaqItem, checked: boolean) => {
        try {
            await axiosInstance.patch(`/admin/faqs/${faq.id}`, { is_published: checked });
            setFaqList((prev) =>
                prev.map((it) => (it.id === faq.id ? { ...it, is_published: checked } : it))
            );
            toaster.create({ title: checked ? 'FAQ가 공개되었습니다.' : 'FAQ가 비공개되었습니다.', type: 'info' });
        } catch {
            toaster.create({ title: '공개 여부 변경에 실패했습니다.', type: 'error' });
        }
    };

    const handleDeleteFaq = async (id: number) => {
        if (!window.confirm('이 FAQ를 삭제하시겠습니까?')) return;
        try {
            await axiosInstance.delete(`/admin/faqs/${id}`);
            setFaqList((prev) => prev.filter((it) => it.id !== id));
            toaster.create({ title: 'FAQ가 삭제되었습니다.', type: 'success' });
        } catch {
            toaster.create({ title: 'FAQ 삭제에 실패했습니다.', type: 'error' });
        }
    };

    return (
        <Box w="100%" maxW="1240px" mx="auto">
            <Flex justify="space-between" align="center" mb={6} flexWrap="wrap" gap={3}>
                <Box>
                    <Text fontSize="22px" fontWeight="800" color="var(--waba-ink)">
                        고객지원 · FAQ / Q&A 관리
                    </Text>
                    <Text fontSize="13px" color="var(--waba-ink-3)" mt={0.5}>
                        사용자 1:1 문의 답변 및 자주 묻는 질문(FAQ)을 관리합니다.
                    </Text>
                </Box>

                <HStack gap={2}>
                    <Button
                        size="sm"
                        borderRadius="full"
                        bg={activeTab === 'qna' ? '#6338A9' : 'var(--waba-card)'}
                        color={activeTab === 'qna' ? '#FFFFFF' : 'var(--waba-ink-2)'}
                        border="1px solid"
                        borderColor={activeTab === 'qna' ? '#6338A9' : 'var(--waba-line)'}
                        onClick={() => setActiveTab('qna')}
                    >
                        1:1 문의(Q&A) 관리
                    </Button>
                    <Button
                        size="sm"
                        borderRadius="full"
                        bg={activeTab === 'faq' ? '#6338A9' : 'var(--waba-card)'}
                        color={activeTab === 'faq' ? '#FFFFFF' : 'var(--waba-ink-2)'}
                        border="1px solid"
                        borderColor={activeTab === 'faq' ? '#6338A9' : 'var(--waba-line)'}
                        onClick={() => setActiveTab('faq')}
                    >
                        FAQ 관리
                    </Button>
                </HStack>
            </Flex>

            {activeTab === 'qna' ? (
                <VStack align="stretch" gap={5}>
                    {/* KPI 4카드 */}
                    <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }} gap={3.5}>
                        {[
                            { label: '전체 문의', value: qnaKpi.total },
                            { label: '답변 대기', value: qnaKpi.waiting },
                            { label: '확인중', value: qnaKpi.inReview },
                            { label: '답변완료', value: qnaKpi.answered },
                        ].map((kpi) => (
                            <Box
                                key={kpi.label}
                                p={4}
                                borderRadius="16px"
                                bg="var(--waba-card)"
                                border="1px solid"
                                borderColor="var(--waba-line)"
                            >
                                <Text fontSize="12px" color="var(--waba-ink-3)" fontWeight="600">
                                    {kpi.label}
                                </Text>
                                <Text fontSize="22px" fontWeight="800" color="var(--waba-ink)" mt={1}>
                                    {kpi.value}
                                </Text>
                            </Box>
                        ))}
                    </Grid>

                    {/* 필터 바 */}
                    <Flex gap={3} flexWrap="wrap" align="center" justify="space-between">
                        <HStack gap={2} flexWrap="wrap">
                            {(['ALL', 'WAITING', 'IN_REVIEW', 'ANSWERED'] as const).map((st) => (
                                <Button
                                    key={st}
                                    size="xs"
                                    borderRadius="full"
                                    bg={qnaStatusFilter === st ? '#6338A9' : 'var(--waba-card)'}
                                    color={qnaStatusFilter === st ? '#FFFFFF' : 'var(--waba-ink-2)'}
                                    border="1px solid"
                                    borderColor={qnaStatusFilter === st ? '#6338A9' : 'var(--waba-line)'}
                                    onClick={() => setQnaStatusFilter(st)}
                                >
                                    {st === 'ALL' ? '전체 상태' : QNA_STATUS_META[st].label}
                                </Button>
                            ))}
                            {(['ALL', ...SUPPORT_CATEGORY_OPTIONS.map((o) => o.value)] as const).map((cat) => (
                                <Button
                                    key={cat}
                                    size="xs"
                                    borderRadius="full"
                                    variant="outline"
                                    bg={qnaCategoryFilter === cat ? 'var(--waba-purple-soft)' : 'transparent'}
                                    color={qnaCategoryFilter === cat ? 'var(--waba-purple-text)' : 'var(--waba-ink-3)'}
                                    borderColor={qnaCategoryFilter === cat ? 'var(--waba-purple-border)' : 'var(--waba-line)'}
                                    onClick={() => setQnaCategoryFilter(cat)}
                                >
                                    {cat === 'ALL' ? '전체 카테고리' : SUPPORT_CATEGORY_LABELS[cat]}
                                </Button>
                            ))}
                        </HStack>

                        <HStack
                            px={3}
                            h="34px"
                            borderRadius="full"
                            bg="var(--waba-card)"
                            border="1px solid"
                            borderColor="var(--waba-line)"
                            w={{ base: '100%', sm: '240px' }}
                        >
                            <LuSearch size={14} color="var(--waba-ink-3)" />
                            <Input
                                value={qnaSearch}
                                onChange={(e) => setQnaSearch(e.target.value)}
                                placeholder="제목, 내용, 작성자 검색"
                                border="none"
                                outline="none"
                                bg="transparent"
                                p={0}
                                fontSize="12.5px"
                                _focus={{ outline: 'none', boxShadow: 'none' }}
                            />
                        </HStack>
                    </Flex>

                    {/* Q&A 리스트 */}
                    {qnaLoading ? (
                        <Flex py={12} justify="center">
                            <Spinner size="md" color="#6338A9" />
                        </Flex>
                    ) : filteredQna.length === 0 ? (
                        <Box
                            p={12}
                            textAlign="center"
                            borderRadius="18px"
                            bg="var(--waba-card)"
                            border="1px solid"
                            borderColor="var(--waba-line)"
                        >
                            <Text fontSize="14px" color="var(--waba-ink-3)">
                                조건에 맞는 문의가 없습니다.
                            </Text>
                        </Box>
                    ) : (
                        <VStack align="stretch" gap={2.5}>
                            {filteredQna.map((item) => (
                                <Flex
                                    key={item.id}
                                    p={4}
                                    borderRadius="16px"
                                    bg="var(--waba-card)"
                                    border="1px solid"
                                    borderColor="var(--waba-line)"
                                    align={{ base: 'flex-start', md: 'center' }}
                                    justify="space-between"
                                    direction={{ base: 'column', md: 'row' }}
                                    gap={3}
                                >
                                    <Box flex={1} minW={0}>
                                        <HStack gap={2} mb={1} flexWrap="wrap">
                                            <Box
                                                px={2}
                                                py="1px"
                                                borderRadius="full"
                                                fontSize="11px"
                                                fontWeight="700"
                                                bg="var(--waba-purple-soft)"
                                                color="var(--waba-purple-text)"
                                            >
                                                {SUPPORT_CATEGORY_LABELS[item.category] || item.category}
                                            </Box>
                                            <Text fontSize="12px" color="var(--waba-ink-3)">
                                                {item.user?.nickname || item.author_nickname || '회원'} ·{' '}
                                                {new Date(item.created_at).toLocaleDateString('ko-KR')}
                                            </Text>
                                        </HStack>
                                        <Text fontSize="14.5px" fontWeight="700" color="var(--waba-ink)" lineClamp={1}>
                                            {item.title}
                                        </Text>
                                    </Box>

                                    <HStack gap={2} flexShrink={0} flexWrap="wrap">
                                        {(['WAITING', 'IN_REVIEW', 'ANSWERED'] as const).map((st) => {
                                            const active = item.status === st;
                                            return (
                                                <Button
                                                    key={st}
                                                    size="2xs"
                                                    px={2.5}
                                                    borderRadius="full"
                                                    bg={active ? QNA_STATUS_META[st].bg : 'transparent'}
                                                    color={active ? QNA_STATUS_META[st].color : 'var(--waba-ink-3)'}
                                                    border="1px solid"
                                                    borderColor={active ? QNA_STATUS_META[st].borderColor : 'var(--waba-line)'}
                                                    onClick={() => handleQuickStatusChange(item.id, st)}
                                                >
                                                    {QNA_STATUS_META[st].label}
                                                </Button>
                                            );
                                        })}
                                        <Button
                                            size="xs"
                                            borderRadius="full"
                                            bg="#6338A9"
                                            color="#FFFFFF"
                                            _hover={{ bg: '#522B8F' }}
                                            onClick={() => {
                                                setSelectedQna(item);
                                                setAnswerDialogOpen(true);
                                            }}
                                        >
                                            상세 · 답변
                                        </Button>
                                    </HStack>
                                </Flex>
                            ))}
                        </VStack>
                    )}
                </VStack>
            ) : (
                <VStack align="stretch" gap={5}>
                    <Flex gap={3} flexWrap="wrap" align="center" justify="space-between">
                        <HStack gap={2} flexWrap="wrap">
                            {(['ALL', ...SUPPORT_CATEGORY_OPTIONS.map((o) => o.value)] as const).map((cat) => (
                                <Button
                                    key={cat}
                                    size="xs"
                                    borderRadius="full"
                                    bg={faqCategoryFilter === cat ? '#6338A9' : 'var(--waba-card)'}
                                    color={faqCategoryFilter === cat ? '#FFFFFF' : 'var(--waba-ink-2)'}
                                    border="1px solid"
                                    borderColor={faqCategoryFilter === cat ? '#6338A9' : 'var(--waba-line)'}
                                    onClick={() => setFaqCategoryFilter(cat)}
                                >
                                    {cat === 'ALL' ? '전체' : SUPPORT_CATEGORY_LABELS[cat]}
                                </Button>
                            ))}
                            {(['ALL', 'PUBLISHED', 'HIDDEN'] as const).map((pub) => (
                                <Button
                                    key={pub}
                                    size="xs"
                                    borderRadius="full"
                                    variant="outline"
                                    bg={faqPublishFilter === pub ? 'var(--waba-purple-soft)' : 'transparent'}
                                    color={faqPublishFilter === pub ? 'var(--waba-purple-text)' : 'var(--waba-ink-3)'}
                                    borderColor={faqPublishFilter === pub ? 'var(--waba-purple-border)' : 'var(--waba-line)'}
                                    onClick={() => setFaqPublishFilter(pub)}
                                >
                                    {pub === 'ALL' ? '전체' : pub === 'PUBLISHED' ? '공개' : '비공개'}
                                </Button>
                            ))}
                        </HStack>

                        <HStack gap={2}>
                            <HStack
                                px={3}
                                h="34px"
                                borderRadius="full"
                                bg="var(--waba-card)"
                                border="1px solid"
                                borderColor="var(--waba-line)"
                                w={{ base: '180px', sm: '220px' }}
                            >
                                <LuSearch size={14} color="var(--waba-ink-3)" />
                                <Input
                                    value={faqSearch}
                                    onChange={(e) => setFaqSearch(e.target.value)}
                                    placeholder="FAQ 검색"
                                    border="none"
                                    outline="none"
                                    bg="transparent"
                                    p={0}
                                    fontSize="12.5px"
                                    _focus={{ outline: 'none', boxShadow: 'none' }}
                                />
                            </HStack>
                            <Button
                                size="sm"
                                borderRadius="full"
                                bg="#6338A9"
                                color="#FFFFFF"
                                _hover={{ bg: '#522B8F' }}
                                gap={1}
                                onClick={() => {
                                    setEditingFaq(null);
                                    setFaqDialogOpen(true);
                                }}
                            >
                                <LuPlus size={15} />
                                FAQ 추가
                            </Button>
                        </HStack>
                    </Flex>

                    {faqLoading ? (
                        <Flex py={12} justify="center">
                            <Spinner size="md" color="#6338A9" />
                        </Flex>
                    ) : filteredFaqs.length === 0 ? (
                        <Box
                            p={12}
                            textAlign="center"
                            borderRadius="18px"
                            bg="var(--waba-card)"
                            border="1px solid"
                            borderColor="var(--waba-line)"
                        >
                            <Text fontSize="14px" color="var(--waba-ink-3)">
                                등록된 FAQ가 없습니다.
                            </Text>
                        </Box>
                    ) : (
                        <VStack align="stretch" gap={2.5}>
                            {filteredFaqs.map((faq) => (
                                <Flex
                                    key={faq.id}
                                    p={4}
                                    borderRadius="16px"
                                    bg="var(--waba-card)"
                                    border="1px solid"
                                    borderColor="var(--waba-line)"
                                    align={{ base: 'flex-start', md: 'center' }}
                                    justify="space-between"
                                    direction={{ base: 'column', md: 'row' }}
                                    gap={3}
                                >
                                    <Box flex={1} minW={0}>
                                        <HStack gap={2} mb={1}>
                                            <Text fontSize="11.5px" fontWeight="700" color="var(--waba-ink-3)">
                                                #{faq.sort_order ?? 0}
                                            </Text>
                                            <Box
                                                px={2}
                                                py="1px"
                                                borderRadius="full"
                                                fontSize="11px"
                                                fontWeight="700"
                                                bg="var(--waba-purple-soft)"
                                                color="var(--waba-purple-text)"
                                            >
                                                {SUPPORT_CATEGORY_LABELS[faq.category] || faq.category}
                                            </Box>
                                        </HStack>
                                        <Text fontSize="14.5px" fontWeight="700" color="var(--waba-ink)">
                                            {faq.question}
                                        </Text>
                                        <Text fontSize="12.5px" color="var(--waba-ink-3)" lineClamp={1} mt={0.5}>
                                            {faq.answer}
                                        </Text>
                                    </Box>

                                    <HStack gap={3} flexShrink={0}>
                                        <Switch.Root
                                            colorPalette="purple"
                                            size="sm"
                                            checked={Boolean(faq.is_published ?? true)}
                                            onCheckedChange={(e) => handleToggleFaqPublish(faq, e.checked)}
                                        >
                                            <Switch.HiddenInput />
                                            <Switch.Control>
                                                <Switch.Thumb />
                                            </Switch.Control>
                                        </Switch.Root>
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            borderRadius="full"
                                            borderColor="var(--waba-line)"
                                            onClick={() => {
                                                setEditingFaq(faq);
                                                setFaqDialogOpen(true);
                                            }}
                                        >
                                            수정
                                        </Button>
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            borderRadius="full"
                                            borderColor="red.300"
                                            color="red.500"
                                            onClick={() => handleDeleteFaq(faq.id)}
                                        >
                                            삭제
                                        </Button>
                                    </HStack>
                                </Flex>
                            ))}
                        </VStack>
                    )}
                </VStack>
            )}

            <QnaAnswerDialog
                open={answerDialogOpen}
                onOpenChange={setAnswerDialogOpen}
                qna={selectedQna}
                onSaved={fetchQna}
            />

            <FaqFormDialog
                open={faqDialogOpen}
                onOpenChange={setFaqDialogOpen}
                faq={editingFaq}
                onSaved={fetchFaqs}
            />
        </Box>
    );
}
