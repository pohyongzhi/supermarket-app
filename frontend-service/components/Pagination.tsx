'use client';
export function Pagination({ page, totalPages, onPageChange }: { page: number; totalPages: number; onPageChange: (p: number) => void }) {
	return (
		<div className="join mx-auto">
			<button className="btn btn-sm join-item" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>{'<'}</button>
			{Array.from({ length: totalPages }).map((_, i) => (
				<button key={i} className={`btn btn-sm join-item ${page === i + 1 ? 'btn-active' : ''}`} onClick={() => onPageChange(i + 1)}>
					{i + 1}
				</button>
			))}
			<button className="btn btn-sm join-item" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>{'>'}</button>
		</div>
	);
}


