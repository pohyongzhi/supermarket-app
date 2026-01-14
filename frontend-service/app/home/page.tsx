"use client";
import { Navbar } from '@/components/Navbar';
import { ProductCard } from '@/components/ProductCard';
import { useQuery } from '@tanstack/react-query';
import { SearchBar } from '@/components/SearchBar';
import React from 'react';
import { getInventory } from '@/lib/api/inventory';

export default function UserHomePage() {
    return (
        <main className="min-h-screen">
            <Navbar />
            <div className="max-w-7xl mx-auto p-4">
                <HomeContent />
            </div>
        </main>
    );
}


function HomeContent() {
    const { data, isLoading, isError, error } = useQuery({ queryKey: ['inventory'], queryFn: getInventory });
    const [q, setQ] = React.useState('');
    const [category, setCategory] = React.useState<string>('all');
    if (isLoading) return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="skeleton h-12" />
                <div className="skeleton h-12" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="card bg-base-100 shadow">
                        <div className="skeleton h-40 w-full" />
                        <div className="card-body">
                            <div className="skeleton h-4 w-1/2" />
                            <div className="skeleton h-4 w-1/3" />
                            <div className="skeleton h-8 w-full" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
	if (isError) return <div className="alert alert-error"><span>{(error as Error).message}</span></div>;
    const items = data ?? [];
    const categories = Array.from(new Set(items.map((p) => (p.itemName.split(' ')[0] || 'Other'))));
    const filteredByText = items.filter((p) => p.itemName.toLowerCase().includes(q.toLowerCase()));
    const filtered = filteredByText.filter((p) => category === 'all' || p.itemName.startsWith(category + ' '));
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2"><SearchBar value={q} onChange={setQ} /></div>
                <div className="flex gap-2 overflow-x-auto">
                    <button className={`btn btn-sm ${category==='all' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setCategory('all')}>All</button>
                    {categories.map((c) => (
                        <button key={c} className={`btn btn-sm ${category===c ? 'btn-primary' : 'btn-outline'}`} onClick={() => setCategory(c)}>{c}</button>
                    ))}
                </div>
            </div>
            {/* Title moved to Navbar as 'supermarket' */}
            {filtered.length === 0 ? (
                <div className="alert"><span>No products found.</span></div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {filtered.map((item) => (
                        <ProductCard key={item.itemId} item={item} />
                    ))}
                </div>
            )}
        </div>
    );
}


