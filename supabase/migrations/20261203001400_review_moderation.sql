begin;
alter table kissan.farmer_reviews add column moderated_at timestamptz, add column moderation_reason text;
alter table kissan.inspector_reviews add column moderated_at timestamptz, add column moderation_reason text;
create index farmer_review_subject_idx on kissan.farmer_reviews(farmer_id,created_at desc);
create index inspector_review_subject_idx on kissan.inspector_reviews(inspector_id,created_at desc);
commit;

