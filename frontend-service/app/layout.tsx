import type { Metadata } from 'next';
import './globals.css';
import { ReactQueryProvider } from '@/lib/react-query-provider';
import { CartProvider } from '@/lib/cart-context';
import { AuthProvider } from '@/lib/auth-context';
import { Footer } from '@/components/Footer';
import { TopNotice } from '@/components/TopNotice';

export const metadata: Metadata = {
	title: 'Supermarket',
	description: 'Shopping application with user and admin flows'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en" data-theme="supermarket">
			<body>
				<ReactQueryProvider>
					<AuthProvider>
						<CartProvider>
							<div className="min-h-screen">
								<TopNotice />
								{children}
							</div>
							<Footer />
						</CartProvider>
					</AuthProvider>
				</ReactQueryProvider>
			</body>
		</html>
	);
}


