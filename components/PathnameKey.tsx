'use client';

import Loading from '@/app/loading';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

// A navigation that has not arrived by now has failed: give the page back
const NAVIGATION_TIMEOUT_MS = 10_000;

export default function NavigationLoader({ children }: { children: React.ReactNode }) {
	const pathname = usePathname();
	const [isNavigating, setIsNavigating] = useState(false);
	const prevPathname = useRef(pathname);

	useEffect(() => {
		if (pathname !== prevPathname.current) {
			prevPathname.current = pathname;
			setIsNavigating(false);
		}
	}, [pathname]);

	useEffect(() => {
		if (!isNavigating) return;
		const timeout = setTimeout(() => setIsNavigating(false), NAVIGATION_TIMEOUT_MS);
		return () => clearTimeout(timeout);
	}, [isNavigating]);

	useEffect(() => {
		const handleClick = (e: MouseEvent) => {
			// These open a new tab or window, or download: this page stays where it is
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

			const anchor = (e.target as Element).closest('a[href]') as HTMLAnchorElement | null;
			if (!anchor || anchor.target || anchor.download) return;

			try {
				const url = new URL(anchor.href, window.location.href);
				if (url.origin !== window.location.origin) return;
				if (url.pathname === window.location.pathname) return;
				setIsNavigating(true);
			} catch {
				// ignore invalid URLs
			}
		};

		document.addEventListener('click', handleClick, true);
		return () => document.removeEventListener('click', handleClick, true);
	}, []);

	return (
		<>
			{isNavigating && (
				<div className="fixed inset-0 z-50 bg-black">
					<Loading />
				</div>
			)}
			{children}
		</>
	);
}
