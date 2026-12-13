export const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024;

export const RESUME_CONTENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export type ResumeSummary = {
  originalFilename: string;
  contentType: string;
  size: number;
  updatedAt: string;
};

export function getResumeNamespace(userId: string) {
  return `resumes/${encodeURIComponent(userId)}/`;
}

export function getResumeExtension(filename: string) {
  const extension = filename.split('.').pop()?.toLowerCase();

  return extension === 'pdf' || extension === 'docx' ? extension : null;
}

export function isAllowedResumeContentType(
  contentType: string,
): contentType is (typeof RESUME_CONTENT_TYPES)[number] {
  return RESUME_CONTENT_TYPES.some((allowedType) => allowedType === contentType);
}

export function isValidResumeFile(
  filename: string,
  contentType: string,
  size: number,
) {
  const extension = getResumeExtension(filename);
  const expectedContentType =
    extension === 'pdf'
      ? RESUME_CONTENT_TYPES[0]
      : extension === 'docx'
        ? RESUME_CONTENT_TYPES[1]
        : null;

  return (
    expectedContentType === contentType &&
    size > 0 &&
    size <= MAX_RESUME_SIZE_BYTES
  );
}
