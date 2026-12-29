/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // `next dev` would otherwise write its own rule files into the project
  agentRules: false,
  experimental: { agentUpgrade: false },
};
export default nextConfig;
