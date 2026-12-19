# 11. Media

[Contents](../README.md) · Previous: [Search and discovery](10-search.md) ·
Next: [Bulk operations](12-bulk-operations.md)

Media is where "everything in Postgres" stops. Files live in object
storage; Postgres holds their metadata and rules.

## Model

```sql
create table cms.media (
  id          uuid primary key default gen_random_uuid(),
  storage_key text not null unique,     -- object key in the bucket
  filename    text not null,
  mime_type   text not null,
  bytes       bigint not null,
  width       int, height int,          -- images
  alt_text    text,                     -- required for images before publish
  caption     text,
  status      text not null default 'pending', -- pending | ready | rejected
  uploaded_by text not null,
  created_at  timestamptz not null default now()
);
```

A `media` field on an entry stores a media ID (or a list of them).

## Uploads

1. A caller asks `api.begin_upload(filename, mime_type, bytes)`. The
   database checks permissions, allowed types and size limits, records a
   `pending` row, and enqueues a job.
2. The contract layer returns a pre-signed upload URL for the bucket (S3,
   R2, GCS). Signing happens in the contract layer, which holds the bucket
   credentials; the database never does.
3. The client uploads directly to the bucket.
4. `api.complete_upload(id)` checks the object exists and marks it `ready`.
   A worker extracts dimensions and may ask a model to draft `alt_text`,
   which arrives as a proposed change like any other.

## Images

Resizing and format conversion are not done by this system. Delivery URLs
point at an image CDN (Cloudflare Images, imgix, Cloudinary, or the
bucket's own) with transformation parameters. The CDN base URL is
configuration.

## Why media gets fixed components

Uploading 200 photos is a poor fit for chat. `media.uploader` and
`media.library` (chapter 7) are fixed components with drag-and-drop and
batch progress. Agents bring them up with the `media.library` template;
they don't design them.

## Publishing rule

An entry cannot be published if it references an image with empty
`alt_text`. The check is in `api.approve`, not in the UI.
