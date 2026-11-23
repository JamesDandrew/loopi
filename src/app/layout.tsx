import type { Metadata, Viewport } from 'next';
import { PwaRegister } from '@/components/pwa-register';
import {BRAND_NAME,BRAND_TAGLINE} from '@/lib/brand';
import './globals.css';
import './accessibility.css';
import './learning.css';
import './knowledge-detail.css';
import './accounts.css';
import './redesign.css';
export const metadata:Metadata={applicationName:BRAND_NAME,title:`${BRAND_NAME} · ${BRAND_TAGLINE}`,description:'Learn. Practice. Grow. Góc luyện đề của bạn. Học theo từng câu, thi thử, hiểu lời giải và ôn lại đúng lúc. Kiến thức cần nhớ, luyện theo chương và luyện đề Kinh tế vi mô, Nguyên lý kế toán.',manifest:'/manifest.webmanifest?v=20261027-loopi',icons:{icon:'/icon.svg?v=20261027-loopi',apple:'/icon-180.png?v=20261027-loopi'},appleWebApp:{capable:true,statusBarStyle:'default',title:'Loopi'}};
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',themeColor:'#111214'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="vi"><body>{children}<PwaRegister/></body></html>}
