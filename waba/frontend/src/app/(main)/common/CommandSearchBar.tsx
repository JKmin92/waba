'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Flex, HStack, IconButton, Input, Text } from '@chakra-ui/react';
import { AnimatePresence, motion } from 'framer-motion';
import { LuSearch, LuX } from 'react-icons/lu';
import { useRouter } from 'next/navigation';

export default function CommandSearchBar() {
    const router = useRouter();
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [escPressed, setEscPressed] = useState(false);

    const closeWithFeedback = useCallback(() => {
        setEscPressed(true);
        setTimeout(() => {
            setEscPressed(false);
            setIsOpen(false);
        }, 80);
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const timer = setTimeout(() => {
            inputRef.current?.focus();
        }, 30);
        return () => clearTimeout(timer);
    }, [isOpen]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setIsOpen(true);
                setTimeout(() => inputRef.current?.focus(), 30);
            } else if (isOpen && e.key === 'Escape') {
                e.preventDefault();
                closeWithFeedback();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, closeWithFeedback]);

    useEffect(() => {
        if (!isOpen) return;
        const handleMouseDown = (e: MouseEvent) => {
            if (!containerRef.current?.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleMouseDown);
        return () => document.removeEventListener('mousedown', handleMouseDown);
    }, [isOpen]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const q = query.trim();
        router.push(q ? '/search?q=' + encodeURIComponent(q) : '/search');
        setIsOpen(false);
    };

    return (
        <Flex ref={containerRef} justify="center" align="center" w="100%" minW={0}>
            <motion.div
                layout
                transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                style={{ width: isOpen ? 'min(420px, 100%)' : 'auto', borderRadius: 9999 }}
            >
                <AnimatePresence mode="popLayout" initial={false}>
                    {!isOpen ? (
                        <motion.div
                            key="idle"
                            initial={{ opacity: 0, filter: 'blur(4px)' }}
                            animate={{ opacity: 1, filter: 'blur(0px)' }}
                            exit={{ opacity: 0, filter: 'blur(4px)' }}
                            transition={{ duration: 0.16, ease: 'easeOut' }}
                        >
                            <Box
                                as="button"
                                onClick={() => setIsOpen(true)}
                                h="40px"
                                px="14px"
                                borderRadius="999px"
                                bg="var(--waba-surface)"
                                border="1px solid"
                                borderColor="var(--waba-line)"
                                display="flex"
                                alignItems="center"
                                gap="10px"
                                cursor="pointer"
                                whiteSpace="nowrap"
                                _hover={{
                                    bg: 'var(--waba-card)',
                                    borderColor: 'var(--waba-purple-border)',
                                }}
                                transition="background 0.15s ease, border-color 0.15s ease"
                            >
                                <LuSearch size={15} color="var(--waba-ink-3)" />
                                <Text fontSize="13px" fontWeight="600" color="var(--waba-ink-2)">
                                    검색
                                </Text>
                                <HStack gap="4px">
                                    <Box
                                        as="kbd"
                                        fontSize="10.5px"
                                        fontWeight="700"
                                        h="20px"
                                        minW="20px"
                                        px="5.5px"
                                        display="inline-flex"
                                        alignItems="center"
                                        justifyContent="center"
                                        borderRadius="6px"
                                        bg="var(--waba-bg)"
                                        border="1px solid"
                                        borderColor="var(--waba-line)"
                                        color="var(--waba-ink-3)"
                                        boxShadow="0 1px 0 var(--waba-line)"
                                        fontFamily="inherit"
                                    >
                                        Ctrl
                                    </Box>
                                    <Box
                                        as="kbd"
                                        fontSize="10.5px"
                                        fontWeight="700"
                                        h="20px"
                                        minW="20px"
                                        px="5.5px"
                                        display="inline-flex"
                                        alignItems="center"
                                        justifyContent="center"
                                        borderRadius="6px"
                                        bg="var(--waba-bg)"
                                        border="1px solid"
                                        borderColor="var(--waba-line)"
                                        color="var(--waba-ink-3)"
                                        boxShadow="0 1px 0 var(--waba-line)"
                                        fontFamily="inherit"
                                    >
                                        K
                                    </Box>
                                </HStack>
                            </Box>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="expanded"
                            initial={{ opacity: 0, filter: 'blur(4px)' }}
                            animate={{ opacity: 1, filter: 'blur(0px)' }}
                            exit={{ opacity: 0, filter: 'blur(4px)' }}
                            transition={{ duration: 0.16, ease: 'easeOut' }}
                        >
                            <Box
                                as="form"
                                onSubmit={handleSubmit}
                                w="100%"
                                h="40px"
                                px="14px"
                                borderRadius="999px"
                                bg="var(--waba-card)"
                                border="1px solid"
                                borderColor="#6338A9"
                                boxShadow="0 0 0 3px var(--waba-purple-soft)"
                                display="flex"
                                alignItems="center"
                                gap="8px"
                            >
                                <LuSearch size={15} color="var(--waba-purple-text)" style={{ flexShrink: 0 }} />
                                <Input
                                    ref={inputRef}
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="사진, 질문, 케어 저니 검색"
                                    fontSize="13px"
                                    border="none"
                                    outline="none"
                                    bg="transparent"
                                    p={0}
                                    h="100%"
                                    flex="1"
                                    minW={0}
                                    color="var(--waba-ink)"
                                    _placeholder={{ color: 'var(--waba-ink-3)' }}
                                    _focus={{ outline: 'none', boxShadow: 'none' }}
                                />
                                <HStack gap="5px" flexShrink={0}>
                                    {query.length > 0 && (
                                        <>
                                            <IconButton
                                                type="button"
                                                aria-label="검색어 지우기"
                                                size="2xs"
                                                variant="ghost"
                                                rounded="full"
                                                color="var(--waba-ink-3)"
                                                _hover={{ color: 'var(--waba-ink)', bg: 'var(--waba-surface)' }}
                                                onClick={() => {
                                                    setQuery('');
                                                    inputRef.current?.focus();
                                                }}
                                            >
                                                <LuX size={13} />
                                            </IconButton>
                                            <Box
                                                as="button"
                                                fontSize="10.5px"
                                                fontWeight="700"
                                                h="20px"
                                                px="6px"
                                                display="inline-flex"
                                                alignItems="center"
                                                justifyContent="center"
                                                borderRadius="6px"
                                                bg="var(--waba-surface)"
                                                border="1px solid"
                                                borderColor="var(--waba-line)"
                                                color="var(--waba-ink-3)"
                                                cursor="pointer"
                                                _hover={{ color: 'var(--waba-ink)', borderColor: 'var(--waba-purple-border)' }}
                                            >
                                                Enter
                                            </Box>
                                        </>
                                    )}
                                    <Box
                                        as="button"
                                        onClick={(e: React.MouseEvent) => {
                                            e.preventDefault();
                                            closeWithFeedback();
                                        }}
                                        fontSize="10.5px"
                                        fontWeight="700"
                                        h="20px"
                                        px="6px"
                                        display="inline-flex"
                                        alignItems="center"
                                        justifyContent="center"
                                        borderRadius="6px"
                                        bg={escPressed ? 'var(--waba-purple-soft)' : 'var(--waba-surface)'}
                                        border="1px solid"
                                        borderColor={escPressed ? 'var(--waba-purple-border)' : 'var(--waba-line)'}
                                        color={escPressed ? 'var(--waba-purple-text)' : 'var(--waba-ink-3)'}
                                        transition="all 0.075s ease"
                                        cursor="pointer"
                                    >
                                        Esc
                                    </Box>
                                </HStack>
                            </Box>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>
        </Flex>
    );
}
