# ফাইল ও আপলোড / Files & uploads
**Portal:** all · **Menu:** wherever "ছবি তুলুন / আপলোড", "Excel থেকে ইমপোর্ট", "PDF / প্রিন্ট" appears · **Who:** depends on owner module · **Plan/add-on:** AI scan of an upload needs `ai_scan` · **MVP phase:** 1 (licence, receipts, Excel import), 2–3 (Rx photos, health records)

## 1. What it does
One file service for everything people upload or download: licence and verification papers, prescription photos, purchase invoice photos (AI scan), expense receipts, Excel/CSV imports (opening stock, DGDA list, price list), patient reports and documents, case attachments, community photos (fake-medicine report), supplier/partner KYC, and generated PDFs/CSVs (receipts, statements, challans, payslips, registers, reports). Files are private by default and served through short-lived signed URLs after a permission check.

## 2. Screens
| Upload point | Module | Kind |
|---|---|---|
| Setup wizard licence photo | onboarding | `licence` |
| Verification docs (drug-licence.jpg, trade-licence.pdf, bmdc-certificate.pdf…) | admin verification | `verification_doc` |
| Partner KYC (NID, photo, bKash, agreement) | partner profile | `kyc` |
| Supplier licence / trade licence | supplier settings | `licence` |
| Rx photo (POS "Scan Rx", Rx Inbox, patient upload, photo order) | rx-scan, patient | `rx_image` |
| Purchase invoice photo (AI) | purchase | `invoice_image` |
| Expense receipt photo | finance | `receipt` |
| Excel opening stock / medicine import, template download | import, onboarding | `import_sheet` |
| DGDA registered list xlsx | admin medicine master | `dgda_import` |
| Patient reports, vaccine cards, documents | patient records | `health_record` |
| Care case attachments (CBC.pdf, photo) | care case | `case_attachment` |
| Community fake-med photo, post images | community | `community_media` |
| Generated: receipt PDF, statements, return challan, payslip, registers export, report CSV/PDF, referral/advice slip | many | `generated` |

## 3. User flows
1. Client asks for an upload slot → server returns a pre-signed PUT URL (S3-compatible) + `file_id` → client uploads directly (phone camera, compressed to ≤ 1600 px, JPEG 80%) → client confirms → server scans (MIME sniff, size, antivirus) → status `ready` → owner module attaches `file_id`.
2. Import: upload sheet → `ImportJob` validates rows (unit column, pack, expiry, batch) → preview with errors per row → user confirms → rows applied in a transaction → import log (`sales_imports`).
3. Download: request → policy check → signed GET URL valid 5 min.

## 4. Business rules
- Allowed: jpg/png/webp/heic (images ≤ 8 MB), pdf ≤ 10 MB, xlsx/xls/csv ≤ 5 MB / 50,000 rows.
- Health files (`rx_image`, `health_record`, `case_attachment`) are **global, patient-owned**; visible only to the patient/guardian and to grantees (pharmacy with Rx access, doctor with appointment/case). Never public URLs.
- Tenant files (receipts, invoices, imports, licence) visible only to that tenant (+ admin during verification or support access).
- Community media are public after moderation; fake-med photos and pharmacy names stay private until admin confirms.
- EXIF location stripped from every image.
- Keep originals; generate thumbnails for lists.
- Retention: Rx images 5 years (dispensing evidence), receipts 6 years (tax), imports 1 year, temp/unconfirmed uploads 24 h.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `files` | id (ULID), owner_type (organization/patient/platform/user), owner_id, kind, disk, path, mime, size, sha256, width, height, status (pending/ready/rejected), scanned_at, uploaded_by, created_at | soft delete; index (owner_type, owner_id, kind) |
| `file_links` | file_id, linkable_type, linkable_id, role (e.g. licence_photo, receipt) | polymorphic attach |
| `imports` (= `sales_imports`, `adm_dgdaImports`) | id, organization_id (null = platform), kind (opening_stock/medicines/dgda/price_list), file_id, rows, added, changed, failed, value, status (validating/preview/applied/failed), applied_at, by | |
| `import_rows` | import_id, row_no, data json, errors json, action | preview |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/files/presign` | `{ kind, mime, size }` | `{ file_id, upload_url, headers }` | auth (kind-specific policy) |
| POST | `/api/v1/files/{id}/complete` | — | file (status) | uploader |
| GET | `/api/v1/files/{id}/url` | — | `{ url, expires_at }` | FilePolicy::view |
| DELETE | `/api/v1/files/{id}` | — | 204 (soft) | uploader / owner |
| POST | `/api/v1/pharmacy/imports` | `{ kind, file_id }` | import (validating) | BACK (`importOpeningStock`) |
| GET | `/api/v1/pharmacy/imports/{id}` | — | preview rows + errors | BACK |
| POST | `/api/v1/pharmacy/imports/{id}/apply` | — | applied counts | BACK |
| POST | `/api/v1/admin/dgda-imports` | `{ file_id }` | import | admin curator |
| GET | `/api/v1/templates/{kind}.xlsx` | — | template file | auth |

## 7. Backend responsibilities (not visible on screen)
- Storage: S3-compatible (private bucket), CDN only for public community media.
- Jobs: `ScanUploadedFileJob` (queue `files`), `ImportSheetJob` (queue `imports`), `GeneratePdfJob` (queue `pdf`), thumbnail job.
- Opening stock import is a stock-in path → batches + movement `Opening` + WAC (same as `sessionCompleteSetup`).
- Audit: imports applied, verification doc views by admin, health file access by grantees.

## 8. Integrations with other modules
Onboarding, verification, AI scan (Rx/invoice OCR via Google Vision per admin), finance receipts, patient records, care case, community moderation, DGDA import → MRP queue, reports exports.

## 9. Edge cases
- Upload on weak 3G → resumable/multipart for > 2 MB; retry; offline queue keeps the file in IndexedDB until online.
- HEIC from iPhone → convert to JPEG server-side.
- Excel with Bangla digits / merged cells → normaliser; row errors shown in Bangla.
- Duplicate upload (same sha256 & owner) → reuse file.

## 10. Open questions
- Antivirus provider (ClamAV container?) and cost.
- Max storage per plan (Starter/Pro/Enterprise)?

## 11. Prototype reference
`src/Onboarding.jsx` (`licensePhoto`, `importExcel`), `business.js` (`adm_verifications.docs`, `adm_dgdaImports`), `pharmacySales.js` (`importOpeningStock`, `sales_imports`), `pharmacyCare.js` (`pc_scans`, `pcSaveScan`), `patient.js` (`pat_uploads`, `pat_uploadRx`, `pat_reports`, `pat_documents`, `pat_photoOrder`), `finance.js` (expense `receipt`), `care.js` (case `attachments`), `communityPlus.js` (`cp_fakeMeds`), partner `ptn_profile.kyc`.
