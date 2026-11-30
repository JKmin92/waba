import { Suspense } from 'react';
import SearchClient from './SearchClient';
import { Spinner, Center } from '@chakra-ui/react';

export default function SearchPage() {
    return (
        <Suspense
            fallback={
                <Center minH="60vh" bg="var(--waba-bg)">
                    <Spinner size="xl" color="#6338A9" />
                </Center>
            }
        >
            <SearchClient />
        </Suspense>
    );
}
