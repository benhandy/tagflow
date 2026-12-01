import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DocumentAnnotator } from '../components/DocumentAnnotator';
import { Alert } from '../design-system/components/Alert';
import { LoadingSpinner } from '../design-system/components/LoadingSpinner';
import { apiClient } from '../services/api';

interface DocumentRecord {
  id: string;
  content: string;
}

interface ProjectRecord {
  schema?: { labels?: string[]; type?: string };
}

interface AnnotationRecord {
  content: unknown;
}

interface SpanAnnotation {
  text: string;
  label: string;
  confidence: number;
  start: number;
  end: number;
}

export const DocumentAnnotationView: React.FC = () => {
  const { projectId = '', documentId = '' } = useParams<{
    projectId: string;
    documentId: string;
  }>();
  const navigate = useNavigate();
  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [annotations, setAnnotations] = useState<SpanAnnotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      apiClient.getDocument(documentId),
      apiClient.getProject(projectId),
      apiClient.getDocumentAnnotations(documentId),
    ])
      .then(([documentResult, projectResult, annotationResults]) => {
        if (!active) return;
        setDocument(documentResult);
        setProject(projectResult);
        const rows = annotationResults as AnnotationRecord[];
        setAnnotations(rows.flatMap((row) =>
          Array.isArray(row.content) ? row.content as SpanAnnotation[] : []
        ));
      })
      .catch(() => {
        if (active) setError('Could not load this document. Please return to the project and try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [documentId, projectId]);

  const saveAnnotations = async (updatedAnnotations: SpanAnnotation[]) => {
    await apiClient.saveDocumentAnnotations(documentId, updatedAnnotations);
    setAnnotations(updatedAnnotations);
    navigate(`/projects/${projectId}`);
  };

  if (loading) return <LoadingSpinner />;
  if (error || !document || !project) {
    return (
      <section className="mx-auto max-w-5xl space-y-4 p-6">
        {error && <Alert variant="error" message={error} />}
        <Link to={`/projects/${projectId}`} className="text-primary-main">← Back to project</Link>
      </section>
    );
  }

  const schema = project.schema || {};
  return (
    <section className="mx-auto max-w-5xl space-y-4 p-6">
      <Link to={`/projects/${projectId}`} className="text-primary-main">← Back to project</Link>
      <DocumentAnnotator
        document={{ ...document, annotations }}
        projectSchema={{ labels: schema.labels || [], type: schema.type || 'text_classification' }}
        onSave={saveAnnotations}
      />
    </section>
  );
};
