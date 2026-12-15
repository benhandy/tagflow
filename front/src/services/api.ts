import axios, { AxiosInstance } from 'axios';
import type { ProjectAnnotations } from '../types/annotation';

export class AnnotationSaveConflict extends Error {}

export class ApiClient {
  private api: AxiosInstance;

  constructor() {
    const configuredBaseUrl =
      import.meta.env.VITE_API_URL ||
      import.meta.env.REACT_APP_API_URL ||
      'http://localhost:8000';
    const apiOrigin = configuredBaseUrl
      .replace(/\/api\/v1\/?$/, '')
      .replace(/\/$/, '');

    this.api = axios.create({
      baseURL: apiOrigin,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add token to requests if it exists
    this.api.interceptors.request.use((config) => {
      const token = localStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    // Handle errors globally
    this.api.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          localStorage.removeItem('token');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      },
    );
  }

  // Auth endpoints
  async login(email: string, password: string) {
    const form = new URLSearchParams({ username: email, password });
    const response = await this.api.post('/api/v1/auth/token', form, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    const { access_token } = response.data;
    localStorage.setItem('token', access_token);
    return response.data;
  }

  async signup(userData: {
    email: string;
    password: string;
    name: string;
    role?: string;
  }) {
    const response = await this.api.post('/api/v1/auth/signup', userData);
    const { access_token } = response.data;
    localStorage.setItem('token', access_token);
    return response.data;
  }

  // Project endpoints
  async getProjects() {
    return this.api.get('/api/projects').then((res) => res.data);
  }

  async getProject(projectId: string) {
    return this.api.get(`/api/projects/${projectId}`).then((res) => res.data);
  }

  async getProjectAnnotations(projectId: string) {
    return this.api
      .get<ProjectAnnotations>(`/api/projects/${projectId}/annotations`)
      .then((res) => res.data);
  }

  async createProject(projectData: {
    name: string;
    description?: string;
    schema: any;
  }) {
    return this.api.post('/api/projects', projectData).then((res) => res.data);
  }

  // Document endpoints
  async getProjectDocuments(projectId: string) {
    return this.api
      .get(`/api/projects/${projectId}/documents`)
      .then((res) => res.data);
  }

  async getDocument(documentId: string) {
    return this.api.get(`/api/documents/${documentId}`).then((res) => res.data);
  }

  async uploadDocuments(projectId: string, files: File[]) {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file, file.name));
    return this.api
      .post(`/api/projects/${projectId}/documents/batch`, formData)
      .then((res) => res.data);
  }

  async uploadTextDocument(projectId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return this.api
      .post(`/api/projects/${projectId}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data);
  }

  // Annotation endpoints
  async getDocumentAnnotationSnapshot(documentId: string) {
    const response = await this.api.get(
      `/api/documents/${documentId}/annotations`,
    );
    const revision = response.headers['x-annotation-revision'];
    return {
      annotations: response.data,
      revision: typeof revision === 'string' && revision ? revision : null,
    };
  }

  async getDocumentAnnotations(documentId: string) {
    return (await this.getDocumentAnnotationSnapshot(documentId)).annotations;
  }

  async saveDocumentAnnotations(
    documentId: string,
    annotations: unknown[],
    revision?: string,
  ) {
    try {
      const response = await this.api.put(
        `/api/documents/${documentId}/annotations`,
        annotations,
        { headers: { 'X-Annotation-Revision': revision } },
      );
      return response.data;
    } catch (error) {
      if (
        axios.isAxiosError(error) &&
        error.response?.status === 409 &&
        error.response.data?.error?.code === 'annotation_revision_conflict'
      ) {
        throw new AnnotationSaveConflict();
      }
      throw error;
    }
  }

  async batchAnnotate(projectId: string, documentIds: string[], model: string) {
    return this.api
      .post(`/api/annotations/batch/${projectId}`, documentIds, {
        params: { model },
      })
      .then((res) => res.data);
  }
}

// Create a singleton instance
export const apiClient = new ApiClient();
