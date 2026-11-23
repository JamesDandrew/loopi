import type { NextConfig } from 'next';
const nextConfig: NextConfig = { experimental:{useTypeScriptCli:false,workerThreads:true,webpackBuildWorker:false,cpus:2}, output: 'export', images: {unoptimized:true}, trailingSlash:true, poweredByHeader:false };
export default nextConfig;
