/** @type {import('next').NextConfig} */
const nextConfig = {
	images: {
		remotePatterns: [
			// Allow common demo hosts; for anything else, set NEXT_IMAGE_UNOPTIMIZED=true
			{ protocol: 'https', hostname: 'via.placeholder.com' },
			{ protocol: 'https', hostname: 'example.com' },
			{ protocol: 'http', hostname: '**' },
			{ protocol: 'https', hostname: '**' }
		],
		unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === 'true'
	},
	distDir: 'build', // avoid OneDrive symlink issues with .next on Windows
	output: 'standalone',
	// Avoid eval-based source maps in dev to satisfy strict CSPs
	webpack(config, { dev }) {
		if (dev) {
			config.devtool = 'source-map';
		}
		return config;
	},
	async rewrites() {
		// Resolve targets at runtime to honor in-cluster env values
		const inv = process.env.INVENTORY_TARGET || 'http://inventory-service:8000';
		const cart = process.env.CART_TARGET || 'http://cart-service:8000';
		const acct = process.env.ACCOUNT_TARGET || 'http://account-service:8004';
		const orch = process.env.ORCHESTRATOR_TARGET || 'http://orchestrator-service:8003';
		const order = process.env.ORDER_TARGET || 'http://order-service:8001';
		const notif = process.env.NOTIFICATION_TARGET || 'http://notification-service:8000';
		const s3 = process.env.MINIO_TARGET || 'http://minio-api:9000';
		return [
			{ source: '/api/inventory/:path*', destination: `${inv}/:path*` },
			{ source: '/api/cart/:path*', destination: `${cart}/:path*` },
			{ source: '/api/account/:path*', destination: `${acct}/:path*` },
			{ source: '/api/orchestrator/:path*', destination: `${orch}/:path*` },
			{ source: '/api/order/:path*', destination: `${order}/:path*` },
			{ source: '/api/notification/:path*', destination: `${notif}/:path*` },
			// Proxy MinIO so the browser can fetch signed URLs via the dev server
			{ source: '/s3/:path*', destination: `${s3}/:path*` }
		];
	}
};

module.exports = nextConfig;

