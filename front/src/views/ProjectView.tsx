import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BatchAnnotationPanel } from '../components/BatchAnnotationPanel';
import { DocumentUploadForm } from '../components/DocumentUploadForm';
import { SelectableDocument } from '../components/SelectableDocument';
import { Alert } from '../design-system/components/Alert';
import { Card } from '../design-system/components/Card';
import { LoadingSpinner } from '../design-system/components/LoadingSpinner';
import { Typography } from '../design-system/components/Typography';
import { BatchAnnotationProvider } from '../contexts/BatchAnnotationContext';
import { apiClient } from '../services/api';

interface Project {
  id: string;
  name: string;
  description?: string;
  schema?: { labels?: string[]; type?: string };
}

interface Document {
  id: string;
  filename?: string | null;
  content: string;
  status: string;
}

interface ProjectLocationState {
  annotationsSaved?: boolean;
}

export const ProjectView: React.FC = () => {
  const { projectId = '' } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const showSaveConfirmation =
    (location.state as ProjectLocationState | null)?.annotationsSaved === true;
  const [project, setProject] = useState<Project | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loadedProjectId, setLoadedProjectId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProject = useCallback(async () => {
    const [projectResult, documentResults] = await Promise.all([
      apiClient.getProject(projectId),
      apiClient.getProjectDocuments(projectId),
    ]);
    setProject(projectResult);
    setDocuments(
      documentResults.map((document: any) => ({
        id: String(document.id),
        filename: document.filename ?? null,
        content: document.content || '',
        status: document.metadata?.status || document.status || 'pending',
      })),
    );
  }, [projectId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.getProject(projectId),
      apiClient.getProjectDocuments(projectId),
    ])
      .then(([projectResult, documentResults]) => {
        if (!active) return;
        setError(null);
        setProject(projectResult);
        setDocuments(
          documentResults.map((document: any) => ({
            id: String(document.id),
            filename: document.filename ?? null,
            content: document.content || '',
            status: document.metadata?.status || document.status || 'pending',
          })),
        );
      })
      .catch(() => {
        if (active) setError('Could not load this project. Please try again.');
      })
      .finally(() => {
        if (active) setLoadedProjectId(projectId);
      });

    return () => {
      active = false;
    };
  }, [projectId]);

  const refreshProject = async () => {
    try {
      setError(null);
      await loadProject();
    } catch {
      setError('Could not refresh this project. Please try again.');
    }
  };

  if (loadedProjectId !== projectId) return <LoadingSpinner />;

  return (
    <BatchAnnotationProvider>
      <section className="mx-auto max-w-5xl space-y-6 p-6">
        <Link to="/projects" className="text-link hover:text-link-hover">
          ← All projects
        </Link>
        {error && (
          <Alert
            variant="error"
            message={error}
            onClose={() => setError(null)}
          />
        )}
        {showSaveConfirmation && (
          <Alert
            variant="success"
            message="Annotations saved."
            onClose={() =>
              navigate(location.pathname, { replace: true, state: null })
            }
          />
        )}
        {project && (
          <>
            <div>
              <Typography variant="h2">{project.name}</Typography>
              {project.description && (
                <Typography variant="body2">{project.description}</Typography>
              )}
              <Typography variant="caption">
                {project.schema?.type || 'Annotation project'}
              </Typography>
              <Link
                to={`/projects/${projectId}/annotations`}
                className="text-link hover:text-link-hover"
              >
                View project annotations
              </Link>
            </div>

            {documents.length > 0 && (
              <BatchAnnotationPanel
                projectId={projectId}
                onComplete={refreshProject}
              />
            )}

            <DocumentUploadForm projectId={projectId} />

            {documents.length === 0 ? (
              <Card className="p-6">
                <Typography variant="body1">
                  This project has no documents yet.
                </Typography>
              </Card>
            ) : (
              <section className="space-y-3" aria-label="Project documents">
                <Typography variant="h3">
                  Documents ({documents.length})
                </Typography>
                {documents.map((document) => (
                  <SelectableDocument
                    key={document.id}
                    id={document.id}
                    filename={document.filename}
                    content={document.content}
                    status={document.status}
                    onClick={() =>
                      navigate(
                        `/projects/${projectId}/documents/${document.id}`,
                      )
                    }
                  />
                ))}
              </section>
            )}
          </>
        )}
      </section>
    </BatchAnnotationProvider>
  );
};
