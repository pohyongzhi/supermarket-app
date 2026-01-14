'use client';
import React from 'react';

export function SearchBar({ value, onChange, placeholder = 'Search for products' }: { value: string; onChange: (v: string) => void; placeholder?: string; }) {
	return (
		<div className="w-full">
			<label className="input input-bordered flex items-center gap-2 rounded-xl bg-base-100/60">
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4 opacity-70"><path fillRule="evenodd" d="M9.965 11.026a5 5 0 1 1 1.06-1.06l3.255 3.255a.75.75 0 1 1-1.06 1.06l-3.255-3.255ZM10.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z" clipRule="evenodd" /></svg>
				<input type="text" className="grow" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
			</label>
		</div>
	);
}


