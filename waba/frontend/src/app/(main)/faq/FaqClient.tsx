'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Box,
    Button,
    Flex,
    HStack,
    Input,
    Spinner,
    Text,
    VStack,
} from '@chakra-ui/react';
import { LuChevronDown, LuCircleHelp, LuMessageSquare, LuSearch } from 'react-icons/lu';
import { useRouter } from 'next/navigation';
import axiosInstance from '@/utils/api';
import {
    FaqItem,
    SUPPORT_CATEGORY_LABELS,
    SUPPORT_CATEGORY_OPTIONS,
    SupportCategory,
} from '../common/supportConstants';

export default function FaqClient() {
    const router = useRouter();
    const [faqs, setFaqs] = useState<FaqItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedCategory, setSelectedCategory] = useState<'ALL' | SupportCategory>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [openId, setOpenId] = useState<number | null>(null);

    const fetchFaqs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await axiosInstance.get('/public/faqs');
            const list: FaqItem[] = Array.isArray(res.data)
                ? res.data
                : Array.isArray(res.data?.items)
                    ? res.data.items
                    : Array.isArray(res.data?.faqs)
                        ? res.data.faqs
                        : [];
            setFaqs(list);
        } catch {
            setFaqs([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchFaqs();
    }, [fetchFaqs]);

    const categoryCounts = useMemo(() => {
        const counts: Record<'ALL' | SupportCategory, number> = {
            ALL: faqs.length,
            ACCOUNT: 0,
            COMMUNITY: 0,
            NOTEBOOK: 0,
            GENERAL: 0,
        };
        faqs.forEach((f) => {
            if (f.category in counts) counts[f.category] += 1;
        });
        return counts;
    }, [faqs]);

    const filteredFaqs = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return faqs.filter((item) => {
            if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
            if (!q) return true;
            return (
                item.question.toLowerCase().includes(q) ||
                item.answer.toLowerCase().includes(q)
            );
        });
    }, [faqs, selectedCategory, searchQuery]);

    return (
        <Box w="100%" maxW="860px" mx="auto" px={{ base: 4, md: 6 }} py={{ base: 6, md: 9 }}>
            {/* 상단 헤더 */}
            <VStack align="stretch" gap={4} mb={6}>
                <Box>
                    <HStack gap={2} mb={1}>
                        <Box
                            px={2.5}
                            py="2px"
                            borderRadius="full"
                            bg="var(--waba-purple-soft)"
                            color="var(--waba-purple-text)"
                            fontSize="11.5px"
                            fontWeight="700"
                        >
                            FAQ
                        </Box>
                    </HStack>
                    <Text fontSize={{ base: '22px', md: '26px' }} fontWeight="800" color="var(--waba-ink)">
                        자주 묻는 질문 (FAQ)
                    </Text>
                    <Text fontSize="13.5px" color="var(--waba-ink-3)" mt={1}>
                        와바미 이용 중 궁금한 점을 빠르게 찾아보세요.
                    </Text>
                </Box>

                {/* 검색바 */}
                <Flex
                    align="center"
                    h="44px"
                    px={4}
                    borderRadius="full"
                    bg="var(--waba-card)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                    gap={2.5}
                    _focusWithin={{ borderColor: '#6338A9', boxShadow: '0 0 0 3px var(--waba-purple-soft)' }}
                    transition="all 0.15s ease"
                >
                    <LuSearch size={16} color="var(--waba-ink-3)" />
                    <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="질문이나 키워드를 검색하세요"
                        border="none"
                        outline="none"
                        bg="transparent"
                        p={0}
                        h="100%"
                        fontSize="13.5px"
                        color="var(--waba-ink)"
                        _placeholder={{ color: 'var(--waba-ink-3)' }}
                        _focus={{ outline: 'none', boxShadow: 'none' }}
                    />
                </Flex>

                {/* 카테고리 필터 칩 */}
                <HStack gap={2} flexWrap="wrap">
                    {[
                        { value: 'ALL' as const, label: '전체' },
                        ...SUPPORT_CATEGORY_OPTIONS,
                    ].map((cat) => {
                        const active = selectedCategory === cat.value;
                        return (
                            <Button
                                key={cat.value}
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
                                onClick={() => setSelectedCategory(cat.value)}
                            >
                                {cat.label} ({categoryCounts[cat.value] ?? 0})
                            </Button>
                        );
                    })}
                </HStack>
            </VStack>

            {/* FAQ 아코디언 리스트 */}
            {loading ? (
                <Flex py={16} justify="center">
                    <Spinner size="md" color="#6338A9" />
                </Flex>
            ) : filteredFaqs.length === 0 ? (
                <VStack
                    py={14}
                    gap={2}
                    borderRadius="20px"
                    bg="var(--waba-card)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                    color="var(--waba-ink-3)"
                >
                    <LuCircleHelp size={28} />
                    <Text fontSize="14px" fontWeight="600">
                        조건에 맞는 FAQ가 없습니다.
                    </Text>
                </VStack>
            ) : (
                <VStack align="stretch" gap={2.5} mb={8}>
                    {filteredFaqs.map((item) => {
                        const isOpen = openId === item.id;
                        return (
                            <Box
                                key={item.id}
                                borderRadius="18px"
                                bg="var(--waba-card)"
                                border="1px solid"
                                borderColor={isOpen ? 'var(--waba-purple-border)' : 'var(--waba-line)'}
                                overflow="hidden"
                                transition="border-color 0.15s ease"
                            >
                                <Flex
                                    as="button"
                                    w="100%"
                                    px={{ base: 4, md: 5 }}
                                    py={4}
                                    align="center"
                                    justify="space-between"
                                    gap={3}
                                    textAlign="left"
                                    cursor="pointer"
                                    _hover={{ bg: 'var(--waba-surface)' }}
                                    onClick={() => setOpenId(isOpen ? null : item.id)}
                                >
                                    <HStack gap={2.5} flex={1} minW={0} align="center">
                                        <Box
                                            px={2.5}
                                            py="2px"
                                            borderRadius="full"
                                            bg="var(--waba-purple-soft)"
                                            color="var(--waba-purple-text)"
                                            fontSize="11px"
                                            fontWeight="700"
                                            flexShrink={0}
                                        >
                                            {SUPPORT_CATEGORY_LABELS[item.category] || item.category}
                                        </Box>
                                        <Text fontSize="14.5px" fontWeight="700" color="var(--waba-ink)">
                                            {item.question}
                                        </Text>
                                    </HStack>
                                    <Box
                                        color="var(--waba-ink-3)"
                                        flexShrink={0}
                                        transition="transform 0.2s ease"
                                        style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                                    >
                                        <LuChevronDown size={18} />
                                    </Box>
                                </Flex>

                                {isOpen && (
                                    <Box
                                        px={{ base: 4, md: 5 }}
                                        pb={4}
                                        pt={2}
                                        borderTop="1px solid"
                                        borderColor="var(--waba-line)"
                                        bg="var(--waba-surface)"
                                    >
                                        <Text
                                            fontSize="13.5px"
                                            color="var(--waba-ink-2)"
                                            lineHeight="1.7"
                                            whiteSpace="pre-wrap"
                                        >
                                            {item.answer}
                                        </Text>
                                    </Box>
                                )}
                            </Box>
                        );
                    })}
                </VStack>
            )}

            {/* 하단 1:1 문의 안내 카드 */}
            <Flex
                bg="var(--waba-card)"
                border="1px solid"
                borderColor="var(--waba-line)"
                borderRadius="20px"
                p={{ base: 5, md: 6 }}
                align={{ base: 'flex-start', sm: 'center' }}
                justify="space-between"
                gap={4}
                flexWrap="wrap"
            >
                <Box>
                    <Text fontSize="15px" fontWeight="800" color="var(--waba-ink)">
                        원하는 답을 찾지 못하셨나요?
                    </Text>
                    <Text fontSize="13px" color="var(--waba-ink-3)" mt={0.5}>
                        1:1 문의를 남겨주시면 담당자가 확인 후 답변해 드립니다.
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
                    onClick={() => router.push('/qna')}
                >
                    <LuMessageSquare size={15} />
                    1:1 문의(Q&A)로 이동
                </Button>
            </Flex>
        </Box>
    );
}
