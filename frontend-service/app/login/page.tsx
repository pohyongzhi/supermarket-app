"use client";
import { useAuth } from '@/lib/auth-context';
import React from 'react';
// Account service is no longer used; users are hardcoded.

export default function LoginPage() {
  const { loginAs } = useAuth();
  const [userId, setUserId] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleLogin(role: 'user' | 'admin') {
    setError(null);
    setLoading(true);
    try {
      if (role === 'admin') {
        loginAs('admin', null);
        return;
      }
      const uid = (userId || '').trim();
      if (!uid) {
        setError('Please enter a valid user id');
        return;
      }
      if (uid !== '1' && uid !== '2') {
        setError('Unknown user id. Use 1 or 2.');
        return;
      }
      const profile = uid === '1'
        ? { userId: '1', username: 'Donki Lee', address: '', email: 'malcolm.limhw@gmail.com' }
        : { userId: '2', username: 'Donki Lim',   address: '', email: 'limmalcolm744@gmail.com' };
      loginAs('user', profile);
    } catch (e) {
      setError((e as Error).message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-base-200 to-base-100">
      <div className="max-w-7xl mx-auto p-6 flex items-center justify-center min-h-screen">
        <div className="max-w-2xl mx-auto text-center mb-8">
          <div className="flex justify-center mb-4">
            <span className="text-red-500 font-extrabold text-8xl md:text-9xl leading-none">DDD</span>
          </div>
          <h1 className="text-4xl font-bold">
            <span className="text-blue-600">Duper</span>Market
          </h1>
          <p className="opacity-70 mt-1">Welcome!</p>
        </div>
        <div className="max-w-md mx-auto card bg-base-100 shadow-lg">
          <div className="card-body space-y-4">
            <h2 className="text-xl font-semibold">Login</h2>
            <input
              className="input input-bordered w-full"
              placeholder="user id"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            />
            <label className="label cursor-pointer justify-start gap-2">
              <input type="checkbox" className="checkbox checkbox-sm" />
              <span className="label-text">Remember me</span>
            </label>
            {error && (
              <div className="alert alert-error">
                <span>{error}</span>
              </div>
            )}
            <button className="btn btn-primary" disabled={loading} onClick={() => handleLogin('user')}>
              {loading ? 'Loading…' : 'Continue as User'}
            </button>
            <button className="btn btn-outline" disabled={loading} onClick={() => handleLogin('admin')}>
              {loading ? 'Loading…' : 'Continue as Admin'}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
