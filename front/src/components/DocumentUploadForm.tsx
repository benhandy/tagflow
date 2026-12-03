import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MAX_TEXT_UPLOAD_LABEL,
  TEXT_UPLOAD_ACCEPT,
  validateTextUploadFile,
} from '../constants/documentUpload';
import type { TextUploadValidationCode } from '../constants/documentUpload';
import { Alert } from '../design-system/components/Alert';
import { Button } from '../design-system/components/Button';
import { Card } from '../design-system/components/Card';
import { Typography } from '../design-system/components/Typography';
import { apiClient } from '../services/api';

const UPLOAD_ERROR_MESSAGES: Record<string, string> = {
  upload_file_type_invalid: 'Choose a .txt file.',
  upload_file_mime_invalid:
    "That file isn't recognized as plain text. Choose a plain-text .txt file.",
  upload_file_too_large: `Choose a file no larger than ${MAX_TEXT_UPLOAD_LABEL}.`,
  upload_filename_invalid:
    'The filename contains unsupported characters. Rename the file and try again.',
  upload_file_invalid_utf8: 'The file must contain valid UTF-8 text.',
  not_found: 'This project is unavailable or you do not have access to it.',
};

interface UploadRequestError {
  response?: { data?: { error?: { code?: string } } };
}

interface DocumentUploadFormProps {
  projectId: string;
}

const messageForCode = (code: string | null | undefined) =>
  (code && UPLOAD_ERROR_MESSAGES[code]) ||
  'Could not upload the file. Check your connection and try again.';

const errorCodeFrom = (error: unknown) => {
  if (typeof error !== 'object' || error === null) return undefined;
  return (error as UploadRequestError).response?.data?.error?.code;
};

export const DocumentUploadForm: React.FC<DocumentUploadFormProps> = ({
  projectId,
}) => {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0] ?? null;
    setFile(selectedFile);
    const validationCode = selectedFile
      ? validateTextUploadFile(selectedFile)
      : null;
    setError(validationCode ? messageForCode(validationCode) : null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) return;

    const validationCode: TextUploadValidationCode | null =
      validateTextUploadFile(file);
    if (validationCode) {
      setError(messageForCode(validationCode));
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const document = await apiClient.uploadTextDocument(projectId, file);
      navigate(`/projects/${projectId}/documents/${document.id}`);
    } catch (requestError) {
      setError(messageForCode(errorCodeFrom(requestError)));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="p-6">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1">
          <Typography variant="h3">Upload a document</Typography>
          <Typography variant="body2" color="secondary">
            Choose a UTF-8 .txt file up to {MAX_TEXT_UPLOAD_LABEL}.
          </Typography>
        </div>
        {error && (
          <Alert
            variant="error"
            message={error}
            onClose={() => setError(null)}
          />
        )}
        <div className="space-y-2">
          <label htmlFor="document-file" className="block text-sm">
            Text file
          </label>
          <input
            id="document-file"
            name="file"
            type="file"
            accept={TEXT_UPLOAD_ACCEPT}
            onChange={handleFileChange}
            required
            aria-describedby="document-upload-help"
          />
          <p id="document-upload-help" className="text-sm text-neutral-600">
            Only .txt files are accepted. Maximum size: {MAX_TEXT_UPLOAD_LABEL}.
          </p>
        </div>
        <Button type="submit" disabled={!file || uploading}>
          {uploading ? 'Uploading…' : 'Upload and annotate'}
        </Button>
      </form>
    </Card>
  );
};
