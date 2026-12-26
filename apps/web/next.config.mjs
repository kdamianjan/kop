/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export', // static files, served by the API process (apps/api)
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
