"use client";
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/lib/auth-context';
import Link from 'next/link';

export default function AccountPage() {
  const { role, user } = useAuth();
  const isGuest = role === 'guest' || !user;

  return (
    <main className="min-h-screen">
      <Navbar />
      <div className="max-w-7xl mx-auto p-4">
        <div className="mb-3">
          <nav className="text-sm breadcrumbs">
            <ul>
              <li><Link href="/home">Home</Link></li>
              <li>Account</li>
            </ul>
          </nav>
        </div>
        <div className="max-w-3xl mx-auto">
          <h1 className="text-3xl font-bold mb-4">My Account</h1>
          {isGuest ? (
            <div className="alert">
              <span>
                You are not logged in. Please{' '}
                <Link className="link" href="/login">login</Link> to view your account.
              </span>
            </div>
          ) : (
            <div className="card bg-base-100 shadow">
              <div className="card-body">
                <div className="flex items-center gap-4 mb-4">
                  <div className="avatar placeholder">
                    <div className="bg-blue-100 text-blue-700 w-16 rounded-full">
                      <span className="text-xl">{user.username?.charAt(0) || 'U'}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-lg font-semibold">{user.username}</div>
                    <div className="text-sm text-base-content/70">{user.email || '-'}</div>
                  </div>
                </div>

                <div role="tablist" className="tabs tabs-bordered">
                  <input type="radio" name="account_tabs" role="tab" className="tab" aria-label="Profile Info" defaultChecked />
                  <div role="tabpanel" className="tab-content p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <div className="text-sm opacity-70">User ID</div>
                        <div className="font-mono break-all">{user.userId}</div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-sm opacity-70">Address</div>
                        <div>{user.address || '50 Jurong Gateway Road Jem'}</div>
                      </div>
                    </div>
                  </div>
                  <input type="radio" name="account_tabs" role="tab" className="tab" aria-label="Order History" />
                  <div role="tabpanel" className="tab-content p-4">
                    <div className="alert"><span>View your <Link className="link" href="/order">recent orders</Link>.</span></div>
                  </div>
                  <input type="radio" name="account_tabs" role="tab" className="tab" aria-label="Settings" />
                  <div role="tabpanel" className="tab-content p-4">
                    <div className="space-y-2">
                      <div className="text-sm opacity-70">Manage saved addresses</div>
                      <button className="btn btn-outline btn-sm" onClick={() => (document.getElementById('edit-address-modal') as HTMLInputElement).checked = true}>Edit Address</button>
                    </div>
                  </div>
                </div>

                <input id="edit-address-modal" type="checkbox" className="modal-toggle" />
                <div className="modal">
                  <div className="modal-box">
                    <h3 className="font-bold text-lg mb-4">Edit Address</h3>
                    <input className="input input-bordered w-full" defaultValue={user.address} placeholder="Address" />
                    <div className="modal-action">
                      <label htmlFor="edit-address-modal" className="btn">Close</label>
                      <label htmlFor="edit-address-modal" className="btn btn-primary">Save</label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
