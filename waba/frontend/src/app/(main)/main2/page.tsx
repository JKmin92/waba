import type { Metadata } from 'next';
import MasonryDiscoveryClient from './MasonryDiscoveryClient';

export const metadata: Metadata = {
    title: 'WABALOG — 메인 시안 미리보기 (Masonry Discovery)',
    description: '와바로그 메인 리디자인 시안 (Layout 2: Masonry Discovery Wall)',
};

export default function Main2PreviewPage() {
    return <MasonryDiscoveryClient />;
}
