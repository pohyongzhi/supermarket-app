'use client';
import React from 'react';
import Link from 'next/link';
import { useCart } from '@/lib/cart-context';
import { useAuth } from '@/lib/auth-context';
import { usePathname } from 'next/navigation';
import { FORCE_MOCKS, INVENTORY_BASE } from '@/lib/config';

export function Navbar() {
    const { cart } = useCart();
    const count = cart.reduce((s, i) => s + i.quantity, 0);
    const { role, user, logout } = useAuth();
    const pathname = usePathname();
    const onLoginPage = pathname === '/login';
    const isGuest = role === 'guest';
    const isAdmin = role === 'admin';
    const onAdminPage = pathname?.startsWith('/admin');
    const [hydrated, setHydrated] = React.useState(false);
    React.useEffect(() => setHydrated(true), []);
    const linkClass = (href: string) => `btn btn-ghost ${pathname?.startsWith(href) ? 'btn-active' : ''}`;
    return (
        <div className="navbar bg-base-100 border-b sticky top-0 z-40 backdrop-blur supports-[backdrop-filter]:bg-base-100/80">
            <div className="navbar-start">
                {!isAdmin && (
                    <div className="dropdown">
                        <div tabIndex={0} role="button" className="btn btn-ghost lg:hidden">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>
                        </div>
                        <ul tabIndex={0} className="menu menu-sm dropdown-content mt-3 z-[1] p-2 shadow bg-base-100 rounded-box w-52">
                            <li><Link href="/home">Home</Link></li>
                            {!isGuest && <li><Link href="/order">My Orders</Link></li>}
                            {isAdmin && <li><Link href="/admin">Admin</Link></li>}
                        </ul>
                    </div>
                )}
                {isAdmin ? (
                    <span className="text-xl font-semibold tracking-wide select-none">
                        <span className="text-blue-600">Duper</span>Market
                    </span>
                ) : (
                    <Link href="/home" className="link link-hover text-xl font-semibold tracking-wide">
                        <span className="text-blue-600">Duper</span>Market
                    </Link>
                )}
            </div>
            {!isAdmin && (
                <div className="navbar-center hidden lg:flex">
                    <ul className="menu menu-horizontal px-1">
                        <li><Link className={linkClass('/home')} href="/home">Home</Link></li>
                        {!isGuest && <li><Link className={linkClass('/order')} href="/order">My Orders</Link></li>}
                        {isAdmin && <li><Link className={linkClass('/admin')} href="/admin">Admin</Link></li>}
                    </ul>
                </div>
            )}
            <div className="navbar-end gap-2 items-center">
                {isAdmin ? (
                    !hydrated ? null : (!onLoginPage && <button className="btn btn-outline" onClick={logout}>Logout</button>)
                ) : (
                    <>
                        <div className="badge badge-sm mx-1" title={`Inventory via ${INVENTORY_BASE || '/api/inventory'}`}>
                            {FORCE_MOCKS ? 'Mock' : 'Live'}
                        </div>
                        {!hydrated ? null : !onLoginPage && role === 'user' && user && (
                            <Link href="/account" className="btn btn-ghost">Profile</Link>
                        )}
                        {!hydrated ? null : !onLoginPage && role === 'user' && (
                            <Link href="/cart" className="btn btn-ghost relative">
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm9 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-12.75-9h15.337c.967 0 1.636.93 1.37 1.865l-1.271 4.445a1.5 1.5 0 0 1-1.438 1.09H8.25m0 0L6.106 5.272M8.25 11.25H18m-9.75 0-2.36-6.978"/></svg>
                                {count > 0 && <span className="badge badge-primary badge-sm absolute -top-1 -right-1">{count}</span>}
                            </Link>
                        )}
                        {!hydrated ? null : (!onLoginPage && isGuest && <Link href="/login" className="btn btn-primary">Login</Link>)}
                        {!hydrated ? null : (!onLoginPage && !isGuest && <button className="btn btn-outline" onClick={logout}>Logout</button>)}
                    </>
                )}
            </div>
        </div>
    );
}


