'use client';
import React from 'react';

export function Footer() {
  return (
    <footer className="mt-10 border-t bg-base-100">
      <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
        <div>
          <div className="text-lg font-semibold mb-2">
            <span className="text-blue-600">Duper</span>Market
          </div>
          <p className="text-base-content/70">Comparison breeds contempt.</p>
        </div>
        <div>
          <div className="font-semibold mb-2">Links</div>
          <ul className="space-y-1">
            <li><a className="link" href="/home">Home</a></li>
            <li><a className="link" href="/cart">Cart</a></li>
            <li><a className="link" href="/order">My Orders</a></li>
          </ul>
        </div>
        <div>
          <div className="font-semibold mb-2">Address</div>
          <p className="text-base-content/70">67 Jellybu Road Bukit Panjang Plaza #67-67 Singapore 676767</p>
        </div>
      </div>
      <div className="text-center text-xs text-base-content/60 pb-6">© {new Date().getFullYear()} DDD</div>
    </footer>
  );
}

