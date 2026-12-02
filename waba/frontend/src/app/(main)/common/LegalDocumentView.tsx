'use client';

import React from 'react';
import Link from 'next/link';
import { Box, Button, Flex, Heading, HStack, Text, VStack } from '@chakra-ui/react';
import { FileText, HelpCircle, MessageSquare, ShieldCheck } from 'lucide-react';
import { LEGAL_INFO } from '@/constants/legalInfo';

export interface LegalTableData {
    headers: string[];
    rows: string[][];
}

export interface LegalArticle {
    id: string;
    title: string;
    paragraphs?: string[];
    bullets?: string[];
    table?: LegalTableData;
    note?: string;
}

interface LegalDocumentViewProps {
    activeTab: 'terms' | 'privacy';
    title: string;
    subtitle: string;
    summaryPoints: string[];
    articles: LegalArticle[];
    appendix?: string[];
}

export default function LegalDocumentView({
    activeTab,
    title,
    subtitle,
    summaryPoints,
    articles,
    appendix,
}: LegalDocumentViewProps) {
    return (
        <Box maxW="860px" mx="auto" px={{ base: 4, md: 6 }} py={{ base: 6, md: 10 }}>
            {/* 상단 문서 전환 탭 */}
            <HStack
                gap={2}
                p={1.5}
                bg="var(--waba-surface)"
                border="1px solid"
                borderColor="var(--waba-line)"
                borderRadius="full"
                display="inline-flex"
                mb={6}
            >
                <Link href="/terms">
                    <HStack
                        gap={1.5}
                        px={4}
                        py={2}
                        borderRadius="full"
                        bg={activeTab === 'terms' ? 'var(--waba-ink)' : 'transparent'}
                        color={activeTab === 'terms' ? 'var(--waba-bg)' : 'var(--waba-ink-2)'}
                        fontSize="13px"
                        fontWeight="700"
                        transition="all 0.15s ease"
                    >
                        <FileText size={14} />
                        <Text>서비스 이용약관</Text>
                    </HStack>
                </Link>
                <Link href="/privacy">
                    <HStack
                        gap={1.5}
                        px={4}
                        py={2}
                        borderRadius="full"
                        bg={activeTab === 'privacy' ? 'var(--waba-ink)' : 'transparent'}
                        color={activeTab === 'privacy' ? 'var(--waba-bg)' : 'var(--waba-ink-2)'}
                        fontSize="13px"
                        fontWeight="700"
                        transition="all 0.15s ease"
                    >
                        <ShieldCheck size={14} />
                        <Text>개인정보처리방침</Text>
                    </HStack>
                </Link>
            </HStack>

            {/* 헤더 카드 */}
            <Box
                p={{ base: 6, md: 8 }}
                borderRadius="24px"
                bg="var(--waba-card)"
                border="1px solid"
                borderColor="var(--waba-line)"
                mb={5}
            >
                <HStack gap={2} flexWrap="wrap" mb={3}>
                    <Box
                        px={3}
                        py={1}
                        borderRadius="full"
                        bg="var(--waba-purple-soft)"
                        color="var(--waba-purple-text)"
                        fontSize="11px"
                        fontWeight="800"
                        letterSpacing="0.05em"
                    >
                        WABALOG LEGAL · {LEGAL_INFO.version}
                    </Box>
                    <Box
                        px={3}
                        py={1}
                        borderRadius="full"
                        bg="var(--waba-surface)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                        color="var(--waba-ink-3)"
                        fontSize="11px"
                        fontWeight="700"
                    >
                        시행일: {LEGAL_INFO.effectiveDate}
                    </Box>
                </HStack>

                <Heading fontSize={{ base: '24px', md: '30px' }} fontWeight="900" color="var(--waba-ink)" mb={2}>
                    {title}
                </Heading>
                <Text fontSize="14px" color="var(--waba-ink-2)" lineHeight="1.65" mb={5}>
                    {subtitle}
                </Text>

                {/* 핵심 요약 박스 */}
                <Box
                    p={4}
                    borderRadius="16px"
                    bg="var(--waba-surface)"
                    border="1px solid"
                    borderColor="var(--waba-line)"
                >
                    <Text fontSize="12px" fontWeight="800" color="var(--waba-purple-text)" mb={2}>
                        핵심 요약
                    </Text>
                    <VStack align="stretch" gap={1.5}>
                        {summaryPoints.map((point, idx) => (
                            <HStack key={idx} align="flex-start" gap={2} fontSize="13px" color="var(--waba-ink-2)">
                                <Text color="var(--waba-purple-text)" fontWeight="800" flexShrink={0}>
                                    ·
                                </Text>
                                <Text lineHeight="1.55">{point}</Text>
                            </HStack>
                        ))}
                    </VStack>
                </Box>
            </Box>

            {/* 조항 바로가기 목차 */}
            <Box
                p={4}
                borderRadius="20px"
                bg="var(--waba-card)"
                border="1px solid"
                borderColor="var(--waba-line)"
                mb={6}
            >
                <Text fontSize="12px" fontWeight="800" color="var(--waba-ink-3)" mb={2.5}>
                    조항 바로가기
                </Text>
                <Flex gap={1.5} flexWrap="wrap">
                    {articles.map((article) => (
                        <Box
                            key={article.id}
                            as="a"
                            {...({ href: `#${article.id}` } as Record<string, string>)}
                            px={3}
                            py={1.5}
                            borderRadius="full"
                            bg="var(--waba-surface)"
                            border="1px solid"
                            borderColor="var(--waba-line)"
                            fontSize="12px"
                            fontWeight="600"
                            color="var(--waba-ink-2)"
                            _hover={{
                                bg: 'var(--waba-purple-soft)',
                                borderColor: 'var(--waba-purple-border)',
                                color: 'var(--waba-purple-text)',
                            }}
                            transition="all 0.15s ease"
                        >
                            {article.title}
                        </Box>
                    ))}
                </Flex>
            </Box>

            {/* 본문 조항 리스트 */}
            <VStack align="stretch" gap={4} mb={6}>
                {articles.map((article) => (
                    <Box
                        key={article.id}
                        id={article.id}
                        scrollMarginTop="84px"
                        p={{ base: 5, md: 6 }}
                        borderRadius="20px"
                        bg="var(--waba-card)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                    >
                        <Heading fontSize="17px" fontWeight="800" color="var(--waba-ink)" mb={3}>
                            {article.title}
                        </Heading>

                        {article.paragraphs && article.paragraphs.length > 0 && (
                            <VStack align="stretch" gap={2.5} mb={article.bullets || article.table ? 3 : 0}>
                                {article.paragraphs.map((p, idx) => (
                                    <Text key={idx} fontSize="14px" color="var(--waba-ink-2)" lineHeight="1.75">
                                        {p}
                                    </Text>
                                ))}
                            </VStack>
                        )}

                        {article.bullets && article.bullets.length > 0 && (
                            <VStack align="stretch" gap={2} pl={1} mb={article.table || article.note ? 3 : 0}>
                                {article.bullets.map((b, idx) => (
                                    <HStack key={idx} align="flex-start" gap={2.5} fontSize="13.5px" color="var(--waba-ink-2)">
                                        <Text color="var(--waba-purple-text)" fontWeight="800" flexShrink={0} mt="1px">
                                            •
                                        </Text>
                                        <Text lineHeight="1.7">{b}</Text>
                                    </HStack>
                                ))}
                            </VStack>
                        )}

                        {article.table && (
                            <Box
                                overflowX="auto"
                                borderRadius="14px"
                                border="1px solid"
                                borderColor="var(--waba-line)"
                                mb={article.note ? 3 : 0}
                            >
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                    <thead>
                                        <tr style={{ backgroundColor: 'var(--waba-surface)' }}>
                                            {article.table.headers.map((header, hIdx) => (
                                                <th
                                                    key={hIdx}
                                                    style={{
                                                        textAlign: 'left',
                                                        padding: '10px 14px',
                                                        fontWeight: 800,
                                                        color: 'var(--waba-ink)',
                                                        borderBottom: '1px solid var(--waba-line)',
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                >
                                                    {header}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {article.table.rows.map((row, rIdx) => (
                                            <tr key={rIdx}>
                                                {row.map((cell, cIdx) => (
                                                    <td
                                                        key={cIdx}
                                                        style={{
                                                            padding: '10px 14px',
                                                            color: cIdx === 0 ? 'var(--waba-ink)' : 'var(--waba-ink-2)',
                                                            fontWeight: cIdx === 0 ? 700 : 400,
                                                            lineHeight: 1.55,
                                                            verticalAlign: 'top',
                                                            borderBottom:
                                                                rIdx < article.table!.rows.length - 1
                                                                    ? '1px solid var(--waba-line)'
                                                                    : 'none',
                                                        }}
                                                    >
                                                        {cell}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </Box>
                        )}

                        {article.note && (
                            <Box
                                p={3.5}
                                borderRadius="12px"
                                bg="var(--waba-surface)"
                                border="1px solid"
                                borderColor="var(--waba-line)"
                            >
                                <Text fontSize="12.5px" color="var(--waba-ink-3)" lineHeight="1.65">
                                    ※ {article.note}
                                </Text>
                            </Box>
                        )}
                    </Box>
                ))}

                {appendix && appendix.length > 0 && (
                    <Box
                        p={{ base: 5, md: 6 }}
                        borderRadius="20px"
                        bg="var(--waba-surface)"
                        border="1px solid"
                        borderColor="var(--waba-line)"
                    >
                        <Heading fontSize="15px" fontWeight="800" color="var(--waba-ink)" mb={2.5}>
                            부칙
                        </Heading>
                        <VStack align="stretch" gap={1.5}>
                            {appendix.map((line, idx) => (
                                <Text key={idx} fontSize="13.5px" color="var(--waba-ink-2)" lineHeight="1.65">
                                    {line}
                                </Text>
                            ))}
                        </VStack>
                    </Box>
                )}
            </VStack>

            {/* 하단 문의 안내 */}
            <Box
                p={{ base: 5, md: 6 }}
                borderRadius="20px"
                bg="var(--waba-card)"
                border="1px solid"
                borderColor="var(--waba-line)"
            >
                <Flex
                    direction={{ base: 'column', sm: 'row' }}
                    justify="space-between"
                    align={{ base: 'stretch', sm: 'center' }}
                    gap={4}
                >
                    <Box>
                        <Text fontSize="14px" fontWeight="800" color="var(--waba-ink)" mb={1}>
                            약관 및 개인정보 관련 문의가 있으신가요?
                        </Text>
                        <Text fontSize="12.5px" color="var(--waba-ink-3)">
                            운영 주체: {LEGAL_INFO.operatorName} · 문의 이메일: {LEGAL_INFO.contactEmail}
                        </Text>
                    </Box>
                    <HStack gap={2} flexShrink={0}>
                        <Link href="/faq">
                            <Button
                                size="sm"
                                variant="outline"
                                borderRadius="full"
                                borderColor="var(--waba-line)"
                                bg="var(--waba-surface)"
                                color="var(--waba-ink)"
                                fontWeight="700"
                                gap={1.5}
                            >
                                <HelpCircle size={14} />
                                FAQ 보기
                            </Button>
                        </Link>
                        <Link href="/qna">
                            <Button
                                size="sm"
                                borderRadius="full"
                                bg="#6338A9"
                                color="#FFFFFF"
                                fontWeight="700"
                                _hover={{ bg: '#522C8E' }}
                                gap={1.5}
                            >
                                <MessageSquare size={14} />
                                1:1 문의하기
                            </Button>
                        </Link>
                    </HStack>
                </Flex>
            </Box>
        </Box>
    );
}
