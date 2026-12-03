import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '../design-system/components/Alert';
import { Button } from '../design-system/components/Button';
import { Card } from '../design-system/components/Card';
import { Input } from '../design-system/components/Input';
import { Typography } from '../design-system/components/Typography';
import { apiClient } from '../services/api';

const DEFAULT_PROJECT_SCHEMA = {
  type: 'text_classification',
  labels: ['positive', 'negative', 'neutral'],
  multi_label: false,
};

export const ProjectCreateView: React.FC = () => {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const projectName = name.trim();
    if (!projectName) {
      setError('Enter a project name.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const project = await apiClient.createProject({
        name: projectName,
        schema: DEFAULT_PROJECT_SCHEMA,
      });
      navigate(`/projects/${project.id}`, { replace: true });
    } catch (requestError) {
      const code = (
        requestError as {
          response?: { data?: { error?: { code?: string } } };
        }
      ).response?.data?.error?.code;
      setError(
        code === 'project_name_invalid'
          ? 'Project names must be 1 to 100 characters.'
          : 'Could not create the project. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-2xl space-y-6 p-6">
      <Typography variant="h2">New project</Typography>
      {error && (
        <Alert variant="error" message={error} onClose={() => setError(null)} />
      )}
      <Card className="p-6">
        <form className="space-y-5" onSubmit={handleSubmit}>
          <Input
            id="project-name"
            name="name"
            label="Project name"
            aria-label="Project name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            required
            fullWidth
          />
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create project'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/projects')}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </section>
  );
};
