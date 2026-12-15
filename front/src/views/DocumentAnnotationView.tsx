import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DocumentAnnotator } from '../components/DocumentAnnotator';
import { Alert } from '../design-system/components/Alert';
import { LoadingSpinner } from '../design-system/components/LoadingSpinner';
import { apiClient } from '../services/api';
import { AiSuggestions } from '../components/AiSuggestions';

interface DocumentRecord {
  id: string;
  content: string;
}

interface ProjectRecord {
  schema?: { labels?: string[]; type?: string };
}

interface AnnotationRecord {
  id: string;
  content: unknown;
  source: 'manual' | 'ai';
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
  const [suggestions, setSuggestions] = useState<AnnotationRecord[]>([]);
  const [revision, setRevision] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const requestKey = `${projectId}:${documentId}`;

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.getDocument(documentId),
      apiClient.getProject(projectId),
      apiClient.getDocumentAnnotationSnapshot(documentId),
    ])
      .then(([documentResult, projectResult, snapshot]) => {
        if (!active) return;
        setError(null);
        setDocument(documentResult);
        setProject(projectResult);
        setRevision(snapshot.revision);
        const rows = snapshot.annotations as AnnotationRecord[];
        setAnnotations(
          rows.flatMap((row) =>
            row.source === 'manual' && Array.isArray(row.content)
              ? (row.content as SpanAnnotation[])
              : [],
          ),
        );
        setSuggestions(rows.filter((row) => row.source === 'ai'));
      })
      .catch(() => {
        if (active) {
          setError({
            key: requestKey,
            message:
              'Could not load this document. Please return to the project and try again.',
          });
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [documentId, projectId, requestKey]);

  const saveAnnotations = async (updatedAnnotations: SpanAnnotation[]) => {
    if (!revision) throw new Error('Annotation revision unavailable');
    await apiClient.saveDocumentAnnotations(
      documentId,
      updatedAnnotations,
      revision,
    );
    setAnnotations(updatedAnnotations);
    navigate(`/projects/${projectId}`, { state: { annotationsSaved: true } });
  };

  if (loadedKey !== requestKey) return <LoadingSpinner />;
  const visibleError = error?.key === requestKey ? error.message : null;
  if (visibleError || !document || !project) {
    return (
      <section className="mx-auto max-w-5xl space-y-4 p-6">
        {visibleError && <Alert variant="error" message={visibleError} />}
        <Link
          to={`/projects/${projectId}`}
          className="text-link hover:text-link-hover"
        >
          ← Back to project
        </Link>
      </section>
    );
  }

  const schema = project.schema || {};
  return (
    <section className="mx-auto max-w-5xl space-y-4 p-6">
      <Link
        to={`/projects/${projectId}`}
        className="text-link hover:text-link-hover"
      >
        ← Back to project
      </Link>
      <DocumentAnnotator
        document={{ ...document, annotations }}
        projectSchema={{
          labels: schema.labels || [],
          type: schema.type || 'text_classification',
        }}
        onSave={saveAnnotations}
      />
      {suggestions.length > 0 && <AiSuggestions suggestions={suggestions} />}
    </section>
  );
};
