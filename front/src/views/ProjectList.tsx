import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../design-system/components/Alert';
import { Button } from '../design-system/components/Button';
import { Card } from '../design-system/components/Card';
import { LoadingSpinner } from '../design-system/components/LoadingSpinner';
import { Typography } from '../design-system/components/Typography';
import { apiClient } from '../services/api';

interface Project {
  id: string;
  name: string;
  description?: string;
  schema?: { labels?: string[]; type?: string };
}

export const ProjectList: React.FC = () => {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .getProjects()
      .then((result) => {
        if (active) setProjects(result);
      })
      .catch(() => {
        if (active) setError('Could not load projects. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSpinner />;

  return (
    <section className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <Typography variant="h2">Projects</Typography>
        <Button onClick={() => navigate('/projects/new')}>New project</Button>
      </div>
      {error && (
        <Alert variant="error" message={error} onClose={() => setError(null)} />
      )}
      {!error && projects.length === 0 && (
        <Card className="p-6">
          <Typography variant="body1">No projects found yet.</Typography>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {projects.map((project) => (
          <Link
            key={project.id}
            to={`/projects/${project.id}`}
            className="block"
          >
            <Card className="h-full p-5 transition hover:border-primary-main">
              <Typography variant="h3">{project.name}</Typography>
              {project.description && (
                <Typography variant="body2">{project.description}</Typography>
              )}
              <Typography variant="caption">
                {project.schema?.type || 'Annotation project'}
              </Typography>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
};
