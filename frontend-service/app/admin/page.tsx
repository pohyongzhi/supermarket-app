"use client";
import { Navbar } from '@/components/Navbar';
import { AdminProductTable } from '@/components/AdminProductTable';

export default function AdminPage() {
    return (
        <main className="min-h-screen">
            <Navbar />
            <div className="max-w-7xl mx-auto p-4">
                <h1 className="text-2xl font-bold mb-4">Admin Dashboard</h1>
                <AdminProductTable />
            </div>
        </main>
    );
}


