import React from 'react';
import { Navigate, Route, Routes as RouterRoutes } from 'react-router-dom';
import { Layout } from '../components/layout/Layout';
import { DocumentAnnotationView } from '../views/DocumentAnnotationView';
import { LoginView } from '../views/LoginView';
import { ProjectCreateView } from '../views/ProjectCreateView';
import { ProjectAnnotationsView } from '../views/ProjectAnnotationsView';
import { ProjectList } from '../views/ProjectList';
import { ProjectView } from '../views/ProjectView';
import { ProtectedRoute } from './ProtectedRoute';

export const Routes: React.FC = () => (
  <RouterRoutes>
    <Route path="/login" element={<LoginView />} />
    <Route
      path="/"
      element={
        <ProtectedRoute>
          <Layout />
        </ProtectedRoute>
      }
    >
      <Route index element={<Navigate to="/projects" replace />} />
      <Route path="projects" element={<ProjectList />} />
      <Route path="projects/new" element={<ProjectCreateView />} />
      <Route path="projects/:projectId" element={<ProjectView />} />
      <Route
        path="projects/:projectId/annotations"
        element={<ProjectAnnotationsView />}
      />
      <Route
        path="projects/:projectId/documents/:documentId"
        element={<DocumentAnnotationView />}
      />
    </Route>
    <Route path="*" element={<Navigate to="/projects" replace />} />
  </RouterRoutes>
);
