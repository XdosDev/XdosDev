-- Optional photo per service: an owner-uploaded photo address like "/api/photos/<key>".
ALTER TABLE services ADD COLUMN image_url TEXT;
