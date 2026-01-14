'use client';
import React from 'react';

type Props = {
	value: number;
	min?: number;
	max?: number;
	onChange: (val: number) => void;
};

export function QuantitySelector({ value, min = 1, max = 99, onChange }: Props) {
	return (
		<div className="join">
			<button className="btn btn-sm join-item" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>-</button>
			<input className="input input-sm input-bordered w-16 text-center join-item" type="number" value={value} min={min} max={max} onChange={(e) => onChange(Number(e.target.value))} />
			<button className="btn btn-sm join-item" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>+</button>
		</div>
	);
}


