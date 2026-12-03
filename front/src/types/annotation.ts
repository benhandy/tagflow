export interface Annotation {
  id: string;
  content: any;
  confidence_score: number;
  created_at: string;
  document_id: string;
  verified: boolean;
}

export interface BatchAnnotationResult {
  message: string;
  annotations: Annotation[];
}

export interface ProjectAnnotation {
  id: string;
  document_id: string;
  document_name: string | null;
  excerpt: string;
  label: string;
  start: number;
  end: number;
  confidence: number;
  source: 'manual';
  saved_at: string | null;
}

export interface ProjectAnnotations {
  annotations: ProjectAnnotation[];
  skipped: number;
}
