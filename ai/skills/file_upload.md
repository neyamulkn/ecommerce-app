# File Upload Skill

## Purpose

Build file upload, media upload, image upload, and document upload features.

## Supported Upload Types

- Single Image
- Multiple Images
- PDF
- Documents
- Videos
- Attachments
- Gallery Images
- User Avatar
- Module Media

## Workflow

1. Validate file type and size.
2. Store file using existing storage pattern.
3. Save file path or media record.
4. Keep old file if update does not include new file.
5. Delete or replace old file only when required.
6. Return uploaded file information in API response.
7. Show preview in frontend when needed.

## Backend Checklist

- File validation
- Storage handling
- File path saving
- Multiple file support if needed
- Old file replacement handling
- Delete file handling
- Secure file access if needed

## Frontend Checklist

- File input
- Preview
- Multiple file preview if needed
- Upload progress if needed
- Remove selected file
- Keep existing file on edit
- Show validation errors

## Important Notes

- Do not store executable files in public upload paths.
- Do not hardcode storage paths.
- Reuse existing upload helpers or services.
- Validate file size and MIME type.
- Optimize images only when required.
