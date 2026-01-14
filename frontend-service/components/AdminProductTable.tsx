'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getInventory, adminCreateItem, adminUpdateItem, adminDeleteItem } from '@/lib/api/inventory';
import type { InventoryItem } from '@/lib/types';
import React, { useState } from 'react';
import Image from 'next/image';
import { publicImageUrl } from '@/lib/img';
import { notify } from '@/lib/notice';
function DeleteButton({ onConfirm, label = 'Delete' }: { onConfirm: () => void; label?: string }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button className="btn btn-ghost btn-sm join-item" onClick={() => setOpen(true)}>Delete</button>
            <input type="checkbox" className="modal-toggle" checked={open} onChange={() => setOpen(!open)} />
            <div className="modal">
                <div className="modal-box">
                    <h3 className="font-bold text-lg">Confirm Delete</h3>
                    <p className="py-2">Are you sure you want to delete this product?</p>
                    <div className="modal-action">
                        <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
                        <button className="btn btn-error" onClick={() => { onConfirm(); setOpen(false); }}>{label}</button>
                    </div>
                </div>
            </div>
        </>
    );
}

export function AdminProductTable() {
    const qc = useQueryClient();
    const { data, isLoading, isError, error } = useQuery({ queryKey: ['inventory'], queryFn: getInventory });
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const pageSize = 8;
    const [modalOpen, setModalOpen] = useState(false);
    const [form, setForm] = useState<Omit<InventoryItem, 'itemId'>>({ itemName: '', price: 0, quantity: 0, imageUrl: '' });
    const [formImageFile, setFormImageFile] = useState<File | null>(null);
    const formPreview = React.useMemo(() => (formImageFile ? URL.createObjectURL(formImageFile) : null), [formImageFile]);
    React.useEffect(() => () => { if (formPreview) URL.revokeObjectURL(formPreview); }, [formPreview]);
    const [editOpen, setEditOpen] = useState(false);
    const [editId, setEditId] = useState<string>('');
    const [editForm, setEditForm] = useState<Partial<InventoryItem>>({});
    const [editImageFile, setEditImageFile] = useState<File | null>(null);
    const editPreview = React.useMemo(() => (editImageFile ? URL.createObjectURL(editImageFile) : null), [editImageFile]);
    React.useEffect(() => () => { if (editPreview) URL.revokeObjectURL(editPreview); }, [editPreview]);
    const [qtyDraft, setQtyDraft] = useState<Record<string, string>>({});

    const createMutation = useMutation({
        mutationFn: () => adminCreateItem({ itemName: form.itemName.trim(), price: Number(form.price), quantity: Number(form.quantity), imageFile: formImageFile ?? undefined }),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); setModalOpen(false); setFormImageFile(null); notify('Product created', 'success'); },
        onError: (e: any) => { notify((e?.message as string) || 'Failed to create item', 'error'); }
    });

    const updateQtyMutation = useMutation({
        mutationFn: ({ id, qty }: { id: string; qty: number }) => adminUpdateItem(id, { quantity: qty }),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); notify('Quantity updated', 'success'); },
        onError: (e: any) => notify((e?.message as string) || 'Failed to update quantity', 'error')
    });

    function getDraft(id: string, current: number) {
        const v = qtyDraft[id];
        return v === undefined ? String(current) : v;
    }
    function setDraft(id: string, val: string) {
        setQtyDraft((m) => ({ ...m, [id]: val }));
    }

    const deleteMutation = useMutation({
        mutationFn: (id: string) => adminDeleteItem(id),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); notify('Product deleted', 'success'); },
        onError: (e: any) => notify((e?.message as string) || 'Failed to delete product', 'error')
    });

    const editMutation = useMutation({
        mutationFn: async () => {
            if (!editId) throw new Error('No item selected');
            const payload: any = {};
            if (editForm.itemName != null) payload.itemName = String(editForm.itemName).trim();
            if (editForm.price != null) payload.price = Math.max(0, Number(editForm.price));
            if (editForm.quantity != null) payload.quantity = Math.max(0, Math.floor(Number(editForm.quantity)));
            if ((editForm as any).reserve != null) payload.reserve = Math.max(0, Math.floor(Number((editForm as any).reserve)));
            if (editImageFile) (payload as any).imageFile = editImageFile;
            return adminUpdateItem(editId, payload);
        },
        onSuccess: () => { setEditOpen(false); qc.invalidateQueries({ queryKey: ['inventory'] }); notify('Product updated', 'success'); },
        onError: (e: any) => notify((e?.message as string) || 'Failed to update item', 'error')
    });

    if (isLoading) return (
        <div className="space-y-3">
            <div className="skeleton h-10 w-80" />
            <div className="skeleton h-40 w-full" />
        </div>
    );
    if (isError) return <div className="alert alert-error"><span>{(error as Error).message}</span></div>;

    return (
        <div className="w-full">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-2 mb-4">
                <div className="w-full sm:w-80">
                    <label className="input input-bordered flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4 opacity-70"><path fillRule="evenodd" d="M9.965 11.026a5 5 0 1 1 1.06-1.06l3.255 3.255a.75.75 0 1 1-1.06 1.06l-3.255-3.255ZM10.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z" clipRule="evenodd" /></svg>
                        <input className="grow" placeholder="Search products" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
                    </label>
                </div>
                <button className="btn btn-primary" onClick={() => setModalOpen(true)}>Add Product</button>
            </div>
            <div className="overflow-x-auto">
                <table className="table">
					<thead>
						<tr>
							<th>ID</th>
							<th>Name</th>
							<th>Stock</th>
							<th>Price</th>
							<th>Image</th>
							<th>Actions</th>
						</tr>
					</thead>
					<tbody>
                    {(data ?? [])
                        .filter((p) => String(p.itemName || '').toLowerCase().includes(search.toLowerCase()))
                        .slice((page-1)*pageSize, (page-1)*pageSize + pageSize)
                        .map((p) => (
                         <tr key={p.itemId}>
								<td>{p.itemId}</td>
								<td>{p.itemName}</td>
								<td>
									<div className="join">
										<input
											type="number"
											className="input input-bordered input-sm w-20 join-item"
											value={getDraft(p.itemId, p.quantity)}
											onChange={(e) => setDraft(p.itemId, e.target.value)}
											onBlur={(e) => {
												const raw = e.target.value;
												if (raw === '') return; // allow leaving empty while typing
												const n = Number(raw);
												if (!Number.isFinite(n) || n < 0) return;
												updateQtyMutation.mutate({ id: p.itemId, qty: Math.floor(n) });
											}}
										/>
										<button
											className="btn btn-sm join-item"
											disabled={(getDraft(p.itemId, p.quantity) === '' || Number(getDraft(p.itemId, p.quantity)) === p.quantity)}
											onClick={() => {
												const n = Number(getDraft(p.itemId, p.quantity));
												if (Number.isFinite(n) && n >= 0) updateQtyMutation.mutate({ id: p.itemId, qty: Math.floor(n) });
											}}
										>
											Save
										</button>
									</div>
								</td>
                        <td>${p.price.toFixed(2)}</td>
								<td>
									{p.imageUrl ? (
										<div className="avatar">
											<div className="w-14 rounded">
												<Image src={publicImageUrl(p.imageUrl)} alt={p.itemName} width={56} height={56} unoptimized onError={(e) => { (e.currentTarget as any).src = '/next.svg'; }} />
											</div>
										</div>
									) : (
										<span className="opacity-60">No image</span>
									)}
								</td>
                            <td>
                                <div className="join">
                                    <button className="btn btn-ghost btn-sm join-item" onClick={() => { setEditId(String(p.itemId)); setEditForm({ itemName: p.itemName, price: p.price, quantity: p.quantity, imageUrl: p.imageUrl }); setEditOpen(true); }}>Edit</button>
                                    <DeleteButton onConfirm={() => deleteMutation.mutate(p.itemId)} label={`Delete ${p.itemName}`} />
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
                </table>
            </div>
            {/* Pagination */}
            <div className="join mt-4 justify-end w-full">
                {Array.from({ length: Math.max(1, Math.ceil(((data ?? []).filter((p) => String(p.itemName || '').toLowerCase().includes(search.toLowerCase()))).length / pageSize)) }).map((_, i) => (
                    <button key={i} className={`join-item btn btn-sm ${page === i+1 ? 'btn-active' : ''}`} onClick={() => setPage(i+1)}>{i+1}</button>
                ))}
            </div>

			<input type="checkbox" className="modal-toggle" checked={modalOpen} onChange={() => setModalOpen(!modalOpen)} />
            <div className="modal">
                <div className="modal-box">
					<h3 className="font-bold text-lg mb-4">Add Product</h3>
					<div className="space-y-3">
						<input className="input input-bordered w-full" placeholder="Name" value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} />
						<input className="input input-bordered w-full" type="number" placeholder="Price" value={Number.isFinite(form.price as any) ? form.price : ('' as any)} onChange={(e) => setForm({ ...form, price: e.target.value === '' ? ('' as any) : Number(e.target.value) })} />
						<input className="input input-bordered w-full" type="number" placeholder="Quantity" value={Number.isFinite(form.quantity as any) ? form.quantity : ('' as any)} onChange={(e) => setForm({ ...form, quantity: e.target.value === '' ? ('' as any) : Number(e.target.value) })} />
                        <input className="file-input file-input-bordered w-full" type="file" accept="image/*" onChange={(e) => setFormImageFile(e.target.files?.[0] || null)} />
                        {formPreview && (
                            <div className="mt-2 flex items-center gap-3">
                                <img src={formPreview} alt="preview" className="w-16 h-16 object-cover rounded" />
                                <button type="button" className="btn btn-sm" onClick={() => setFormImageFile(null)}>Clear</button>
                            </div>
                        )}
					</div>
                        <div className="modal-action">
                            <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
                            <button className="btn btn-primary" onClick={() => createMutation.mutate()} disabled={!form.itemName || form.quantity < 0 || form.price < 0}>Create</button>
                        </div>
				</div>
			</div>

			{/* Edit Modal */}
			<input type="checkbox" className="modal-toggle" checked={editOpen} onChange={() => setEditOpen(!editOpen)} />
			<div className="modal">
				<div className="modal-box">
					<h3 className="font-bold text-lg mb-4">Edit Product</h3>
					<div className="space-y-3">
						<input className="input input-bordered w-full" placeholder="Name" value={editForm.itemName ?? ''} onChange={(e) => setEditForm({ ...editForm, itemName: e.target.value })} />
						<input className="input input-bordered w-full" type="number" placeholder="Price" value={(editForm.price as any) ?? ''} onChange={(e) => setEditForm({ ...editForm, price: e.target.value === '' ? undefined : Number(e.target.value) })} />
						<input className="input input-bordered w-full" type="number" placeholder="Quantity" value={(editForm.quantity as any) ?? ''} onChange={(e) => setEditForm({ ...editForm, quantity: e.target.value === '' ? undefined : Number(e.target.value) })} />
                        <input className="file-input file-input-bordered w-full" type="file" accept="image/*" onChange={(e) => setEditImageFile(e.target.files?.[0] || null)} />
                        {editPreview && (
                            <div className="mt-2 flex items-center gap-3">
                                <img src={editPreview} alt="preview" className="w-16 h-16 object-cover rounded" />
                                <button type="button" className="btn btn-sm" onClick={() => setEditImageFile(null)}>Clear</button>
                            </div>
                        )}
					</div>
					<div className="modal-action">
						<button className="btn" onClick={() => setEditOpen(false)}>Cancel</button>
						<button className="btn btn-primary" onClick={() => editMutation.mutate()} disabled={!editId}>Save</button>
					</div>
				</div>
			</div>
		</div>
	);
}


