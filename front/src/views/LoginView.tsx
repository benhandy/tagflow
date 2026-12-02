import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert } from '../design-system/components/Alert';
import { Button } from '../design-system/components/Button';
import { Card } from '../design-system/components/Card';
import { Input } from '../design-system/components/Input';
import { LoadingSpinner } from '../design-system/components/LoadingSpinner';
import { Typography } from '../design-system/components/Typography';
import { useAuth } from '../contexts/AuthContext';

interface LoginLocationState {
  from?: { pathname?: string };
}

export const LoginView: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
      const state = location.state as LoginLocationState | null;
      navigate(state?.from?.pathname || '/projects', { replace: true });
    } catch {
      setError(
        'Sign-in failed. Check your email and password, then try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md space-y-5 p-8">
        <div>
          <Typography variant="h2">Sign in to Tagflow</Typography>
          <Typography variant="body2">
            Open your annotation projects.
          </Typography>
        </div>
        {error && (
          <Alert
            variant="error"
            message={error}
            onClose={() => setError(null)}
          />
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button type="submit" variant="primary" disabled={loading}>
            {loading ? <LoadingSpinner size="small" /> : 'Sign in'}
          </Button>
        </form>
      </Card>
    </main>
  );
};
