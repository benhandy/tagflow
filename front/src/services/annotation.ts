import { apiClient } from './api';

export interface AnnotationRequest {
  documentIds: string[];
  model?: 'gpt-3.5-turbo' | 'gpt-4';
}

export const annotationService = {
  async batchAnnotate(projectId: string, request: AnnotationRequest) {
    return apiClient.batchAnnotate(
      projectId,
      request.documentIds,
      request.model || 'gpt-3.5-turbo',
    );
  },

  async getAnnotations(documentId: string) {
    return apiClient.getDocumentAnnotations(documentId);
  },
};
